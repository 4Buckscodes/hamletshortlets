import { createClient } from '@supabase/supabase-js';
import {
  DEFAULT_MAX_VIDEO_BYTES,
  DEFAULT_MAX_VIDEO_SECONDS,
  EDITABLE_PROPERTY_STATUSES,
  handleTourVideoUpload,
  type HostedAssetDetails,
} from './handler.ts';

interface DenoRuntime {
  env: { get(name: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
}

const denoRuntime = (globalThis as unknown as { Deno?: DenoRuntime }).Deno;

const CORS_HEADERS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
};

function positiveInt(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.trunc(value) : fallback;
}

if (denoRuntime) {
  denoRuntime.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const supabaseUrl = denoRuntime.env.get('SUPABASE_URL');
    const serviceRoleKey = denoRuntime.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Supabase service credentials are not configured.' }),
        {
          status: 503,
          headers: { ...CORS_HEADERS, 'content-type': 'application/json; charset=utf-8' },
        },
      );
    }

    const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const cloudName = denoRuntime.env.get('CLOUDINARY_CLOUD_NAME')?.trim();
    const apiKey = denoRuntime.env.get('CLOUDINARY_API_KEY')?.trim();
    const apiSecret = denoRuntime.env.get('CLOUDINARY_API_SECRET')?.trim();
    const adminBase = `https://api.cloudinary.com/v1_1/${cloudName}`;
    const basicAuth = `Basic ${btoa(`${apiKey}:${apiSecret}`)}`;

    return handleTourVideoUpload(req, {
      uploadsEnabled: denoRuntime.env.get('TOUR_VIDEO_UPLOADS_ENABLED') === 'true',
      cloudName,
      apiKey,
      apiSecret,
      maxBytes: positiveInt(denoRuntime.env.get('TOUR_VIDEO_MAX_BYTES'), DEFAULT_MAX_VIDEO_BYTES),
      maxSeconds: positiveInt(denoRuntime.env.get('TOUR_VIDEO_MAX_SECONDS'), DEFAULT_MAX_VIDEO_SECONDS),

      getAuthenticatedUser: async (bearerToken: string) => {
        const { data, error } = await serviceClient.auth.getUser(bearerToken);
        if (error || !data.user) return null;
        return { id: data.user.id };
      },

      loadUploadContext: async (userId: string, propertyId: string) => {
        const [profile, membership, access, property] = await Promise.all([
          serviceClient.from('profiles').select('role,account_status').eq('id', userId).maybeSingle(),
          serviceClient
            .from('partner_network_memberships')
            .select('status')
            .eq('user_id', userId)
            .maybeSingle(),
          serviceClient
            .from('property_access')
            .select('property_id')
            .eq('property_id', propertyId)
            .eq('user_id', userId)
            .eq('status', 'active')
            .limit(1)
            .maybeSingle(),
          serviceClient.from('properties').select('status').eq('id', propertyId).maybeSingle(),
        ]);
        const failed = profile.error ?? membership.error ?? access.error ?? property.error;
        if (failed) return { data: null, error: { message: failed.message } };

        const isAdmin = profile.data?.role === 'admin';
        return {
          data: {
            property_status: (property.data?.status as string | undefined) ?? null,
            has_access: Boolean(access.data),
            is_admin: isAdmin,
            partner_active: isAdmin || membership.data?.status === 'active',
            account_status: (profile.data?.account_status as string | null | undefined) ?? null,
          },
          error: null,
        };
      },

      fetchAsset: async (publicId: string) => {
        try {
          const response = await fetch(`${adminBase}/resources/video/upload/${publicId}`, {
            headers: { authorization: basicAuth },
            signal: AbortSignal.timeout(12_000),
          });
          if (response.status === 404) return { data: null, error: null };
          if (!response.ok) return { data: null, error: { message: `Cloudinary ${response.status}` } };
          const payload = (await response.json()) as {
            public_id?: string;
            bytes?: number;
            duration?: number;
            format?: string;
            context?: { custom?: Record<string, unknown> };
          };
          const custom = payload.context?.custom;
          const details: HostedAssetDetails = {
            public_id: String(payload.public_id ?? ''),
            bytes: Number(payload.bytes ?? 0),
            duration: Number(payload.duration ?? 0),
            format: String(payload.format ?? ''),
            context: custom
              ? Object.fromEntries(Object.entries(custom).map(([key, value]) => [key, String(value)]))
              : null,
          };
          return { data: details, error: null };
        } catch (err) {
          return { data: null, error: { message: err instanceof Error ? err.message : 'fetch failed' } };
        }
      },

      deleteAsset: async (publicId: string) => {
        try {
          const response = await fetch(
            `${adminBase}/resources/video/upload?${new URLSearchParams({ 'public_ids[]': publicId })}`,
            { method: 'DELETE', headers: { authorization: basicAuth }, signal: AbortSignal.timeout(12_000) },
          );
          return response.ok ? { error: null } : { error: { message: `Cloudinary ${response.status}` } };
        } catch (err) {
          return { error: { message: err instanceof Error ? err.message : 'delete failed' } };
        }
      },

      attachVideo: async (propertyId: string, publicId: string) => {
        // The status filter repeats the handler's check so a listing that went live in between
        // is left alone. Zero rows updated counts as failure.
        const { data, error } = await serviceClient
          .from('properties')
          .update({
            tour_video_provider: 'cloudinary',
            tour_video_id: publicId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', propertyId)
          .in('status', [...EDITABLE_PROPERTY_STATUSES])
          .select('id');
        if (error) return { error: { message: error.message } };
        if (!data || data.length === 0) return { error: { message: 'Listing is no longer editable.' } };
        return { error: null };
      },
    });
  });
}
