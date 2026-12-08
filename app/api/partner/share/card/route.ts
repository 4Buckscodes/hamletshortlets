import { NextResponse } from 'next/server';
import { createServerUserSupabase } from '@/lib/next-supabase';
import {
  buildPartnerPropertyTrackingUrl,
  type MarketingCardFormat,
  type MarketingCardTheme,
  type MarketingCardType,
  type PartnerDealTerms,
  resolvePartnerDisplayName,
  type PartnerIdentityDisplay,
} from '@/lib/share-engine';
import { renderMarketingCardBuffer, type PropertyOgInput } from '@/lib/share-artwork';

export const runtime = 'nodejs';

// Recently rendered flyers, so downloading or sharing the same flyer twice (or after the preview
// was already built elsewhere) does not render it again. Small and per-process on purpose.
const RENDER_CACHE_MAX = 12;
const RENDER_CACHE_TTL_MS = 5 * 60 * 1000;
const renderCache = new Map<string, { png: Buffer; at: number }>();

function readRenderCache(key: string): Buffer | null {
  const hit = renderCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > RENDER_CACHE_TTL_MS) {
    renderCache.delete(key);
    return null;
  }
  return hit.png;
}

function writeRenderCache(key: string, png: Buffer): void {
  renderCache.set(key, { png, at: Date.now() });
  while (renderCache.size > RENDER_CACHE_MAX) {
    const oldest = renderCache.keys().next().value;
    if (oldest === undefined) break;
    renderCache.delete(oldest);
  }
}

function parseFormat(raw?: string | null): MarketingCardFormat {
  if (raw === 'portrait' || raw === 'story') return raw;
  return 'social';
}

function parseTheme(raw?: string | null): MarketingCardTheme {
  if (raw === 'ivory' || raw === 'lagoon') return raw;
  return 'midnight';
}

function parseCardType(raw?: string | null): MarketingCardType {
  return raw === 'partner' ? 'partner' : 'guest';
}

function parseIdentity(raw?: string | null): PartnerIdentityDisplay {
  if (raw === 'name' || raw === 'company' || raw === 'network' || raw === 'none') return raw;
  return 'company';
}

export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get('authorization') || '';
    const bearerToken = authHeader.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!bearerToken) {
      return NextResponse.json(
        { error: 'Sign in as an approved HAMLET partner to generate marketing cards.' },
        { status: 401 },
      );
    }

    const db = createServerUserSupabase(bearerToken);
    if (!db) {
      return NextResponse.json(
        { error: 'Partner marketing studio is not configured on this deployment.' },
        { status: 503 },
      );
    }

    const { data: authData, error: authErr } = await db.auth.getUser(bearerToken);
    if (authErr || !authData.user) {
      return NextResponse.json({ error: 'Session expired. Sign in again.' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const propertyId = searchParams.get('propertyId')?.trim() || '';
    if (!propertyId) {
      return NextResponse.json({ error: 'propertyId is required.' }, { status: 400 });
    }

    const cardType = parseCardType(searchParams.get('cardType'));
    const format = parseFormat(searchParams.get('format'));
    const theme = parseTheme(searchParams.get('theme'));
    const identityMode = parseIdentity(searchParams.get('identity'));
    const imageIndex = Math.max(0, Number(searchParams.get('imageIndex') || 0) || 0);
    const showAmenities = searchParams.get('showAmenities') !== '0';
    const showCapacity = searchParams.get('showCapacity') !== '0';
    const includeQr = searchParams.get('includeQr') !== '0';
    const download = searchParams.get('download') === '1';
    // warm=1: build the flyer ahead of time so the next download is quick; nothing is sent back or recorded.
    const warm = searchParams.get('warm') === '1' && !download;

    const [profileRes, membershipRes, stayRes, linkRes] = await Promise.all([
      db
        .from('profiles')
        .select('role,account_status,full_name,company')
        .eq('id', authData.user.id)
        .maybeSingle(),
      db
        .from('partner_network_memberships')
        .select('status')
        .eq('user_id', authData.user.id)
        .maybeSingle(),
      db
        .from('public_properties')
        .select(
          'id,title,area,property_type,bedrooms,bathrooms,capacity,guest_nightly_ngn,amenities,image_urls,status,verification',
        )
        .eq('id', propertyId)
        .eq('status', 'approved')
        .maybeSingle(),
      db.rpc(download ? 'record_partner_share_action' : 'get_or_create_partner_share_link', {
        target_property_id: propertyId,
        ...(download
          ? {
              action_type: 'card_generated',
              event_metadata: { cardType, format, theme },
              client_idempotency_key: null,
            }
          : {}),
      }),
    ]);

    if (
      !profileRes.data ||
      (profileRes.data.role !== 'partner' &&
        profileRes.data.role !== 'admin' &&
        membershipRes.data?.status !== 'active') ||
      (profileRes.data.account_status && profileRes.data.account_status !== 'active')
    ) {
      return NextResponse.json(
        { error: 'An active HAMLET partner-network membership is required.' },
        { status: 403 },
      );
    }

    if (!stayRes.data) {
      return NextResponse.json(
        { error: 'This stay is unavailable or not currently approved.' },
        { status: 404 },
      );
    }

    if (linkRes.error || !linkRes.data) {
      return NextResponse.json(
        {
          error:
            linkRes.error?.message ||
            'You are not authorised to market this property.',
        },
        { status: 403 },
      );
    }

    const linkPayload = linkRes.data as {
      share_token: string;
      deal_terms: PartnerDealTerms;
    };

    const targetUrl = buildPartnerPropertyTrackingUrl(propertyId, linkPayload.share_token);

    // The sharer's business or display name appears on guest flyers too ("by Amaka Homes"):
    // it gives the guest a person to trust and the partner credit for the share.
    const partnerDisplayName = resolvePartnerDisplayName({
      cardType,
      identity: identityMode,
      company: profileRes.data.company,
      fullName: profileRes.data.full_name,
    });

    const cacheKey = JSON.stringify([
      authData.user.id,
      propertyId,
      stayRes.data,
      linkPayload.share_token,
      cardType,
      format,
      theme,
      imageIndex,
      showAmenities,
      showCapacity,
      includeQr,
      partnerDisplayName,
      cardType === 'partner' ? linkPayload.deal_terms : null,
    ]);
    const png =
      readRenderCache(cacheKey) ??
      (await renderMarketingCardBuffer({
        stay: stayRes.data as PropertyOgInput & { amenities?: string[] | null },
        cardType,
        format,
        theme,
        targetUrl,
        imageIndex,
        showAmenities,
        showCapacity,
        includeQr,
        partnerDisplayName,
        dealTerms: cardType === 'partner' ? linkPayload.deal_terms : null,
      }));
    writeRenderCache(cacheKey, png);
    if (warm) return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'private, no-store' } });

    const slug = propertyId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'stay';
    const filename = `hamlet-${cardType}-${format}-${theme}-${slug}.png`;

    return new NextResponse(new Uint8Array(png), {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'private, no-store',
        ...(download
          ? { 'Content-Disposition': `attachment; filename="${filename}"` }
          : {}),
      },
    });
  } catch (err) {
    console.error('[api/partner/share/card] Failed to render marketing card:', err);
    return NextResponse.json(
      { error: 'Could not render branded property card. Please retry in a moment.' },
      { status: 500 },
    );
  }
}
