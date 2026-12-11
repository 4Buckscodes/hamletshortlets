import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  cloudinarySignature,
  handleTourVideoUpload,
  HOSTED_VIDEO_ID_PATTERN,
  randomUploadToken,
  type HostedAssetDetails,
  type PropertyUploadContext,
  type TourVideoUploadDeps,
} from './handler';

const USER = '11111111-1111-4111-8111-111111111111';
const OTHER_USER = '22222222-2222-4222-8222-222222222222';
const PROPERTY = 'c025a253-3e3d-4ea1-80e2-dd354c545b3b';
const SECRET = 'test-api-secret';
const PUBLIC_ID = 'hamlet/tours/AbCd1234EfGh5678';
const NOW = new Date('2026-12-11T10:00:00Z');
const MB = 1024 * 1024;

const OWNER_CONTEXT: PropertyUploadContext = {
  property_status: 'draft',
  has_access: true,
  is_admin: false,
  partner_active: true,
  account_status: 'active',
};

const GOOD_ASSET: HostedAssetDetails = {
  public_id: PUBLIC_ID,
  bytes: 40 * MB,
  duration: 32.4,
  format: 'mp4',
  context: { hamlet_property: PROPERTY, hamlet_user: USER },
};

function makeDeps(overrides: Partial<TourVideoUploadDeps> = {}) {
  const deps = {
    uploadsEnabled: true,
    cloudName: 'hamlet-media',
    apiKey: '123456789012345',
    apiSecret: SECRET,
    now: () => NOW,
    randomToken: () => 'AbCd1234EfGh5678',
    getAuthenticatedUser: vi.fn(async () => ({ id: USER })),
    loadUploadContext: vi.fn(async () => ({ data: OWNER_CONTEXT as PropertyUploadContext | null, error: null })),
    fetchAsset: vi.fn(async () => ({ data: GOOD_ASSET as HostedAssetDetails | null, error: null })),
    deleteAsset: vi.fn(async () => ({ error: null })),
    attachVideo: vi.fn(async () => ({ error: null })),
    ...overrides,
  } satisfies TourVideoUploadDeps;
  return deps;
}

function call(deps: TourVideoUploadDeps, body: unknown, headers: Record<string, string> = { authorization: 'Bearer t0ken' }) {
  return handleTourVideoUpload(
    new Request('https://example.test/functions/v1/tour-video-upload', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    deps,
  );
}

describe('cloudinarySignature', () => {
  it('signs sorted name=value pairs joined with & and the secret appended', async () => {
    const params = { timestamp: '1315060510', public_id: 'sample_image', eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop' };
    const expected = createHash('sha1')
      .update('eager=w_400,h_300,c_pad|w_260,h_200,c_crop&public_id=sample_image&timestamp=1315060510abcd')
      .digest('hex');
    expect(await cloudinarySignature(params, 'abcd')).toBe(expected);
  });

  it('leaves out empty values', async () => {
    expect(await cloudinarySignature({ a: '1', b: '' }, 's')).toBe(
      createHash('sha1').update('a=1s').digest('hex'),
    );
  });
});

describe('randomUploadToken', () => {
  it('makes url-safe tokens that fit the hosted id pattern, and no two alike', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50; i += 1) {
      const token = randomUploadToken();
      expect(HOSTED_VIDEO_ID_PATTERN.test(`hamlet/tours/${token}`)).toBe(true);
      seen.add(token);
    }
    expect(seen.size).toBe(50);
  });
});

describe('request gates', () => {
  it('answers OPTIONS and rejects other methods', async () => {
    const options = await handleTourVideoUpload(new Request('https://x.test', { method: 'OPTIONS' }), makeDeps());
    expect(options.status).toBe(204);
    const get = await handleTourVideoUpload(new Request('https://x.test', { method: 'GET' }), makeDeps());
    expect(get.status).toBe(405);
  });

  it('does nothing until it is switched on and fully configured', async () => {
    for (const overrides of [
      { uploadsEnabled: false },
      { cloudName: undefined },
      { apiKey: '  ' },
      { apiSecret: undefined },
    ]) {
      const deps = makeDeps(overrides);
      const res = await call(deps, { action: 'sign', propertyId: PROPERTY });
      expect(res.status).toBe(503);
      expect(deps.getAuthenticatedUser).not.toHaveBeenCalled();
    }
  });

  it('needs a signed-in user', async () => {
    const noHeader = await call(makeDeps(), { action: 'sign', propertyId: PROPERTY }, {});
    expect(noHeader.status).toBe(401);
    const badToken = await call(
      makeDeps({ getAuthenticatedUser: vi.fn(async () => null) }),
      { action: 'sign', propertyId: PROPERTY },
    );
    expect(badToken.status).toBe(401);
  });

  it('rejects malformed bodies, odd property ids and unknown actions', async () => {
    expect((await call(makeDeps(), 'not json')).status).toBe(400);
    expect((await call(makeDeps(), '[]')).status).toBe(400);
    for (const propertyId of ['', 'a/b', "x'; drop table", 'a'.repeat(65), 42, undefined]) {
      const deps = makeDeps();
      expect((await call(deps, { action: 'sign', propertyId })).status).toBe(400);
      expect(deps.loadUploadContext).not.toHaveBeenCalled();
    }
    expect((await call(makeDeps(), { action: 'delete', propertyId: PROPERTY })).status).toBe(400);
  });
});

describe('who may upload', () => {
  it.each([
    ['listing does not exist', { ...OWNER_CONTEXT, property_status: null }, 404],
    ['no access to the listing', { ...OWNER_CONTEXT, has_access: false }, 404],
    ['not an active partner member', { ...OWNER_CONTEXT, partner_active: false }, 404],
    ['suspended account', { ...OWNER_CONTEXT, account_status: 'suspended' }, 403],
    ['listing is live', { ...OWNER_CONTEXT, property_status: 'approved' }, 409],
    ['listing is under review', { ...OWNER_CONTEXT, property_status: 'pending_review' }, 409],
    ['listing is paused', { ...OWNER_CONTEXT, property_status: 'paused' }, 409],
  ])('blocks sign when the %s', async (_label, context, status) => {
    const deps = makeDeps({ loadUploadContext: vi.fn(async () => ({ data: context, error: null })) });
    const res = await call(deps, { action: 'sign', propertyId: PROPERTY });
    expect(res.status).toBe(status);
    expect((await res.json()).ok).toBe(false);
  });

  it.each(['draft', 'submitted', 'needs_correction'])('allows a %s listing', async status => {
    const deps = makeDeps({
      loadUploadContext: vi.fn(async () => ({ data: { ...OWNER_CONTEXT, property_status: status }, error: null })),
    });
    expect((await call(deps, { action: 'sign', propertyId: PROPERTY })).status).toBe(200);
  });

  it('lets an admin through without property access, but not onto a live listing', async () => {
    const admin = { ...OWNER_CONTEXT, is_admin: true, has_access: false, partner_active: true, account_status: null };
    const ok = makeDeps({ loadUploadContext: vi.fn(async () => ({ data: admin, error: null })) });
    expect((await call(ok, { action: 'sign', propertyId: PROPERTY })).status).toBe(200);
    const live = makeDeps({
      loadUploadContext: vi.fn(async () => ({ data: { ...admin, property_status: 'approved' }, error: null })),
    });
    expect((await call(live, { action: 'sign', propertyId: PROPERTY })).status).toBe(409);
  });

  it('fails closed when the access check itself errors', async () => {
    const deps = makeDeps({ loadUploadContext: vi.fn(async () => ({ data: null, error: { message: 'db down' } })) });
    const res = await call(deps, { action: 'sign', propertyId: PROPERTY });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('db down');
  });
});

describe('sign', () => {
  it('returns a signed ticket locked to the folder, formats, property and user', async () => {
    const res = await call(makeDeps(), { action: 'sign', propertyId: PROPERTY });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.publicId).toBe(PUBLIC_ID);
    expect(body.upload.url).toBe('https://api.cloudinary.com/v1_1/hamlet-media/video/upload');

    const { api_key, signature, ...signed } = body.upload.fields;
    expect(api_key).toBe('123456789012345');
    expect(signed).toEqual({
      allowed_formats: 'mp4,mov,m4v,webm',
      context: `hamlet_property=${PROPERTY}|hamlet_user=${USER}`,
      overwrite: 'false',
      public_id: PUBLIC_ID,
      timestamp: String(Math.floor(NOW.getTime() / 1000)),
    });
    expect(signature).toBe(await cloudinarySignature(signed, SECRET));
    expect(body.limits).toEqual({ maxBytes: 100 * MB, maxSeconds: 60, allowedFormats: ['mp4', 'mov', 'm4v', 'webm'] });
    expect(body.expiresAt).toBe('2026-12-11T10:15:00.000Z');
  });

  it('never leaks the API secret', async () => {
    const res = await call(makeDeps(), { action: 'sign', propertyId: PROPERTY });
    expect(JSON.stringify(await res.json())).not.toContain(SECRET);
  });

  it('uses the configured limits and a fresh id each time', async () => {
    const tokens = ['AAAAAAAA11111111', 'BBBBBBBB22222222'];
    const deps = makeDeps({ maxBytes: 20 * MB, maxSeconds: 30, randomToken: () => tokens.shift() as string });
    const first = await (await call(deps, { action: 'sign', propertyId: PROPERTY })).json();
    const second = await (await call(deps, { action: 'sign', propertyId: PROPERTY })).json();
    expect(first.limits).toMatchObject({ maxBytes: 20 * MB, maxSeconds: 30 });
    expect(first.publicId).not.toBe(second.publicId);
  });
});

describe('confirm', () => {
  const confirmBody = { action: 'confirm', propertyId: PROPERTY, publicId: PUBLIC_ID };

  it('attaches a verified upload and reports the video', async () => {
    const deps = makeDeps();
    const res = await call(deps, confirmBody);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, video: { provider: 'cloudinary', id: PUBLIC_ID } });
    expect(deps.attachVideo).toHaveBeenCalledWith(PROPERTY, PUBLIC_ID);
    expect(deps.deleteAsset).not.toHaveBeenCalled();
  });

  it('accepts an upload exactly at the limits', async () => {
    const deps = makeDeps({
      fetchAsset: vi.fn(async () => ({ data: { ...GOOD_ASSET, bytes: 100 * MB, duration: 60 }, error: null })),
    });
    expect((await call(deps, confirmBody)).status).toBe(200);
  });

  it.each([
    ['public ids outside the hamlet folder', 'other/tours/AbCd1234EfGh5678'],
    ['path tricks', 'hamlet/tours/../../AbCd1234EfGh5678'],
    ['short ids', 'hamlet/tours/short'],
    ['missing ids', ''],
  ])('rejects %s without calling Cloudinary', async (_label, publicId) => {
    const deps = makeDeps();
    const res = await call(deps, { ...confirmBody, publicId });
    expect(res.status).toBe(400);
    expect(deps.fetchAsset).not.toHaveBeenCalled();
    expect(deps.attachVideo).not.toHaveBeenCalled();
  });

  it('refuses an upload stamped for a different user, property or nothing, and leaves it alone', async () => {
    for (const context of [
      { hamlet_property: PROPERTY, hamlet_user: OTHER_USER },
      { hamlet_property: 'someone-elses-property', hamlet_user: USER },
      { hamlet_property: PROPERTY },
      {},
      null,
    ]) {
      const deps = makeDeps({ fetchAsset: vi.fn(async () => ({ data: { ...GOOD_ASSET, context }, error: null })) });
      const res = await call(deps, confirmBody);
      expect(res.status).toBe(403);
      expect(deps.attachVideo).not.toHaveBeenCalled();
      // Not this user's file, so it is not theirs to delete either.
      expect(deps.deleteAsset).not.toHaveBeenCalled();
    }
  });

  it('refuses when Cloudinary returns a different asset than the one asked for', async () => {
    const deps = makeDeps({
      fetchAsset: vi.fn(async () => ({ data: { ...GOOD_ASSET, public_id: 'hamlet/tours/ZZZZZZZZ99999999' }, error: null })),
    });
    expect((await call(deps, confirmBody)).status).toBe(403);
    expect(deps.attachVideo).not.toHaveBeenCalled();
  });

  it('deletes and refuses a video that is too big, too long, or the wrong type', async () => {
    const cases: Array<[string, Partial<HostedAssetDetails>, RegExp]> = [
      ['too big', { bytes: 100 * MB + 1 }, /too large/],
      ['too long', { duration: 62 }, /too long/],
      ['empty', { bytes: 0 }, /too large/],
      ['no duration', { duration: 0 }, /too long/],
      ['wrong type', { format: 'avi' }, /not supported/],
    ];
    for (const [label, change, message] of cases) {
      const deps = makeDeps({ fetchAsset: vi.fn(async () => ({ data: { ...GOOD_ASSET, ...change }, error: null })) });
      const res = await call(deps, confirmBody);
      expect(res.status, label).toBe(422);
      expect((await res.json()).error).toMatch(message);
      expect(deps.deleteAsset, label).toHaveBeenCalledWith(PUBLIC_ID);
      expect(deps.attachVideo, label).not.toHaveBeenCalled();
    }
  });

  it('says so when the file is not there, and when Cloudinary cannot be reached', async () => {
    const missing = makeDeps({ fetchAsset: vi.fn(async () => ({ data: null, error: null })) });
    expect((await call(missing, confirmBody)).status).toBe(404);
    const down = makeDeps({ fetchAsset: vi.fn(async () => ({ data: null, error: { message: 'timeout' } })) });
    const res = await call(down, confirmBody);
    expect(res.status).toBe(502);
    expect(down.attachVideo).not.toHaveBeenCalled();
  });

  it('checks access again at confirm time', async () => {
    const deps = makeDeps({
      loadUploadContext: vi.fn(async () => ({ data: { ...OWNER_CONTEXT, property_status: 'approved' }, error: null })),
    });
    expect((await call(deps, confirmBody)).status).toBe(409);
    expect(deps.fetchAsset).not.toHaveBeenCalled();
  });

  it('reports a failed attach without exposing the database error', async () => {
    const deps = makeDeps({ attachVideo: vi.fn(async () => ({ error: { message: 'constraint xyz' } })) });
    const res = await call(deps, confirmBody);
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('constraint xyz');
  });
});
