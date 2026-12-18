'use client';

import './share-studio.css';

import { Check, Copy, Download, MessageCircle } from 'lucide-react';
import { Button, Card, Chip, ChipRow, Field, SelectInput } from '@/components/ui';
import { LiveFlyerPreview } from '@/components/share/LiveFlyerPreview';
import type { MarketingCardLayoutInput } from '@/lib/share-card-layout';
import { formatNaira } from '@/lib/pricing';
import {
  getMarketingFormatSpec,
  MARKETING_CARD_FORMATS,
  MARKETING_CARD_THEMES,
  type MarketingCardFormat,
  type MarketingCardTheme,
  type MarketingCardType,
  type PartnerDealTerms,
  type PartnerIdentityDisplay,
} from '@/lib/share-engine';

export interface ShareStudioStay {
  id: string;
  title: string;
  area: string | null;
  guest_nightly_ngn: number;
  image_urls: string[] | null;
  deal_terms: PartnerDealTerms | null;
}

const THEME_SWATCH: Record<MarketingCardTheme, string> = {
  midnight: '#0e1f3b',
  ivory: '#F6F1E7',
  lagoon: '#1F2B24',
};

const AUDIENCES: Array<{ id: MarketingCardType; title: string; summary: string }> = [
  { id: 'guest', title: 'For guests', summary: 'Stay photo, guest price and a tracked booking QR. Never shows earnings.' },
  { id: 'partner', title: 'For other partners', summary: 'Adds your authorised earning opportunity and your name.' },
];

/**
 * The flyer studio: the flyer first, redrawn instantly as options change, with the three things a
 * partner does with it (send on WhatsApp, download, copy the link) always in reach.
 */
export function ShareStudio({
  stays,
  selected,
  onSelectStay,
  cardType,
  onCardType,
  format,
  onFormat,
  theme,
  onTheme,
  imageIndex,
  onImageIndex,
  showAmenities,
  onShowAmenities,
  showCapacity,
  onShowCapacity,
  includeQr,
  onIncludeQr,
  identity,
  onIdentity,
  names,
  layout,
  photoUrl,
  qrTargetUrl,
  busy,
  message,
  copied,
  onSend,
  onDownload,
  onCopy,
  onLinkOnly,
}: {
  stays: ShareStudioStay[];
  selected: ShareStudioStay;
  onSelectStay: (id: string) => void;
  cardType: MarketingCardType;
  onCardType: (next: MarketingCardType) => void;
  format: MarketingCardFormat;
  onFormat: (next: MarketingCardFormat) => void;
  theme: MarketingCardTheme;
  onTheme: (next: MarketingCardTheme) => void;
  imageIndex: number;
  onImageIndex: (next: number) => void;
  showAmenities: boolean;
  onShowAmenities: (next: boolean) => void;
  showCapacity: boolean;
  onShowCapacity: (next: boolean) => void;
  includeQr: boolean;
  onIncludeQr: (next: boolean) => void;
  identity: PartnerIdentityDisplay;
  onIdentity: (next: PartnerIdentityDisplay) => void;
  names: { company: string; fullName: string };
  layout: MarketingCardLayoutInput;
  photoUrl: string | null;
  qrTargetUrl: string | null;
  busy: 'send' | 'download' | null;
  message: string;
  copied: boolean;
  onSend: () => void;
  onDownload: () => void;
  onCopy: () => void;
  onLinkOnly: () => void;
}) {
  const spec = getMarketingFormatSpec(format);
  const isProviderListing = selected.id.startsWith('rayprop:');
  const photos = (selected.image_urls ?? []).slice(0, 8);
  const earning =
    selected.deal_terms?.authorised && (selected.deal_terms.estimated_per_night_ngn ?? 0) > 0
      ? selected.deal_terms.estimated_per_night_ngn ?? 0
      : 0;

  return (
    <div className="ss">
      <div className="ss-stage">
        <div className="ss-canvas">
          <LiveFlyerPreview layout={layout} photoUrl={photoUrl} qrTargetUrl={qrTargetUrl} maxHeight={560} />
        </div>
        <p className="ss-note">
          Live preview. The file you send or download is {spec.width} × {spec.height}.
        </p>
        <button type="button" className="ss-link-only" onClick={onLinkOnly}>
          Open WhatsApp with just the link
        </button>
        <div className="ss-message" aria-live="polite">
          {message ? (
            <p role="alert" className="hm-notice hm-notice-bad">
              {message}
            </p>
          ) : null}
        </div>
        <div className="ss-actions">
          <Button className="ss-primary" onClick={onSend} disabled={busy !== null}>
            <MessageCircle size={16} aria-hidden="true" />
            {busy === 'send' ? 'Getting your flyer ready…' : 'Send flyer on WhatsApp'}
          </Button>
          <Button variant="ghost" onClick={onDownload} disabled={busy !== null} aria-label="Download PNG">
            <Download size={16} aria-hidden="true" />
            <span className="ss-btn-label">{busy === 'download' ? 'Preparing…' : 'Download PNG'}</span>
          </Button>
          <Button variant="ghost" onClick={onCopy} aria-label={copied ? 'Link copied' : 'Copy link'}>
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            <span className="ss-btn-label">{copied ? 'Link copied' : 'Copy link'}</span>
          </Button>
        </div>
      </div>

      <div className="ss-controls">
        <Card className="ss-group">
          <p className="ss-group-title">1. Which stay</p>
          <Field label="Approved stays you can share">
            <SelectInput value={selected.id} onChange={event => onSelectStay(event.target.value)}>
              {stays.map(stay => (
                <option key={stay.id} value={stay.id}>
                  {stay.title} · {stay.area || 'Lagos'} · {formatNaira(stay.guest_nightly_ngn)}/night
                </option>
              ))}
            </SelectInput>
          </Field>
        </Card>

        <Card className="ss-group">
          <p className="ss-group-title">2. Who is it for</p>
          <div className="ss-options" role="group" aria-label="Flyer audience">
            {AUDIENCES.filter(item => !isProviderListing || item.id === 'guest').map(item => (
              <button key={item.id} type="button" className="ss-option" aria-pressed={cardType === item.id} onClick={() => onCardType(item.id)}>
                <b>{item.title}</b>
                <small>{item.summary}</small>
              </button>
            ))}
          </div>
          {cardType === 'partner' ? (
            <p className="ss-hint">
              {earning > 0
                ? `Shows your authorised earning of about ${formatNaira(earning)} per night (${selected.deal_terms?.basis_label || 'completed stays'}).`
                : 'No earning rate is active on this stay, so the flyer leaves earnings out.'}
            </p>
          ) : null}
        </Card>

        <Card className="ss-group">
          <p className="ss-group-title">3. Shape and look</p>
          <div className="ss-options" role="group" aria-label="Flyer shape">
            {MARKETING_CARD_FORMATS.map(item => (
              <button key={item.id} type="button" className="ss-option" aria-pressed={format === item.id} onClick={() => onFormat(item.id)}>
                <b>{item.label}</b>
                <small>{item.purpose}</small>
              </button>
            ))}
          </div>
          <div className="ss-options" role="group" aria-label="Flyer style">
            {MARKETING_CARD_THEMES.map(item => (
              <button key={item.id} type="button" className="ss-option" aria-pressed={theme === item.id} onClick={() => onTheme(item.id)}>
                <span className="ss-swatch" style={{ background: THEME_SWATCH[item.id] }} aria-hidden="true" />
                <b>{item.label}</b>
              </button>
            ))}
          </div>
          {photos.length > 1 ? (
            <div>
              <p className="ss-hint" style={{ marginBottom: 8 }}>Featured photo</p>
              <div className="ss-photos" role="group" aria-label="Featured photo">
                {photos.map((url, index) => (
                  <button key={`${url}-${index}`} type="button" className="ss-photo" aria-pressed={imageIndex === index} aria-label={`Photo ${index + 1}`} onClick={() => onImageIndex(index)}>
                    <img src={url} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </Card>

        <Card className="ss-group">
          <p className="ss-group-title">4. Details on the flyer</p>
          <ChipRow label="Flyer details">
            <Chip pressed={showAmenities} onClick={() => onShowAmenities(!showAmenities)}>Amenities</Chip>
            <Chip pressed={showCapacity} onClick={() => onShowCapacity(!showCapacity)}>Guests and bedrooms</Chip>
            {!isProviderListing ? <Chip pressed={includeQr} onClick={() => onIncludeQr(!includeQr)}>Booking QR code</Chip> : null}
          </ChipRow>
          {isProviderListing ? <p className="ss-hint">RayProp supply listing. Guest flyer only; HAMLET booking QR and partner commission are not available for this source.</p> : null}
          <Field label="Your name on the flyer (shown as “by …”)" hint="Guests see who shared the stay with them.">
            <SelectInput value={identity} onChange={event => onIdentity(event.target.value as PartnerIdentityDisplay)}>
              <option value="company">{names.company ? `My business: ${names.company}` : 'My business name (add one in Profile)'}</option>
              <option value="name">{names.fullName ? `My name: ${names.fullName}` : 'My name'}</option>
              {cardType === 'partner' ? <option value="network">HAMLET Partner Network (anonymous)</option> : null}
              <option value="none">Don&apos;t show a name</option>
            </SelectInput>
          </Field>
        </Card>
      </div>
    </div>
  );
}
