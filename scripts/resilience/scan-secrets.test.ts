import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  isLikelyPlaceholder,
  isServiceRoleJwt,
  listScanFiles,
  maskValue,
  scanRepository,
  scanText,
} from './scan-secrets.mjs';

// Every fake secret below is assembled from fragments at runtime so that this
// file contains no secret-shaped literal (keeps the scanner and GitHub push
// protection quiet).
const cat = (...parts: string[]) => parts.join('');

const b64url = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const makeJwt = (payload: Record<string, unknown>) =>
  cat(b64url({ alg: 'HS256', typ: 'JWT' }), '.', b64url(payload), '.', 'c2lnbmF0dXJlMTIz');

const ruleNames = (text: string, path = 'file.ts') =>
  scanText(text, path).map((f: { pattern: string }) => f.pattern);

describe('scanText: positive patterns', () => {
  it('flags Paystack live and test secret keys', () => {
    expect(ruleNames(cat('const k = "sk_', 'live_', 'A1b2C3d4E5f6G7h8I9j0K1";'))).toEqual([
      'Paystack secret key',
    ]);
    expect(ruleNames(cat('sk_', 'test_', 'Zq7vLk2Mw9Xr4Tn8Bh5Jc3'))).toEqual([
      'Paystack secret key',
    ]);
  });

  it('flags Supabase secret keys', () => {
    expect(ruleNames(cat('SUPABASE_KEY=sb_', 'secret_', 'Xk3vP9qL2mN7rT4wY8zB'))).toEqual([
      'Supabase secret key',
    ]);
  });

  it('flags a Supabase service_role JWT', () => {
    const token = makeJwt({ role: 'service_role', iss: 'supabase', exp: 9999999999 });
    expect(ruleNames(`key: "${token}"`)).toEqual(['Supabase service_role JWT']);
  });

  it('flags Resend keys', () => {
    expect(ruleNames(cat("const r = 're", "_Qw8Er5Ty2Ui7Op3As9Df6G';"))).toEqual(['Resend API key']);
  });

  it('flags Groq keys', () => {
    expect(ruleNames(cat('GROQ=gsk', '_Lm4Np8Qr2St6Vw0Xy3Za7Bc'))).toEqual(['Groq API key']);
  });

  it('flags GitHub classic tokens (ghp, gho, ghs)', () => {
    const body = 'AbCdEf1234567890AbCdEf1234567890';
    expect(ruleNames(cat('gh', 'p_', body))).toEqual(['GitHub token']);
    expect(ruleNames(cat('gh', 'o_', body))).toEqual(['GitHub token']);
    expect(ruleNames(cat('gh', 's_', body))).toEqual(['GitHub token']);
  });

  it('flags GitHub fine-grained PATs', () => {
    expect(
      ruleNames(cat('github', '_pat_', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U1v2W3x4Y5z6')),
    ).toEqual(['GitHub fine-grained PAT']);
  });

  it('flags AWS access key IDs', () => {
    expect(ruleNames(cat('AWS_ID=AK', 'IA', 'X7Q2M9ZP4R6T8V1B'))).toEqual(['AWS access key ID']);
  });

  it('flags Google API keys', () => {
    expect(ruleNames(cat('AI', 'za', 'SyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q'))).toEqual([
      'Google API key',
    ]);
  });

  it('flags Slack tokens', () => {
    expect(ruleNames(cat('xox', 'b-', '1234567890-abcdefGHIJ'))).toEqual(['Slack token']);
  });

  it('flags Anthropic API keys', () => {
    expect(ruleNames(cat('sk-', 'ant-', 'api03-', 'AbCdEfGhIjKlMnOpQrStUv'))).toEqual([
      'Anthropic API key',
    ]);
  });

  it('flags OpenAI project keys', () => {
    expect(ruleNames(cat('sk-', 'proj-', 'AbCdEfGhIjKlMnOpQrStUv123'))).toEqual([
      'OpenAI project key',
    ]);
  });

  it('flags age secret keys', () => {
    expect(ruleNames(cat('AGE-', 'SECRET-KEY-1', 'QZ8XK4MTN7PW2RV9LDYH6FCJ3SA5'))).toEqual([
      'age secret key',
    ]);
  });

  it('flags PEM private key headers', () => {
    expect(ruleNames(cat('-----BEGIN ', 'RSA PRIVATE KEY-----'))).toEqual(['PEM private key']);
    expect(ruleNames(cat('-----BEGIN ', 'OPENSSH PRIVATE KEY-----'))).toEqual(['PEM private key']);
    expect(ruleNames(cat('-----BEGIN ', 'PRIVATE KEY-----'))).toEqual(['PEM private key']);
  });

  it('flags a postgres URL with a real-looking password on a remote host', () => {
    const url = cat('postgres://app_user:', 'Zq7vLk2Mw9Xr4Tn8', '@db.internal-host.net:5432/hamlet');
    expect(ruleNames(url)).toEqual(['Postgres URL with password']);
  });

  it('reports the 1-based line number', () => {
    const text = ['first line', 'second line', cat('sk_', 'live_', 'A1b2C3d4E5f6G7h8I9j0K1')].join('\n');
    const findings = scanText(text, 'config.ts');
    expect(findings).toHaveLength(1);
    expect(findings[0].line).toBe(3);
    expect(findings[0].path).toBe('config.ts');
  });
});

describe('scanText: negative cases', () => {
  it('ignores the Paystack placeholder sk_live_...', () => {
    expect(ruleNames('PAYSTACK_SECRET=sk_live_...')).toEqual([]);
  });

  it('ignores Paystack keys that are too short', () => {
    expect(ruleNames(cat('sk_', 'test_', 'abc123'))).toEqual([]);
  });

  it('ignores Paystack placeholder bodies made of x characters', () => {
    expect(ruleNames(cat('sk_', 'test_', 'xxxxxxxxxxxxxxxxxxxxxxxx'))).toEqual([]);
  });

  it('does not flag Supabase publishable keys', () => {
    expect(ruleNames(cat('sb_', 'publishable_', 'AbCdEfGhIjKlMnOpQrSt'))).toEqual([]);
  });

  it('does not flag an anon JWT', () => {
    expect(ruleNames(makeJwt({ role: 'anon', iss: 'supabase' }))).toEqual([]);
  });

  it('does not flag an authenticated JWT', () => {
    expect(ruleNames(makeJwt({ role: 'authenticated', sub: 'user-1' }))).toEqual([]);
  });

  it('does not flag a JWT with an undecodable payload', () => {
    expect(ruleNames('eyJhbGciOiJIUzI1NiJ9.bm90LWpzb24tcGF5bG9hZA.c2lnbmF0dXJlMTIz')).toEqual([]);
  });

  it('ignores postgres URLs pointing at localhost or 127.0.0.1', () => {
    expect(ruleNames(cat('postgres://app:', 'Zq7vLk2Mw9Xr4Tn8', '@localhost:5432/db'))).toEqual([]);
    expect(ruleNames(cat('postgresql://app:', 'Zq7vLk2Mw9Xr4Tn8', '@127.0.0.1/db'))).toEqual([]);
  });

  it('ignores postgres URLs with placeholder passwords', () => {
    expect(ruleNames('postgres://user:password@host/db')).toEqual([]);
    expect(ruleNames('postgres://user:your-password-here@db.example.com/db')).toEqual([]);
    expect(ruleNames('postgres://user:${DB_PASSWORD}@db.prod.net/db')).toEqual([]);
  });

  it('ignores ordinary identifiers that merely contain a prefix', () => {
    expect(ruleNames('const class_re_thing = 1; const akia = 2;')).toEqual([]);
  });

  it('ignores plain prose and code', () => {
    expect(ruleNames('export const add = (a, b) => a + b;')).toEqual([]);
  });
});

describe('scanText: suppression and .env files', () => {
  it('suppresses a line that carries the allow comment', () => {
    const line = cat('const k = "sk_', 'live_', 'A1b2C3d4E5f6G7h8I9j0K1"; // secret-scan: allow');
    expect(scanText(line, 'a.ts')).toEqual([]);
  });

  it('only suppresses the line with the allow comment', () => {
    const text = [
      cat('sk_', 'live_', 'A1b2C3d4E5f6G7h8I9j0K1'),
      cat('sk_', 'live_', 'Zq7vLk2Mw9Xr4Tn8Bh5Jc3') + ' # secret-scan: allow',
    ].join('\n');
    const findings = scanText(text, 'a.ts');
    expect(findings.map((f: { line: number }) => f.line)).toEqual([1]);
  });

  it('flags a tracked .env file by path', () => {
    const findings = scanText('PORT=3000\n', '.env');
    expect(findings).toHaveLength(1);
    expect(findings[0].pattern).toBe('Tracked .env file');
    expect(scanText('X=1', 'config/.env.production')[0].pattern).toBe('Tracked .env file');
  });

  it('does not flag .env.example', () => {
    expect(scanText('NEXT_PUBLIC_SITE_URL=https://hamlet.rest', '.env.example')).toEqual([]);
  });
});

describe('masking', () => {
  it('shows at most the first 4 characters followed by ***', () => {
    expect(maskValue('sk_live_A1b2C3d4')).toBe('sk_l***');
    expect(maskValue('abc')).toBe('abc***');
  });

  it('never returns the full secret in findings', () => {
    const secret = cat('sk_', 'live_', 'A1b2C3d4E5f6G7h8I9j0K1');
    const findings = scanText(`k = ${secret}`, 'a.ts');
    expect(findings).toHaveLength(1);
    expect(findings[0].masked).toBe('sk_l***');
    expect(JSON.stringify(findings)).not.toContain('A1b2C3d4E5f6G7h8I9j0K1');
  });
});

describe('helpers', () => {
  it('isServiceRoleJwt distinguishes service_role from anon', () => {
    expect(isServiceRoleJwt(makeJwt({ role: 'service_role' }))).toBe(true);
    expect(isServiceRoleJwt(makeJwt({ role: 'anon' }))).toBe(false);
    expect(isServiceRoleJwt('not.a-jwt')).toBe(false);
  });

  it('isLikelyPlaceholder recognises documentation placeholders', () => {
    expect(isLikelyPlaceholder('your-api-key')).toBe(true);
    expect(isLikelyPlaceholder('replace_with_real_key')).toBe(true);
    expect(isLikelyPlaceholder('AbCdEf123456XyZ')).toBe(false);
  });
});

describe('scanRepository', () => {
  const dirs: string[] = [];
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });

  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });

  it('scans untracked non-ignored files, honours ignores, skips binaries and lockfiles', () => {
    const dir = mkdtempSync(join(tmpdir(), 'scan-secrets-'));
    dirs.push(dir);
    git(dir, 'init', '-q');

    const secret = cat('sk_', 'live_', 'A1b2C3d4E5f6G7h8I9j0K1');
    writeFileSync(join(dir, '.gitignore'), 'ignored.txt\n');
    writeFileSync(join(dir, 'untracked.ts'), `const k = "${secret}";\n`);
    writeFileSync(join(dir, 'ignored.txt'), `k = ${secret}\n`);
    writeFileSync(join(dir, 'package-lock.json'), `{"k":"${secret}"}\n`);
    writeFileSync(join(dir, 'blob.bin'), Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from(secret)]));
    writeFileSync(join(dir, '.env'), 'PORT=3000\n');
    mkdirSync(join(dir, 'sub'));
    writeFileSync(join(dir, 'sub', 'clean.ts'), 'export const x = 1;\n');

    const files = listScanFiles(dir);
    expect(files).toContain('untracked.ts');
    expect(files).not.toContain('ignored.txt');
    expect(files).not.toContain('package-lock.json');

    const { findings, scanned } = scanRepository(dir);
    const summary = findings.map((f: { path: string; pattern: string }) => `${f.path}|${f.pattern}`);
    expect(summary.sort()).toEqual(
      ['.env|Tracked .env file', 'untracked.ts|Paystack secret key'].sort(),
    );
    expect(scanned).toBeGreaterThan(0);
    expect(JSON.stringify(findings)).not.toContain('A1b2C3d4E5f6G7h8I9j0K1');
  });

  it('throws when the directory is not a git repository', () => {
    const dir = mkdtempSync(join(tmpdir(), 'scan-secrets-nogit-'));
    dirs.push(dir);
    expect(() => scanRepository(dir)).toThrow(/git ls-files failed/);
  });
});

describe('Resend keys in their real two-part form', () => {
  const twoPart = ['re', 'AbCd1234', 'EfGh5678IjKl9012mnop'].join('_');

  it('flags re_<id>_<secret>', () => {
    const findings = scanText(`const key = "${twoPart}";`, 'a.ts');
    expect(findings.map((f) => f.pattern)).toEqual(['Resend API key']);
  });

  it('does not flag ordinary snake_case names', () => {
    expect(scanText('re_enable_partnernotificationtrigger', 'a.sql')).toEqual([]);
  });
});
