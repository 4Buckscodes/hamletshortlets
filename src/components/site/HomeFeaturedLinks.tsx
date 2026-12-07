import { Chip } from '@/components/ui/Chip';
import { lagosIsoDateOffset } from '@/lib/pricing';
import { upcomingWeekend } from '@/lib/weekend';

/** Quick links under the area tiles. Each one opens the stays page with a filter the page already supports. */
export function HomeFeaturedLinks() {
  const weekend = upcomingWeekend(lagosIsoDateOffset(0));
  const links = [
    { label: 'Available this weekend', href: `/stays?checkIn=${weekend.checkIn}&checkOut=${weekend.checkOut}` },
    { label: 'Recently added', href: '/stays?sort=newest' },
    { label: '3+ bedrooms', href: '/stays?type=3_plus_bed' },
    { label: 'Under ₦100,000', href: '/stays?maxPrice=100000' },
    { label: 'Studios', href: '/stays?type=studio' },
    { label: 'Island stays', href: '/stays?side=island' },
    { label: 'Mainland stays', href: '/stays?side=mainland' },
  ];
  return (
    <nav className="hp-featured" aria-label="Featured searches">
      {links.map(link => <Chip key={link.label} href={link.href}>{link.label}</Chip>)}
    </nav>
  );
}
