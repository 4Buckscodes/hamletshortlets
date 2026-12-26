'use client';

import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Check,
  Copy,
  Download,
  MessageCircle,
  Search,
} from 'lucide-react';
import { toAreaLevelProviderListing, toAreaLevelStay } from '@/lib/publicLocation';
import { formatAccommodationLabel, getValidPublicGuestNightlyNgn } from '@/lib/discovery';
import {
  getBrowserSupabase,
  isMissingSchemaObjectError,
} from '@/lib/next-supabase';
import { formatNaira, guestFacingNightlyNgn } from '@/lib/pricing';
import {
  buildPartnerPropertyTrackingUrl,
  buildPropertyCanonicalShareUrl,
  buildWhatsAppClickToChatUrl,
  buildWhatsAppPropertyShareMessage,
  resolvePartnerDisplayName,
  type MarketingCardFormat,
  type MarketingCardTheme,
  type MarketingCardType,
  type PartnerDealTerms,
  type PartnerIdentityDisplay,
  type QrVariant,
} from '@/lib/share-engine';
import { PartnerShareActions } from '@/components/share/PartnerShareActions';
import { ShareStudio } from '@/components/share/ShareStudio';
import { ChannelComposer, type ComposerAction } from '@/components/share/ChannelComposer';
import type { ShareChannel } from '@/lib/channel-copy';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { FIELD_INPUT_CLASS, FormField } from '@/components/forms/ProgressiveFormPrimitives';
import { PartnerNav } from '../partner-nav';

interface ShareablePropertyRow {
  id: string;
  title: string;
  area: string | null;
  property_type: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  capacity: number | null;
  guest_nightly_ngn: number;
  amenities: string[] | null;
  image_urls: string[] | null;
  trust_label: string | null;
  verification?: Record<string, string> | null;
  allow_partner_sharing: boolean;
  share_token: string | null;
  deal_terms: PartnerDealTerms | null;
}

function PartnerMarketingContent() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const searchParams = useSearchParams();

  const [role, setRole] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [stays, setStays] = useState<ShareablePropertyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Catalogue filters
  const [searchQuery, setSearchQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState('all');

  // Studio controls (initialised directly from URL query params when navigated from quick actions)
  const [selectedPropertyId, setSelectedPropertyId] = useState(
    () => searchParams.get('property') || '',
  );
  const [studioTab, setStudioTab] = useState<'card' | 'qr'>(() =>
    searchParams.get('tab') === 'qr' && !searchParams.get('property')?.startsWith('rayprop:')
      ? 'qr'
      : 'card',
  );
  const [cardType, setCardType] = useState<MarketingCardType>('guest');
  const [format, setFormat] = useState<MarketingCardFormat>('portrait');
  const [theme, setTheme] = useState<MarketingCardTheme>('midnight');
  const [identityMode, setIdentityMode] = useState<PartnerIdentityDisplay>('company');
  const [partnerNames, setPartnerNames] = useState<{ fullName: string; company: string }>({ fullName: '', company: '' });
  const [imageIndex, setImageIndex] = useState(0);
  const [showAmenities, setShowAmenities] = useState(true);
  const [showCapacity, setShowCapacity] = useState(true);
  const [includeQr, setIncludeQr] = useState(true);

  // QR generator controls
  const [qrTracked, setQrTracked] = useState(true);
  const [qrVariant, setQrVariant] = useState<QrVariant>('branded');

  // Live preview state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [previewRetryCount, setPreviewRetryCount] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [sending, setSending] = useState(false);
  const [copiedQrLink, setCopiedQrLink] = useState(false);

  useEffect(() => {
    if (!db) return;
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event, nextSession) => {
      if (nextSession?.access_token) {
        setAccessToken(nextSession.access_token);
      }
    });
    return () => subscription.unsubscribe();
  }, [db]);

  const load = useCallback(async () => {
    if (!db) {
      setError('Partner workspace is not configured on this deployment.');
      setLoading(false);
      return;
    }

    const { data: sessionRes } = await db.auth.getSession();
    const session = sessionRes.session;
    if (!session?.user) {
      window.location.assign('/signin?next=/partners/marketing');
      return;
    }

    setAccessToken(session.access_token);

    const [{ data: profile }, { data: membership }] = await Promise.all([
      db.from('profiles').select('role,account_status,full_name,company').eq('id', session.user.id).maybeSingle(),
      db.from('partner_network_memberships').select('status').eq('user_id', session.user.id).maybeSingle(),
    ]);

    setPartnerNames({ fullName: String(profile?.full_name || ''), company: String(profile?.company || '') });
    const profileRole = String(profile?.role || 'guest');
    const userRole = profileRole === 'admin' ? 'admin' :
      (profileRole === 'partner' || membership?.status === 'active') && profile?.account_status !== 'suspended' ? 'partner' : 'guest';
    setRole(userRole);
    if (userRole !== 'partner' && userRole !== 'admin') {
      setLoading(false);
      return;
    }

    const rpcRes = await db.rpc('list_partner_shareable_properties');
    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      const normalized = (rpcRes.data as ShareablePropertyRow[]).map(item => ({
        ...toAreaLevelStay(item),
        guest_nightly_ngn: Number(item.guest_nightly_ngn || 0),
      }));
      setStays(normalized);
    } else if (isMissingSchemaObjectError(rpcRes.error)) {
      // Schema-tolerant fallback still uses the redacted public surface. Without the
      // partner RPC, do not invent partner deal terms or expose the owner base rate.
      const { data: fallbackRows } = await db
        .from('public_properties')
        .select('id,title,area,property_type,bedrooms,bathrooms,capacity,guest_nightly_ngn,amenities,image_urls,trust_label')
        .eq('status', 'approved')
        .order('updated_at', { ascending: false });

      const normalized: ShareablePropertyRow[] = (fallbackRows || []).map(row => toAreaLevelStay(row)).map(raw => ({
        id: raw.id,
        title: raw.title,
        area: raw.area,
        property_type: raw.property_type,
        bedrooms: raw.bedrooms,
        bathrooms: raw.bathrooms,
        capacity: raw.capacity,
        guest_nightly_ngn: getValidPublicGuestNightlyNgn(raw.guest_nightly_ngn) || 0,
        amenities: raw.amenities,
        image_urls: raw.image_urls,
        trust_label: raw.trust_label,
        allow_partner_sharing: true,
        share_token: null,
        deal_terms: null,
      }));
      setStays(normalized);
    } else if (rpcRes.error) {
      setError(rpcRes.error.message || 'Could not load shareable stays.');
    }

    // Add cached RayProp supply to the guest-facing flyer catalogue. Provider records are
    // deliberately namespaced and never receive HAMLET partner share tokens or deal terms.
    try {
      const selectedProviderId = selectedPropertyId.startsWith('rayprop:') ? selectedPropertyId.slice('rayprop:'.length) : '';
      const { data: providerRes, error: providerError } = await db.functions.invoke('rayprop-public-listings', {
        body: selectedProviderId
          ? { listing_id: selectedProviderId, limit: 1, page: 1 }
          : { state: 'Lagos', limit: 100, page: 1 },
      });
      if (providerError) throw providerError;
      if (providerRes?.ok && Array.isArray(providerRes.data)) {
        const providerRows: ShareablePropertyRow[] = providerRes.data.flatMap((raw: Record<string, unknown>) => {
          const item = toAreaLevelProviderListing(raw);
          const rawId = String(item.id || item.unique_listing_id || '').trim();
          if (!rawId) return [];
          const images = Array.isArray(item.listing_images)
            ? item.listing_images.flatMap((photo: unknown) => {
                if (!photo || typeof photo !== 'object') return [];
                const url = (photo as { image_url?: unknown }).image_url;
                return typeof url === 'string' && /^https:\/\//i.test(url) ? [url] : [];
              })
            : [];
          const price = Number(item.price_per_night);
          return [{
            id: `rayprop:${rawId}`,
            title: String(item.title || 'Shortlet apartment'),
            area: [...new Set([item.neighborhood, item.city].filter(Boolean).map(String))].join(', ') || null,
            property_type: String(item.property_category || 'Shortlet'),
            bedrooms: Number.isFinite(Number(item.bedrooms)) ? Number(item.bedrooms) : null,
            bathrooms: Number.isFinite(Number(item.bathrooms)) ? Number(item.bathrooms) : null,
            capacity: Number.isFinite(Number(item.max_guests)) ? Number(item.max_guests) : null,
            guest_nightly_ngn: Number.isFinite(price) && price > 0 ? guestFacingNightlyNgn(Math.round(price / 100)) : 0,
            amenities: Array.isArray(item.amenities) ? item.amenities.filter((x): x is string => typeof x === 'string') : [],
            image_urls: images,
            trust_label: 'Provider listing',
            verification: null,
            allow_partner_sharing: false,
            share_token: null,
            deal_terms: null,
          }];
        });
        setStays(current => [...current, ...providerRows]);
      }
    } catch (providerError) {
      console.warn('RayProp catalogue unavailable in Share Studio', providerError);
    }

    setLoading(false);
  }, [db, selectedPropertyId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const selectedStay = useMemo(
    () => stays.find(s => s.id === selectedPropertyId) || (selectedPropertyId ? null : stays[0] || null),
    [stays, selectedPropertyId],
  );

  // The anonymous network label only exists for partner briefs; guest flyers fall back to the business name.
  const effectiveIdentity: PartnerIdentityDisplay =
    cardType === 'guest' && identityMode === 'network' ? 'company' : identityMode;

  // Everything the on-screen flyer needs, so it redraws instantly when an option changes.
  const flyerLayout = useMemo(
    () =>
      selectedStay
        ? {
            stay: {
              id: selectedStay.id,
              title: selectedStay.title,
              area: selectedStay.area,
              property_type: selectedStay.property_type,
              bedrooms: selectedStay.bedrooms,
              bathrooms: selectedStay.bathrooms,
              capacity: selectedStay.capacity,
              guest_nightly_ngn: selectedStay.guest_nightly_ngn,
              amenities: selectedStay.amenities,
              image_urls: selectedStay.image_urls,
              status: selectedStay.id.startsWith('rayprop:') ? 'provider' : 'approved',
              verification: selectedStay.verification ?? null,
              listingSource: selectedStay.id.startsWith('rayprop:') ? 'rayprop' as const : 'hamlet' as const,
            },
            cardType,
            format,
            theme,
            showAmenities,
            showCapacity,
            partnerDisplayName: resolvePartnerDisplayName({
              cardType,
              identity: effectiveIdentity,
              company: partnerNames.company,
              fullName: partnerNames.fullName,
            }),
            dealTerms: cardType === 'partner' ? selectedStay.deal_terms : null,
          }
        : null,
    [selectedStay, cardType, format, theme, showAmenities, showCapacity, effectiveIdentity, partnerNames],
  );
  const flyerPhotoUrl = selectedStay?.image_urls?.[imageIndex] ?? selectedStay?.image_urls?.[0] ?? null;
  const flyerQrTarget =
    selectedStay && includeQr
      ? selectedStay.id.startsWith('rayprop:')
        ? new URL(`/stays/${encodeURIComponent(selectedStay.id.slice('rayprop:'.length))}`, 'https://hamlet.rest').toString()
        : buildPartnerPropertyTrackingUrl(selectedStay.id, selectedStay.share_token || '')
      : null;

  const availableAreas = useMemo(() => {
    const set = new Set<string>();
    for (const s of stays) {
      if (s.area?.trim()) set.add(s.area.trim());
    }
    return Array.from(set).sort();
  }, [stays]);

  const filteredStays = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stays.filter(s => {
      if (areaFilter !== 'all' && (s.area || '') !== areaFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.area || '').toLowerCase().includes(q) ||
        (s.property_type || '').toLowerCase().includes(q)
      );
    });
  }, [stays, areaFilter, searchQuery]);

  // The flyer image endpoint. It does not depend on the studio tab, so the WhatsApp composer can use it too.
  const buildCardEndpoint = useCallback(
    (download: boolean): string | null => {
      if (!selectedStay) return null;
      const isRayProp = selectedStay.id.startsWith('rayprop:');
      const params = new URLSearchParams({
        propertyId: isRayProp ? selectedStay.id.slice('rayprop:'.length) : selectedStay.id,
        ...(isRayProp ? { source: 'rayprop' } : {}),
        cardType: isRayProp ? 'guest' : cardType,
        format,
        theme,
        identity: effectiveIdentity,
        imageIndex: String(imageIndex),
        showAmenities: showAmenities ? '1' : '0',
        showCapacity: showCapacity ? '1' : '0',
        includeQr: includeQr ? '1' : '0',
        ...(download ? { download: '1' } : {}),
      });
      return `/api/partner/share/card?${params.toString()}`;
    },
    [selectedStay, cardType, format, theme, effectiveIdentity, imageIndex, showAmenities, showCapacity, includeQr],
  );

  // Build API URL for live preview / download
  const buildArtworkEndpoint = useCallback(
    (download: boolean): string | null => {
      if (!selectedStay) return null;
      if (studioTab === 'qr') {
        const params = new URLSearchParams({
          propertyId: selectedStay.id,
          variant: qrVariant,
          ...(download ? { download: '1' } : {}),
        });
        return `/api/share/qr?${params.toString()}`;
      }
      return buildCardEndpoint(download);
    },
    [selectedStay, studioTab, qrVariant, buildCardEndpoint],
  );

  // Render live preview whenever studio configuration changes
  useEffect(() => {
    // Flyers preview instantly in the browser; only the QR images still come from the server.
    if (studioTab !== 'qr') return;
    const endpoint = buildArtworkEndpoint(false);
    if (!endpoint || !accessToken) return;

    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      setPreviewLoading(true);
      setPreviewError('');

      try {
        let token = accessToken;
        if (db) {
          const { data: sessionRes } = await db.auth.getSession();
          if (sessionRes.session?.access_token) {
            token = sessionRes.session.access_token;
          }
        }
        if (controller.signal.aborted) return;

        const headers: Record<string, string> = {};
        if (qrTracked) {
          headers.Authorization = `Bearer ${token}`;
        }

        const res = await fetch(endpoint, { headers, signal: controller.signal });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error || 'Could not generate preview.');
        }

        const bytes = await res.arrayBuffer();
        if (controller.signal.aborted) return;

        const blob = new Blob([bytes], { type: 'image/png' });
        const objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(prev => {
          if (prev) URL.revokeObjectURL(prev);
          return objectUrl;
        });
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        setPreviewError(
          err instanceof Error ? err.message : 'Could not load preview.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setPreviewLoading(false);
        }
      }
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [buildArtworkEndpoint, accessToken, db, studioTab, qrTracked, previewRetryCount]);

  /** Fetches the finished image from the server (this also records the share action). `kind` defaults to what the studio tab shows. */
  async function fetchArtworkBlob(kind: 'card' | 'qr' = studioTab === 'qr' ? 'qr' : 'card'): Promise<{ blob: Blob; filename: string }> {
    const endpoint = kind === 'card' ? buildCardEndpoint(true) : buildArtworkEndpoint(true);
    if (!endpoint || !selectedStay) throw new Error('Choose a stay first.');
    let token = accessToken;
    if (db) {
      const { data: sessionRes } = await db.auth.getSession();
      if (sessionRes.session?.access_token) token = sessionRes.session.access_token;
    }
    const headers: Record<string, string> = {};
    if ((kind === 'card' || qrTracked) && token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(endpoint, { headers });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || 'Could not prepare the image.');
    }
    const mime = res.headers.get('content-type')?.split(';')[0].trim() || 'image/png';
    const extension = mime === 'image/jpeg' ? 'jpg' : 'png';
    const blob = new Blob([await res.arrayBuffer()], { type: mime });
    const slug = selectedStay.id.slice(0, 12);
    const filename =
      kind === 'qr'
        ? `hamlet-qr-${qrVariant}-${slug}.${extension}`
        : `hamlet-${cardType}-${format}-${theme}-${slug}.${extension}`;
    return { blob, filename };
  }

  function saveBlobAsFile(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.rel = 'noopener';
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function handleDownloadAsset() {
    setDownloading(true);
    setPreviewError('');
    try {
      const { blob, filename } = await fetchArtworkBlob();
      saveBlobAsFile(blob, filename);
    } catch (caught) {
      setPreviewError(caught instanceof Error ? caught.message : 'Download failed.');
    } finally {
      setDownloading(false);
    }
  }

  // Keep the finished flyer ready. Once the options stop changing, fetch this flyer in the background
  // (this also warms the server). Send then has the image in hand the moment it is tapped, which
  // matters because phones only open the share sheet while the tap is still "fresh".
  const readyFlyerRef = useRef<{ endpoint: string; blob: Blob } | null>(null);
  useEffect(() => {
    if (!selectedStay || !accessToken) return;
    const endpoint = buildCardEndpoint(false);
    if (!endpoint) return;
    if (readyFlyerRef.current?.endpoint === endpoint) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(endpoint, {
            headers: { Authorization: `Bearer ${accessToken}` },
            signal: controller.signal,
          });
          if (!res.ok) return;
          const mime = res.headers.get('content-type')?.split(';')[0].trim() || 'image/jpeg';
          readyFlyerRef.current = { endpoint, blob: new Blob([await res.arrayBuffer()], { type: mime }) };
        } catch {
          /* the Send button will fetch it itself */
        }
      })();
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [buildCardEndpoint, selectedStay, accessToken]);

  async function handleCopyQrTargetLink() {
    if (!selectedStay || !db) return;
    try {
      const origin =
        typeof window !== 'undefined' ? window.location.origin : 'https://hamlet.rest';
      const isRayProp = selectedStay.id.startsWith('rayprop:');
      let targetUrl = isRayProp
        ? new URL(`/stays/${encodeURIComponent(selectedStay.id.slice('rayprop:'.length))}`, origin).toString()
        : buildPropertyCanonicalShareUrl(selectedStay.id, origin);

      if (qrTracked && !isRayProp) {
        const { data } = await db.rpc('record_partner_share_action', {
          target_property_id: selectedStay.id,
          action_type: 'link_copied',
          event_metadata: { source: 'qr_studio' },
          client_idempotency_key: null,
        });
        const token = (data as { share_token?: string } | null)?.share_token;
        if (token) {
          targetUrl = buildPartnerPropertyTrackingUrl(selectedStay.id, token, origin);
        }
      }

      await navigator.clipboard.writeText(targetUrl);
      setCopiedQrLink(true);
      window.setTimeout(() => setCopiedQrLink(false), 2400);
    } catch (caught) {
      setPreviewError(
        caught instanceof Error ? caught.message : 'Could not copy QR target URL.',
      );
    }
  }

  async function handleStudioWhatsAppShare() {
    if (!selectedStay || !db) return;
    try {
      if (selectedStay.id.startsWith('rayprop:')) {
        const origin = window.location.origin;
        const listingUrl = new URL(`/stays/${encodeURIComponent(selectedStay.id.slice('rayprop:'.length))}`, origin).toString();
        const message = buildWhatsAppPropertyShareMessage({
          title: selectedStay.title,
          area: selectedStay.area,
          propertyType: selectedStay.property_type,
          bedrooms: selectedStay.bedrooms,
          capacity: selectedStay.capacity,
          guestNightlyNgn: selectedStay.guest_nightly_ngn,
          trackingUrl: listingUrl,
        });
        const waUrl = buildWhatsAppClickToChatUrl(message);
        const popup = window.open(waUrl, '_blank', 'noopener,noreferrer');
        if (!popup) window.location.assign(waUrl);
        return;
      }
      await db.rpc('record_partner_share_action', {
        target_property_id: selectedStay.id,
        action_type: 'share_initiated',
        event_metadata: { source: 'marketing_studio' },
        client_idempotency_key: null,
      });
      const { data, error: rpcErr } = await db.rpc('record_partner_share_action', {
        target_property_id: selectedStay.id,
        action_type: 'whatsapp_handoff',
        event_metadata: { source: 'marketing_studio' },
        client_idempotency_key: null,
      });
      if (rpcErr || !data) {
        throw new Error(rpcErr?.message || 'Could not create tracking link.');
      }
      const token = String((data as { share_token?: string }).share_token || '');
      const origin =
        typeof window !== 'undefined' ? window.location.origin : 'https://hamlet.rest';
      const trackingUrl = buildPartnerPropertyTrackingUrl(
        selectedStay.id,
        token,
        origin,
      );
      const msg = buildWhatsAppPropertyShareMessage({
        title: selectedStay.title,
        area: selectedStay.area,
        propertyType: selectedStay.property_type,
        bedrooms: selectedStay.bedrooms,
        capacity: selectedStay.capacity,
        guestNightlyNgn: selectedStay.guest_nightly_ngn,
        trackingUrl,
      });
      const waUrl = buildWhatsAppClickToChatUrl(msg);
      const popup = window.open(waUrl, '_blank', 'noopener,noreferrer');
      if (!popup) window.location.assign(waUrl);
    } catch (caught) {
      setPreviewError(
        caught instanceof Error ? caught.message : 'Could not open WhatsApp.',
      );
    }
  }

  /** The flyer for the current options: the ready copy if it has finished, otherwise fetched now. */
  async function getFlyerForSending(): Promise<{ blob: Blob; filename: string }> {
    const endpoint = buildCardEndpoint(false);
    const ready = readyFlyerRef.current;
    const slug = (selectedStay?.id ?? 'stay').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12);
    if (endpoint && ready && ready.endpoint === endpoint) {
      const extension = ready.blob.type === 'image/jpeg' ? 'jpg' : 'png';
      // The ready copy was fetched without the download flag, so log the flyer here instead.
      if (db && selectedStay && !selectedStay.id.startsWith('rayprop:')) {
        void db
          .rpc('record_partner_share_action', {
            target_property_id: selectedStay.id,
            action_type: 'card_generated',
            event_metadata: { cardType, format, theme },
            client_idempotency_key: null,
          })
          .then(() => undefined, () => undefined);
      }
      return { blob: ready.blob, filename: `hamlet-${cardType}-${format}-${theme}-${slug}.${extension}` };
    }
    return fetchArtworkBlob('card');
  }

  /**
   * Sends the flyer and its caption to WhatsApp as ONE message. Phones open the share sheet with the
   * image and the text together, and WhatsApp uses the text as the caption. A computer's browser
   * cannot attach a picture to WhatsApp for you, so there the flyer is saved and WhatsApp opens with
   * the message ready; you drop the saved flyer into the chat.
   */
  async function sendFlyerWithCaption(
    caption: string,
    flyer: Promise<{ blob: Blob; filename: string }> = getFlyerForSending(),
  ): Promise<'shared' | 'saved'> {
    const { blob, filename } = await flyer;
    const file = new File([blob], filename, { type: blob.type });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: caption });
        return 'shared';
      } catch (caught) {
        // Closing the phone's share sheet is not an error.
        if (caught instanceof DOMException && caught.name === 'AbortError') return 'shared';
        // Any other refusal (for example the tap went stale): fall back to save + message below.
      }
    }
    saveBlobAsFile(blob, filename);
    const popup = window.open(buildWhatsAppClickToChatUrl(caption), '_blank', 'noopener,noreferrer');
    if (!popup) window.location.assign(buildWhatsAppClickToChatUrl(caption));
    return 'saved';
  }

  /** The flyer button: send the flyer itself on WhatsApp, with the standard message as its caption. */
  async function handleSendFlyer() {
    if (!selectedStay || !db) return;
    setSending(true);
    setPreviewError('');
    try {
      // Start building the flyer now; for HAMLET stays it runs while the tracking link is created.
      const flyer = getFlyerForSending();
      flyer.catch(() => undefined);
      let trackingUrl: string;
      if (selectedStay.id.startsWith('rayprop:')) {
        // Provider stays have no HAMLET tracking link: share the plain listing link.
        trackingUrl = new URL(`/stays/${encodeURIComponent(selectedStay.id.slice('rayprop:'.length))}`, window.location.origin).toString();
      } else {
        await db.rpc('record_partner_share_action', {
          target_property_id: selectedStay.id,
          action_type: 'share_initiated',
          event_metadata: { source: 'marketing_studio', withFlyer: true },
          client_idempotency_key: null,
        });
        const { data, error: rpcErr } = await db.rpc('record_partner_share_action', {
          target_property_id: selectedStay.id,
          action_type: 'whatsapp_handoff',
          event_metadata: { source: 'marketing_studio', withFlyer: true },
          client_idempotency_key: null,
        });
        if (rpcErr || !data) throw new Error(rpcErr?.message || 'Could not create tracking link.');
        const token = String((data as { share_token?: string }).share_token || '');
        trackingUrl = buildPartnerPropertyTrackingUrl(selectedStay.id, token, window.location.origin);
      }
      const text = buildWhatsAppPropertyShareMessage({
        title: selectedStay.title,
        area: selectedStay.area,
        propertyType: selectedStay.property_type,
        bedrooms: selectedStay.bedrooms,
        capacity: selectedStay.capacity,
        guestNightlyNgn: selectedStay.guest_nightly_ngn,
        trackingUrl,
      });
      await sendFlyerWithCaption(text, flyer);
    } catch (caught) {
      setPreviewError(caught instanceof Error ? caught.message : 'Could not send the flyer.');
    } finally {
      setSending(false);
    }
  }

  const composerStays = useMemo(
    () =>
      stays.map(s => ({
        id: s.id,
        title: s.title,
        area: s.area,
        property_type: s.property_type,
        bedrooms: s.bedrooms,
        capacity: s.capacity,
        guest_nightly_ngn: s.guest_nightly_ngn,
        image_urls: s.image_urls,
      })),
    [stays],
  );
  const composerUrl = selectedStay
    ? selectedStay.id.startsWith('rayprop:')
      ? new URL(`/stays/${encodeURIComponent(selectedStay.id.slice('rayprop:'.length))}`, 'https://hamlet.rest').toString()
      : buildPartnerPropertyTrackingUrl(selectedStay.id, selectedStay.share_token || '')
    : '';

  /** Logs the share against the stay and returns the tracked link to send. */
  async function recordComposerShare(channel: ShareChannel, action: ComposerAction): Promise<string> {
    if (!selectedStay || !db) throw new Error('Choose a stay first.');
    if (selectedStay.id.startsWith('rayprop:')) return composerUrl;
    const { data, error: rpcErr } = await db.rpc('record_partner_share_action', {
      target_property_id: selectedStay.id,
      action_type: channel === 'whatsapp' && action === 'open' ? 'whatsapp_handoff' : 'link_copied',
      event_metadata: { source: 'studio_composer', channel },
      client_idempotency_key: null,
    });
    const token = String((data as { share_token?: string } | null)?.share_token || '');
    if (rpcErr || !token) throw new Error(rpcErr?.message || 'Could not create your tracking link.');
    return buildPartnerPropertyTrackingUrl(selectedStay.id, token);
  }

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Share &amp; Studio</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl hm-partner-page-title">
              One stay. <em>Everywhere it belongs.</em>
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-ink-600 pd-hero-sub">
              Pick a channel, set the tone, make it yours. Every link carries your tracking, so the shares you send show up in Performance.
            </p>
          </div>
          {(role === 'partner' || role === 'admin') && (
            <PartnerNav current="marketing" />
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800"
          >
            {error}
          </p>
        )}

        {loading ? (
          <p role="status" className="mt-8 text-sm text-ink-600">
            Loading shareable stays & studio…
          </p>
        ) : role !== 'partner' && role !== 'admin' ? (
          <section className="mt-8 max-w-2xl rounded-3xl border border-ink-200 bg-white p-7">
            <h2 className="serif m-0 text-2xl font-medium text-ink-900">
              Partner workspace access
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              Join the HAMLET partner network to access your workspace, tracked WhatsApp links, marketing cards and earnings.
            </p>
            <div className="mt-5">
              <Link href="/partners/apply" className="primary-button">
                Join partner network
              </Link>
            </div>
          </section>
        ) : stays.length === 0 ? (
          <section className="mt-8 rounded-3xl border border-dashed border-ink-300 bg-white p-10 text-center">
            <h2 className="serif m-0 text-2xl font-medium text-ink-900">
              No approved stays open for sharing yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-xs text-ink-600">
              Only approved, live properties authorised for partner sharing appear here. Draft, paused, and under-review stays cannot be shared publicly.
            </p>
          </section>
        ) : (
          <>
            {!selectedStay ? (
              // Never load a different stay in its place: a partner could send the wrong flyer.
              <div role="alert" className="hm-notice hm-notice-warn">
                <p>That stay is not open for partner sharing right now.</p>
                <button type="button" className="hm-link" onClick={() => setSelectedPropertyId('')}>Choose another stay</button>
              </div>
            ) : (
            <ChannelComposer
              stays={composerStays}
              selectedId={selectedStay.id}
              onSelect={setSelectedPropertyId}
              trackedUrl={composerUrl}
              onShare={recordComposerShare}
              onSendWithImage={sendFlyerWithCaption}
              onOpenFlyer={() => document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            />
            )}

            {/* Interactive Marketing Studio & QR Generator */}
            <section
              id="studio"
              aria-label="Marketing Card Studio and QR Code Generator"
              className="mt-8 scroll-mt-24"
            >
              <div
                role="tablist"
                aria-label="Studio mode"
                className="hm-segmented"
                style={{ maxWidth: 380 }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={studioTab === 'card'}
                  onClick={() => setStudioTab('card')}
                >
                  Flyers
                </button>
                {!selectedStay?.id.startsWith('rayprop:') ? (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={studioTab === 'qr'}
                    onClick={() => setStudioTab('qr')}
                  >
                    QR codes
                  </button>
                ) : null}
              </div>

              {studioTab === 'card' ? (
                selectedStay && flyerLayout ? (
                  <ShareStudio
                    selected={selectedStay}
                    cardType={cardType}
                    onCardType={setCardType}
                    format={format}
                    onFormat={setFormat}
                    theme={theme}
                    onTheme={setTheme}
                    imageIndex={imageIndex}
                    onImageIndex={setImageIndex}
                    showAmenities={showAmenities}
                    onShowAmenities={setShowAmenities}
                    showCapacity={showCapacity}
                    onShowCapacity={setShowCapacity}
                    includeQr={includeQr}
                    onIncludeQr={setIncludeQr}
                    identity={effectiveIdentity}
                    onIdentity={setIdentityMode}
                    names={partnerNames}
                    layout={flyerLayout}
                    photoUrl={flyerPhotoUrl}
                    qrTargetUrl={flyerQrTarget}
                    busy={sending ? 'send' : downloading ? 'download' : null}
                    message={previewError}
                    copied={copiedQrLink}
                    onSend={() => void handleSendFlyer()}
                    onDownload={() => void handleDownloadAsset()}
                    onCopy={() => void handleCopyQrTargetLink()}
                    onLinkOnly={() => void handleStudioWhatsAppShare()}
                  />
                ) : null
              ) : (
              <div className="mt-6 grid items-start gap-7 rounded-3xl border border-ink-200 bg-white p-5 shadow-2xs sm:p-7 lg:grid-cols-12">
                {/* Left Controls */}
                <div className="space-y-5 lg:col-span-6">
                  <FormField label="1. Select approved stay">
                    {fieldProps => (
                      <select
                        {...fieldProps}
                        value={selectedStay?.id || ''}
                        onChange={e => {
                          setSelectedPropertyId(e.target.value);
                          setImageIndex(0);
                        }}
                        className={FIELD_INPUT_CLASS}
                      >
                        {stays.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.title} — {s.area || 'Lagos'} (
                            {formatNaira(s.guest_nightly_ngn)}/night)
                          </option>
                        ))}
                      </select>
                    )}
                  </FormField>

                  <>
                      <div>
                        <p className="m-0 mb-2 text-xs font-bold text-ink-900">
                          2. QR target & attribution
                        </p>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => setQrTracked(true)}
                            className={`cursor-pointer rounded-2xl border p-3.5 text-left transition ${
                              qrTracked
                                ? 'border-ink-950 bg-ink-950 text-white'
                                : 'border-ink-200 bg-paper/60 text-ink-900 hover:border-ink-500'
                            }`}
                          >
                            <p className="m-0 text-xs font-extrabold">
                              Partner-tracked QR
                            </p>
                            <p
                              className={`m-0 mt-1 text-[11px] ${
                                qrTracked ? 'text-white/75' : 'text-ink-500'
                              }`}
                            >
                              Encodes your unique HAMLET partner attribution link.
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => setQrTracked(false)}
                            className={`cursor-pointer rounded-2xl border p-3.5 text-left transition ${
                              !qrTracked
                                ? 'border-ink-950 bg-ink-950 text-white'
                                : 'border-ink-200 bg-paper/60 text-ink-900 hover:border-ink-500'
                            }`}
                          >
                            <p className="m-0 text-xs font-extrabold">
                              Canonical property QR
                            </p>
                            <p
                              className={`m-0 mt-1 text-[11px] ${
                                !qrTracked ? 'text-white/75' : 'text-ink-500'
                              }`}
                            >
                              Direct public stay URL without partner tracking.
                            </p>
                          </button>
                        </div>
                      </div>

                      <div>
                        <p className="m-0 mb-2 text-xs font-bold text-ink-900">
                          3. QR export style
                        </p>
                        <div className="grid gap-2.5 sm:grid-cols-3">
                          <button
                            type="button"
                            onClick={() => setQrVariant('branded')}
                            className={`cursor-pointer rounded-2xl border p-3 text-left transition ${
                              qrVariant === 'branded'
                                ? 'border-ink-950 bg-ink-950 text-white'
                                : 'border-ink-200 bg-white text-ink-900 hover:border-ink-500'
                            }`}
                          >
                            <p className="m-0 text-xs font-extrabold">
                              Branded HAMLET QR
                            </p>
                            <p
                              className={`m-0 mt-0.5 text-[11px] ${
                                qrVariant === 'branded'
                                  ? 'text-brass-400'
                                  : 'text-ink-500'
                              }`}
                            >
                              1080 × 1350 print placard
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => setQrVariant('standalone')}
                            className={`cursor-pointer rounded-2xl border p-3 text-left transition ${
                              qrVariant === 'standalone'
                                ? 'border-ink-950 bg-ink-950 text-white'
                                : 'border-ink-200 bg-white text-ink-900 hover:border-ink-500'
                            }`}
                          >
                            <p className="m-0 text-xs font-extrabold">
                              Standalone QR
                            </p>
                            <p
                              className={`m-0 mt-0.5 text-[11px] ${
                                qrVariant === 'standalone'
                                  ? 'text-brass-400'
                                  : 'text-ink-500'
                              }`}
                            >
                              1024 × 1024 crisp matrix
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setIncludeQr(true);
                              setStudioTab('card');
                            }}
                            className="cursor-pointer rounded-2xl border border-ink-200 bg-white p-3 text-left text-ink-900 transition hover:border-ink-500"
                          >
                            <p className="m-0 text-xs font-extrabold">
                              Card + embedded QR
                            </p>
                            <p className="m-0 mt-0.5 text-[11px] text-ink-500">
                              Full photo flyer with QR
                            </p>
                          </button>
                        </div>
                      </div>
                  </>
                </div>

                {/* Right Live Preview & Actions */}
                <div className="rounded-3xl border border-ink-100 bg-paper p-4 sm:p-6 lg:col-span-6">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-ink-600">
                      Live export preview
                    </span>
                    {previewLoading && (
                      <span className="text-xs font-semibold text-brass-700">
                        Rendering…
                      </span>
                    )}
                  </div>

                  <div className="flex min-h-[280px] items-center justify-center overflow-hidden rounded-2xl border border-ink-200/80 bg-ink-950/5 p-3">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt={
                          selectedStay
                            ? `${selectedStay.title} HAMLET marketing preview`
                            : 'HAMLET marketing preview'
                        }
                        className="max-h-[460px] w-auto max-w-full rounded-xl object-contain shadow-md"
                      />
                    ) : previewError ? (
                      <div className="flex flex-col items-center gap-2.5 text-center">
                        <p className="m-0 max-w-xs text-xs font-semibold text-ink-700">
                          Preview unavailable right now.
                        </p>
                        <button
                          type="button"
                          onClick={() => setPreviewRetryCount(c => c + 1)}
                          className="secondary-button min-h-[36px] px-4 text-xs"
                        >
                          Retry preview
                        </button>
                      </div>
                    ) : (
                      <p className="m-0 text-xs text-ink-500">
                        {previewLoading
                          ? 'Generating high-resolution PNG…'
                          : 'Select a stay to preview artwork.'}
                      </p>
                    )}
                  </div>

                  {previewError && (
                    <p
                      role="alert"
                      className="m-0 mt-3 text-xs font-semibold text-red-700"
                    >
                      {previewError}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={downloading || !selectedStay}
                      onClick={() => void handleDownloadAsset()}
                      className="primary-button min-h-[44px] flex-1 text-xs"
                    >
                      <Download className="h-4 w-4 shrink-0" />
                      <span>
                        {downloading
                          ? 'Downloading…'
                          : studioTab === 'qr'
                            ? 'Download QR PNG'
                            : 'Download Flyer PNG'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!selectedStay}
                      onClick={() => void handleStudioWhatsAppShare()}
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full bg-emerald-700 px-4 text-xs font-extrabold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" />
                      <span>Share on WhatsApp</span>
                    </button>

                    <button
                      type="button"
                      disabled={!selectedStay}
                      onClick={() => void handleCopyQrTargetLink()}
                      className="secondary-button min-h-[44px] text-xs"
                    >
                      {copiedQrLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 shrink-0" />
                          <span>Copy link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
              )}
            </section>

            {/* Shareable Approved Properties Directory */}
            <section aria-label="Shareable approved properties" className="mt-10">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <h2 className="serif m-0 text-2xl font-medium text-ink-950 sm:text-3xl">
                    Approved stays ready to share ({filteredStays.length})
                  </h2>
                  <p className="m-0 mt-1 text-xs text-ink-600">
                    Every link carries your opaque HAMLET attribution token across browsing, sign-up, and booking settlement.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Search stays or areas…"
                      aria-label="Search shareable stays"
                      className="min-h-[42px] w-full rounded-full border border-ink-200 bg-white pr-4 pl-9 text-xs font-medium text-ink-900 focus:border-ink-950 focus:outline-none"
                    />
                  </div>

                  <select
                    aria-label="Filter by Lagos neighbourhood"
                    value={areaFilter}
                    onChange={e => setAreaFilter(e.target.value)}
                    className="min-h-[42px] rounded-full border border-ink-200 bg-white px-4 text-xs font-bold text-ink-800 focus:border-ink-950 focus:outline-none"
                  >
                    <option value="all">All Lagos areas</option>
                    {availableAreas.map(area => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {filteredStays.map(stay => (
                  <article
                    key={stay.id}
                    className="flex flex-col justify-between rounded-3xl border border-ink-100 bg-white p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="m-0 text-[11px] font-extrabold text-brass-700">
                            {stay.area || 'Lagos'} ·{' '}
                            {formatAccommodationLabel(
                              stay.property_type,
                              stay.bedrooms,
                            )}
                          </p>
                          <h3 className="serif m-0 mt-1 text-xl font-medium text-ink-950 sm:text-2xl">
                            <Link
                              href={`/stays/${encodeURIComponent(stay.id)}`}
                              className="hover:underline"
                            >
                              {stay.title}
                            </Link>
                          </h3>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="m-0 font-mono text-base font-extrabold text-ink-950">
                            {formatNaira(stay.guest_nightly_ngn)}
                          </p>
                          <p className="m-0 text-[11px] text-ink-500">
                            guest / night
                          </p>
                        </div>
                      </div>

                      {stay.deal_terms?.authorised &&
                        (stay.deal_terms.estimated_per_night_ngn ?? 0) > 0 && (
                          <p className="m-0 mt-2.5 inline-block rounded-full border border-brass-300/70 bg-brass-500/10 px-3 py-1 text-[11px] font-bold text-ink-900">
                            Est. partner opportunity:{' '}
                            <span className="font-mono">
                              {formatNaira(
                                stay.deal_terms.estimated_per_night_ngn ?? 0,
                              )}
                              /night
                            </span>{' '}
                            on completed stays
                          </p>
                        )}
                    </div>

                    <div className="mt-4 border-t border-ink-100 pt-4">
                      <PartnerShareActions
                        stay={{
                          id: stay.id,
                          title: stay.title,
                          area: stay.area,
                          propertyType: stay.property_type,
                          bedrooms: stay.bedrooms,
                          capacity: stay.capacity,
                          guestNightlyNgn: stay.guest_nightly_ngn,
                          initialShareToken: stay.share_token,
                        }}
                      />
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

export default function PartnerMarketingPage() {
  return (
    <Suspense
      fallback={
        <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
          <SiteHeader />
          <main className="hm-main hm-workspace">
            <p className="text-sm text-ink-600">Loading Marketing Studio…</p>
          </main>
          <SiteFooter />
        </div>
      }
    >
      <PartnerMarketingContent />
    </Suspense>
  );
}
