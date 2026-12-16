'use client';

import Link from 'next/link';
import { ArrowRight, Search } from 'lucide-react';
import { FocusedDrawer } from '@/components/forms/ProgressiveFormPrimitives';
import type { PublicStayRecord } from '@/lib/next-supabase';
// StayListingCard remains available for legacy routes; the homepage now uses the Pin UI-inspired card.
import { PinPropertyCard } from '@/components/pinui/PinPropertyCard';
import { RayPropStayCard, type RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';
import { LAGOS_AREAS } from '@/lib/areas';
import SearchCard from '@/components/pinui/SearchCard';
import DateRangeField from '@/components/pinui/DateRangeField';
import ClothSelect from '@/components/pinui/ClothSelect';
import { lagosIsoDateOffset } from '@/lib/pricing';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/Button';
import { m } from '@/components/ui/motion';
import { shuffle } from '@/lib/shuffle';
import { HomeAreaRail } from '@/components/site/HomeAreaRail';
import { HomeFanMore } from '@/components/site/HomeFanMore';
import { HeroDepth } from '@/components/site/HeroDepth';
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
const HERO_HEADLINE = 'Find a place where you belong.';

/** Smaller cards fit more on the page: up to this many stays show on the homepage, mixing our own with partner stays. */
const HOME_CARDS = 24;
const HOME_PARTNER_CARDS = 12;

/** How many columns the stays grid has at the current width (matches the card grid CSS). */
function gridColumns(): number {
  const width = window.innerWidth;
  return width >= 1440 ? 4 : width >= 641 ? 3 : 2;
}
function watchGridColumns(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

export function V0HomeExperience({ featuredStays, rayPropStays = [] }: { featuredStays: { stay: PublicStayRecord }[]; rayPropStays?: RayPropListingSummary[] }) {
  const today = lagosIsoDateOffset(0);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [area, setArea] = useState('');
  const [guests, setGuests] = useState('2');
  const [searchOpen, setSearchOpen] = useState(false);
  // Partner stays come in a bigger pool. Each visitor sees a different eight, so the same ones are not always first.
  const [featured, setFeatured] = useState(() => featuredStays.slice(0, HOME_CARDS));
  const [rayPicks, setRayPicks] = useState(() => rayPropStays.slice(0, HOME_PARTNER_CARDS));
  // Shuffling needs the browser (random), so it runs after the first paint to keep server and browser output identical.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setRayPicks(shuffle(rayPropStays).slice(0, HOME_PARTNER_CARDS)); }, [rayPropStays]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setFeatured(shuffle(featuredStays).slice(0, HOME_CARDS)); }, [featuredStays]);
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
  // A plain text link to a ready-made search sits between the stays, after every row (every two on phones).
  const columns = useSyncExternalStore(watchGridColumns, gridColumns, () => 3);
  const links = getFeaturedLinks();
  const cards = [
    ...featured.slice(0, 6).map(({ stay }, index) => <PinPropertyCard key={stay.id} stay={stay} priority={index === 0} />),
    ...rayPicks.map((stay, index) => <RayPropStayCard key={stay.id || stay.unique_listing_id || `home-listing-${index}`} stay={stay} />),
    ...featured.slice(6, HOME_CARDS - rayPicks.length).map(({ stay }) => <PinPropertyCard key={stay.id} stay={stay} />),
  ];
  const every = columns >= 3 ? columns : 2;
  // Only whole rows of stays show, so the fan below always sits on a row of its own.
  const rowsOfCards = Math.floor(cards.length / columns) * columns;
  const shownCards = rowsOfCards > 0 ? cards.slice(0, rowsOfCards) : cards;
  const staysWithLinks: React.ReactNode[] = [];
  shownCards.forEach((card, index) => {
    staysWithLinks.push(card);
    const link = links[(index + 1) / every - 1];
    if ((index + 1) % every === 0 && index + 1 < shownCards.length && link) {
      staysWithLinks.push(<p className="hp-stays-link" data-hamlet-reveal key={`link-${link.label}`}><Link href={link.href}>{link.label} <span aria-hidden="true">→</span></Link></p>);
    }
  });
  // A fanned hand of photos closes the list as one full row and opens all stays.
  const photos = pickFanPhotos({ own: featuredStays.map(({ stay }) => stay), partner: rayPropStays, partnerShownKeys: rayPicks.map(stay => stay.id || stay.unique_listing_id || '') });
  if (shownCards.length > 0) {
    staysWithLinks.push(photos.length > 0
      ? <HomeFanMore key="fan-more" photos={photos} span={columns} />
      : <p className="hp-stays-link" key="more-link"><Link href="/stays">See more shortlets <span aria-hidden="true">→</span></Link></p>);
  }
  return (
    <div className="hp">
      <section className="hp-hero hp-hero-compact hp-hero-editorial" aria-labelledby="home-title">
        <HeroDepth />
        <div className="hp-shell hp-hero-editorial-grid">
          <div className="hp-hero-editorial-copy">
            <p className="hp-note">HAMLET · YOUR STAY, SORTED</p>
            <h1 id="home-title">{HERO_HEADLINE}</h1>
            <p className="hp-sub">Good places. Clear prices. Easy booking.</p>
            <Link href="/partners/apply" className="hp-list-link">List your shortlet <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          <div className="hp-hero-editorial-visual">
            <div className="hp-hero-search-panel" id="find-your-stay">
              <div className="hp-hero-search-heading"><span>PLAN YOUR STAY</span><button type="button" onClick={() => setSearchOpen(true)} aria-haspopup="dialog">More options</button></div>
              {searchForm('inline')}
              <button type="button" className="hp-pill hp-hero-mobile-pill" onClick={() => setSearchOpen(true)} aria-haspopup="dialog" aria-label="Search Lagos shortlets: choose area, dates and guests">
                <span className="hp-pill-text"><b>{area.trim() || 'Anywhere in Lagos'}</b><span>{pillDates} · {guests} {guests === '1' ? 'guest' : 'guests'}</span></span>
                <span className="hp-pill-icon" aria-hidden="true"><Search size={18} /></span>
              </button>
            </div>
            <div className="hp-hero-image-caption"><span>LAGOS · YOUR NEXT STAY</span><b>Room to feel at home.</b></div>
          </div>
        </div>
      </section>

      <section className="hp-search hp-area-discovery" aria-label="Browse shortlets by Lagos area">
        <div className="hp-shell">
          <div className="hp-search-head">
            <h2 className="hp-h2">Explore by area</h2>
            <Link href="/stays" className="hp-list-link">See all stays <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          <HomeAreaRail />
        </div>
        <FocusedDrawer open={searchOpen} onClose={() => setSearchOpen(false)} title="Find a shortlet" subtitle="Where, when and how many">
          {searchForm('sheet')}
        </FocusedDrawer>
      </section>

      <section className="hp-section hp-listings" aria-label="Available shortlets">
        <div className="hp-shell">
          <div className="hp-listings-heading">
            <div>
              <p className="hp-section-kicker">FIND YOUR STAY</p>
              <h2 className="hp-h2">Shortlets to explore</h2>
              <p className="hp-section-intro">Browse places available for your next stay in Lagos.</p>
            </div>
            <Link href="/stays" className="hp-list-link">View all shortlets <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          {featured.length > 0 || rayPropStays.length > 0 ? (
            <div className="hp-stays">
              {staysWithLinks}
            </div>
          ) : (
            <div className="hp-empty" data-hamlet-reveal><p className="hp-empty-title">New shortlets are on their way.</p><p className="hm-body">Pick an area above to see what is currently available.</p><Button href="/stays">Browse all shortlets</Button></div>
          )}
        </div>
      </section>

      <section className="hp-section hp-section-ruled" aria-label="Lagos neighbourhoods">
        <div className="hp-shell">
          <div className="hp-head"><div><p className="hp-section-kicker">GET TO KNOW LAGOS</p><h2 className="hp-h2" id="pace-title">Choose the part of Lagos that suits you.</h2></div><p className="hm-body hp-head-aside">Stay close to work, the places you love, or somewhere quieter.</p></div>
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
                    <span className="hp-place-photo"><m.img src={place.image} alt="" loading="lazy" variants={{ rest: { scale: 1 }, hover: { scale: 1.05 } }} transition={{ duration: 0.4, ease: EASE }} /></span>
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
