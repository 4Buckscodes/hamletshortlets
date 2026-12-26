import { NextResponse } from 'next/server';
import { toAreaLevelProviderListing, toAreaLevelStay } from '@/lib/publicLocation';
import { guestFacingNightlyNgn } from '@/lib/pricing';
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
import { renderMarketingCard, type RenderedMarketingCard, type PropertyOgInput } from '@/lib/share-artwork';

export const runtime = 'nodejs';

// Recently rendered flyers, so downloading or sharing the same flyer twice (or after the preview
// was already built elsewhere) does not render it again. Small and per-process on purpose.
const RENDER_CACHE_MAX = 12;
const RENDER_CACHE_TTL_MS = 5 * 60 * 1000;
const renderCache = new Map<string, { card: RenderedMarketingCard; at: number }>();
// A download that arrives while the warm-up is still drawing the same flyer waits for that drawing
// instead of starting a second one.
const renderInFlight = new Map<string, Promise<RenderedMarketingCard>>();

function readRenderCache(key: string): RenderedMarketingCard | null {
  const hit = renderCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > RENDER_CACHE_TTL_MS) {
    renderCache.delete(key);
    return null;
  }
  return hit.card;
}

function writeRenderCache(key: string, card: RenderedMarketingCard): void {
  renderCache.set(key, { card, at: Date.now() });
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
    const isRayProp = searchParams.get('source') === 'rayprop';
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
    if (isRayProp && cardType !== 'guest') {
      return NextResponse.json({ error: 'Provider listings can only be shared in guest-facing format.' }, { status: 400 });
    }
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
      isRayProp
        ? Promise.resolve({ data: null, error: null })
        : db
            .from('public_properties')
            .select('id,title,area,property_type,bedrooms,bathrooms,capacity,guest_nightly_ngn,amenities,image_urls,status,verification')
            .eq('id', propertyId)
            .eq('status', 'approved')
            .maybeSingle(),
      isRayProp
        ? Promise.resolve({ data: null, error: null })
        : db.rpc(download ? 'record_partner_share_action' : 'get_or_create_partner_share_link', {
            target_property_id: propertyId,
            ...(download ? { action_type: 'card_generated', event_metadata: { cardType, format, theme }, client_idempotency_key: null } : {}),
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

    let stayData: PropertyOgInput & { amenities?: string[] | null } | null = stayRes.data
      ? toAreaLevelStay(stayRes.data as PropertyOgInput & { amenities?: string[] | null })
      : null;
    if (isRayProp) {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!supabaseUrl || !publishableKey) {
        return NextResponse.json({ error: 'The provider catalogue is unavailable.' }, { status: 503 });
      }
      const providerResponse = await fetch(`${supabaseUrl.replace(/\/$/, '')}/functions/v1/rayprop-public-listings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: publishableKey, Authorization: `Bearer ${publishableKey}` },
        body: JSON.stringify({ listing_id: propertyId, page: 1, limit: 1 }),
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
      });
      const providerPayload = await providerResponse.json().catch(() => null);
      // The catalogue call can return more than the requested listing, so pick it by id.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const providerRows: Array<Record<string, any>> = Array.isArray(providerPayload?.data) ? providerPayload.data : [];
      const matchedListing =
        providerRows.find(item => item.id === propertyId || item.unique_listing_id === propertyId) ??
        (providerRows.length === 1 ? providerRows[0] : null);
      const providerListing = matchedListing ? toAreaLevelProviderListing(matchedListing) : null;
      if (!providerResponse.ok || !providerPayload?.ok || !providerListing) {
        return NextResponse.json({ error: 'This provider stay is unavailable in the current catalogue.' }, { status: 404 });
      }
      const imageUrls = Array.isArray(providerListing.listing_images)
        ? providerListing.listing_images.flatMap((photo: { image_url?: unknown }) => typeof photo?.image_url === 'string' && photo.image_url.startsWith('https://') ? [photo.image_url] : [])
        : [];
      const providerPrice = Number(providerListing.price_per_night);
      stayData = {
        id: propertyId,
        title: String(providerListing.title || 'Shortlet apartment'),
        area: [...new Set([providerListing.neighborhood, providerListing.city].filter(Boolean).map(String))].join(', '),
        property_type: String(providerListing.property_category || 'Shortlet'),
        bedrooms: Number.isFinite(Number(providerListing.bedrooms)) ? Number(providerListing.bedrooms) : null,
        bathrooms: Number.isFinite(Number(providerListing.bathrooms)) ? Number(providerListing.bathrooms) : null,
        capacity: Number.isFinite(Number(providerListing.max_guests)) ? Number(providerListing.max_guests) : null,
        guest_nightly_ngn: Number.isFinite(providerPrice) && providerPrice > 0 ? guestFacingNightlyNgn(Math.round(providerPrice / 100)) : null,
        amenities: Array.isArray(providerListing.amenities) ? providerListing.amenities.filter((item: unknown): item is string => typeof item === 'string') : [],
        image_urls: imageUrls,
        status: 'provider',
        verification: null,
        listingSource: 'rayprop',
      };
    }
    if (!stayData) {
      return NextResponse.json({ error: 'This stay is unavailable or not currently approved.' }, { status: 404 });
    }

    if (!isRayProp && (linkRes.error || !linkRes.data)) {
      return NextResponse.json(
        {
          error:
            linkRes.error?.message ||
            'You are not authorised to market this property.',
        },
        { status: 403 },
      );
    }

    const linkPayload = !isRayProp ? linkRes.data as { share_token: string; deal_terms: PartnerDealTerms } : null;
    const targetUrl = linkPayload
      ? buildPartnerPropertyTrackingUrl(propertyId, linkPayload.share_token)
      : new URL(`/stays/${encodeURIComponent(propertyId)}`, request.url).toString();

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
      stayData,
      linkPayload?.share_token ?? null,
      cardType,
      format,
      theme,
      imageIndex,
      showAmenities,
      showCapacity,
      includeQr,
      partnerDisplayName,
      cardType === 'partner' ? linkPayload?.deal_terms ?? null : null,
    ]);
    let card = readRenderCache(cacheKey);
    if (!card) {
      let pending = renderInFlight.get(cacheKey);
      if (!pending) {
        pending = renderMarketingCard(
          {
            stay: stayData,
            cardType,
            format,
            theme,
            targetUrl,
            imageIndex,
            showAmenities,
            showCapacity,
            includeQr,
            partnerDisplayName,
            dealTerms: !isRayProp && cardType === 'partner' ? linkPayload?.deal_terms ?? null : null,
          },
          'jpeg',
        ).finally(() => renderInFlight.delete(cacheKey));
        renderInFlight.set(cacheKey, pending);
      }
      card = await pending;
      writeRenderCache(cacheKey, card);
    }
    if (warm) {
      return new NextResponse(null, {
        status: 204,
        headers: { 'Cache-Control': 'private, no-store', 'X-Flyer-Renderer': card.renderer },
      });
    }

    const slug = propertyId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'stay';
    const extension = card.mime === 'image/jpeg' ? 'jpg' : 'png';
    const filename = `hamlet-${cardType}-${format}-${theme}-${slug}.${extension}`;

    return new NextResponse(new Uint8Array(card.buffer), {
      status: 200,
      headers: {
        'Content-Type': card.mime,
        // Shows in the browser's network tab: "native" is the fast painter, "next-og" the slower fallback.
        'X-Flyer-Renderer': card.renderer,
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
