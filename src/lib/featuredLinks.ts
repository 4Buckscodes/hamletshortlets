import { lagosIsoDateOffset } from '@/lib/pricing';
import { upcomingWeekend } from '@/lib/weekend';

/** Quick searches shown between the homepage stays. Each uses a filter the stays page already supports. */
export function getFeaturedLinks(): Array<{ label: string; href: string }> {
  const weekend = upcomingWeekend(lagosIsoDateOffset(0));
  return [
    { label: 'Available this weekend', href: `/stays?checkIn=${weekend.checkIn}&checkOut=${weekend.checkOut}` },
    { label: 'Recently added', href: '/stays?sort=newest' },
    { label: '3+ bedrooms', href: '/stays?type=3_plus_bed' },
    { label: 'Under ₦100,000', href: '/stays?maxPrice=100000' },
    { label: 'Studios', href: '/stays?type=studio' },
    { label: 'Island stays', href: '/stays?side=island' },
    { label: 'Mainland stays', href: '/stays?side=mainland' },
  ];
}
