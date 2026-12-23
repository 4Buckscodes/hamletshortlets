import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  assertSafeBaseUrl,
  backupStorage,
  createStorageClient,
  downloadAll,
  listObjects,
  renamedPath,
  safeRelativePath,
  // @ts-expect-error -- plain Node script without type declarations
} from './backup-storage.mjs';

const BASE = 'https://synthetic.example.invalid';
type Files = Record<string, Record<string, string>>;

/** In-memory imitation of the Storage REST API, including folder entries and pagination. */
function fakeStorage(files: Files, override?: (url: string) => Response | undefined) {
  const calls: { method: string; url: string }[] = [];
  const fetchImpl = async (input: string, init: RequestInit = {}) => {
    calls.push({ method: init.method ?? 'GET', url: input });
    const overridden = override?.(input);
    if (overridden) return overridden;
    const route = new URL(input).pathname.replace('/storage/v1', '');
    if (route === '/bucket') {
      return Response.json(Object.keys(files).map(id => ({ id, name: id, public: false })));
    }
    if (route.startsWith('/object/list/')) {
      const bucket = decodeURIComponent(route.slice('/object/list/'.length));
      const { prefix, limit, offset } = JSON.parse(String(init.body));
      const start = prefix ? `${prefix}/` : '';
      const entries = new Map<string, unknown>();
      for (const [name, body] of Object.entries(files[bucket])) {
        if (!name.startsWith(start)) continue;
        const [head, ...rest] = name.slice(start.length).split('/');
        if (rest.length) entries.set(`${head}/`, { name: head, id: null, metadata: null });
        else entries.set(head, { name: head, id: name, metadata: { size: Buffer.byteLength(body) } });
      }
      return Response.json([...entries.values()].slice(offset, offset + limit));
    }
    const [bucket, ...rest] = route.slice('/object/authenticated/'.length).split('/').map(decodeURIComponent);
    const body = files[bucket]?.[rest.join('/')];
    return body === undefined ? new Response('not found', { status: 404 }) : new Response(body);
  };
  return { fetchImpl, calls };
}

const client = (fetchImpl: unknown) =>
  createStorageClient({ url: BASE, key: 'synthetic-key', fetchImpl, retryDelayMs: 0 });

let work: string;
beforeEach(async () => {
  work = await mkdtemp(path.join(tmpdir(), 'storage-test-'));
});
afterEach(async () => {
  await rm(work, { recursive: true, force: true });
});

describe('safeRelativePath', () => {
  it('keeps ordinary names', () => {
    expect(safeRelativePath('media', 'a/b c.jpg')).toBe('media/a/b c.jpg');
  });

  it.each(['../x', 'a/../../x', '/etc/passwd', 'a//b', './a', 'a\\..\\b', 'a\0b', '', 'x'.repeat(300)])(
    'rejects %j',
    name => {
      expect(safeRelativePath('media', name)).toBeNull();
    },
  );

  it('rejects hostile bucket names', () => {
    expect(safeRelativePath('..', 'a')).toBeNull();
    expect(safeRelativePath('a/b', 'c')).toBeNull();
    expect(safeRelativePath('_renamed', 'c')).toBeNull();
  });
});

describe('Storage client', () => {
  it('requires https except on localhost', () => {
    expect(() => assertSafeBaseUrl('http://example.invalid')).toThrow(/https/);
    expect(assertSafeBaseUrl('http://127.0.0.1:54321/')).toBe('http://127.0.0.1:54321');
  });

  it('refuses to request dot segments', () => {
    expect(() => client(fakeStorage({}).fetchImpl).download('media', 'a/../b')).toThrow(/safely/);
  });

  it('retries server errors, then gives up', async () => {
    let failures = 2;
    const flaky = fakeStorage({ media: {} }, () => (failures-- > 0 ? new Response('', { status: 503 }) : undefined));
    await expect(client(flaky.fetchImpl).listBuckets()).resolves.toHaveLength(1);
    const down = fakeStorage({}, () => new Response('', { status: 503 }));
    await expect(client(down.fetchImpl).listBuckets()).rejects.toThrow(/503/);
    expect(down.calls).toHaveLength(4);
  });

  it('lists recursively across pages', async () => {
    const files = { media: Object.fromEntries(['1', '2', '3', '4', '5', 'd/e/f', 'd/g'].map(n => [n, n])) };
    const found = await listObjects(client(fakeStorage(files).fetchImpl), 'media', 2);
    expect(found.map((o: { name: string }) => o.name).sort()).toEqual(['1', '2', '3', '4', '5', 'd/e/f', 'd/g']);
  });
});

describe('downloadAll', () => {
  it('saves every bucket with sizes and hashes using only read calls', async () => {
    const files = { media: { 'a/photo.jpg': 'picture' }, 'private-ids': { 'u1/id.pdf': 'synthetic-id' } };
    const fake = fakeStorage(files);
    const manifest = await downloadAll({ client: client(fake.fetchImpl), directory: work });

    expect(manifest.objects).toHaveLength(2);
    expect(manifest.objects[0]).toMatchObject({
      path: 'objects/media/a/photo.jpg',
      size: 7,
      sha256: createHash('sha256').update('picture').digest('hex'),
    });
    expect(await readFile(path.join(work, 'objects/private-ids/u1/id.pdf'), 'utf8')).toBe('synthetic-id');
    expect(fake.calls.every(c => c.method === 'GET' || c.url.includes('/object/list/'))).toBe(true);
  });

  it('stores unusable names under hashed paths, and handles file/folder name clashes', async () => {
    const listing = [
      { name: 'a\\b', id: '1', metadata: { size: 1 } },
      { name: 'x'.repeat(300), id: '2', metadata: { size: 1 } },
    ];
    const odd = fakeStorage({ media: {} }, url => {
      if (url.includes('/object/list/')) return Response.json(listing);
      if (url.includes('/object/authenticated/')) return new Response('z');
      return undefined;
    });
    const manifest = await downloadAll({ client: client(odd.fetchImpl), directory: work });
    expect(manifest.objects.map((o: { path: string }) => o.path)).toEqual(
      listing.map(o => `objects/${renamedPath('media', o.name)}`),
    );

    const clash = fakeStorage({ media: { a: '1', 'a/b': '2' } });
    const second = await mkdtemp(path.join(work, 'clash-'));
    const result = await downloadAll({ client: client(clash.fetchImpl), directory: second });
    expect(result.objects).toHaveLength(2);
  });

  it('stops, writing nothing outside its directory, on a traversal name', async () => {
    const hostile = fakeStorage({ media: {} }, url =>
      url.includes('/object/list/')
        ? Response.json([{ name: '../../escaped', id: '1', metadata: { size: 1 } }])
        : undefined,
    );
    const directory = await mkdtemp(path.join(work, 'traversal-'));
    await expect(downloadAll({ client: client(hostile.fetchImpl), directory })).rejects.toThrow(/safely/);
    expect(await readdir(work, { recursive: true })).toEqual([path.basename(directory)]);
  });

  it('records objects deleted during the run and fails on other errors', async () => {
    const gone = fakeStorage({ media: { a: '1' } }, url =>
      url.includes('/authenticated/') ? new Response('', { status: 404 }) : undefined,
    );
    const manifest = await downloadAll({ client: client(gone.fetchImpl), directory: work });
    expect(manifest.vanished).toEqual([{ bucket: 'media', name: 'a' }]);

    const denied = fakeStorage({ media: { a: '1' } }, url =>
      url.includes('/authenticated/') ? new Response('', { status: 403 }) : undefined,
    );
    await expect(downloadAll({ client: client(denied.fetchImpl), directory: work })).rejects.toThrow(/403/);
  });

  it('rejects truncated downloads and an empty project', async () => {
    const short = fakeStorage({ media: { a: 'full-length' } }, url =>
      url.includes('/authenticated/') ? new Response('part') : undefined,
    );
    await expect(downloadAll({ client: client(short.fetchImpl), directory: work })).rejects.toThrow(/size/);
    await expect(downloadAll({ client: client(fakeStorage({}).fetchImpl), directory: work })).rejects.toThrow(/empty/);
  });
});

describe('backupStorage', () => {
  const env = (extra: Record<string, string> = {}) => ({
    SUPABASE_URL: BASE,
    SUPABASE_SERVICE_ROLE_KEY: 'synthetic-key',
    BACKUP_OUTPUT_DIR: path.join(work, 'out'),
    ...extra,
  });

  it('refuses to run without a recipient, before any request', async () => {
    const fake = fakeStorage({ media: { a: '1' } });
    await expect(backupStorage({ env: env(), fetchImpl: fake.fetchImpl })).rejects.toThrow(/unencrypted/);
    expect(fake.calls).toHaveLength(0);
  });

  it('removes plaintext when a download or encryption fails', async () => {
    const broken = fakeStorage({ media: { a: '1' } }, url =>
      url.includes('/authenticated/') ? new Response('', { status: 403 }) : undefined,
    );
    const run = (fetchImpl: unknown) =>
      backupStorage({ env: env({ BACKUP_AGE_RECIPIENT: 'age1invalid' }), fetchImpl, tempRoot: work });
    await expect(run(broken.fetchImpl)).rejects.toThrow(/403/);
    await expect(run(fakeStorage({ media: { a: '1' } }).fetchImpl)).rejects.toThrow();
    const left = (await readdir(work)).filter(name => name !== 'out');
    expect(left).toEqual([]);
    expect(await readdir(path.join(work, 'out')).catch(() => [])).toEqual([]);
  });

  const hasAge = spawnSync('age-keygen', ['--version']).status === 0 && spawnSync('age', ['--version']).status === 0;

  it.skipIf(!hasAge)('produces an archive that decrypts to the original bytes', async () => {
    const identity = path.join(work, 'identity.txt');
    execFileSync('age-keygen', ['-o', identity], { stdio: 'ignore' });
    const recipient = execFileSync('age-keygen', ['-y', identity], { encoding: 'utf8' }).trim();

    const { file, manifestFile, summary } = await backupStorage({
      env: env({ BACKUP_AGE_RECIPIENT: recipient }),
      fetchImpl: fakeStorage({ 'private-ids': { 'person-name/id.pdf': 'synthetic-id' } }).fetchImpl,
      tempRoot: work,
    });

    expect((await stat(file)).mode & 0o777).toBe(0o600);
    expect(await readFile(manifestFile, 'utf8')).not.toContain('person-name');
    expect(summary.sha256).toBe(createHash('sha256').update(await readFile(file)).digest('hex'));
    expect((await readdir(work)).filter(n => n.startsWith('hamlet-storage-'))).toEqual([]);

    const archive = execFileSync('age', ['--decrypt', '--identity', identity, file]);
    const inner = execFileSync('tar', ['-xOf', '-', './objects/private-ids/person-name/id.pdf'], { input: archive });
    expect(inner.toString()).toBe('synthetic-id');
  });
});
