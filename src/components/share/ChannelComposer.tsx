'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, MessageCircle, QrCode, Send } from 'lucide-react';
import { buildWhatsAppClickToChatUrl } from '@/lib/share-engine';
import {
  buildChannelCopy,
  SHARE_TONES,
  X_POST_LIMIT,
  xPostLength,
  type ShareChannel,
  type ShareTone,
} from '@/lib/channel-copy';
import './channel-composer.css';

export interface ComposerStay {
  id: string;
  title: string;
  area: string | null;
  property_type: string | null;
  bedrooms: number | null;
  capacity: number | null;
  guest_nightly_ngn: number;
  image_urls: string[] | null;
}

export type ComposerAction = 'copy' | 'open';

interface Props {
  stays: ComposerStay[];
  selectedId: string;
  onSelect: (id: string) => void;
  /** The listing link, with the partner's tracking token when there is one. */
  trackedUrl: string;
  /** Records the share against the stay. Resolves to the final tracked link. */
  onShare: (channel: ShareChannel, action: ComposerAction) => Promise<string>;
  /** Jumps to the flyer and QR studio below. */
  onOpenFlyer: () => void;
  /**
   * Sends the flyer image with this text as its caption, as one WhatsApp message. Resolves to
   * "shared" when the phone's share sheet took both, or "saved" when the browser could only save
   * the image and open WhatsApp with the text (computers).
   */
  onSendWithImage?: (text: string) => Promise<'shared' | 'saved'>;
}

const CHANNELS: ReadonlyArray<{ id: ShareChannel; label: string; note: string }> = [
  { id: 'whatsapp', label: 'WhatsApp', note: 'Message or status' },
  { id: 'instagram', label: 'Instagram', note: 'Story caption' },
  { id: 'x', label: 'X', note: `Post · ${X_POST_LIMIT} chars` },
];

export function ChannelComposer({ stays, selectedId, onSelect, trackedUrl, onShare, onOpenFlyer, onSendWithImage }: Props) {
  const stay = stays.find(s => s.id === selectedId) ?? stays[0];
  const [channel, setChannel] = useState<ShareChannel>('whatsapp');
  const [tone, setTone] = useState<ShareTone>('warm');
  const [includePrice, setIncludePrice] = useState(true);
  // The writer's draft only wins while the partner has typed something; any change of channel, tone or stay refreshes it.
  const [edit, setEdit] = useState<{ key: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const generated = useMemo(
    () =>
      stay
        ? buildChannelCopy({
            stay: {
              title: stay.title,
              area: stay.area,
              propertyType: stay.property_type,
              bedrooms: stay.bedrooms,
              capacity: stay.capacity,
              guestNightlyNgn: stay.guest_nightly_ngn,
            },
            channel,
            tone,
            url: trackedUrl,
            includePrice,
          })
        : '',
    [stay, channel, tone, includePrice, trackedUrl],
  );
  const key = `${stay?.id}|${channel}|${tone}|${includePrice}|${trackedUrl}`;
  const text = edit && edit.key === key ? edit.text : generated;

  if (!stay) return null;

  const photo = stay.image_urls?.[0];
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const length = channel === 'x' ? xPostLength(text, trackedUrl) : text.length;
  const overLimit = channel === 'x' && length > X_POST_LIMIT;

  async function act(action: ComposerAction, withImage = false) {
    setBusy(true);
    setNote('');
    try {
      const finalUrl = await onShare(channel, action);
      const finalText = finalUrl && finalUrl !== trackedUrl ? text.split(trackedUrl).join(finalUrl) : text;
      if (withImage && channel === 'whatsapp' && onSendWithImage) {
        const outcome = await onSendWithImage(finalText);
        setNote(
          outcome === 'shared'
            ? 'Flyer and message sent together.'
            : 'Flyer saved and WhatsApp opened with your message. Add the saved flyer in the chat (browsers cannot attach it for you).',
        );
      } else if (action === 'copy') {
        await navigator.clipboard.writeText(finalText);
        setNote('Copied. Paste it wherever you share.');
      } else if (channel === 'whatsapp') {
        window.open(buildWhatsAppClickToChatUrl(finalText), '_blank', 'noopener,noreferrer');
      } else if (channel === 'x') {
        window.open(`https://x.com/intent/post?text=${encodeURIComponent(finalText)}`, '_blank', 'noopener,noreferrer');
      }
    } catch (caught) {
      setNote(caught instanceof Error ? caught.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="cc" aria-label="Write and share a message">
      <div className="cc-main">
        {stays.length > 1 && (
          <label className="cc-field">
            <span className="cc-step">Stay</span>
            <select value={stay.id} onChange={event => onSelect(event.target.value)}>
              {stays.map(s => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
        )}

        <p className="cc-step">1 · Choose where it&rsquo;s going</p>
        <div className="cc-channels" role="radiogroup" aria-label="Channel">
          {CHANNELS.map(item => (
            <button key={item.id} type="button" role="radio" aria-checked={channel === item.id} className={channel === item.id ? 'is-on' : undefined} onClick={() => setChannel(item.id)}>
              <b>{item.label}</b>
              <small>{item.note}</small>
            </button>
          ))}
          <button type="button" onClick={onOpenFlyer}>
            <b>
              <QrCode size={14} aria-hidden="true" /> Flyer &amp; QR
            </b>
            <small>Print-ready, below</small>
          </button>
        </div>

        <p className="cc-step">2 · Pick a tone</p>
        <div className="cc-tones" role="radiogroup" aria-label="Tone">
          {SHARE_TONES.map(item => (
            <button key={item.id} type="button" role="radio" aria-checked={tone === item.id} className={tone === item.id ? 'is-on' : undefined} onClick={() => setTone(item.id)}>
              {item.label}
            </button>
          ))}
        </div>

        <p className="cc-step">3 · Make it yours</p>
        <textarea className="cc-text" aria-label="Message" rows={9} value={text} onChange={event => setEdit({ key, text: event.target.value })} />
        <div className="cc-meta">
          <label>
            <input type="checkbox" checked={includePrice} onChange={event => setIncludePrice(event.target.checked)} /> Mention the nightly rate
          </label>
          <span className={overLimit ? 'cc-over' : undefined}>
            {channel === 'x' ? `${length} / ${X_POST_LIMIT} characters` : `${words} words · ${length} characters`}
          </span>
        </div>

        <p className="cc-step">4 · Share your tracked link</p>
        <p className="cc-link" title={trackedUrl}>
          {trackedUrl}
        </p>
        <div className="cc-actions">
          <button type="button" className="cc-primary" disabled={busy || overLimit} onClick={() => void act('copy')}>
            <Copy size={15} aria-hidden="true" /> Copy {channel === 'x' ? 'post' : 'message'}
          </button>
          {channel === 'whatsapp' && onSendWithImage && (
            <button type="button" className="cc-secondary" disabled={busy} onClick={() => void act('open', true)}>
              <MessageCircle size={15} aria-hidden="true" /> Send flyer + message
            </button>
          )}
          {channel === 'whatsapp' && (
            <button type="button" className="cc-secondary" disabled={busy} onClick={() => void act('open')}>
              <MessageCircle size={15} aria-hidden="true" /> {onSendWithImage ? 'Message only' : 'Open WhatsApp'}
            </button>
          )}
          {channel === 'x' && (
            <button type="button" className="cc-secondary" disabled={busy || overLimit} onClick={() => void act('open')}>
              <ExternalLink size={15} aria-hidden="true" /> Open X
            </button>
          )}
          {channel === 'instagram' && (
            <button
              type="button"
              className="cc-secondary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const finalUrl = await onShare('instagram', 'copy');
                  await navigator.clipboard.writeText(finalUrl || trackedUrl);
                  setNote('Link copied. Add it to your story with the link sticker.');
                } catch (caught) {
                  setNote(caught instanceof Error ? caught.message : 'Could not copy the link.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Send size={15} aria-hidden="true" /> Copy link for sticker
            </button>
          )}
        </div>
        <p className="cc-note" role="status" aria-live="polite">
          {note ? (
            <>
              <Check size={14} aria-hidden="true" /> {note}
            </>
          ) : (
            'Every link carries your tracking, so shares show up in Performance.'
          )}
        </p>
      </div>

      <aside className="cc-preview" aria-label="Live preview">
        <p className="cc-preview-tag">
          Live preview · {CHANNELS.find(c => c.id === channel)?.label}
        </p>
        {channel === 'instagram' ? (
          <div className="cc-story" style={photo ? { backgroundImage: `url("${photo}")` } : undefined}>
            <div className="cc-story-text">
              {text.split('\n').map((line, i) => (
                <p key={i}>{line || '\u00A0'}</p>
              ))}
            </div>
          </div>
        ) : channel === 'x' ? (
          <div className="cc-x">
            <p className="cc-x-name">
              <b>Your name</b> <small>@you · now</small>
            </p>
            <p className="cc-x-body">{text}</p>
            {photo && <div className="cc-x-media" style={{ backgroundImage: `url("${photo}")` }} />}
          </div>
        ) : (
          <div className="cc-wa">
            <div className="cc-wa-bubble">
              <p className="cc-wa-body">{text}</p>
              {photo && <div className="cc-wa-media" style={{ backgroundImage: `url("${photo}")` }} />}
              <small>now ✓✓</small>
            </div>
          </div>
        )}
      </aside>
    </section>
  );
}
