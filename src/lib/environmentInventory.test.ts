import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Keeps docs/resilience/ENVIRONMENT_VARIABLES.md complete.
 *
 * The test scans the code that reads configuration and compares the variable names with the
 * inventory's "Variables read by code" table. It works on names only and never prints a value.
 */

const ROOT = resolve(process.cwd());
const DOC_RELATIVE = 'docs/resilience/ENVIRONMENT_VARIABLES.md';
const READ_TABLE_HEADING = 'Variables read by code';
const M02_TABLE_HEADING = 'Register M-02: documented but not read by code';

const CODE_DIRECTORIES = ['app', 'src', 'supabase/functions', 'scripts', 'e2e'];
// scripts/resilience is owned by a separate change and is intentionally not scanned here.
const EXCLUDED_PATHS = ['scripts/resilience'];
const CODE_FILES = ['next.config.ts', 'playwright.config.ts', 'supabase/config.toml'];
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
// Set by the runtime, not by an operator, so it is not part of the inventory.
const IGNORED_NAMES = new Set(['NODE_ENV']);

// Covers process.env.X, process.env?.X, import.meta.env.X and (import.meta as …).env?.X.
const DOT_READ = /\benv\??\.([A-Z][A-Z0-9_]*)\b/g;
// Covers process.env['X'] and import.meta.env['X'].
const BRACKET_READ = /\benv\[\s*['"]([A-Z][A-Z0-9_]*)['"]\s*\]/g;
// Covers Deno.env.get('X') and runtime wrappers such as denoRuntime.env.get('X').
const DENO_GET_READ = /\benv\.get\(\s*['"]([A-Z][A-Z0-9_]*)['"]\s*\)/g;
// Covers the local aliases that src/lib/supabase.ts gives process.env and import.meta.env.
const ALIAS_READ = /\b(?:runtimeEnv|viteEnv)\??\.([A-Z][A-Z0-9_]*)\b/g;
// Covers env(X) in supabase/config.toml, where a value is resolved from the environment.
const TOML_READ = /\benv\(\s*([A-Z][A-Z0-9_]*)\s*\)/g;

const CODE_PATTERNS = [DOT_READ, BRACKET_READ, DENO_GET_READ, ALIAS_READ];

const KEY_LIKE_PATTERNS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: 'live payment secret key prefix', pattern: /\bsk_live_[A-Za-z0-9]/ },
  { label: 'email API key shape (re_ plus 16 characters)', pattern: /\bre_[A-Za-z0-9_]{16}/ },
  { label: 'JWT-style token (eyJ…)', pattern: /\beyJ[A-Za-z0-9_-]/ },
];

interface InventoryRow {
  name: string;
  line: number;
}

function isExcluded(relativePath: string): boolean {
  return EXCLUDED_PATHS.some(
    excluded => relativePath === excluded || relativePath.startsWith(`${excluded}/`),
  );
}

function walk(relativeDir: string, visit: (relativePath: string) => void): void {
  for (const entry of readdirSync(join(ROOT, relativeDir), { withFileTypes: true })) {
    const relativePath = `${relativeDir}/${entry.name}`;
    if (entry.name === 'node_modules' || isExcluded(relativePath)) continue;
    if (entry.isDirectory()) {
      walk(relativePath, visit);
    } else if (SOURCE_EXTENSIONS.has(extname(entry.name)) && !entry.name.includes('.test.')) {
      visit(relativePath);
    }
  }
}

/** Map of variable name -> files that read it, collected from the scanned code. */
function collectCodeReads(): Map<string, Set<string>> {
  const reads = new Map<string, Set<string>>();
  const record = (relativePath: string, text: string, patterns: readonly RegExp[]) => {
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) {
        const name = match[1];
        if (IGNORED_NAMES.has(name)) continue;
        const files = reads.get(name) ?? new Set<string>();
        files.add(relativePath);
        reads.set(name, files);
      }
    }
  };

  for (const directory of CODE_DIRECTORIES) {
    walk(directory, relativePath => {
      record(relativePath, readFileSync(join(ROOT, relativePath), 'utf8'), CODE_PATTERNS);
    });
  }
  for (const file of CODE_FILES) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    const patterns = file.endsWith('.toml') ? [...CODE_PATTERNS, TOML_READ] : CODE_PATTERNS;
    record(file, text, patterns);
  }
  return reads;
}

/** Parses the rows of the first table under a "## heading". Each first cell must be one name in backticks. */
function readInventorySection(markdown: string, heading: string): InventoryRow[] {
  const lines = markdown.split('\n');
  const start = lines.findIndex(line => line.trim() === `## ${heading}`);
  if (start === -1) {
    throw new Error(`Heading "## ${heading}" not found in ${DOC_RELATIVE}`);
  }

  const rows: InventoryRow[] = [];
  let headerSeen = false;
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (line.startsWith('## ')) break;
    if (!line.startsWith('|')) continue;

    const cells = line.slice(1, -1).split('|').map(cell => cell.trim());
    if (cells.every(cell => /^:?-{3,}:?$/.test(cell))) continue; // separator row
    if (!headerSeen) {
      headerSeen = true; // column header row
      continue;
    }

    const match = /^`([A-Z][A-Z0-9_]*)`$/.exec(cells[0] ?? '');
    if (!match) {
      throw new Error(
        `${DOC_RELATIVE}:${index + 1}: the first cell must be one variable name in backticks`,
      );
    }
    rows.push({ name: match[1], line: index + 1 });
  }
  return rows;
}

function duplicates(rows: InventoryRow[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.name)) repeated.add(row.name);
    seen.add(row.name);
  }
  return [...repeated].sort();
}

const markdown = readFileSync(join(ROOT, DOC_RELATIVE), 'utf8');
const documentedRows = readInventorySection(markdown, READ_TABLE_HEADING);
const m02Rows = readInventorySection(markdown, M02_TABLE_HEADING);
const documented = new Set(documentedRows.map(row => row.name));
const m02Names = new Set(m02Rows.map(row => row.name));

describe('environment variable inventory', () => {
  const codeReads = collectCodeReads();

  it('finds the variables that the scan is expected to see', () => {
    // Guard against a broken scan that would pass the other checks by finding nothing.
    expect(codeReads.size).toBeGreaterThan(10);
    expect([...codeReads.keys()]).toEqual(expect.arrayContaining(['NEXT_PUBLIC_SUPABASE_URL', 'HAMLET_INTERNAL_DISPATCH_SECRET']));
  });

  it('documents every variable that code reads', () => {
    const missing = [...codeReads.keys()]
      .filter(name => !documented.has(name))
      .sort()
      .map(name => `${name} (read in ${[...(codeReads.get(name) ?? [])].sort().join(', ')})`);

    expect(
      missing,
      `Add a row to "${READ_TABLE_HEADING}" in ${DOC_RELATIVE} for: ${missing.join('; ')}`,
    ).toEqual([]);
  });

  it('lists no variable that code does not read', () => {
    const unread = [...documented].filter(name => !codeReads.has(name)).sort();

    expect(
      unread,
      `Remove or move these rows in ${DOC_RELATIVE}; no scanned code reads them: ${unread.join(', ')}`,
    ).toEqual([]);
  });

  it('has no duplicate rows in either table', () => {
    expect(duplicates(documentedRows), 'duplicate names in the first table').toEqual([]);
    expect(duplicates(m02Rows), 'duplicate names in the M-02 table').toEqual([]);
  });

  it('keeps the M-02 table free of names that code reads', () => {
    const overlap = [...m02Names].filter(name => documented.has(name)).sort();
    expect(overlap, 'M-02 names must not also appear in the first table').toEqual([]);

    const consumed = [...m02Names].filter(name => codeReads.has(name)).sort();
    expect(
      consumed,
      `These M-02 names are now read by code; move them to the first table: ${consumed.join(', ')}`,
    ).toEqual([]);
  });

  it('contains no line that looks like a real key', () => {
    const hits: string[] = [];
    markdown.split('\n').forEach((line, index) => {
      for (const { label, pattern } of KEY_LIKE_PATTERNS) {
        // Report the line number and the kind of match only; never echo the matched text.
        if (pattern.test(line)) hits.push(`line ${index + 1}: ${label}`);
      }
    });

    expect(hits, `${DOC_RELATIVE} must contain names only, never values`).toEqual([]);
  });
});
