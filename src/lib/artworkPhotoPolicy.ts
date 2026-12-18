/**
 * Which remote photos the server may fetch when it draws share cards and Open Graph previews.
 *
 * Listing photo URLs are written by partners (and can reach the database without passing through
 * the Next.js API route), so the server must not fetch just any address: that would let a partner
 * make HAMLET's servers call internal or third-party hosts (server-side request forgery).
 * The allowed hosts mirror `images.remotePatterns` in next.config.ts.
 */
export const ARTWORK_PHOTO_MAX_BYTES = 8 * 1024 * 1024;

const ALLOWED_HOST_SUFFIXES = ['.supabase.co'];
const ALLOWED_HOSTS = ['images.unsplash.com'];

export function isAllowedArtworkPhotoUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== '443') return false;
  const host = url.hostname.toLowerCase();
  if (ALLOWED_HOSTS.includes(host)) return true;
  return ALLOWED_HOST_SUFFIXES.some(suffix => host.length > suffix.length && host.endsWith(suffix));
}

/** Reads a response body but gives up (returns null) once it exceeds the byte limit. */
export async function readBodyWithLimit(
  response: Response,
  maxBytes: number = ARTWORK_PHOTO_MAX_BYTES,
): Promise<Uint8Array | null> {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (!response.body) return null;

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}
