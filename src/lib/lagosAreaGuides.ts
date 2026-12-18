import { matchesLagosAreaFilter } from './areas';

export interface LagosAreaGuide {
  slug: string;
  name: string;
  side: 'Island' | 'Mainland';
  /** Area names a listing's `area` field is matched against (see matchesLagosAreaFilter). */
  filterAreas: readonly string[];
  subareas: string;
  summary: string;
  /** Practical visitor fit, phrased as guidance rather than a promise about price or safety. */
  visitorFit: string;
  /** Distinct local context that helps guests compare areas. */
  areaContext: string;
  /** Checks guests should make against the exact property before requesting. */
  bookingChecks: readonly string[];
  /** Slugs of neighbouring guides to link to. */
  nearby: readonly string[];
  /** Pre-filled area for the main stays search. */
  searchArea: string;
  /** Partner-catalogue "city" values for this guide (the catalogue files listings by these names). */
  partnerCities: readonly string[];
}

/** Editorial area context. Keep transport, availability and amenity claims property-specific. */
export const LAGOS_AREA_GUIDES: readonly LagosAreaGuide[] = [
  {
    slug: 'victoria-island',
    name: 'Victoria Island',
    side: 'Island',
    filterAreas: ['Victoria Island'],
    subareas: 'Adeola Odeku · Ahmadu Bello · Saka Tinubu',
    summary: 'A central Island base for business districts, meetings, dining and events.',
    visitorFit: 'Consider Victoria Island when most of your plans are around its offices, event venues, restaurants or nearby Island destinations.',
    areaContext: 'Victoria Island is one of Lagos’s main commercial and entertainment districts. The exact street and building entrance matter more than the broad area label when planning daily movement.',
    bookingChecks: ['Confirm the property’s exact neighbourhood and access instructions.', 'Check parking, power backup and any building entry requirements.', 'If attending an event or meeting, compare the property address with the actual venue.'],
    nearby: ['ikoyi', 'lekki'],
    searchArea: 'Victoria Island',
    partnerCities: ['Victoria Island'],
  },
  {
    slug: 'ikoyi',
    name: 'Ikoyi & Banana Island',
    side: 'Island',
    filterAreas: ['Ikoyi', 'Banana Island'],
    subareas: 'Old Ikoyi · Awolowo Road · Banana Island',
    summary: 'A residential Island option close to Victoria Island and Lagos Island destinations.',
    visitorFit: 'Consider Ikoyi if your plans are centred on Ikoyi or nearby Island districts and you prefer a more residential setting than a busy commercial hub.',
    areaContext: 'Ikoyi includes different residential pockets, including Banana Island. Do not assume every listing has the same access arrangements, services or distance to Victoria Island.',
    bookingChecks: ['Confirm estate or building access procedures before arrival.', 'Check visitor, parking and security rules with the host.', 'Use the exact property address to plan trips to your meetings or activities.'],
    nearby: ['victoria-island', 'lekki'],
    searchArea: 'Ikoyi',
    partnerCities: ['Ikoyi'],
  },
  {
    slug: 'lekki',
    name: 'Lekki Phase 1 & Oniru',
    side: 'Island',
    filterAreas: ['Lekki Phase 1', 'Oniru', 'Ikate'],
    subareas: 'Admiralty Way · Freedom Way · Oniru · Ikate',
    summary: 'A broad Island corridor with residential estates, dining, retail and leisure options.',
    visitorFit: 'Consider this guide when your plans are around Lekki Phase 1, Oniru or Ikate, including nearby dining, shopping and leisure destinations.',
    areaContext: 'The Lekki label covers a wide corridor. Lekki Phase 1, Oniru and Ikate are not interchangeable, so the precise neighbourhood can materially change your journey.',
    bookingChecks: ['Confirm whether the property is in Lekki Phase 1, Oniru or Ikate.', 'Check the exact address against your main destinations.', 'Confirm power backup, parking and house rules from the individual listing.'],
    nearby: ['victoria-island', 'ajah'],
    searchArea: 'Lekki Phase 1',
    partnerCities: ['Lekki'],
  },
  {
    slug: 'ajah',
    name: 'Ajah',
    side: 'Island',
    filterAreas: ['Ajah'],
    subareas: 'Chevron · Orchid Road · Sangotedo',
    summary: 'A longer-stay option along the eastern Lekki corridor, with varied residential communities.',
    visitorFit: 'Consider Ajah when your plans are centred on Ajah, Chevron, Orchid Road or Sangotedo rather than central Victoria Island.',
    areaContext: 'Ajah is part of a long corridor with several distinct communities. A listing described broadly as Ajah may be farther from your destination than the name suggests.',
    bookingChecks: ['Ask for the precise neighbourhood and public location before requesting.', 'Compare the address with your daily destinations, especially if you need to travel west along the corridor.', 'Confirm the property’s access road, power backup and parking.'],
    nearby: ['lekki'],
    searchArea: 'Ajah',
    partnerCities: ['Ajah'],
  },
  {
    slug: 'yaba',
    name: 'Yaba & Environs',
    side: 'Mainland',
    filterAreas: ['Yaba'],
    subareas: 'Sabo · Alagomeji · Akoka · Ebute Metta',
    summary: 'A Mainland base around education, technology, markets and local business activity.',
    visitorFit: 'Consider Yaba if your plans involve the University of Lagos, Yaba College of Technology, nearby offices or Mainland appointments.',
    areaContext: 'Yaba is an established education, technology and transport hub. Its subareas have different street activity and access, so check the property location rather than relying on the Yaba label alone.',
    bookingChecks: ['Confirm whether the listing is in Sabo, Alagomeji, Akoka or another nearby pocket.', 'Check the route to your campus, office or appointment.', 'Ask about street noise, parking and building access if these matter to your stay.'],
    nearby: ['surulere', 'shomolu'],
    searchArea: 'Yaba',
    partnerCities: ['Yaba'],
  },
  {
    slug: 'surulere',
    name: 'Surulere & Environs',
    side: 'Mainland',
    filterAreas: ['Surulere'],
    subareas: 'Bode Thomas · Adeniran Ogunsanya · Eric Moore',
    summary: 'A central Mainland area with residential streets, local commerce and sports venues.',
    visitorFit: 'Consider Surulere when most of your plans are on the Mainland or around Surulere’s business, family, sports and entertainment destinations.',
    areaContext: 'Surulere combines residential neighbourhoods with busy commercial streets and well-known sports venues. The feel of the stay depends on the exact street and building.',
    bookingChecks: ['Confirm the specific Surulere neighbourhood and nearby landmark.', 'Ask about noise levels if the property is close to a busy commercial road.', 'Check parking, power backup and the route to your planned destinations.'],
    nearby: ['yaba', 'shomolu'],
    searchArea: 'Surulere',
    partnerCities: ['Surulere'],
  },
  {
    slug: 'shomolu',
    name: 'Shomolu & Environs',
    side: 'Mainland',
    filterAreas: ['Shomolu', 'Gbagada', 'Ilupeju'],
    subareas: 'Palmgrove · Onipanu · Gbagada · Ilupeju',
    summary: 'A cluster of Mainland neighbourhoods connecting residential areas with major city routes.',
    visitorFit: 'Consider this guide if your plans are around Shomolu, Gbagada, Ilupeju or nearby Mainland destinations.',
    areaContext: 'This guide groups several neighbouring but distinct areas. A property in Gbagada is not necessarily close to one in Ilupeju or Shomolu, so confirm the exact location before choosing.',
    bookingChecks: ['Confirm which neighbourhood the property is actually in.', 'Check the exact route to your daily destination rather than assuming the areas are interchangeable.', 'Ask about street access, parking and backup power.'],
    nearby: ['yaba', 'ikeja'],
    searchArea: 'Shomolu',
    partnerCities: ['Gbagada', 'Ilupeju'],
  },
  {
    slug: 'ikeja',
    name: 'Ikeja & Northern Mainland',
    side: 'Mainland',
    filterAreas: ['Ikeja GRA', 'Maryland', 'Ogudu', 'Magodo'],
    subareas: 'Ikeja GRA · Maryland · Ogudu · Magodo',
    summary: 'A Mainland option for airport plans, government and corporate appointments, and northern Lagos destinations.',
    visitorFit: 'Consider Ikeja when your flights, meetings or activities are centred on the airport corridor, Ikeja or nearby northern Mainland areas.',
    areaContext: 'Ikeja GRA, Maryland, Ogudu and Magodo are distinct neighbourhoods grouped here for discovery. Their distance from the airport and from one another varies by exact address.',
    bookingChecks: ['Confirm whether the property is in Ikeja GRA, Maryland, Ogudu or Magodo.', 'Check the exact address against your terminal, office or appointment.', 'Confirm arrival instructions, parking and power backup before requesting.'],
    nearby: ['shomolu', 'yaba'],
    searchArea: 'Ikeja GRA',
    partnerCities: ['Ikeja', 'Maryland', 'Magodo', 'Ogudu'],
  },
];

export function getLagosAreaGuide(slug: string): LagosAreaGuide | undefined {
  return LAGOS_AREA_GUIDES.find(guide => guide.slug === slug);
}

/** True when a listing belongs to this guide's area. Listings without reliable location data never match. */
export function stayMatchesAreaGuide(
  stay: { area?: string | null; public_address?: string | null; title?: string | null },
  guide: LagosAreaGuide,
): boolean {
  return guide.filterAreas.some(area =>
    matchesLagosAreaFilter({ area: stay.area, address: stay.public_address, title: stay.title }, area),
  );
}
