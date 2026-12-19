/**
 * Editorial blog content for /blog.
 *
 * To publish a new article, add an entry to BLOG_POSTS (newest first). Pages, the sitemap and
 * structured data are all generated from this list. Keep claims factual and consistent with the
 * pricing/booking rules on /how-it-works and /faqs.
 */

export type BlogBlock =
  | { type: 'p'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'ul'; items: readonly string[] };

export interface BlogPost {
  slug: string;
  title: string;
  /** Meta description and index-card summary (aim for 120–160 characters). */
  description: string;
  category: string;
  /** ISO date (YYYY-MM-DD). */
  datePublished: string;
  dateModified?: string;
  author?: string;
  readingMinutes: number;
  body: readonly BlogBlock[];
  /** Internal links shown at the end of the article. */
  related: ReadonlyArray<{ label: string; href: string }>;
}

export const BLOG_POSTS: readonly BlogPost[] = [
  {
    slug: 'first-time-shortlet-guest-checklist-lagos',
    title: 'First-Time Lagos Shortlet Booking Checklist',
    description:
      'First-time Lagos shortlet checklist: what to check before requesting, paying, arriving and checking out.',
    category: 'Booking guide',
    datePublished: '2026-12-11',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'A shortlet is a furnished apartment you rent for a few nights or weeks. If this is your first time booking one in Lagos, a short checklist keeps the process calm. Here is how to go through it on HAMLET, step by step.',
      },
      { type: 'h2', text: 'Before you send a request' },
      {
        type: 'ul',
        items: [
          'Read the amenities list: Wi-Fi, air conditioning and backup power are shown where the host offers them.',
          'Check the guest limit and house rules, especially if you are travelling as a family or group.',
          'Look at the verification pillars on the listing: ownership, identity, authority to list and physical inspection.',
          'Pick an area that suits your plans. The Lagos area guides explain how each part of the city differs.',
        ],
      },
      { type: 'h2', text: 'Before you pay' },
      {
        type: 'p',
        text: 'Sending a request does not charge you. The host confirms your dates first, then you have 2 hours to pay through Paystack. The rate already includes our 20% guest service fee, cleaning charges are shown clearly, and the refundable caution deposit is itemised separately. Pay only inside your HAMLET account, never to the owner directly.',
      },
      { type: 'h2', text: 'When you arrive' },
      {
        type: 'p',
        text: 'The exact address and arrival guide unlock in your account once your booking is confirmed. Compare the apartment with the listing photos. If something does not match, report it straight away from My Account under Report Issue.',
      },
      { type: 'h2', text: 'At check-out' },
      {
        type: 'p',
        text: 'Leave the apartment as you found it and follow the house rules. The caution deposit is returned after the check-out inspection.',
      },
    ],
    related: [
      { label: 'How HAMLET works', href: '/how-it-works' },
      { label: 'Booking FAQs', href: '/faqs' },
      { label: 'Safety and verification', href: '/safety' },
      { label: 'Browse verified shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'shortlet-vs-hotel-in-lagos',
    title: 'Lagos Shortlet or Hotel?',
    description:
      'Shortlet or hotel in Lagos? Compare space, privacy, amenities and how booking works, so you can choose the right option for your trip and your group.',
    category: 'Planning',
    datePublished: '2026-12-10',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'Many visitors to Lagos now ask whether a shortlet or a hotel makes more sense. Neither is always better. It depends on how long you are staying, who is travelling and what you need from the place.',
      },
      { type: 'h2', text: 'Space and privacy' },
      {
        type: 'p',
        text: 'A shortlet is a whole apartment, so you get your own living area and, in many listings, a kitchen. That helps families, groups and anyone who wants room to work or cook. A hotel room is usually a single room with services around it.',
      },
      { type: 'h2', text: 'Longer stays' },
      {
        type: 'p',
        text: 'For a week or more, having your own space tends to feel more comfortable than a hotel room. Check each listing for the amenities you rely on, such as Wi-Fi, air conditioning and backup power.',
      },
      { type: 'h2', text: 'Where a hotel can fit better' },
      {
        type: 'ul',
        items: [
          'A one-night stop when you only need a bed.',
          'Trips where you want daily housekeeping and on-site services.',
        ],
      },
      { type: 'h2', text: 'What makes a shortlet safe to book' },
      {
        type: 'p',
        text: 'The main worry with shortlets is trust. That is why HAMLET verifies each listing on four pillars before it goes live: ownership, identity, authority to list and a physical inspection of photos, backup power and address. Fees are clear too: the rate includes our 20% guest service fee and the caution deposit is itemised separately.',
      },
      { type: 'h2', text: 'How to choose' },
      {
        type: 'p',
        text: 'If you want space, privacy and a home setup, start with verified shortlets. Pick your area first, then compare apartments on amenities, guest limit and house rules.',
      },
    ],
    related: [
      { label: 'Safety and verification', href: '/safety' },
      { label: 'How HAMLET works', href: '/how-it-works' },
      { label: 'Lagos area guides', href: '/lagos' },
      { label: 'Browse verified shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'backup-power-in-lagos-shortlets',
    title: 'Backup Power in Lagos Shortlets',
    description:
      'Compare estate power, inverters and generators in Lagos shortlets. Check the listing’s stated backup before you request.',
    category: 'Booking guide',
    datePublished: '2026-12-09',
    readingMinutes: 3,
    body: [
      {
        type: 'p',
        text: 'Power is one of the first things guests ask about before booking a shortlet in Lagos, and it is a fair question. Whether you are working remotely or just want the air conditioning to keep running, you should know what backup the apartment has before you pay.',
      },
      { type: 'h2', text: 'The three kinds of backup power' },
      {
        type: 'ul',
        items: [
          '24/7 estate supply: the estate or building provides power through its own arrangements.',
          'Inverter: battery backup that takes over when mains power drops.',
          'Generator: a standby generator the building or host runs.',
        ],
      },
      {
        type: 'p',
        text: 'Which of these an apartment has is listed under its amenities. If you are unsure what a listing means, check the amenities before you send a request.',
      },
      { type: 'h2', text: 'Why it is part of the inspection' },
      {
        type: 'p',
        text: 'Before a shortlet goes live on HAMLET, the physical inspection verifies the photos, the backup power and the address on-site. It is one of four verification pillars, alongside ownership, identity and authority to list.',
      },
      { type: 'h2', text: 'What to check before you book' },
      {
        type: 'ul',
        items: [
          'The backup power type listed under amenities.',
          'Whether Wi-Fi and air conditioning are included, since they are only available where listed.',
          'The house rules, in case anything affects how you use the apartment.',
        ],
      },
      { type: 'h2', text: 'If it is not as described' },
      {
        type: 'p',
        text: 'Report it from My Account under Report Issue and the HAMLET operations team will follow up.',
      },
    ],
    related: [
      { label: 'Booking FAQs', href: '/faqs' },
      { label: 'Safety and verification', href: '/safety' },
      { label: 'Browse verified shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'weekend-shortlet-in-lagos-how-to-plan',
    title: 'Planning a Lagos Weekend Shortlet',
    description:
      'Booking a weekend shortlet in Lagos? How to pick an area, send your request early, understand the 2-hour payment window and plan arrival and check-out.',
    category: 'Planning',
    datePublished: '2026-12-08',
    readingMinutes: 3,
    body: [
      {
        type: 'p',
        text: 'A weekend away in Lagos, whether it is a celebration, a family visit or a short break, goes better when the booking is sorted early. Here is how to plan a weekend shortlet on HAMLET.',
      },
      { type: 'h2', text: 'Choose your area first' },
      {
        type: 'p',
        text: 'Lagos is large, and Island and mainland areas feel very different. Decide where your plans are, then read the area guide for that part of the city before comparing apartments.',
      },
      { type: 'h2', text: 'Send your request early' },
      {
        type: 'p',
        text: 'Your booking is not confirmed when you send a request. The host confirms your dates first, then you have 2 hours to pay through Paystack. Sending the request early gives you time to hear back, and you can ask the host once for 30 more minutes from My Bookings if you need it.',
      },
      { type: 'h2', text: 'Check the guest limit' },
      {
        type: 'p',
        text: 'Guest limits apply and unauthorised parties are not allowed. If you are travelling with a group, check the limit and house rules before you request.',
      },
      { type: 'h2', text: 'Know the costs up front' },
      {
        type: 'p',
        text: 'The nightly rate includes our 20% guest service fee. Cleaning charges are shown clearly and the caution deposit is itemised separately and returned after the check-out inspection. If you pay with USD, GBP or EUR, quotes include a single 10% FX buffer and settle in NGN.',
      },
      { type: 'h2', text: 'Arrival and check-out' },
      {
        type: 'p',
        text: 'The address and arrival guide unlock in your account once you are confirmed. If anything is wrong on arrival, use Report Issue in My Account.',
      },
    ],
    related: [
      { label: 'Lagos area guides', href: '/lagos' },
      { label: 'How HAMLET works', href: '/how-it-works' },
      { label: 'Booking FAQs', href: '/faqs' },
      { label: 'Browse verified shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'shortlets-in-victoria-island-lagos-guide',
    title: 'Victoria Island Shortlet Guide',
    description:
      'Explore Victoria Island shortlets near your plans. Compare the exact area, apartment details and booking steps before requesting.',
    category: 'Lagos areas',
    datePublished: '2026-12-07',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'Victoria Island is the part of Lagos Island known for business districts, conferences, embassies and city dining. If your trip is built around meetings or events, a shortlet here puts you close to where the work happens.',
      },
      { type: 'h2', text: 'What the Victoria Island area covers' },
      {
        type: 'ul',
        items: ['Adeola Odeku', 'Ahmadu Bello', 'Saka Tinubu'],
      },
      { type: 'h2', text: 'Who a Victoria Island shortlet suits' },
      {
        type: 'ul',
        items: [
          'Business travellers with meetings in the district.',
          'Conference and event attendees.',
          'Visitors who want restaurants and city dining close by.',
        ],
      },
      { type: 'h2', text: 'What to check before you book' },
      {
        type: 'ul',
        items: [
          'Backup power: 24/7 estate supply, an inverter or a generator should be listed in the amenities.',
          'Wi-Fi and air conditioning, if you plan to work from the apartment.',
          'The verification status and house rules, including the guest limit.',
          'The full price. The nightly rate includes our 20% service fee, while cleaning and the refundable caution deposit are shown separately.',
        ],
      },
      { type: 'h2', text: 'Nearby areas to compare' },
      {
        type: 'p',
        text: 'If Victoria Island does not have the right shortlet for your dates, compare Ikoyi for quiet residential apartments and penthouses, or Lekki for serviced apartments near dining, retail and waterfront venues.',
      },
    ],
    related: [
      { label: 'Shortlets in Victoria Island', href: '/lagos/victoria-island' },
      { label: 'Browse Victoria Island shortlets', href: '/stays?area=Victoria+Island' },
      { label: 'Shortlets in Ikoyi', href: '/lagos/ikoyi' },
      { label: 'Business travel tips', href: '/blog/what-to-look-for-in-a-lagos-shortlet-for-business-travel' },
    ],
  },
  {
    slug: 'shortlets-in-lekki-lagos-guide',
    title: 'Shortlets in Lekki, Lagos',
    description:
      'Compare shortlets in Lekki Phase 1, Oniru and Ikate. Check the exact address, amenities and booking details before requesting.',
    category: 'Lagos areas',
    datePublished: '2026-12-07',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'Lekki is one of the most popular parts of Lagos Island for short stays. Its serviced apartments sit close to dining, retail and waterfront venues, which makes it an easy base for both work trips and weekends away.',
      },
      { type: 'h2', text: 'What the Lekki area covers' },
      {
        type: 'ul',
        items: [
          'Lekki Phase 1, including Admiralty Way and Freedom Way.',
          'Oniru, close to waterfront venues.',
          'Ikate, a neighbourhood within the same area.',
        ],
      },
      { type: 'h2', text: 'Who Lekki suits' },
      {
        type: 'p',
        text: 'Lekki works well if you want serviced apartments with restaurants, shops and venues close by. Because you are on the Island, it is also a practical base if your meetings or events are in Victoria Island or along the Lekki corridor.',
      },
      { type: 'h2', text: 'What to check before you book' },
      {
        type: 'ul',
        items: [
          'Power: look for 24/7 estate supply, an inverter or a generator in the amenities list.',
          'Wi-Fi and air conditioning, if you plan to work from the apartment.',
          'The verification status and house rules, including the guest limit.',
          'The full price: the nightly rate includes the 20% service fee, and cleaning and the refundable caution deposit are shown separately.',
        ],
      },
      { type: 'h2', text: 'Nearby areas to compare' },
      {
        type: 'p',
        text: 'If Lekki does not have the right apartment for your dates, compare Victoria Island for business districts and conferences, or Ajah for larger duplexes and apartments suited to family and extended stays.',
      },
    ],
    related: [
      { label: 'Shortlets in Lekki', href: '/lagos/lekki' },
      { label: 'Browse Lekki shortlets', href: '/stays?area=Lekki+Phase+1' },
      { label: 'Shortlets in Victoria Island', href: '/lagos/victoria-island' },
      { label: 'Shortlets in Ajah', href: '/lagos/ajah' },
    ],
  },
  {
    slug: 'shortlets-in-ikoyi-banana-island-lagos-guide',
    title: 'Shortlets in Ikoyi & Banana Island',
    description:
      'Explore shortlets in Ikoyi and Banana Island. Compare the exact location, building access and amenities before you request.',
    category: 'Lagos areas',
    datePublished: '2026-12-05',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'Ikoyi and Banana Island are the quieter side of Lagos Island. The shortlets here are mostly residential apartments and penthouses with controlled estate access, which suits guests who want calm and privacy between busy days.',
      },
      { type: 'h2', text: 'What the Ikoyi area covers' },
      {
        type: 'ul',
        items: ['Old Ikoyi', 'Awolowo Road', 'Banana Island'],
      },
      { type: 'h2', text: 'Who an Ikoyi shortlet suits' },
      {
        type: 'ul',
        items: [
          'Guests who want a quiet residential setting.',
          'Travellers who prefer controlled estate access.',
          'Visitors who want an apartment or penthouse rather than a hotel room.',
        ],
      },
      { type: 'h2', text: 'What to check before you book' },
      {
        type: 'ul',
        items: [
          'Security amenities and the house rules, including rules for visitors.',
          'Backup power and Wi-Fi in the amenities list.',
          'The verification status of the shortlet.',
          'The full price: cleaning and the refundable caution deposit are itemised separately from the nightly rate.',
        ],
      },
      { type: 'h2', text: 'Nearby areas to compare' },
      {
        type: 'p',
        text: 'Victoria Island is next door if you want business districts and city dining, and Lekki is close if you prefer serviced apartments near retail and waterfront venues.',
      },
    ],
    related: [
      { label: 'Shortlets in Ikoyi and Banana Island', href: '/lagos/ikoyi' },
      { label: 'Browse Ikoyi shortlets', href: '/stays?area=Ikoyi' },
      { label: 'Shortlets in Victoria Island', href: '/lagos/victoria-island' },
      { label: 'Verification and safety', href: '/safety' },
    ],
  },
  {
    slug: 'shortlets-in-yaba-lagos-guide',
    title: 'Shortlets in Yaba, Lagos',
    description:
      'Find shortlets in Yaba and nearby areas. Check the property’s location, guest limit and amenities before requesting.',
    category: 'Lagos areas',
    datePublished: '2026-12-03',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'Yaba is the part of the Lagos Mainland best known for tech hubs and campuses. If your trip involves startups, meetings with developers, or a visit to a university, staying here keeps you close to the action.',
      },
      { type: 'h2', text: 'What the Yaba area covers' },
      {
        type: 'ul',
        items: ['Sabo', 'Alagomeji', 'Akoka', 'Ebute Metta'],
      },
      { type: 'h2', text: 'Why people stay in Yaba' },
      {
        type: 'p',
        text: 'Yaba combines tech hubs and campuses with fast Third Mainland Bridge access to Lagos Island, so it can work as a base for both Mainland work and the occasional trip to the Island. Neighbouring Surulere and Shomolu give you more options if you want a quieter street or a different price point.',
      },
      { type: 'h2', text: 'What to check before you book' },
      {
        type: 'ul',
        items: [
          'Backup power and Wi-Fi, especially if you will be working from the apartment.',
          'The listing’s verification status and the house rules.',
          'Whether the apartment suits your guest count, since each stay has a stated guest limit.',
          'The full price, including cleaning and the refundable caution deposit, which are shown separately from the nightly rate.',
        ],
      },
      { type: 'h2', text: 'How booking works' },
      {
        type: 'p',
        text: 'You send a request first, and nothing is charged. When the partner confirms your dates, you have 2 hours to pay securely through Paystack from your HAMLET account, and the booking is confirmed once the payment is verified.',
      },
    ],
    related: [
      { label: 'Shortlets in Yaba', href: '/lagos/yaba' },
      { label: 'Browse Yaba shortlets', href: '/stays?area=Yaba' },
      { label: 'Shortlets in Surulere', href: '/lagos/surulere' },
      { label: 'How HAMLET works', href: '/how-it-works' },
    ],
  },
  {
    slug: 'shortlets-in-ajah-lagos-guide',
    title: 'Ajah Shortlet Area Guide',
    description:
      'Compare shortlets in Ajah, Chevron, Orchid Road and Sangotedo. Check the exact address and amenities before you request.',
    category: 'Lagos areas',
    datePublished: '2026-12-02',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'Ajah is the part of Lagos Island to look at when you need more room. Its shortlets include spacious duplexes and apartments suited to families and extended stays.',
      },
      { type: 'h2', text: 'What the Ajah area covers' },
      {
        type: 'ul',
        items: ['Chevron', 'Orchid Road', 'Sangotedo'],
      },
      { type: 'h2', text: 'Who an Ajah shortlet suits' },
      {
        type: 'ul',
        items: [
          'Families who need more bedrooms and space.',
          'Guests staying a week or longer.',
          'Groups travelling together, within the stated guest limit.',
        ],
      },
      { type: 'h2', text: 'What to check before you book' },
      {
        type: 'ul',
        items: [
          'The number of bedrooms and bathrooms against your group size. Each shortlet states a guest limit.',
          'A kitchen and workspace, if you will be staying for a while.',
          'Backup power: look for 24/7 estate supply, an inverter or a generator.',
          'The full price, including the cleaning charge and the refundable caution deposit.',
        ],
      },
      { type: 'h2', text: 'Nearby areas to compare' },
      {
        type: 'p',
        text: 'Lekki is the neighbouring area to compare, with serviced apartments near dining, retail and waterfront venues.',
      },
    ],
    related: [
      { label: 'Shortlets in Ajah', href: '/lagos/ajah' },
      { label: 'Browse Ajah shortlets', href: '/stays?area=Ajah' },
      { label: 'Shortlets in Lekki', href: '/lagos/lekki' },
      { label: 'Shortlet fees and deposits', href: '/blog/shortlet-fees-and-caution-deposits-in-lagos' },
    ],
  },
  {
    slug: 'shortlets-in-surulere-lagos-guide',
    title: 'Shortlets in Surulere, Lagos',
    description:
      'A guide to shortlets in Surulere, Lagos: tree-lined avenues, creative studios and central Mainland and Island links, plus what to check before you book.',
    category: 'Lagos areas',
    datePublished: '2026-12-01',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'Surulere sits at the centre of the Lagos Mainland. It is known for tree-lined avenues and creative studios, and it has central links between the Mainland and the Island, which makes it a handy base for exploring the city.',
      },
      { type: 'h2', text: 'What the Surulere area covers' },
      {
        type: 'ul',
        items: ['Bode Thomas', 'Adeniran Ogunsanya', 'Eric Moore'],
      },
      { type: 'h2', text: 'Who a Surulere shortlet suits' },
      {
        type: 'ul',
        items: [
          'Guests who want a central Mainland location.',
          'Visitors interested in the area’s creative studios.',
          'Travellers who will move between the Mainland and the Island during their trip.',
        ],
      },
      { type: 'h2', text: 'What to check before you book' },
      {
        type: 'ul',
        items: [
          'Backup power and Wi-Fi in the amenities list.',
          'The verification status and house rules.',
          'Whether the shortlet suits your group, since each has a guest limit.',
          'The full price, including cleaning and the refundable caution deposit.',
        ],
      },
      { type: 'h2', text: 'Nearby areas to compare' },
      {
        type: 'p',
        text: 'Yaba is close by if your trip involves tech hubs or campuses, and Shomolu offers central Ikorodu Road and Gbagada expressway access.',
      },
    ],
    related: [
      { label: 'Shortlets in Surulere', href: '/lagos/surulere' },
      { label: 'Browse Surulere shortlets', href: '/stays?area=Surulere' },
      { label: 'Shortlets in Yaba', href: '/lagos/yaba' },
      { label: 'How HAMLET works', href: '/how-it-works' },
    ],
  },
  {
    slug: 'shortlets-near-lagos-airport-ikeja-guide',
    title: 'Shortlets Near Lagos Airport',
    description:
      'Compare shortlets in Ikeja GRA, Maryland, Ogudu and Magodo. Check the exact address against your airport or office plans.',
    category: 'Lagos areas',
    datePublished: '2026-11-30',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'If you are flying in and out of Lagos, or your meetings are at corporate offices on the northern Mainland, Ikeja is a practical area to stay. It is convenient to Murtala Muhammed Airport, and it includes several gated GRAs.',
      },
      { type: 'h2', text: 'What the Ikeja area covers' },
      {
        type: 'ul',
        items: ['Ikeja GRA', 'Maryland', 'Ogudu', 'Magodo'],
      },
      { type: 'h2', text: 'Who Ikeja suits' },
      {
        type: 'ul',
        items: [
          'Travellers with an early or late flight who want to stay close to the airport.',
          'Business visitors with meetings at corporate offices in the area.',
          'Guests who prefer a gated GRA setting.',
        ],
      },
      { type: 'h2', text: 'Tips for choosing' },
      {
        type: 'p',
        text: 'Check the amenities list for backup power and Wi-Fi, then read the house rules, including check-in arrangements and the guest limit. The exact address and arrival guide unlock in your HAMLET account once your booking is confirmed, so plan your arrival from the airport once you have them.',
      },
      { type: 'h2', text: 'Nearby areas to compare' },
      {
        type: 'p',
        text: 'Shomolu, Gbagada and Ilupeju sit along Ikorodu Road and the Gbagada expressway, and Yaba is a good alternative if your work is in tech or on campuses.',
      },
    ],
    related: [
      { label: 'Shortlets in Ikeja', href: '/lagos/ikeja' },
      { label: 'Browse Ikeja shortlets', href: '/stays?area=Ikeja+GRA' },
      { label: 'Shortlets in Shomolu', href: '/lagos/shomolu' },
      { label: 'Verification and safety', href: '/safety' },
    ],
  },
  {
    slug: 'shortlets-in-shomolu-gbagada-ilupeju-lagos-guide',
    title: 'Shortlets in Shomolu & Gbagada',
    description:
      'A guide to shortlets in Shomolu, Gbagada and Ilupeju on the Lagos Mainland, with central Ikorodu Road and Gbagada expressway access across the city.',
    category: 'Lagos areas',
    datePublished: '2026-11-29',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'Shomolu, Gbagada and Ilupeju sit in the middle of the Lagos Mainland, with central access to Ikorodu Road and the Gbagada expressway. That makes them a practical base if you are moving across the city during your trip.',
      },
      { type: 'h2', text: 'What the Shomolu area covers' },
      {
        type: 'ul',
        items: ['Palmgrove', 'Onipanu', 'Gbagada', 'Ilupeju'],
      },
      { type: 'h2', text: 'Who a shortlet here suits' },
      {
        type: 'ul',
        items: [
          'Guests who want a central Mainland base with road access across Lagos.',
          'Business visitors with meetings in different parts of the Mainland.',
          'Travellers who prefer a residential area away from the busiest districts.',
        ],
      },
      { type: 'h2', text: 'What to check before you book' },
      {
        type: 'ul',
        items: [
          'Backup power: 24/7 estate supply, an inverter or a generator should be listed.',
          'Wi-Fi and air conditioning in the amenities.',
          'The verification status and the house rules.',
          'The full price, with cleaning and the refundable caution deposit shown separately.',
        ],