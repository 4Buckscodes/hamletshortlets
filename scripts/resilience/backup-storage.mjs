#!/usr/bin/env node
// Encrypted copy of every object in every Supabase Storage bucket. Read-only against the project.
//
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, BACKUP_AGE_RECIPIENT, BACKUP_OUTPUT_DIR
//
// Plaintext exists only in a private temporary directory that is removed on every exit path short
// of the process being killed outright. Object names can identify people, so the per-object
// manifest travels inside the encrypted archive and nothing per-object is ever printed.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, rmSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';

const PAGE_SIZE = 100;

/** Returns `bucket/name` if it is safe to use as a relative file path, otherwise null. */
export function safeRelativePath(bucket, name) {
  const segments = [bucket, ...String(name).split('/')];
  const unsafe = segment =>
    segment === '' || segment === '.' || segment === '..' || /[\0\\]/.test(segment) ||
    Buffer.byteLength(segment) > 240;
  if (String(bucket).includes('/') || bucket === '_renamed' || segments.some(unsafe)) return null;
  return segments.join('/');
}

/** Where an object with an unusable name is stored; the manifest keeps the real name. */
export function renamedPath(bucket, name) {
  return `_renamed/${createHash('sha256').update(`${bucket}\0${name}`).digest('hex')}`;
}

export function assertSafeBaseUrl(value) {
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !local) throw new Error('SUPABASE_URL must use https');
  return url.origin;
}

export function createStorageClient({ url, key, fetchImpl = fetch, retryDelayMs = 1000, attempts = 4 }) {
  const base = `${assertSafeBaseUrl(url)}/storage/v1`;
  const auth = { apikey: key, Authorization: `Bearer ${key}` };

  async function request(route, init = {}) {
    for (let attempt = 1; ; attempt += 1) {
      let response;
      try {
        response = await fetchImpl(`${base}${route}`, {
          ...init,
          headers: { ...auth, ...init.headers },
          redirect: 'error',
        });
      } catch {
        if (attempt >= attempts) throw new Error('Storage request failed: network error');
      }
      if (response && response.status !== 429 && response.status < 500) return response;
      if (attempt >= attempts) throw new Error(`Storage request failed with status ${response.status}`);
      await new Promise(resolve => setTimeout(resolve, retryDelayMs * attempt));
    }
  }

  async function json(route, init) {
    const response = await request(route, init);
    if (!response.ok) throw new Error(`Storage request failed with status ${response.status}`);
    const body = await response.json();
    if (!Array.isArray(body)) throw new Error('Unexpected response from Storage API');
    return body;
  }

  return {
    listBuckets: () => json('/bucket'),
    listPage: (bucket, prefix, offset, limit) =>
      json(`/object/list/${encodeURIComponent(bucket)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefix, limit, offset, sortBy: { column: 'name', order: 'asc' } }),
      }),
    download: (bucket, name) => {
      // fetch would collapse "." and ".." segments, even percent-encoded, into a different URL.
      const segments = name.split('/');
      if (segments.some(s => s === '.' || s === '..')) throw new Error('Object name cannot be requested safely');
      return request(`/object/authenticated/${encodeURIComponent(bucket)}/${segments.map(encodeURIComponent).join('/')}`);
    },
  };
}

/** Lists every object in a bucket, following folders (entries without an id) and pagination. */
export async function listObjects(client, bucket, pageSize = PAGE_SIZE) {
  const objects = [];
  const folders = [''];
  const seen = new Set();
  while (folders.length > 0) {
    const prefix = folders.shift();
    for (let offset = 0; ; offset += pageSize) {
      const page = await client.listPage(bucket, prefix, offset, pageSize);
      for (const entry of page) {
        const name = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (seen.has(`${entry.id ?? 'dir'}\0${name}`)) continue;
        seen.add(`${entry.id ?? 'dir'}\0${name}`);
        if (entry.id === null) folders.push(name);
        else objects.push({ name, size: entry.metadata?.size ?? null });
      }
      if (page.length < pageSize) break;
    }
  }
  return objects;
}

async function saveBody(response, file) {
  const hash = createHash('sha256');
  let size = 0;
  const meter = new Transform({
    transform(chunk, _encoding, done) {
      hash.update(chunk);
      size += chunk.length;
      done(null, chunk);
    },
  });
  const source = response.body ? Readable.fromWeb(response.body) : Readable.from([]);
  await pipeline(source, meter, createWriteStream(file, { flags: 'wx', mode: 0o600 }));
  return { size, sha256: hash.digest('hex') };
}

/** Downloads everything into `directory` and writes `directory/manifest.json`. */
export async function downloadAll({ client, directory, pageSize = PAGE_SIZE }) {
  const buckets = await client.listBuckets();
  // A wrong key can look like an empty project; never report that as a successful backup.
  if (buckets.length === 0) throw new Error('No buckets visible; refusing to produce an empty backup');

  const root = path.join(directory, 'objects');
  const manifest = { format: 1, createdAt: new Date().toISOString(), buckets: [], objects: [], vanished: [] };

  for (const { id, name, public: isPublic } of buckets) {
    const bucket = id ?? name;
    manifest.buckets.push({ id: bucket, public: Boolean(isPublic) });
    for (const object of await listObjects(client, bucket, pageSize)) {
      const response = await client.download(bucket, object.name);
      if (!response.ok) {
        const body = await response.text().catch(() => '');
        // Deleted between listing and download (Storage answers 404, or 400 with a 404 body).
        if (response.status === 404 || (response.status === 400 && /not.?found|"404"/i.test(body))) {
          manifest.vanished.push({ bucket, name: object.name });
          continue;
        }
        throw new Error(`Download failed with status ${response.status}`);
      }

      let relative = safeRelativePath(bucket, object.name);
      if (relative) {
        try {
          await mkdir(path.dirname(path.join(root, relative)), { recursive: true, mode: 0o700 });
          if (await stat(path.join(root, relative)).catch(() => null)) relative = null;
        } catch (error) {
          if (!['EEXIST', 'ENOTDIR', 'ENAMETOOLONG'].includes(error.code)) throw error;
          relative = null; // e.g. both "a" and "a/b" exist as objects
        }
      }
      relative ??= renamedPath(bucket, object.name);
      const file = path.join(root, relative);
      await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
      const saved = await saveBody(response, file);
      if (object.size !== null && saved.size !== object.size) {
        throw new Error('A downloaded object does not match its listed size');
      }
      manifest.objects.push({ bucket, name: object.name, path: `objects/${relative}`, ...saved });
    }
  }

  await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 });
  return manifest;
}

function finished(child, label) {
  return new Promise((resolve, reject) => {
    child.on('error', () => reject(new Error(`${label} could not be started`)));
    child.on('close', code => (code === 0 ? resolve() : reject(new Error(`${label} failed`))));
  });
}

/** tar | age, so no plaintext archive is ever written. */
export async function packEncrypted(directory, recipient, outputFile) {
  const partial = `${outputFile}.partial`;
  const tar = spawn('tar', ['-C', directory, '-cf', '-', '.'], { stdio: ['ignore', 'pipe', 'inherit'] });
  const age = spawn('age', ['--encrypt', '--recipient', recipient, '--output', partial], {
    stdio: ['pipe', 'ignore', 'inherit'],
  });
  try {
    await Promise.all([finished(tar, 'tar'), finished(age, 'age'), pipeline(tar.stdout, age.stdin)]);
    await chmod(partial, 0o600);
    await rename(partial, outputFile);
  } catch (error) {
    tar.kill();
    age.kill();
    await rm(partial, { force: true });
    throw error;
  }
}

async function sha256File(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

export async function backupStorage({ env, fetchImpl = fetch, tempRoot = tmpdir(), pageSize = PAGE_SIZE }) {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, BACKUP_AGE_RECIPIENT, BACKUP_OUTPUT_DIR } = env;
  if (!BACKUP_AGE_RECIPIENT) throw new Error('BACKUP_AGE_RECIPIENT is not set; refusing to make an unencrypted backup');
  if (!BACKUP_AGE_RECIPIENT.startsWith('age1')) throw new Error('BACKUP_AGE_RECIPIENT must be an age PUBLIC key starting with age1');
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
  if (!BACKUP_OUTPUT_DIR) throw new Error('BACKUP_OUTPUT_DIR is not set');

  const client = createStorageClient({ url: SUPABASE_URL, key: SUPABASE_SERVICE_ROLE_KEY, fetchImpl });
  const staging = await mkdtemp(path.join(tempRoot, 'hamlet-storage-')); // mkdtemp creates it 0700
  const onSignal = signal => {
    rmSync(staging, { recursive: true, force: true });
    process.exit(signal === 'SIGINT' ? 130 : 143);
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  try {
    const manifest = await downloadAll({ client, directory: staging, pageSize });
    await mkdir(BACKUP_OUTPUT_DIR, { recursive: true, mode: 0o700 });
    const stamp = manifest.createdAt.replace(/[-:]|\.\d+/g, '');
    const base = path.join(BACKUP_OUTPUT_DIR, `hamlet-storage-${stamp}`);
    const file = `${base}.tar.age`;
    await packEncrypted(staging, BACKUP_AGE_RECIPIENT, file);
    const summary = {
      format: 1,
      createdAt: manifest.createdAt,
      file: path.basename(file),
      sha256: await sha256File(file),
      bytes: (await stat(file)).size,
      buckets: manifest.buckets.length,
      objects: manifest.objects.length,
      vanished: manifest.vanished.length,
    };
    const manifestFile = `${base}.manifest.json`;
    await writeFile(manifestFile, `${JSON.stringify(summary, null, 2)}\n`, { mode: 0o600 });
    return { file, manifestFile, summary };
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    await rm(staging, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  backupStorage({ env: process.env }).then(
    ({ file, manifestFile }) => console.log(`Storage backup complete: ${file}\nManifest: ${manifestFile}`),
    error => {
      // Only our own messages or an error code: filesystem errors would include object names.
      console.error(`ERROR: ${error.code ? `storage backup failed (${error.code})` : error.message}`);
      process.exitCode = 1;
    },
  );
}
