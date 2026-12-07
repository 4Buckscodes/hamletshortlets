import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { revealProps } from './Reveal';
import { cx } from './cx';

export interface StayCardProps {
  href: string;
  /** Empty string shows the photo placeholder. */
  imageSrc: string;
  imageAlt: string;
  onImageError?: () => void;
  tag?: string;
  title: string;
  meta?: ReactNode;
  /** Guest price, already including HAMLET's fee. */
  price?: ReactNode;
  priceSuffix?: string;
  revealIndex?: number;
  className?: string;
  priority?: boolean;
}

/** Shared image-led property card used by HAMLET and provider inventory results. */
export function StayCard({ href, imageSrc, imageAlt, onImageError, tag, title, meta, price, priceSuffix = '/ night · fees included', revealIndex, className, priority = false }: StayCardProps) {
  const reveal = revealIndex === undefined ? null : revealProps(revealIndex, 'photo');
  return (
    <Link
      href={href}
      className={cx('pin-property-card pin-property-card-link', reveal?.className, className)}
      {...(reveal ? { 'data-hamlet-reveal': '', style: reveal.style } : {})}
    >
      <div className="pin-property-media">
        {imageSrc ? (
          <img className="pin-property-cover" src={imageSrc} alt={imageAlt} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" onError={onImageError} />
        ) : (
          <span className="pin-property-empty">Property photos coming soon</span>
        )}
        <span className="pin-property-shade" aria-hidden="true" />
        <div className="pin-property-overlay">
          <h3>{title}</h3>
          {tag ? <p className="pin-property-location">{tag}</p> : null}
          {meta ? <div className="pin-property-facts"><span>{meta}</span></div> : null}
          <div className="pin-property-footer">
            <div className="pin-property-price">
              {price ? <>{price} <span>{priceSuffix}</span></> : 'Price on request'}
            </div>
            <span className="pin-property-reserve">Reserve Now <ArrowRight size={16} aria-hidden="true" /></span>
          </div>
        </div>
      </div>
    </Link>
  );
}

export function StayGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('hm-stay-grid', className)}>{children}</div>;
}
