#!/usr/bin/env node
/**
 * Dependency-free secret scanner for CI.
 *
 * Scans every git-tracked file plus untracked files that are not ignored:
 *   git ls-files -z --cached --others --exclude-standard
 *
 * Findings never contain the full secret: only file, line, pattern name and a
 * masked value (first 4 characters, then "***").
 *
 * Suppress a single line with an inline `secret-scan: allow` comment.
 *
 * Exit codes: 0 = clean, 1 = findings, 2 = git or scanner failure.
 */

import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ALLOW_MARKER = 'secret-scan: allow';

// Files larger than this are skipped (generated bundles, dumps).
const MAX_FILE_BYTES = 10 * 1024 * 1024;
// Files whose leading bytes contain a NUL are treated as binary.
const BINARY_PROBE_BYTES = 8000;
// Never scanned: lockfiles are huge and contain only integrity hashes.
const SKIPPED_BASENAMES = new Set(['package-lock.json']);

// Obvious placeholders. Matched case-insensitively against the secret value.
const PLACEHOLDER_RE =
  /your[-_ ]|example|xxxx|replace[_-]?with|placeholder|changeme|password|<|\$\{|\{\{|\.\.\./i;
// Ten identical characters in a row never occur in a real random key.
const REPEATED_RUN_RE = /(.)\1{9,}/;

const LOCAL_HOST_RE = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[?::1\]?)(:|\/|$)/i;

/**
 * Decode a JWT payload and report whether it carries role "service_role".
 * Anon and authenticated tokens are public by design and return false.
 * The signature is not verified (the scanner has no key material).
 */
export function isServiceRoleJwt(token) {
  const parts = String(token).split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return Boolean(payload) && typeof payload === 'object' && payload.role === 'service_role';
  } catch {
    return false;
  }
}

/** True when the value looks like a documentation placeholder, not a secret. */
export function isLikelyPlaceholder(value) {
  const v = String(value);
  return PLACEHOLDER_RE.test(v) || REPEATED_RUN_RE.test(v);
}

/** Masked display form: at most the first 4 characters, then "***". */
export function maskValue(value) {
  const v = String(value);
  return `${v.slice(0, Math.min(4, v.length))}***`;
}

/** Files named .env* (other than .env.example) must never be committed. */
export function isEnvFile(path) {
  const base = String(path).split('/').pop();
  return /^\.env(\..+)?$/.test(base) && base !== '.env.example';
}

/**
 * Rules. `group` selects the capture group holding the secret value
 * (default: whole match). `check` receives the RegExp match and can reject it.
 */
export const RULES = [
  {
    name: 'Paystack secret key',
    re: /\bsk_(?:live|test)_[A-Za-z0-9]{20,}\b/g,
  },
  {
    name: 'Supabase secret key',
    re: /\bsb_secret_[A-Za-z0-9_-]{16,}/g,
  },
  {
    name: 'Supabase service_role JWT',
    re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
    check: (m) => isServiceRoleJwt(m[0]),
  },
  {
    name: 'Resend API key',
    // Real keys look like re_<id>_<secret>; the undivided form is kept as a fallback.
    re: /\bre_(?:[A-Za-z0-9]{6,}_(?=[A-Za-z0-9]*[A-Z0-9])[A-Za-z0-9]{16,}|[A-Za-z0-9]{20,})\b/g,
  },
  {
    name: 'Groq API key',
    re: /\bgsk_[A-Za-z0-9]{20,}\b/g,
  },
  {
    name: 'GitHub token',
    re: /\b(?:ghp|gho|ghs)_[A-Za-z0-9]{30,}\b/g,
  },
  {
    name: 'GitHub fine-grained PAT',
    re: /\bgithub_pat_[A-Za-z0-9_]{40,}\b/g,
  },
  {
    name: 'AWS access key ID',
    re: /\bAKIA[0-9A-Z]{16}\b/g,
  },
  {
    name: 'Google API key',
    re: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/g,
  },
  {
    name: 'Slack token',
    re: /\bxox[a-z]-[A-Za-z0-9-]{10,}/g,
  },
  {
    name: 'Anthropic API key',
    re: /\bsk-ant-[A-Za-z0-9_-]{20,}/g,
  },
  {
    name: 'OpenAI project key',
    re: /\bsk-proj-[A-Za-z0-9_-]{20,}/g,
  },
  {
    name: 'age secret key',
    re: /\bAGE-SECRET-KEY-1[A-Z0-9]{20,}/g,
  },
  {
    name: 'PEM private key',
    re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g,
  },
  {
    name: 'Postgres URL with password',
    re: /\bpostgres(?:ql)?:\/\/[^\s:/@'"`]+:([^\s@'"`]+)@([^\s/'"`]+)/g,
    group: 1,
    check: (m) => !LOCAL_HOST_RE.test(m[2]) && m[1].length >= 8,
  },
];

/**
 * Scan text and return findings for the given path.
 * Findings carry the masked value only; the raw secret is never returned.
 *
 * @returns {{ path: string, line: number, pattern: string, masked: string }[]}
 */
export function scanText(text, path = '') {
  const findings = [];

  if (isEnvFile(path)) {
    findings.push({ path, line: 1, pattern: 'Tracked .env file', masked: '(whole file)' });
  }

  const lines = String(text).split(/\r?\n/);
  lines.forEach((lineText, index) => {
    if (lineText.includes(ALLOW_MARKER)) return;

    for (const rule of RULES) {
      for (const match of lineText.matchAll(rule.re)) {
        if (rule.check && !rule.check(match)) continue;
        const secret = match[rule.group ?? 0];
        if (!secret || isLikelyPlaceholder(secret)) continue;
        findings.push({
          path,
          line: index + 1,
          pattern: rule.name,
          masked: maskValue(secret),
        });
      }
    }
  });

  return findings;
}

/**
 * List files to scan, relative to repoDir. Throws if git fails.
 */
export function listScanFiles(repoDir = process.cwd()) {
  let output;
  try {
    output = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
      cwd: repoDir,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    const detail = error && error.stderr ? String(error.stderr).trim() : error.message;
    const wrapped = new Error(`git ls-files failed: ${detail}`);
    wrapped.code = 'GIT_FAILED';
    throw wrapped;
  }

  const unique = new Set(output.split('\0').filter(Boolean));
  return [...unique].filter((rel) => !SKIPPED_BASENAMES.has(rel.split('/').pop()));
}

/**
 * Scan every listed file in repoDir.
 *
 * @returns {{ findings: object[], scanned: number, skipped: number }}
 */
export function scanRepository(repoDir = process.cwd()) {
  const files = listScanFiles(repoDir);
  const findings = [];
  let scanned = 0;
  let skipped = 0;

  for (const rel of files) {
    const abs = join(repoDir, rel);
    let stat;
    try {
      stat = lstatSync(abs);
    } catch {
      // Tracked but deleted from the working tree.
      skipped += 1;
      continue;
    }
    // Symlinks, submodule directories and other non-regular entries are skipped.
    if (!stat.isFile() || stat.size > MAX_FILE_BYTES) {
      skipped += 1;
      continue;
    }

    const buffer = readFileSync(abs);
    if (buffer.subarray(0, BINARY_PROBE_BYTES).includes(0)) {
      // Binary: only the path-based .env rule applies.
      findings.push(...scanText('', rel));
      skipped += 1;
      continue;
    }

    scanned += 1;
    findings.push(...scanText(buffer.toString('utf8'), rel));
  }

  return { findings, scanned, skipped };
}

function runCli() {
  let result;
  try {
    result = scanRepository(process.cwd());
  } catch (error) {
    process.stderr.write(`secret-scan: ${error.message}\n`);
    process.exitCode = 2;
    return;
  }

  const { findings, scanned, skipped } = result;
  for (const f of findings) {
    process.stdout.write(`${f.path}:${f.line}: ${f.pattern}: ${f.masked}\n`);
  }

  if (findings.length > 0) {
    const files = new Set(findings.map((f) => f.path)).size;
    process.stdout.write(
      `secret-scan: ${findings.length} finding(s) in ${files} file(s); ${scanned} scanned, ${skipped} skipped\n`,
    );
    process.exitCode = 1;
  } else {
    process.stdout.write(`secret-scan: no findings (${scanned} scanned, ${skipped} skipped)\n`);
    process.exitCode = 0;
  }
}

const invokedDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (invokedDirectly) {
  runCli();
}
