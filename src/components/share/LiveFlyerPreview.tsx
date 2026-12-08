'use client';

import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/playfair-display/latin-500.css';
import '@fontsource/playfair-display/latin-700.css';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  buildMarketingCardElement,
  type MarketingCardLayoutInput,
} from '@/lib/share-card-layout';
import { getMarketingFormatSpec } from '@/lib/share-engine';

const FALLBACK_PHOTO = '/images/prop/living-1.jpg';

/**
 * The flyer, drawn in the browser from the same layout the server turns into the downloadable PNG.
 * Changing a theme, format or option updates it instantly; the server only renders the PNG when the
 * partner downloads or shares it.
 */
export function LiveFlyerPreview({
  layout,
  photoUrl,
  qrTargetUrl,
  maxHeight = 520,
}: {
  layout: MarketingCardLayoutInput;
  photoUrl: string | null;
  /** When null the flyer has no QR code. */
  qrTargetUrl: string | null;
  maxHeight?: number;
}) {
  const spec = getMarketingFormatSpec(layout.format);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [qr, setQr] = useState<{ target: string; url: string } | null>(null);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    const update = () => setAvailableWidth(node.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!qrTargetUrl) return;
    let cancelled = false;
    QRCode.toDataURL(qrTargetUrl, {
      width: 320,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: { dark: '#172119', light: '#FFFFFF' },
    })
      .then(url => {
        if (!cancelled) setQr({ target: qrTargetUrl, url });
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [qrTargetUrl]);

  const qrDataUrl = qrTargetUrl && qr?.target === qrTargetUrl ? qr.url : null;

  // Fit the flyer to the column, never taller than maxHeight.
  const scale = Math.min(
    availableWidth > 0 ? availableWidth / spec.width : 1,
    maxHeight / spec.height,
    1,
  );
  const displayWidth = Math.round(spec.width * scale);
  const displayHeight = Math.round(spec.height * scale);

  return (
    <div ref={wrapRef} className="flex w-full justify-center">
      <div
        role="img"
        aria-label={`${layout.stay.title} flyer preview`}
        style={{
          width: displayWidth,
          height: displayHeight,
          overflow: 'hidden',
          borderRadius: 12,
          boxShadow: '0 8px 30px rgba(14,31,59,0.18)',
          visibility: availableWidth > 0 ? 'visible' : 'hidden',
        }}
      >
        <div
          style={{
            width: spec.width,
            height: spec.height,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          {buildMarketingCardElement(layout, photoUrl || FALLBACK_PHOTO, qrDataUrl)}
        </div>
      </div>
    </div>
  );
}
