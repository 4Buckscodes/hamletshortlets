// HAMLET-hosted tour video uploads: signs the upload, then verifies and attaches it.
//
// Two actions on one POST endpoint, both for a signed-in partner who manages the listing:
//
//   sign     Returns a short-lived signed upload ticket. The browser sends the video straight to
//            Cloudinary, so it never passes through HAMLET servers. The ticket fixes the folder
//            (hamlet/tours/<random token>), the file types and "do not overwrite", and stamps the
//            asset with the property and user it was issued for.
//
//   confirm  After the browser finishes uploading, asks Cloudinary what actually arrived (never
//            trusting numbers from the browser), checks it was issued for this user and property
//            and is inside the size and length limits, then attaches it to the listing. A file over
//            the limits is deleted. Only this function (service role) can attach a hosted video:
//            set_partner_property_video refuses it for partners.
//
// Off by default. It does nothing until TOUR_VIDEO_UPLOADS_ENABLED=true and the Cloudinary secrets
// are set as Edge Function secrets, never in Vercel and never in a NEXT_PUBLIC_ variable.

export const HOSTED_VIDEO_FOLDER = 'hamlet/tours/';
export const HOSTED_VIDEO_ID_PATTERN = /^hamlet\/tours\/[A-Za-z0-9_-]{8,40}$/;
export const ALLOWED_VIDEO_FORMATS = ['mp4', 'mov', 'm4v', 'webm'] as const;
export const DEFAULT_MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const DEFAULT_MAX_VIDEO_SECONDS = 60;
/** Listings in these states are still being prepared; live listings change through admin review. */
export const EDITABLE_PROPERTY_STATUSES = ['draft', 'submitted', 'needs_correction'] as const;
/** Cloudinary rejects a signed upload older than an hour; we allow less. */
const TICKET_TTL_SECONDS = 15 * 60;

const PROPERTY_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const USER_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

export interface UploadUser {
  id: string;
}

export interface PropertyUploadContext {
  /** Null when the property does not exist. */
  property_status: string | null;
  /** Active property_access row for this user on this property. */
  has_access: boolean;
  is_admin: boolean;
  /** Admin, or an active partner-network member (same rule as submitting a listing). */
  partner_active: boolean;
  /** profiles.account_status of the user. */
  account_status: string | null;
}

export interface HostedAssetDetails {
  public_id: string;
  bytes: number;
  /** Seconds. */
  duration: number;
  format: string;
  /** Custom context Cloudinary stored on the asset (what the sign step stamped on it). */
  context: Record<string, string> | null;
}

export interface TourVideoUploadDeps {
  uploadsEnabled: boolean;
  cloudName: string | undefined;
  apiKey: string | undefined;
  apiSecret: string | undefined;
  maxBytes?: number;
  maxSeconds?: number;
  now?: () => Date;
  /** 16 random bytes as base64url. Replaced in tests. */
  randomToken?: () => string;
  getAuthenticatedUser: (bearerToken: string) => Promise<UploadUser | null>;
  loadUploadContext: (
    userId: string,
    propertyId: string,
  ) => Promise<{ data: PropertyUploadContext | null; error: { message: string } | null }>;
  /** data null with no error means Cloudinary has no such file. */
  fetchAsset: (
    publicId: string,
  ) => Promise<{ data: HostedAssetDetails | null; error: { message: string } | null }>;
  deleteAsset: (publicId: string) => Promise<{ error: { message: string } | null }>;
  attachVideo: (propertyId: string, publicId: string) => Promise<{ error: { message: string } | null }>;
}

const CORS_HEADERS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function fail(error: string, status: number): Response {
  return jsonResponse({ ok: false, error }, status);
}

/**
 * Cloudinary upload signature: SHA-1 of the signed parameters sorted by name and joined as
 * name=value&name=value, with the API secret appended. file, cloud_name, resource_type and
 * api_key are never part of it.
 */
export async function cloudinarySignature(
  params: Record<string, string>,
  apiSecret: string,
): Promise<string> {
  const toSign = Object.keys(params)
    .filter(key => params[key] !== '')
    .sort()
    .map(key => `${key}=${params[key]}`)
    .join('&');
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(toSign + apiSecret));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function randomUploadToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Why this user may not upload a video to this property, or null when they may. */
function denial(context: PropertyUploadContext | null): Response | null {
  // Same answer for "no such listing" and "not yours", so listing ids cannot be probed.
  if (!context || context.property_status === null) return fail('Property not found.', 404);
  if (!context.is_admin) {
    if (context.account_status !== 'active') {
      return fail('Your partner account is currently suspended. Contact HAMLET operations.', 403);
    }
    if (!context.has_access || !context.partner_active) return fail('Property not found.', 404);
  }
  if (!(EDITABLE_PROPERTY_STATUSES as readonly string[]).includes(context.property_status)) {
    return fail(
      'This listing is live or under review. Video changes on it go through HAMLET review.',
      409,
    );
  }
  return null;
}

function megabytes(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

export async function handleTourVideoUpload(
  req: Request,
  deps: TourVideoUploadDeps,
): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'POST') return fail('Method not allowed.', 405);

  const cloudName = deps.cloudName?.trim();
  const apiKey = deps.apiKey?.trim();
  const apiSecret = deps.apiSecret?.trim();
  if (!deps.uploadsEnabled || !cloudName || !apiKey || !apiSecret) {
    return fail('Video uploads are not available yet.', 503);
  }

  const token = (req.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return fail('Sign in with an approved partner account.', 401);
  const user = await deps.getAuthenticatedUser(token);
  if (!user || !USER_ID_PATTERN.test(user.id)) return fail('Your session expired. Sign in again.', 401);

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('shape');
    body = parsed as Record<string, unknown>;
  } catch {
    return fail('Invalid request.', 400);
  }

  const propertyId = typeof body.propertyId === 'string' ? body.propertyId.trim() : '';
  if (!PROPERTY_ID_PATTERN.test(propertyId)) return fail('Invalid property.', 400);

  const maxBytes = deps.maxBytes ?? DEFAULT_MAX_VIDEO_BYTES;
  const maxSeconds = deps.maxSeconds ?? DEFAULT_MAX_VIDEO_SECONDS;

  const loaded = await deps.loadUploadContext(user.id, propertyId);
  if (loaded.error) return fail('We could not check your access. Please try again.', 500);
  const blocked = denial(loaded.data);
  if (blocked) return blocked;

  if (body.action === 'sign') {
    const now = deps.now ? deps.now() : new Date();
    const timestamp = Math.floor(now.getTime() / 1000);
    const publicId = `${HOSTED_VIDEO_FOLDER}${(deps.randomToken ?? randomUploadToken)()}`;
    if (!HOSTED_VIDEO_ID_PATTERN.test(publicId)) return fail('Could not prepare the upload.', 500);

    const fields: Record<string, string> = {
      allowed_formats: ALLOWED_VIDEO_FORMATS.join(','),
      context: `hamlet_property=${propertyId}|hamlet_user=${user.id}`,
      overwrite: 'false',
      public_id: publicId,
      timestamp: String(timestamp),
    };
    const signature = await cloudinarySignature(fields, apiSecret);

    return jsonResponse({
      ok: true,
      publicId,
      upload: {
        url: `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`,
        // Append every field to the form data, then the file last.
        fields: { ...fields, api_key: apiKey, signature },
      },
      limits: {
        maxBytes,
        maxSeconds,
        allowedFormats: [...ALLOWED_VIDEO_FORMATS],
      },
      expiresAt: new Date((timestamp + TICKET_TTL_SECONDS) * 1000).toISOString(),
    });
  }

  if (body.action === 'confirm') {
    const publicId = typeof body.publicId === 'string' ? body.publicId.trim() : '';
    if (!HOSTED_VIDEO_ID_PATTERN.test(publicId)) return fail('Invalid upload.', 400);

    const asset = await deps.fetchAsset(publicId);
    if (asset.error) return fail('We could not check the upload. Please try again.', 502);
    if (!asset.data) return fail('We could not find that upload. Try uploading the video again.', 404);

    const details = asset.data;
    // The asset must carry the stamp from the sign step for this exact user and property.
    if (
      details.public_id !== publicId ||
      details.context?.hamlet_property !== propertyId ||
      details.context?.hamlet_user !== user.id
    ) {
      return fail('That upload does not belong to this listing.', 403);
    }

    const format = String(details.format || '').toLowerCase();
    let tooBig: string | null = null;
    if (!(ALLOWED_VIDEO_FORMATS as readonly string[]).includes(format)) {
      tooBig = 'That file type is not supported. Upload an MP4, MOV or WebM video.';
    } else if (!(details.bytes > 0) || details.bytes > maxBytes) {
      tooBig = `That video is too large. Keep it under ${megabytes(maxBytes)}.`;
    } else if (!(details.duration > 0) || details.duration > maxSeconds + 1) {
      tooBig = `That video is too long. Keep it under ${maxSeconds} seconds.`;
    }
    if (tooBig) {
      // Do not keep files we will never show. A failed delete is cleaned up by the orphan sweep.
      await deps.deleteAsset(publicId);
      return fail(tooBig, 422);
    }

    const attached = await deps.attachVideo(propertyId, publicId);
    if (attached.error) {
      return fail('The video uploaded but could not be added to the listing. Please try again.', 500);
    }
    return jsonResponse({ ok: true, video: { provider: 'cloudinary', id: publicId } });
  }

  return fail('Unknown action.', 400);
}
