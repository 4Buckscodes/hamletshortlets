'use client';

import Link from 'next/link';
import { ArrowRight, Search } from 'lucide-react';
import { FocusedDrawer } from '@/components/forms/ProgressiveFormPrimitives';
import type { RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';
import { LAGOS_AREAS } from '@/lib/areas';
import SearchCard from '@/components/pinui/SearchCard';
import { VoiceSearch } from '@/components/site/VoiceSearch';
import DateRangeField from '@/components/pinui/DateRangeField';
import ClothSelect from '@/components/pinui/ClothSelect';
import { lagosIsoDateOffset } from '@/lib/pricing';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { m } from '@/components/ui/motion';
import { shufflePinningFirst } from '@/lib/shuffle';
import { HomeAreaRail } from '@/components/site/HomeAreaRail';
import { HomeFanMore } from '@/components/site/HomeFanMore';
import { HeroDepth } from '@/components/site/HeroDepth';
import { optimizedImageProps } from '@/lib/optimizedImage';
import { pickFanPhotos } from '@/lib/fanPhotos';
import { getFeaturedLinks } from '@/lib/featuredLinks';

const destinations = [
  { name: 'Island energy', area: 'Lekki, Ikoyi, Victoria Island', image: '/images/prop/penthouse.jpg', href: '/stays?side=island', note: 'Waterfront towers, restaurants and the business district close by.' },
  { name: 'Mainland rhythm', area: 'Yaba, Ikeja, Surulere', image: '/images/prop/duplex.jpg', href: '/stays?area=Lagos+Mainland', note: 'Lively streets, easy access to the airport and the city\'s culture.' },
  { name: 'A little hideaway', area: 'Find your own corner of Lagos', image: '/images/prop/bed-1.jpg', href: '/stays', note: 'Browse everything that is live and pick what suits the trip.' },
];

const promises = [
  { title: 'Clear details before you request', body: 'Review the listing information, amenities and location before sending a request.' },
  { title: 'Prices with fees included', body: 'Our service fee is already in the nightly price. Cleaning and the refundable deposit are shown separately before you request.' },
  { title: 'Nothing to pay until accepted', body: 'Request first. Pay only once the partner says yes.' },
];

const EASE = [0.2, 0.7, 0.2, 1] as const;
const HERO_HEADLINE = 'Find your place to belong.';

/** Smaller cards fit more on the page: up to this many stays show on the homepage, mixing our own with partner stays. */
const HOME_CARDS = 24;
const HOME_PARTNER_CARDS = 12;
/** Phones show this many stays (less to hydrate); wider screens add the rest once the page is interactive, below the fold. */
const HOME_PHONE_CARDS = 12;
const PHONE_MAX_WIDTH_QUERY = '(max-width: 640px)';
/** The first stays of each pool never move, so the top of the page does not change once the page is interactive. */
const HOME_PINNED_CARDS = 4;

/** The stays grid is 2 columns on phones, 3 on tablets and laptops, 4 on wide screens (see pin-property-card.css). */
const GRID_COLUMN_COUNTS = [2, 3, 4] as const;

/** A stay card drawn on the server (see HomeStayCards), with the id the browser needs to shuffle it. */
export type HomeCardSlot = { id: string; node: ReactNode };

/** Hides a stay card whose photo fails to load, instead of showing a blank picture. Cards are server-rendered, so one listener on the grid does what a per-card hook used to. */
function useHideBrokenCards(gridRef: { current: HTMLElement | null }, active: boolean) {
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || !active) return;
    const hide = (img: Element) => {
      const card = img.closest('article');
      if (card instanceof HTMLElement) card.style.display = 'none';
    };
    // Photos that failed before the page became interactive have already fired their error event.
    grid.querySelectorAll<HTMLImageElement>('img.pin-property-cover').forEach(img => {
      if (img.complete && img.naturalWidth === 0) hide(img);
    });
    const onError = (event: Event) => {
      if (event.target instanceof HTMLImageElement && event.target.classList.contains('pin-property-cover')) hide(event.target);
    };
    // Image errors do not bubble, so listen while the event travels down to the image.
    grid.addEventListener('error', onError, true);
    return () => grid.removeEventListener('error', onError, true);
  }, [gridRef, active]);
}

export function V0HomeExperience({ ownCards: ownPool, partnerCards: partnerPool, fanOwn, fanPartner }: {
  ownCards: HomeCardSlot[];
  partnerCards: HomeCardSlot[];
  /** Cover photos of the own stays and the partner listings, used for the fanned photos at the end of the list. */
  fanOwn: { image_urls?: string[] }[];
  fanPartner: RayPropListingSummary[];
}) {
  const today = lagosIsoDateOffset(0);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [area, setArea] = useState('');
  const [guests, setGuests] = useState('2');
  const [searchOpen, setSearchOpen] = useState(false);
  // Partner stays come in a bigger pool. Each visitor sees a different eight, so the same ones are not always first.
  const [ownPicks, setOwnPicks] = useState(() => ownPool.slice(0, HOME_CARDS));
  const [partnerPicks, setPartnerPicks] = useState(() => partnerPool.slice(0, HOME_PARTNER_CARDS));
  const staysRef = useRef<HTMLDivElement>(null);
  // Shuffling needs the browser (random), so it runs after the first paint to keep server and browser output identical.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setPartnerPicks(shufflePinningFirst(partnerPool, Math.random, HOME_PINNED_CARDS).slice(0, HOME_PARTNER_CARDS)); }, [partnerPool]);
  // Server and first client render show the phone count, so hydration matches; larger screens then add the remaining cards.
  const [showAllCards, setShowAllCards] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (!window.matchMedia(PHONE_MAX_WIDTH_QUERY).matches) setShowAllCards(true); }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setOwnPicks(shufflePinningFirst(ownPool, Math.random, HOME_PINNED_CARDS).slice(0, HOME_CARDS)); }, [ownPool]);
  const hasCards = ownPool.length > 0 || partnerPool.length > 0;
  useHideBrokenCards(staysRef, hasCards);
  const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const pillDates = checkIn && checkOut ? `${shortDate(checkIn)} – ${shortDate(checkOut)}` : 'Add dates';
  const searchForm = (variant: 'inline' | 'sheet') => (
    <form action="/stays" method="get" className={`hp-search-form hp-search-form-${variant}`} role="search" aria-label="Search Lagos shortlets">
      <div className="hp-field hp-field-wide"><span>Destination</span><SearchCard theme="light" corner={18} rows={4} value={area} onChange={setArea} suggestions={LAGOS_AREAS} placeholder="Search Lagos areas" /><input type="hidden" name="area" value={area} /></div>
      <div className="hp-search-dates-guests">
        <div className="hp-search-range"><DateRangeField start={checkIn} end={checkOut} minDate={today} onChange={(start,end) => { setCheckIn(start); setCheckOut(end); }} /><input type="hidden" name="checkIn" value={checkIn} /><input type="hidden" name="checkOut" value={checkOut} /></div>
        <div className="hp-field"><span>Guests</span><ClothSelect name="guests" value={guests} onChange={setGuests} options={[1,2,3,4,5,6,7,8,9,10]} /></div>
      </div>
      <Button type="submit" className="hp-search-submit">Find my shortlet<ArrowRight size={16} aria-hidden="true" /></Button>
    </form>
  );
  // A plain text link to a ready-made search sits between the stays, after every row (two cards on phones, three on
  // tablets and laptops, four on wide screens). The server cannot know the screen width, so every variant is rendered
  // and CSS shows the one that fits: the first paint then already matches the final layout and nothing jumps on load.
  const links = getFeaturedLinks();
  // Interleave provider and HAMLET inventory from the first row so guests see the full marketplace immediately.
  // Keep the total card count bounded and gracefully fill with HAMLET stays when provider inventory is smaller.
  // The cards themselves are built on the server (priority goes to the first of each pool, which the shuffle never moves).
  const ownCards = ownPicks.slice(0, HOME_CARDS).map(slot => <Fragment key={slot.id}>{slot.node}</Fragment>);
  const partnerCards = partnerPicks.map(slot => <Fragment key={slot.id}>{slot.node}</Fragment>);
  const cards: ReactNode[] = [];
  const cardLimit = showAllCards ? HOME_CARDS : HOME_PHONE_CARDS;
  for (let index = 0; cards.length < cardLimit && (index < ownCards.length || index < partnerCards.length); index += 1) {
    if (partnerCards[index]) cards.push(partnerCards[index]);
    if (ownCards[index] && cards.length < cardLimit) cards.push(ownCards[index]);
  }
  // Only whole rows of stays show (a count every grid width divides evenly), so the fan below sits on a row of its own.
  const rowsOfCards = cards.length >= 12 ? Math.floor(cards.length / 12) * 12 : cards.length;
  const shownCards = cards.slice(0, rowsOfCards);
  const staysWithLinks: React.ReactNode[] = [];
  shownCards.forEach((card, index) => {
    staysWithLinks.push(card);
    for (const every of GRID_COLUMN_COUNTS) {
      const link = links[(index + 1) / every - 1];
      if ((index + 1) % every === 0 && index + 1 < shownCards.length && link) {
        staysWithLinks.push(<p className={`hp-stays-link hp-link-e${every}`} data-hamlet-reveal key={`link-${every}-${link.label}`}><Link href={link.href}>{link.label} <span aria-hidden="true">→</span></Link></p>);
      }
    }
  });
  // A fanned hand of photos closes the list as one full row and opens all stays.
  const photos = pickFanPhotos({ own: fanOwn, partner: fanPartner, partnerShownKeys: partnerPicks.map(slot => slot.id) });
  if (shownCards.length > 0) {
    staysWithLinks.push(photos.length > 0
      ? <HomeFanMore key="fan-more" photos={photos} />
      : <p className="hp-stays-link" key="more-link"><Link href="/stays">See more shortlets <span aria-hidden="true">→</span></Link></p>);
  }
  return (
    <div className="hp">
      <section className="hp-hero hp-hero-compact" aria-labelledby="home-title">
        <HeroDepth />
        <div className="hp-shell">
          <h1 id="home-title">{HERO_HEADLINE}</h1>
          <p className="hp-sub">Shortlets across Lagos</p>
        </div>
      </section>

      <section className="hp-search" id="find-your-stay" aria-label="Search for a shortlet">
        <div className="hp-shell">
          <div className="hp-search-head">
            <h2 className="hp-h2">Where to?</h2>
            <Link href="/partners/apply" className="hp-list-link">List your shortlet<ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          <div className="vs-row">
          <button type="button" className="hp-pill" onClick={() => setSearchOpen(true)} aria-haspopup="dialog" aria-label="Search Lagos shortlets: choose area, dates and guests">
            <span className="hp-pill-text"><b>{area.trim() || 'Anywhere in Lagos'}</b><span>{pillDates} · {guests} {guests === '1' ? 'guest' : 'guests'}</span></span>
            <span className="hp-pill-icon" aria-hidden="true"><Search size={18} /></span>
          </button>
          <VoiceSearch variant="icon" className="vs-beside" />
          </div>
          {searchForm('inline')}
          <HomeAreaRail />
        </div>
        <FocusedDrawer open={searchOpen} onClose={() => setSearchOpen(false)} title="Find a shortlet" subtitle="Where, when and how many">
          {searchForm('sheet')}
        </FocusedDrawer>
      </section>

      <section className="hp-section hp-listings" aria-label="Available shortlets">
        <div className="hp-shell">
          {hasCards ? (
            <div className="hp-stays" ref={staysRef}>
              {staysWithLinks}
            </div>
          ) : (
            <div className="hp-empty" data-hamlet-reveal><p className="hp-empty-title">New shortlets are on their way.</p><p className="hm-body">Pick an area above to see what is currently available.</p><Button href="/stays">Browse all shortlets</Button></div>
          )}
        </div>
      </section>

      <section className="hp-section hp-section-ruled" aria-label="Lagos neighbourhoods">
        <div className="hp-shell">
          <div className="hp-head"><div><h2 className="hp-h2" id="pace-title">Every place has its feeling.</h2></div><p className="hm-body hp-head-aside">From the energy of the city to a quieter escape, choose the setting that feels right.</p></div>
          <ul className="hp-places">
            {destinations.map(place => (
              <li key={place.name} data-hamlet-reveal>
                <m.div className="hp-place" initial="rest" whileHover="hover" whileFocus="hover" animate="rest">
                  <Link href={place.href} className="hp-place-link">
                    <m.span className="hp-place-text" variants={{ rest: { x: 0 }, hover: { x: 6 } }} transition={{ duration: 0.3, ease: EASE }}>
                      <strong>{place.name}</strong>
                      <span>{place.area}</span>
                      <small>{place.note}</small>
                    </m.span>
                    <span className="hp-place-photo"><m.img {...optimizedImageProps(place.image)} sizes="(max-width: 640px) 50vw, 360px" alt="" loading="lazy" variants={{ rest: { scale: 1 }, hover: { scale: 1.05 } }} transition={{ duration: 0.4, ease: EASE }} /></span>
                  </Link>
                </m.div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="hp-section hp-belief" aria-labelledby="belief-title">
        <div className="hp-shell hp-belief-grid">
          <div>
            <h2 className="hp-h2" id="belief-title">Good stays. Zero guesswork.</h2>
            <p className="hm-body">We put the real details up front, so you can spend less time second-guessing and more time getting excited about the trip.</p>
            <div className="hp-actions"><Button href="/stays">Find a shortlet</Button><Link href="/how-it-works" className="hm-link">Here&apos;s how we make it easier</Link></div>
          </div>
          <dl className="hp-promises">
            {promises.map(item => <div key={item.title} data-hamlet-reveal><dt>{item.title}</dt><dd>{item.body}</dd></div>)}
          </dl>
        </div>
      </section>
    </div>
  );
}
