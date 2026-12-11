import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkVideoFile,
  createUploadFunctionAdapters,
  DEFAULT_TOUR_VIDEO_LIMITS,
  describeLimits,
  sendFileToCloudinary,
  TourVideoUploadError,
  uploadTourVideo,
  videoUploadAvailability,
  type TourVideoUploadDeps,
  type UploadStage,
  type UploadTicket,
} from './tourVideoUpload';

const MB = 1024 * 1024;
const PROPERTY = 'c025a253-3e3d-4ea1-80e2-dd354c545b3b';
const PUBLIC_ID = 'hamlet/tours/AbCd1234EfGh5678';
const VIDEO = { provider: 'cloudinary', id: PUBLIC_ID } as const;

function file(name = 'tour.mp4', size = 20 * MB, type = 'video/mp4'): File {
  const f = new File(['x'], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
}

const TICKET: UploadTicket = {
  publicId: PUBLIC_ID,
  url: 'https://api.cloudinary.com/v1_1/hamlet-media/video/upload',
  fields: { api_key: 'k', signature: 's', public_id: PUBLIC_ID, timestamp: '1' },
  limits: DEFAULT_TOUR_VIDEO_LIMITS,
};

function makeDeps(overrides: Partial<TourVideoUploadDeps> = {}) {
  return {
    requestTicket: vi.fn(async () => TICKET),
    sendFile: vi.fn(async (_t: UploadTicket, _f: File, onProgress: (n: number) => void) => {
      onProgress(0.5);
    }),
    confirm: vi.fn(async () => VIDEO),
    readDuration: vi.fn(async () => 30 as number | null),
    ...overrides,
  } satisfies TourVideoUploadDeps;
}

describe('checkVideoFile', () => {
  it.each([
    ['tour.mp4', 'video/mp4'],
    ['TOUR.MOV', 'video/quicktime'],
    ['tour.webm', 'video/webm'],
    ['tour.m4v', ''], // phones often send no type at all
    ['tour.mp4', 'application/octet-stream'],
  ])('accepts %s (%s)', (name, type) => {
    expect(checkVideoFile(file(name, 10 * MB, type))).toBeNull();
  });

  it('accepts a file exactly at the size limit', () => {
    expect(checkVideoFile(file('tour.mp4', 100 * MB))).toBeNull();
  });

  it('refuses photos, other types, empty files and oversize files in plain words', () => {
    expect(checkVideoFile(file('house.jpg', MB, 'image/jpeg'))).toMatch(/not a video/);
    expect(checkVideoFile(file('tour.avi', MB, 'video/x-msvideo'))).toMatch(/not supported.*MP4, MOV, M4V or WEBM/);
    expect(checkVideoFile(file('tour', MB, ''))).toMatch(/not supported/);
    expect(checkVideoFile(file('tour.mp4', 0))).toMatch(/empty/);
    expect(checkVideoFile(file('tour.mp4', 100 * MB + 1))).toMatch(/under 100 MB/);
  });

  it('describes the limits for the hint', () => {
    expect(describeLimits()).toBe('MP4, MOV, M4V or WEBM, up to 60 seconds and 100 MB.');
  });
});

describe('uploadTourVideo', () => {
  it('runs check, ticket, upload, confirm in order and returns the video', async () => {
    const deps = makeDeps();
    const stages: UploadStage[] = [];
    const progress: number[] = [];
    const video = await uploadTourVideo({
      propertyId: PROPERTY,
      file: file(),
      deps,
      onStage: s => stages.push(s),
      onProgress: n => progress.push(n),
    });
    expect(video).toEqual(VIDEO);
    expect(stages).toEqual(['checking', 'preparing', 'uploading', 'finishing']);
    expect(progress).toEqual([0, 0.5, 1]);
    expect(deps.requestTicket).toHaveBeenCalledWith(PROPERTY);
    expect(deps.confirm).toHaveBeenCalledWith(PROPERTY, PUBLIC_ID);
  });

  it('stops before asking for a ticket when the file is clearly wrong', async () => {
    const deps = makeDeps();
    await expect(uploadTourVideo({ propertyId: PROPERTY, file: file('a.jpg', MB, 'image/jpeg'), deps })).rejects.toThrow(/not a video/);
    await expect(uploadTourVideo({ propertyId: PROPERTY, file: file('a.mp4', 200 * MB), deps })).rejects.toThrow(/under 100 MB/);
    expect(deps.requestTicket).not.toHaveBeenCalled();
    expect(deps.sendFile).not.toHaveBeenCalled();
  });

  it('refuses a video that is too long when the browser can read its length', async () => {
    const deps = makeDeps({ readDuration: vi.fn(async () => 95) });
    await expect(uploadTourVideo({ propertyId: PROPERTY, file: file(), deps })).rejects.toThrow(/95 seconds.*under 60/);
    expect(deps.requestTicket).not.toHaveBeenCalled();
  });

  it('lets the server decide when the length cannot be read, and allows 1 second of slack', async () => {
    for (const duration of [null, 61]) {
      const deps = makeDeps({ readDuration: vi.fn(async () => duration) });
      await expect(uploadTourVideo({ propertyId: PROPERTY, file: file(), deps })).resolves.toEqual(VIDEO);
    }
  });

  it('applies the stricter limits from the ticket before uploading anything', async () => {
    const deps = makeDeps({
      requestTicket: vi.fn(async () => ({ ...TICKET, limits: { ...TICKET.limits, maxBytes: 10 * MB, maxSeconds: 20 } })),
    });
    await expect(uploadTourVideo({ propertyId: PROPERTY, file: file('a.mp4', 15 * MB), deps })).rejects.toThrow(/under 10 MB/);
    const long = makeDeps({
      requestTicket: vi.fn(async () => ({ ...TICKET, limits: { ...TICKET.limits, maxSeconds: 20 } })),
    });
    await expect(uploadTourVideo({ propertyId: PROPERTY, file: file(), deps: long })).rejects.toThrow(/under 20 seconds/);
    expect(deps.sendFile).not.toHaveBeenCalled();
    expect(long.sendFile).not.toHaveBeenCalled();
  });

  it('passes the server message through when a ticket is refused, and sends nothing', async () => {
    const deps = makeDeps({
      requestTicket: vi.fn(async () => {
        throw new TourVideoUploadError('This listing is live or under review. Video changes on it go through HAMLET review.');
      }),
    });
    await expect(uploadTourVideo({ propertyId: PROPERTY, file: file(), deps })).rejects.toThrow(/live or under review/);
    expect(deps.sendFile).not.toHaveBeenCalled();
    expect(deps.confirm).not.toHaveBeenCalled();
  });

  it('does not confirm when the upload itself fails, and says to try again', async () => {
    const deps = makeDeps({ sendFile: vi.fn(async () => { throw new Error('network'); }) });
    const error = await uploadTourVideo({ propertyId: PROPERTY, file: file(), deps }).catch(e => e);
    expect(error).toBeInstanceOf(TourVideoUploadError);
    expect(error.retryable).toBe(true);
    expect(error.message).toMatch(/Check your connection/);
    expect(deps.confirm).not.toHaveBeenCalled();
  });

  it('reports a refused confirm (for example a file over the real limits)', async () => {
    const deps = makeDeps({
      confirm: vi.fn(async () => {
        throw new TourVideoUploadError('That video is too large. Keep it under 100 MB.');
      }),
    });
    await expect(uploadTourVideo({ propertyId: PROPERTY, file: file(), deps })).rejects.toThrow(/too large/);
  });

  it('refuses a confirm that does not return a HAMLET-hosted video', async () => {
    const deps = makeDeps({ confirm: vi.fn(async () => ({ provider: 'youtube', id: 'dQw4w9WgXcQ' }) as never) });
    await expect(uploadTourVideo({ propertyId: PROPERTY, file: file(), deps })).rejects.toThrow(/could not be added/);
  });
});

describe('createUploadFunctionAdapters', () => {
  const okTicket = {
    ok: true,
    publicId: PUBLIC_ID,
    upload: { url: TICKET.url, fields: { api_key: 'k', timestamp: 1712, signature: 's' } },
    limits: { maxBytes: 50 * MB, maxSeconds: 45, allowedFormats: ['mp4'] },
  };

  it('turns the sign response into a ticket, with fields as strings', async () => {
    const invoke = vi.fn(async () => ({ data: okTicket, error: null }));
    const ticket = await createUploadFunctionAdapters({ functions: { invoke } }).requestTicket(PROPERTY);
    expect(invoke).toHaveBeenCalledWith('tour-video-upload', { body: { action: 'sign', propertyId: PROPERTY } });
    expect(ticket.fields.timestamp).toBe('1712');
    expect(ticket.limits).toEqual({ maxBytes: 50 * MB, maxSeconds: 45, allowedFormats: ['mp4'] });
  });

  it('falls back to default limits when the response has none', async () => {
    const invoke = vi.fn(async () => ({ data: { ...okTicket, limits: undefined }, error: null }));
    const ticket = await createUploadFunctionAdapters({ functions: { invoke } }).requestTicket(PROPERTY);
    expect(ticket.limits).toEqual(DEFAULT_TOUR_VIDEO_LIMITS);
  });

  it.each([
    'https://evil.example/v1_1/x/video/upload',
    'http://api.cloudinary.com/v1_1/hamlet-media/video/upload',
    'https://api.cloudinary.com.evil.example/v1_1/hamlet-media/video/upload',
    'https://api.cloudinary.com/v1_1/hamlet-media/image/upload',
  ])('never uploads to %s', async url => {
    const invoke = vi.fn(async () => ({ data: { ...okTicket, upload: { ...okTicket.upload, url } }, error: null }));
    await expect(createUploadFunctionAdapters({ functions: { invoke } }).requestTicket(PROPERTY)).rejects.toThrow(/could not start/);
  });

  it("shows the Edge Function's own message when it answers with an error status", async () => {
    const context = new Response(JSON.stringify({ ok: false, error: 'Video uploads are not available yet.' }), { status: 503 });
    const invoke = vi.fn(async () => ({ data: null, error: { context } }));
    await expect(createUploadFunctionAdapters({ functions: { invoke } }).requestTicket(PROPERTY)).rejects.toThrow(
      'Video uploads are not available yet.',
    );
  });

  it('falls back to a generic message when the error has no readable body', async () => {
    const invoke = vi.fn(async () => ({ data: null, error: new Error('boom') }));
    await expect(createUploadFunctionAdapters({ functions: { invoke } }).requestTicket(PROPERTY)).rejects.toThrow(/could not reach HAMLET/);
  });

  it('confirm returns a validated hosted video and rejects anything else', async () => {
    const good = vi.fn(async () => ({ data: { ok: true, video: VIDEO }, error: null }));
    await expect(createUploadFunctionAdapters({ functions: { invoke: good } }).confirm(PROPERTY, PUBLIC_ID)).resolves.toEqual(VIDEO);
    expect(good).toHaveBeenCalledWith('tour-video-upload', { body: { action: 'confirm', propertyId: PROPERTY, publicId: PUBLIC_ID } });
    const bad = vi.fn(async () => ({ data: { ok: true, video: { provider: 'cloudinary', id: '../../x' } }, error: null }));
    await expect(createUploadFunctionAdapters({ functions: { invoke: bad } }).confirm(PROPERTY, PUBLIC_ID)).rejects.toThrow(/could not be added/);
  });
});

describe('sendFileToCloudinary', () => {
  class FakeXhr {
    static last: FakeXhr;
    status = 200;
    responseText = '{}';
    upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
    onload?: () => void;
    onerror?: () => void;
    onabort?: () => void;
    method = '';
    url = '';
    body: FormData | null = null;
    aborted = false;
    constructor() { FakeXhr.last = this; }
    open(method: string, url: string) { this.method = method; this.url = url; }
    send(body: FormData) { this.body = body; }
    abort() { this.aborted = true; this.onabort?.(); }
  }

  afterEach(() => vi.unstubAllGlobals());

  it('posts every ticket field, then the file last, and reports progress', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const progress: number[] = [];
    const promise = sendFileToCloudinary(TICKET, file(), n => progress.push(n));
    const xhr = FakeXhr.last;
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 25, total: 100 });
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 0, total: 0 });
    xhr.onload?.();
    await promise;
    expect(xhr.method).toBe('POST');
    expect(xhr.url).toBe(TICKET.url);
    expect([...xhr.body!.keys()]).toEqual([...Object.keys(TICKET.fields), 'file']);
    expect(progress).toEqual([0.25]);
  });

  it("shows Cloudinary's message for a refusal below 500, and marks 500s as retryable", async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const refused = sendFileToCloudinary(TICKET, file(), () => {});
    FakeXhr.last.status = 400;
    FakeXhr.last.responseText = JSON.stringify({ error: { message: 'File size too large. Got 120000000. Maximum is 104857600.' } });
    FakeXhr.last.onload?.();
    await expect(refused).rejects.toThrow(/File size too large/);

    const broken = sendFileToCloudinary(TICKET, file(), () => {});
    FakeXhr.last.status = 503;
    FakeXhr.last.responseText = 'upstream';
    FakeXhr.last.onload?.();
    const error = await broken.catch(e => e);
    expect(error.retryable).toBe(true);
  });

  it('fails on a network error and stops on abort', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const offline = sendFileToCloudinary(TICKET, file(), () => {});
    FakeXhr.last.onerror?.();
    await expect(offline).rejects.toThrow(/Check your connection/);

    const controller = new AbortController();
    const cancelled = sendFileToCloudinary(TICKET, file(), () => {}, controller.signal);
    controller.abort();
    await expect(cancelled).rejects.toThrow(/cancelled/);
    expect(FakeXhr.last.aborted).toBe(true);
  });
});

describe('videoUploadAvailability', () => {
  const on = { videoUploadsEnabled: true, maxVideosPerListing: 1 };
  const base = { policy: on, hostingConfigured: true, mode: 'edit' as const, propertyId: 'p1', status: 'draft' };

  it('is on for a saved, still-editable listing', () => {
    for (const status of ['draft', 'submitted', 'needs_correction']) {
      expect(videoUploadAvailability({ ...base, status })).toEqual({ featureOn: true, canUpload: true });
    }
  });

  it('is off by default: the shipped media policy keeps video uploads disabled', async () => {
    const { DEFAULT_PROPERTY_MEDIA_POLICY } = await import('./pricing');
    expect(videoUploadAvailability({ ...base, policy: DEFAULT_PROPERTY_MEDIA_POLICY })).toEqual({
      featureOn: false,
      canUpload: false,
    });
  });

  it.each([
    ['the switch is off', { policy: { videoUploadsEnabled: false, maxVideosPerListing: 1 } }],
    ['no video is allowed per listing', { policy: { videoUploadsEnabled: true, maxVideosPerListing: 0 } }],
    ['hosting is not configured', { hostingConfigured: false }],
  ])('shows nothing when %s', (_label, change) => {
    expect(videoUploadAvailability({ ...base, ...change })).toEqual({ featureOn: false, canUpload: false });
  });

  it.each([
    ['a new listing has no id yet', { mode: 'create' as const, propertyId: undefined, status: undefined }],
    ['edit mode without an id', { propertyId: undefined }],
    ['the listing is live', { status: 'approved' }],
    ['the listing is under review', { status: 'pending_review' }],
    ['the listing is paused', { status: 'paused' }],
    ['the status is unknown', { status: undefined }],
  ])('keeps the feature on but offers no upload when %s', (_label, change) => {
    expect(videoUploadAvailability({ ...base, ...change })).toEqual({ featureOn: true, canUpload: false });
  });
});
