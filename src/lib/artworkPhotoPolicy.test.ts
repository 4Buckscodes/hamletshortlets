import { afterEach, describe, expect, it, vi } from 'vitest';
import http from 'node:http';
import {
  ARTWORK_PHOTO_MAX_BYTES,
  isAllowedArtworkPhotoUrl,
  readBodyWithLimit,
} from './artworkPhotoPolicy';
import { resolveArtworkPhotoDataUrl } from './share-artwork';

describe('artwork photo host policy (SSRF guard)', () => {
  it('allows listing photos from the project storage host and the stock photo host', () => {
    expect(isAllowedArtworkPhotoUrl('https://jopnnevqnwrpldrojmdu.supabase.co/storage/v1/object/public/property-media/u/a.jpg')).toBe(true);
    expect(isAllowedArtworkPhotoUrl('https://images.unsplash.com/photo-1?w=800')).toBe(true);
  });

  it.each([
    'http://jopnnevqnwrpldrojmdu.supabase.co/a.jpg',
    'http://127.0.0.1/a.jpg',
    'https://127.0.0.1/a.jpg',
    'https://localhost/a.jpg',
    'https://[::1]/a.jpg',
    'https://169.254.169.254/latest/meta-data/',
    'https://metadata.google.internal/',
    'https://10.0.0.5/a.jpg',
    'https://evil.example/a.jpg',
    'https://supabase.co.evil.example/a.jpg',
    'https://evil-supabase.co/a.jpg',
    'https://supabase.co/a.jpg',
    'https://user:pass@abc.supabase.co/a.jpg',
    'https://abc.supabase.co:8443/a.jpg',
    'https://images.unsplash.com.evil.example/a.jpg',
    'file:///etc/passwd',
    'javascript:alert(1)',
    '//abc.supabase.co/a.jpg',
    '',
    'not a url',
  ])('rejects %s', url => {
    expect(isAllowedArtworkPhotoUrl(url)).toBe(false);
  });

  it('stops reading a body that is larger than the limit', async () => {
    const big = new Response(new Uint8Array(1024), { headers: { 'content-length': '1024' } });
    expect(await readBodyWithLimit(big, 512)).toBeNull();
    const undeclared = new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(400));
        controller.enqueue(new Uint8Array(400));
        controller.close();
      },
    }));
    expect(await readBodyWithLimit(undeclared, 512)).toBeNull();
    const small = new Response(new Uint8Array(100));
    expect((await readBodyWithLimit(small, 512))?.byteLength).toBe(100);
    expect(ARTWORK_PHOTO_MAX_BYTES).toBeGreaterThan(1024 * 1024);
  });
});

describe('share artwork never fetches disallowed photo URLs', () => {
  afterEach(() => vi.restoreAllMocks());

  it('does not call an internal server named in a listing photo URL', async () => {
    const hits: string[] = [];
    const srv = http.createServer((req, res) => {
      hits.push(req.url ?? '');
      res.writeHead(404);
      res.end('x');
    });
    await new Promise<void>(resolve => srv.listen(0, '127.0.0.1', resolve));
    const port = (srv.address() as { port: number }).port;
    try {
      const result = await resolveArtworkPhotoDataUrl(`http://127.0.0.1:${port}/internal-admin`);
      expect(result.isFallback).toBe(true);
    } finally {
      srv.close();
    }
    expect(hits).toEqual([]);
  });

  it('still fetches an allowed host, refusing redirects', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('nope', { status: 404 }));
    await resolveArtworkPhotoDataUrl('https://abc.supabase.co/storage/v1/object/public/property-media/u/a.jpg');
    const photoCall = fetchSpy.mock.calls.find(call => String(call[0]).includes('abc.supabase.co'));
    expect(photoCall).toBeDefined();
    expect((photoCall?.[1] as RequestInit | undefined)?.redirect).toBe('error');
  });
});
