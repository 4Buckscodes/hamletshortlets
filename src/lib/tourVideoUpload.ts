// Browser side of HAMLET-hosted tour video uploads (see supabase/functions/tour-video-upload).
//
// uploadTourVideo() runs the whole flow with its collaborators passed in, so it can be tested
// without a browser or a network:
//   1. check the file on the device (type, size, and length when the browser can read it)
//   2. ask the Edge Function for a signed upload ticket
//   3. send the file straight to Cloudinary, reporting progress
//   4. ask the Edge Function to verify and attach it
// The Edge Function repeats every check; the checks here only save a partner from uploading a
// file that is certain to be refused.

import { toTourVideo, type TourVideo } from '@/lib/tourVideo';

export interface TourVideoLimits {
  maxBytes: number;
  maxSeconds: number;
  allowedFormats: string[];
}

/** Mirrors the Edge Function defaults. The ticket it returns is what actually applies. */
export const DEFAULT_TOUR_VIDEO_LIMITS: TourVideoLimits = {
  maxBytes: 100 * 1024 * 1024,
  maxSeconds: 60,
  allowedFormats: ['mp4', 'mov', 'm4v', 'webm'],
};

/** Value for <input type="file" accept>. Extensions are included because phones often send no type. */
export const TOUR_VIDEO_ACCEPT = 'video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm';

/** Listing states in which a partner may still change the video (the server enforces the same list). */
export const VIDEO_EDITABLE_STATUSES: ReadonlyArray<string> = ['draft', 'submitted', 'needs_correction'];

/**
 * Whether the listing form should offer video upload. Needs the feature on (media policy), hosting
 * configured, a saved listing in edit mode, and a listing that is still being prepared. Live
 * listings change through HAMLET review. This only decides what to show; the server decides what
 * is allowed.
 */
export function videoUploadAvailability(args: {
  policy: { videoUploadsEnabled: boolean; maxVideosPerListing: number };
  hostingConfigured: boolean;
  mode: 'create' | 'edit';
  propertyId?: string;
  status?: string;
}): { featureOn: boolean; canUpload: boolean } {
  const featureOn =
    args.policy.videoUploadsEnabled && args.policy.maxVideosPerListing > 0 && args.hostingConfigured;
  const canUpload =
    featureOn &&
    args.mode === 'edit' &&
    Boolean(args.propertyId) &&
    VIDEO_EDITABLE_STATUSES.includes(args.status ?? '');
  return { featureOn, canUpload };
}

export interface UploadTicket {
  publicId: string;
  url: string;
  fields: Record<string, string>;
  limits: TourVideoLimits;
}

export type UploadStage = 'checking' | 'preparing' | 'uploading' | 'finishing';

export class TourVideoUploadError extends Error {
  readonly retryable: boolean;
  constructor(message: string, retryable = false) {
    super(message);
    this.name = 'TourVideoUploadError';
    this.retryable = retryable;
  }
}

export interface TourVideoUploadDeps {
  /** Asks the Edge Function for a signed ticket. Rejects with the server's own message. */
  requestTicket: (propertyId: string) => Promise<UploadTicket>;
  /** Sends the file to the ticket's URL. Rejects with TourVideoUploadError. */
  sendFile: (
    ticket: UploadTicket,
    file: File,
    onProgress: (fraction: number) => void,
    signal?: AbortSignal,
  ) => Promise<void>;
  /** Asks the Edge Function to verify and attach the upload. */
  confirm: (propertyId: string, publicId: string) => Promise<TourVideo>;
  /** Length in seconds when the browser can read it, otherwise null. */
  readDuration?: (file: File) => Promise<number | null>;
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
}

function megabytes(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

function formatList(limits: TourVideoLimits): string {
  const formats = limits.allowedFormats.map(format => format.toUpperCase());
  return formats.length > 1 ? `${formats.slice(0, -1).join(', ')} or ${formats[formats.length - 1]}` : formats[0] ?? 'video';
}

/** The rules in words, for the hint under the upload button. */
export function describeLimits(limits: TourVideoLimits = DEFAULT_TOUR_VIDEO_LIMITS): string {
  return `${formatList(limits)}, up to ${limits.maxSeconds} seconds and ${megabytes(limits.maxBytes)}.`;
}

/** A partner-friendly reason this file will be refused, or null when it looks fine. */
export function checkVideoFile(
  file: Pick<File, 'name' | 'size' | 'type'>,
  limits: TourVideoLimits = DEFAULT_TOUR_VIDEO_LIMITS,
): string | null {
  const type = (file.type || '').toLowerCase();
  const extensionOk = limits.allowedFormats.includes(extensionOf(file.name));
  if (type.startsWith('image/') || type.startsWith('audio/')) {
    return 'That file is not a video. Choose a video from your phone or computer.';
  }
  if (!extensionOk || (type && !type.startsWith('video/') && type !== 'application/octet-stream')) {
    return `That file type is not supported. Upload a ${formatList(limits)} video.`;
  }
  if (!(file.size > 0)) return 'That video file is empty. Choose another one.';
  if (file.size > limits.maxBytes) {
    return `That video is ${megabytes(file.size)}. Keep it under ${megabytes(limits.maxBytes)}: film in 720p or a shorter clip.`;
  }
  return null;
}

function checkDuration(seconds: number | null, limits: TourVideoLimits): string | null {
  // One second of slack, the same as the server, for rounding in the file's own metadata.
  if (seconds !== null && seconds > limits.maxSeconds + 1) {
    return `That video is ${Math.round(seconds)} seconds long. Keep it under ${limits.maxSeconds} seconds.`;
  }
  return null;
}

export async function uploadTourVideo(args: {
  propertyId: string;
  file: File;
  deps: TourVideoUploadDeps;
  onStage?: (stage: UploadStage) => void;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}): Promise<TourVideo> {
  const { propertyId, file, deps, signal } = args;
  const onStage = args.onStage ?? (() => {});
  const onProgress = args.onProgress ?? (() => {});

  onStage('checking');
  const early = checkVideoFile(file);
  if (early) throw new TourVideoUploadError(early);
  const duration = deps.readDuration ? await deps.readDuration(file) : null;
  const tooLong = checkDuration(duration, DEFAULT_TOUR_VIDEO_LIMITS);
  if (tooLong) throw new TourVideoUploadError(tooLong);

  onStage('preparing');
  let ticket: UploadTicket;
  try {
    ticket = await deps.requestTicket(propertyId);
  } catch (error) {
    throw asUploadError(error, 'We could not start the upload. Please try again.', true);
  }
  // The server's limits win over the defaults above.
  const strict = checkVideoFile(file, ticket.limits) ?? checkDuration(duration, ticket.limits);
  if (strict) throw new TourVideoUploadError(strict);

  onStage('uploading');
  onProgress(0);
  try {
    await deps.sendFile(ticket, file, onProgress, signal);
  } catch (error) {
    throw asUploadError(error, 'The upload was interrupted. Check your connection and try again.', true);
  }
  onProgress(1);

  onStage('finishing');
  try {
    const video = await deps.confirm(propertyId, ticket.publicId);
    if (video.provider !== 'cloudinary' || !toTourVideo(video.provider, video.id)) {
      throw new TourVideoUploadError('The upload could not be added to your listing. Please try again.', true);
    }
    return video;
  } catch (error) {
    throw asUploadError(error, 'The video uploaded but could not be added to your listing. Please try again.', true);
  }
}

/** Only TourVideoUploadError messages are written for partners. Anything else gets the fallback. */
function asUploadError(error: unknown, fallback: string, retryable: boolean): TourVideoUploadError {
  return error instanceof TourVideoUploadError ? error : new TourVideoUploadError(fallback, retryable);
}

// ---------------------------------------------------------------------------------------------
// Browser adapters. Thin on purpose: all decisions are above.
// ---------------------------------------------------------------------------------------------

type FunctionsClient = {
  functions: {
    invoke: (
      name: string,
      options: { body: Record<string, unknown> },
    ) => Promise<{ data: unknown; error: unknown }>;
  };
};

/** The Edge Function's own message when it sent one (its errors are written for partners). */
async function messageFromFunctionError(error: unknown): Promise<string | null> {
  const context = (error as { context?: unknown } | null)?.context;
  if (context && typeof (context as Response).json === 'function') {
    try {
      const body = (await (context as Response).clone().json()) as { error?: unknown };
      if (typeof body.error === 'string' && body.error) return body.error;
    } catch {
      /* fall through */
    }
  }
  return null;
}

async function invokeUploadFunction(
  db: FunctionsClient,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const { data, error } = await db.functions.invoke('tour-video-upload', { body });
  if (error) {
    throw new TourVideoUploadError(
      (await messageFromFunctionError(error)) ?? 'We could not reach HAMLET. Please try again.',
      true,
    );
  }
  const payload = data as Record<string, unknown> | null;
  if (!payload || payload.ok !== true) {
    const message = payload && typeof payload.error === 'string' ? payload.error : null;
    throw new TourVideoUploadError(message ?? 'Something went wrong. Please try again.', true);
  }
  return payload;
}

export function createUploadFunctionAdapters(db: FunctionsClient): Pick<TourVideoUploadDeps, 'requestTicket' | 'confirm'> {
  return {
    requestTicket: async propertyId => {
      const payload = await invokeUploadFunction(db, { action: 'sign', propertyId });
      const upload = payload.upload as { url?: unknown; fields?: unknown } | undefined;
      const limits = payload.limits as Partial<TourVideoLimits> | undefined;
      if (
        typeof payload.publicId !== 'string' ||
        !upload ||
        typeof upload.url !== 'string' ||
        !upload.fields ||
        typeof upload.fields !== 'object'
      ) {
        throw new TourVideoUploadError('We could not start the upload. Please try again.', true);
      }
      // Never post a video anywhere but Cloudinary, whatever the response says.
      if (!/^https:\/\/api\.cloudinary\.com\/v1_1\/[a-z0-9_-]+\/video\/upload$/.test(upload.url)) {
        throw new TourVideoUploadError('We could not start the upload. Please try again.', false);
      }
      return {
        publicId: payload.publicId,
        url: upload.url,
        fields: Object.fromEntries(
          Object.entries(upload.fields as Record<string, unknown>).map(([key, value]) => [key, String(value)]),
        ),
        limits: {
          maxBytes: Number(limits?.maxBytes) > 0 ? Number(limits?.maxBytes) : DEFAULT_TOUR_VIDEO_LIMITS.maxBytes,
          maxSeconds:
            Number(limits?.maxSeconds) > 0 ? Number(limits?.maxSeconds) : DEFAULT_TOUR_VIDEO_LIMITS.maxSeconds,
          allowedFormats:
            Array.isArray(limits?.allowedFormats) && limits.allowedFormats.length > 0
              ? limits.allowedFormats.map(String)
              : DEFAULT_TOUR_VIDEO_LIMITS.allowedFormats,
        },
      };
    },
    confirm: async (propertyId, publicId) => {
      const payload = await invokeUploadFunction(db, { action: 'confirm', propertyId, publicId });
      const video = payload.video as { provider?: unknown; id?: unknown } | undefined;
      const parsed = toTourVideo(video?.provider, video?.id);
      if (!parsed) throw new TourVideoUploadError('The upload could not be added to your listing. Please try again.', true);
      return parsed;
    },
  };
}

/** POSTs the file to Cloudinary with XMLHttpRequest, because fetch cannot report upload progress. */
export function sendFileToCloudinary(
  ticket: UploadTicket,
  file: File,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const form = new FormData();
    for (const [key, value] of Object.entries(ticket.fields)) form.append(key, value);
    form.append('file', file); // last, as Cloudinary expects

    const abort = () => request.abort();
    signal?.addEventListener('abort', abort, { once: true });
    const done = () => signal?.removeEventListener('abort', abort);

    request.open('POST', ticket.url);
    request.upload.onprogress = event => {
      if (event.lengthComputable && event.total > 0) onProgress(Math.min(1, event.loaded / event.total));
    };
    request.onload = () => {
      done();
      if (request.status >= 200 && request.status < 300) {
        resolve();
        return;
      }
      let message = 'The upload was refused. Please try again.';
      try {
        const body = JSON.parse(request.responseText) as { error?: { message?: unknown } };
        if (typeof body.error?.message === 'string' && request.status < 500) message = body.error.message;
      } catch {
        /* keep the default */
      }
      reject(new TourVideoUploadError(message, request.status >= 500));
    };
    request.onerror = () => {
      done();
      reject(new TourVideoUploadError('The upload was interrupted. Check your connection and try again.', true));
    };
    request.onabort = () => {
      done();
      reject(new TourVideoUploadError('Upload cancelled.', true));
    };
    request.send(form);
  });
}

/** Reads a video's length from its metadata. Null when the browser cannot decode the file. */
export function readVideoDuration(file: File, timeoutMs = 4000): Promise<number | null> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const probe = document.createElement('video');
    let settled = false;
    const finish = (seconds: number | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      probe.removeAttribute('src');
      probe.load();
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    probe.preload = 'metadata';
    probe.muted = true;
    probe.onloadedmetadata = () => finish(Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : null);
    probe.onerror = () => finish(null);
    probe.src = url;
  });
}
