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
    slug: 'what-happens-after-you-request-a-lagos-shortlet',
    title: 'What Happens After You Request a Shortlet',
    description:
      'Step by step: what happens after you send a shortlet request in Lagos, from host confirmation to the 2-hour Paystack payment window and booking confirmation.',
    category: 'Booking guide',
    datePublished: '2026-12-21',
    readingMinutes: 3,
    body: [
      {
        type: 'p',
        text: 'Sending a request is not the same as booking. Knowing what happens next helps you plan, especially if you are booking close to your travel dates.',
      },
      { type: 'h2', text: 'Step 1: you send a request' },
      {
        type: 'p',
        text: 'You choose your dates and guest count, review the itemised amount and submit the request. No payment is taken at this stage and the reservation is not confirmed.',
      },
      { type: 'h2', text: 'Step 2: the host confirms' },
      {
        type: 'p',
        text: 'The host or authorised partner checks availability and accepts the request. The payment window only begins after acceptance.',
      },
      { type: 'h2', text: 'Step 3: you pay within 2 hours' },
      {
        type: 'p',
        text: 'You have 2 hours to pay through Paystack inside your HAMLET account. You can ask the host once for a 30-minute extension. If the hold goes unpaid it expires automatically and the dates are released.',
      },
      { type: 'h2', text: 'Step 4: HAMLET verifies the payment' },
      {
        type: 'p',
        text: 'Your booking is confirmed only after HAMLET verifies the Paystack payment. The exact address and arrival guide then unlock in your account.',
      },
      { type: 'h2', text: 'If your plans change' },
      {
        type: 'p',
        text: 'Unpaid requests can be cancelled free of charge. Paid bookings follow the cancellation terms shown on your reservation.',
      },
    ],
    related: [
      { label: 'Pay only after the host confirms', href: '/pay-after-host-confirms' },
      { label: 'How HAMLET works', href: '/how-it-works' },
      { label: 'Booking FAQs', href: '/faqs' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'book-a-lagos-shortlet-safely',
    title: 'Booking a Lagos Shortlet Safely',
    description:
      'Simple habits for booking a Lagos shortlet safely: pay only inside your account, check the listing source and badge, read the rules and report problems.',
    category: 'Trust and safety',
    datePublished: '2026-12-20',
    readingMinutes: 3,
    body: [
      {
        type: 'p',
        text: 'Most bookings go smoothly, and a few habits make them smoother still. Here are the ones that matter most when you book a shortlet in Lagos.',
      },
      { type: 'h2', text: 'Pay only inside your account' },
      {
        type: 'p',
        text: 'Pay only through the Paystack checkout opened inside your HAMLET account. Never send money directly to a host or agent, and never pay outside the platform, because your booking and caution deposit are protected only inside your account.',
      },
      { type: 'h2', text: 'Check the source and the badge' },
      {
        type: 'p',
        text: 'Look at where a listing comes from and any verification badge or status shown. The “Verified by HAMLET” badge is reserved for HAMLET-onboarded listings with all four recorded checks complete.',
      },
      { type: 'h2', text: 'Read before you request' },
      {
        type: 'ul',
        items: [
          'The amenities list, including backup power and security amenities.',
          'The guest limit and the house rules.',
          'The itemised price, cleaning charge and caution deposit.',
        ],
      },
      { type: 'h2', text: 'Know what confirms a booking' },
      {
        type: 'p',
        text: 'A request is not a reservation. The host confirms first, then you pay within 2 hours, and your booking is confirmed once HAMLET verifies the payment.',
      },
      { type: 'h2', text: 'Report anything that is wrong' },
      {
        type: 'p',
        text: 'If the apartment is not as described, report it from My Account under Report Issue. In an emergency, contact local emergency services first.',
      },
    ],
    related: [
      { label: 'Safety and verification', href: '/safety' },
      { label: 'Fees and pricing', href: '/fees' },
      { label: 'Booking FAQs', href: '/faqs' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'how-hamlet-verifies-shortlets-four-checks',
    title: 'How HAMLET Verifies a Shortlet',
    description:
      'What the four HAMLET checks cover (ownership, identity, authority to list and a physical inspection) and how to read the verification badge on a listing.',
    category: 'Trust and safety',
    datePublished: '2026-12-19',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'Trust is the first question most guests have about a shortlet. Can you be sure the apartment exists, that the person renting it out is who they say they are, and that it matches the photos? Here is what HAMLET checks, and how to read the result on a listing.',
      },
      { type: 'h2', text: 'The four checks' },
      {
        type: 'ul',
        items: [
          'Ownership: the title or deed is checked.',
          'Identity: the host’s government ID is verified.',
          'Authority to list: ownership or a signed mandate is confirmed.',
          'Physical inspection: photos, backup power and the address are verified on-site.',
        ],
      },
      { type: 'h2', text: 'What the badge means' },
      {
        type: 'p',
        text: 'The “Verified by HAMLET” badge is reserved for HAMLET-onboarded listings where all four recorded checks are complete. Some listings come from partner catalogues, such as RayProp-sourced listings, and are not presented as having completed the four-check review. Always look at the source and any badge or status shown on the listing itself.',
      },
      { type: 'h2', text: 'Why the inspection matters' },
      {
        type: 'p',
        text: 'Photos can flatter an apartment. During the physical inspection, the photos, the backup power and the address are verified on-site, which is why the amenities list on an onboarded listing is worth trusting.',
      },
      { type: 'h2', text: 'What you can still do yourself' },
      {
        type: 'ul',
        items: [
          'Read the amenities list and the house rules before you request.',
          'Pay only through Paystack inside your HAMLET account, never to a host directly.',
          'If the apartment is not as described, report it from My Account under Report Issue.',
        ],
      },
    ],
    related: [
      { label: 'Safety and verification', href: '/safety' },
      { label: 'Booking FAQs', href: '/faqs' },
      { label: 'How HAMLET works', href: '/how-it-works' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'check-in-and-check-out-lagos-shortlet-guide',
    title: 'Lagos Shortlet Check-In and Check-Out',
    description:
      'How check-in and check-out work for a Lagos shortlet: when the address unlocks, what to compare on arrival, house rules and how the caution deposit is returned.',
    category: 'Booking guide',
    datePublished: '2026-12-18',
    readingMinutes: 3,
    body: [
      {
        type: 'p',
        text: 'Arrival and departure are the two moments of a stay where small details count. Here is how they work for a shortlet booked on HAMLET.',
      },
      { type: 'h2', text: 'Before you arrive' },
      {
        type: 'p',
        text: 'The exact address and arrival guide unlock in your HAMLET account once your booking is confirmed. Check them in advance so you know where you are going and how to get in.',
      },
      { type: 'h2', text: 'When you arrive' },
      {
        type: 'ul',
        items: [
          'Compare the apartment with the listing photos and amenities.',
          'Note anything that is missing or not working.',
          'Report problems straight away from My Account under Report Issue.',
        ],
      },
      { type: 'h2', text: 'During your stay' },
      {
        type: 'p',
        text: 'Follow the house rules and stay within the guest limit. Unauthorised parties are not allowed.',
      },
      { type: 'h2', text: 'At check-out' },
      {
        type: 'p',
        text: 'Leave the apartment as you found it. The refundable caution deposit is itemised separately from the accommodation price, and it is returned after the check-out inspection under the booking’s inspection terms.',
      },
    ],
    related: [
      { label: 'How HAMLET works', href: '/how-it-works' },
      { label: 'Fees and pricing', href: '/fees' },
      { label: 'Booking FAQs', href: '/faqs' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'paying-for-a-lagos-shortlet-from-abroad',
    title: 'Paying for a Lagos Shortlet From Abroad',
    description:
      'Booking from abroad? How USD, GBP and EUR quotes work, why you pay in naira through Paystack, and what to know about foreign cards before you book.',
    category: 'Booking guide',
    datePublished: '2026-12-17',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'If you are booking a Lagos shortlet from the UK, the US, Europe or anywhere else, the main question is usually money. In what currency do you pay, and what will it cost on your card? This is how it works on HAMLET.',
      },
      { type: 'h2', text: 'Quotes in your currency' },
      {
        type: 'p',
        text: 'Eligible international quotes can be shown in USD, GBP or EUR. The figure is the naira total divided by HAMLET’s active reference exchange rate, and HAMLET adds no exchange-rate markup, margin or fee to it.',
      },
      { type: 'h2', text: 'You pay in naira' },
      {
        type: 'p',
        text: 'The displayed equivalent is for reference and is valid for 30 minutes. If it expires, you will see a refreshed figure, but the naira amount you pay does not change with it. Payment is processed through Paystack and charged in Nigerian naira.',
      },
      { type: 'h2', text: 'What about foreign cards?' },
      {
        type: 'p',
        text: 'If you pay with a foreign-issued card, the conversion is applied by your card issuer or the payment route, not by HAMLET, so the rate and any charges may differ from the displayed equivalent. Acceptance depends on the payment method shown at checkout and your bank’s international settings, so HAMLET cannot guarantee that every foreign card will work.',
      },
      { type: 'h2', text: 'Keep the order of steps in mind' },
      {
        type: 'ul',
        items: [
          'Sending a request does not charge you.',
          'The host confirms first, then you have 2 hours to pay through Paystack.',
          'Your booking is confirmed once the payment is verified.',
          'Never transfer money directly to a host or agent.',
        ],
      },
    ],
    related: [
      { label: 'International currency quotes', href: '/foreign-card-payment' },
      { label: 'Fees and pricing', href: '/fees' },
      { label: 'Pay only after the host confirms', href: '/pay-after-host-confirms' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'what-to-do-if-your-lagos-shortlet-is-not-as-described',
    title: 'If Your Shortlet Is Not as Described',
    description:
      'What to do if your Lagos shortlet does not match its listing: where to report the problem, what to note down and when to contact emergency services first.',
    category: 'Trust and safety',
    datePublished: '2026-12-16',
    readingMinutes: 3,
    body: [
      {
        type: 'p',
        text: 'It does not happen often, but if an apartment is not what the listing promised, you want a clear plan. Here is what to do.',
      },
      { type: 'h2', text: 'Safety comes first' },
      {
        type: 'p',
        text: 'In an emergency, contact local emergency services first. Everything else can wait until you are safe.',
      },
      { type: 'h2', text: 'Report it straight away' },
      {
        type: 'p',
        text: 'Go to My Account and choose Report Issue so the HAMLET operations team can follow up. Reporting early matters, because it is easier to sort out while you are still at the apartment.',
      },
      { type: 'h2', text: 'What to note down' },
      {
        type: 'ul',
        items: [
          'What the listing said and what you found instead.',
          'Which amenities, such as Wi-Fi, air conditioning or backup power, are missing or not working.',
          'The time you arrived and when you reported it.',
        ],
      },
      { type: 'h2', text: 'Keep everything inside your account' },
      {
        type: 'p',
        text: 'Do not settle anything by sending money directly to a host or agent. Keep payments and messages inside your HAMLET account so your booking and caution deposit stay protected.',
      },
      { type: 'h2', text: 'Check before you book next time' },
      {
        type: 'p',
        text: 'The listing source, any verification badge or status, the amenities list and the house rules are the best clues before you request.',
      },
    ],
    related: [
      { label: 'Safety and verification', href: '/safety' },
      { label: 'Booking FAQs', href: '/faqs' },
      { label: 'Legal, privacy and cancellations', href: '/legal' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'how-to-read-a-lagos-shortlet-listing',
    title: 'How to Read a Lagos Shortlet Listing',
    description:
      'A quick guide to reading a Lagos shortlet listing: the source and badge, amenities, guest limit, house rules, fees and caution deposit, before you request.',
    category: 'Booking guide',
    datePublished: '2026-12-15',
    readingMinutes: 3,
    body: [
      {
        type: 'p',
        text: 'A good listing tells you most of what you need before you send a request. Here is what to look at, and in what order.',
      },
      { type: 'h2', text: 'Source and verification status' },
      {
        type: 'p',
        text: 'Check where the listing comes from and whether it carries a verification badge or status. The “Verified by HAMLET” badge appears only on HAMLET-onboarded listings with all four recorded checks complete.',
      },
      { type: 'h2', text: 'Amenities' },
      {
        type: 'p',
        text: 'Wi-Fi and air conditioning are included where listed, and backup power (24/7 estate supply, inverter or generator) is shown under amenities. If something matters to you, look for it by name rather than assuming.',
      },
      { type: 'h2', text: 'Guest limit and house rules' },
      {
        type: 'p',
        text: 'The guest limit is firm and unauthorised parties are not allowed. House rules also tell you what the host expects during your stay.',
      },
      { type: 'h2', text: 'Price and charges' },
      {
        type: 'ul',
        items: [
          'The nightly rate includes HAMLET’s 20% guest service fee, so it is not added again at checkout.',
          'Any cleaning or turnover charge is shown separately before you request.',
          'The refundable caution deposit is itemised separately and reviewed after check-out.',
        ],
      },
      { type: 'h2', text: 'Then send your request' },
      {
        type: 'p',
        text: 'Sending a request does not charge you. Once the host confirms your dates you have 2 hours to pay through Paystack.',
      },
    ],
    related: [
      { label: 'Fees and pricing', href: '/fees' },
      { label: 'Safety and verification', href: '/safety' },
      { label: 'Booking FAQs', href: '/faqs' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'family-and-group-shortlets-in-lagos',
    title: 'Family and Group Shortlets in Lagos',
    description:
      'Travelling with family or friends? How to choose a Lagos shortlet for a group: guest limits, house rules, amenities and what to confirm before you pay.',
    category: 'Planning',
    datePublished: '2026-12-14',
    readingMinutes: 3,
    body: [
      {
        type: 'p',
        text: 'A shortlet is a whole apartment, which is why many families and groups prefer it to booking several hotel rooms. A little planning up front keeps the stay smooth for everyone.',
      },
      { type: 'h2', text: 'Start with the guest limit' },
      {
        type: 'p',
        text: 'Each listing states a guest limit, and bookings must stay within it. Unauthorised parties are not allowed, so count everyone who will sleep or stay over and choose a listing that fits.',
      },
      { type: 'h2', text: 'Read the house rules together' },
      {
        type: 'p',
        text: 'House rules are shown on the listing. If you have children, older relatives or a late arrival, check the rules before you request rather than after you arrive.',
      },
      { type: 'h2', text: 'Check the amenities that matter to a group' },
      {
        type: 'ul',
        items: [
          'Bedrooms and bathrooms, shown on each listing.',
          'Air conditioning and Wi-Fi, where listed.',
          'Backup power, listed under amenities.',
        ],
      },
      { type: 'h2', text: 'Pick the area for your plans' },
      {
        type: 'p',
        text: 'Island and mainland areas feel quite different, so choose where most of your plans are, then read the area guide for that part of Lagos.',
      },
      { type: 'h2', text: 'Agree who pays' },
      {
        type: 'p',
        text: 'Whoever books pays through Paystack inside their HAMLET account within 2 hours of the host confirming. Decide how to split the cost before you send the request, and never pay anyone outside your account.',
      },
    ],
    related: [
      { label: 'Lagos area guides', href: '/lagos' },
      { label: 'Booking FAQs', href: '/faqs' },
      { label: 'Pay only after the host confirms', href: '/pay-after-host-confirms' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'which-lagos-area-should-you-stay-in',
    title: 'Which Lagos Area Should You Stay In?',
    description:
      'Choosing a Lagos area for your shortlet? A quick comparison of Victoria Island, Ikoyi, Lekki, Ajah, Yaba, Surulere, Shomolu and Ikeja by what each suits.',
    category: 'Planning',
    datePublished: '2026-12-13',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'The best area depends on what you are in Lagos to do. Here is a short comparison of the areas HAMLET covers, with a link to each full guide.',
      },
      { type: 'h2', text: 'Lagos Island and Lekki' },
      {
        type: 'ul',
        items: [
          'Victoria Island: a central Island base for business districts, meetings, dining and events.',
          'Ikoyi: a residential Island option close to Victoria Island and Lagos Island destinations.',
          'Lekki: a broad Island corridor with residential estates, dining, retail and leisure options.',
          'Ajah: a longer-stay option along the eastern Lekki corridor, with varied residential communities.',
        ],
      },
      { type: 'h2', text: 'The Mainland' },
      {
        type: 'ul',
        items: [
          'Yaba: a Mainland base around education, technology, markets and local business activity.',
          'Surulere: a central Mainland area with residential streets, local commerce and sports venues.',
          'Shomolu: a cluster of Mainland neighbourhoods connecting residential areas with major city routes.',
          'Ikeja: a Mainland option for airport plans, government and corporate appointments, and northern Lagos destinations.',
        ],
      },
      { type: 'h2', text: 'How to decide' },
      {
        type: 'p',
        text: 'Start from where you will spend most of your days: a business district, a campus, a family home or the airport. Pick the area closest to that, then compare listings on amenities, guest limit and house rules.',
      },
    ],
    related: [
      { label: 'All Lagos area guides', href: '/lagos' },
      { label: 'Lagos Island vs mainland', href: '/blog/lagos-island-vs-mainland-shortlets' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'remote-work-from-a-lagos-shortlet',
    title: 'Working Remotely From a Lagos Shortlet',
    description:
      'Planning to work from a Lagos shortlet? What to check for Wi-Fi, backup power and air conditioning, and how to choose an area that suits your routine.',
    category: 'Planning',
    datePublished: '2026-12-12',
    readingMinutes: 3,
    body: [
      {
        type: 'p',
        text: 'More visitors now combine work with a stay in Lagos. A shortlet gives you your own space to take calls and focus, as long as the basics are in place before you book.',
      },
      { type: 'h2', text: 'Look for the essentials by name' },
      {
        type: 'ul',
        items: [
          'Wi-Fi: included where listed, so confirm it on the listing.',
          'Backup power: 24/7 estate supply, inverter or generator, shown under amenities.',
          'Air conditioning: included where listed.',
        ],
      },
      { type: 'h2', text: 'Ask before you pay' },
      {
        type: 'p',
        text: 'If a detail is not clear on the listing, check it before you pay. For HAMLET-onboarded listings, the physical inspection verifies the photos, backup power and address on-site.',
      },
      { type: 'h2', text: 'Choose the area for your routine' },
      {
        type: 'p',
        text: 'Meetings on Lagos Island call for a different base than work on the mainland. The area guides explain how each part of the city differs, so you can pick the one closest to where you will spend your days.',
      },
      { type: 'h2', text: 'If something is not as described' },
      {
        type: 'p',
        text: 'Report it from My Account under Report Issue and the HAMLET operations team will follow up.',
      },
    ],
    related: [
      { label: 'Backup power in Lagos shortlets', href: '/blog/backup-power-in-lagos-shortlets' },
      { label: 'Lagos area guides', href: '/lagos' },
      { label: 'Booking FAQs', href: '/faqs' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
    ],
  },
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
          'Check the listing source and any verification badge or status shown. “Verified by HAMLET” appears only when all four recorded checks are complete.',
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
      { label: 'Browse Lagos shortlets', href: '/stays' },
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
        text: 'The main worry with shortlets is trust. For HAMLET-onboarded listings, the review covers ownership, identity, authority to list and a physical inspection. The “Verified by HAMLET” badge appears only when all four recorded checks are complete. RayProp-sourced partner listings are not presented as having passed this review. Fees are clear too: the rate includes our 20% guest service fee and the caution deposit is itemised separately.',
      },
      { type: 'h2', text: 'How to choose' },
      {
        type: 'p',
        text: 'If you want space, privacy and a home setup, start by comparing listings that fit your needs. Check each listing’s source and any verification badge or status shown, then compare amenities, guest limit and house rules.',
      },
    ],
    related: [
      { label: 'Safety and verification', href: '/safety' },
      { label: 'How HAMLET works', href: '/how-it-works' },
      { label: 'Lagos area guides', href: '/lagos' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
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
        text: 'For HAMLET-onboarded listings, the physical inspection covers photos, backup power and the address. It is one of four review pillars, alongside ownership, identity and authority to list. RayProp-sourced partner listings come from a separate catalogue and are not presented as having passed HAMLET’s four-pillar review.',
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
      { label: 'Browse Lagos shortlets', href: '/stays' },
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
        text: 'The nightly rate includes our 20% guest service fee. Cleaning charges are shown clearly and the caution deposit is itemised separately and returned after the check-out inspection. If prices are shown in USD, GBP or EUR, they are display-only equivalents with no HAMLET markup, and you are charged in NGN.',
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
      { label: 'Browse Lagos shortlets', href: '/stays' },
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
          'The listing source and any verification badge or status shown, plus the house rules and guest limit.',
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
          'The listing source and any verification badge or status shown, plus the house rules and guest limit.',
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
          'The listing source and any verification badge or status shown.',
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
          'The listing’s source, any verification badge or status shown, and the house rules.',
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
          'The listing source and any verification badge or status shown, plus the house rules.',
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
          'The listing source and any verification badge or status shown, plus the house rules.',
          'The full price, with cleaning and the refundable caution deposit shown separately.',
        ],
      },
      { type: 'h2', text: 'Nearby areas to compare' },
      {
        type: 'p',
        text: 'Yaba is a short hop away for tech hubs and campuses, and Ikeja is the area to look at if you want to be convenient to Murtala Muhammed Airport and the corporate offices.',
      },
    ],
    related: [
      { label: 'Shortlets in Shomolu', href: '/lagos/shomolu' },
      { label: 'Browse Shomolu shortlets', href: '/stays?area=Shomolu' },
      { label: 'Shortlets in Ikeja', href: '/lagos/ikeja' },
      { label: 'Island vs Mainland guide', href: '/blog/lagos-island-vs-mainland-shortlets' },
    ],
  },
  {
    slug: 'shortlet-booking-questions-answered',
    title: 'Lagos Shortlet Booking FAQs',
    description:
      'Shortlet booking FAQs for Lagos: payment timing, check-in, cancellations, refunds, group stays and guest support.',
    category: 'Booking guide',
    datePublished: '2026-11-28',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'Booking a shortlet in a new city raises practical questions. Here are straight answers to the ones we hear most, based on how booking works on HAMLET.',
      },
      { type: 'h2', text: 'Am I charged when I send a request?' },
      {
        type: 'p',
        text: 'No. The host confirms your dates first. After that you have 2 hours to pay through Paystack, and your booking is confirmed once the payment is verified. If you need a little longer, you can ask the host once for 30 more minutes from My Bookings.',
      },
      { type: 'h2', text: 'Can I pay the owner directly?' },
      {
        type: 'p',
        text: 'No. Pay only through Paystack inside your HAMLET account, so your booking and caution deposit stay protected.',
      },
      { type: 'h2', text: 'How does check-in work?' },
      {
        type: 'p',
        text: 'Arrival and check-in details unlock in your HAMLET account once your booking is confirmed.',
      },
      { type: 'h2', text: 'Can I cancel and get a refund?' },
      {
        type: 'p',
        text: 'Unpaid requests can be cancelled free of charge. Paid bookings follow the cancellation terms shown on your reservation, so read them before you pay.',
      },
      { type: 'h2', text: 'Can I book for a family or a group?' },
      {
        type: 'p',
        text: 'Yes, within the stated guest limit for the stay. Unauthorised parties are not allowed, so check the house rules first.',
      },
      { type: 'h2', text: 'What if the apartment is not as described?' },
      {
        type: 'p',
        text: 'Report it straight away from My Account under Report Issue so the HAMLET operations team can follow up. In an emergency, contact local emergency services first.',
      },
    ],
    related: [
      { label: 'Full booking FAQs', href: '/faqs' },
      { label: 'How HAMLET works', href: '/how-it-works' },
      { label: 'Legal, privacy and cancellations', href: '/legal' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'how-to-book-a-verified-shortlet-in-lagos',
    title: 'How to Book a Shortlet in Lagos',
    description:
      'What to check before booking a Lagos shortlet: listing details, fees, power backup, deposits and payment steps.',
    category: 'Booking guide',
    datePublished: '2026-11-26',
    readingMinutes: 5,
    body: [
      {
        type: 'p',
        text: 'Booking a shortlet in Lagos should be simple, but photos that do not match the apartment, surprise fees and unclear payment terms are common complaints. This guide covers what to look for before you commit, and how booking works on HAMLET.',
      },
      { type: 'h2', text: '1. Choose the right part of Lagos first' },
      {
        type: 'p',
        text: 'Traffic shapes every trip in Lagos, so location matters more than the apartment itself. Lagos Island areas such as Victoria Island, Ikoyi and Lekki suit business travel and short city breaks. Mainland areas such as Yaba, Surulere and Ikeja suit tech work, campuses and airport access. Pick the area closest to where you will spend most of your time.',
      },
      { type: 'h2', text: '2. Check the listing source and verification status' },
      {
        type: 'p',
        text: 'A good listing is more than nice photos. HAMLET’s physical inspection applies to HAMLET-onboarded listings; the “Verified by HAMLET” badge appears only when all four recorded checks are complete. RayProp-sourced partner listings are identified by source and are not presented as having passed that review. Check the listing details and house rules before you request.',
      },
      { type: 'h2', text: '3. Ask about power and connectivity' },
      {
        type: 'p',
        text: 'Backup power is one of the biggest factors in how comfortable a stay in Lagos is. Check whether the apartment has estate supply, an inverter or a generator, and whether Wi-Fi and air conditioning are included. Each HAMLET stay lists these under its amenities.',
      },
      { type: 'h2', text: '4. Understand the full price' },
      {
        type: 'p',
        text: 'Compare the total cost, not just the nightly rate. Look for these items:',
      },
      {
        type: 'ul',
        items: [
          'The nightly rate, and whether service fees are already included. On HAMLET the displayed rate includes the 20% service fee.',
          'Any cleaning or turnover charge, shown as a separate line.',
          'The refundable caution deposit, itemised separately and returned after the check-out inspection.',
        ],
      },
      { type: 'h2', text: '5. Request first, pay when the host confirms' },
      {
        type: 'p',
        text: 'On HAMLET, sending a request does not charge you. Once the partner confirms your dates, you have 2 hours to pay securely through Paystack from your account. The stay is confirmed when the payment is verified, and the exact address and arrival guide unlock in your account.',
      },
      { type: 'h2', text: '6. Know what to do if something is wrong' },
      {
        type: 'p',
        text: 'If the apartment is not as described, report it straight away from your booking so the operations team can follow up. Keep your photos and messages in case you need them.',
      },
    ],
    related: [
      { label: 'Browse Lagos shortlets', href: '/stays' },
      { label: 'How HAMLET works', href: '/how-it-works' },
      { label: 'Explore Lagos areas', href: '/lagos' },
      { label: 'Booking FAQs', href: '/faqs' },
    ],
  },
  {
    slug: 'lagos-island-vs-mainland-shortlets',
    title: 'Lagos Island vs Mainland Shortlets',
    description:
      'Compare shortlets on Lagos Island and Mainland, including Victoria Island, Lekki, Yaba and Ikeja, to choose your base.',
    category: 'Lagos areas',
    datePublished: '2026-11-19',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'The first decision when booking a shortlet in Lagos is not the apartment, it is the side of the city. Lagos Island and the Mainland feel different, and the right choice depends on where you need to be each day.',
      },
      { type: 'h2', text: 'Lagos Island: business, dining and quieter estates' },
      {
        type: 'ul',
        items: [
          'Victoria Island: business districts, conferences, embassies and city dining.',
          'Ikoyi and Banana Island: quiet residential apartments and penthouses with controlled estate access.',
          'Lekki Phase 1 and Oniru: serviced apartments near dining, retail and waterfront venues.',
          'Ajah: spacious duplexes and apartments suited to family and extended stays.',
        ],
      },
      { type: 'h2', text: 'Lagos Mainland: tech, campuses, airport and local life' },
      {
        type: 'ul',
        items: [
          'Yaba: tech hubs, campuses and fast Third Mainland Bridge access to Lagos Island.',
          'Surulere: tree-lined avenues, creative studios and central Mainland–Island links.',
          'Shomolu, Gbagada and Ilupeju: central Ikorodu Road and Gbagada expressway access across Lagos.',
          'Ikeja and the northern Mainland: convenient to Murtala Muhammed Airport, corporate offices and gated GRAs.',
        ],
      },
      { type: 'h2', text: 'How to choose' },
      {
        type: 'p',
        text: 'Start from your daily destination. If your meetings, events or restaurants are on the Island, staying there saves you from crossing the city every day. If you are working with a tech team, visiting a campus or flying out of the airport, the Mainland is often the more practical base. For family trips and longer stays, look at areas with larger apartments and duplexes.',
      },
      {
        type: 'p',
        text: 'Whichever side you pick, check the amenities for backup power and Wi-Fi, and read the house rules before you request. Listings and their source and verification details vary by area, so check each listing and confirm availability before requesting. Browse the current catalogue from our Lagos guide.',
      },
    ],
    related: [
      { label: 'Lagos neighbourhood guide', href: '/lagos' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
      { label: 'Shortlets in Yaba', href: '/lagos/yaba' },
      { label: 'Shortlets in Victoria Island', href: '/lagos/victoria-island' },
    ],
  },
  {
    slug: 'shortlet-fees-and-caution-deposits-in-lagos',
    title: 'Lagos Shortlet Fees Explained',
    description:
      'What you pay for a Lagos shortlet: nightly rate, service fee, cleaning charge, refundable caution deposit and currency conversion, and how to avoid surprises.',
    category: 'Pricing',
    datePublished: '2026-11-12',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'Hidden fees are one of the most common worries when booking a shortlet. Knowing what each charge is for makes it easy to compare listings fairly. Here is how pricing works on HAMLET.',
      },
      { type: 'h2', text: 'The nightly rate' },
      {
        type: 'p',
        text: 'The nightly price you see already includes HAMLET’s 20% service fee. No extra service fee is added at checkout, so the number on the listing is the number you compare.',
      },
      { type: 'h2', text: 'Cleaning and turnover' },
      {
        type: 'p',
        text: 'When a stay has a cleaning or turnover charge, it is shown as its own line before you send a request, not buried in the nightly rate.',
      },
      { type: 'h2', text: 'The caution deposit' },
      {
        type: 'p',
        text: 'A caution deposit is a refundable amount held against damage or breakages. On HAMLET it is itemised separately from the stay price and returned after the check-out inspection. Always check the deposit amount and return terms on the listing before you request.',
      },
      { type: 'h2', text: 'Paying from abroad' },
      {
        type: 'p',
        text: 'If you are booking from outside Nigeria, prices can be shown in USD, GBP or EUR as a display-only equivalent with no HAMLET markup. You are charged in naira, and your own bank or card issuer may apply its own conversion or card fee.',
      },
      { type: 'h2', text: 'When you actually pay' },
      {
        type: 'ul',
        items: [
          'Sending a request does not charge you.',
          'When the partner accepts, you have 2 hours to pay from your account.',
          'You pay through Paystack, and the stay is confirmed once the payment is verified.',
        ],
      },
      {
        type: 'p',
        text: 'Unpaid requests can be cancelled free of charge. Paid bookings follow the cancellation terms shown on your reservation.',
      },
    ],
    related: [
      { label: 'How HAMLET works', href: '/how-it-works' },
      { label: 'Booking FAQs', href: '/faqs' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
    ],
  },
  {
    slug: 'what-to-look-for-in-a-lagos-shortlet-for-business-travel',
    title: 'Business Trip Shortlets in Lagos',
    description:
      'Choosing a Lagos shortlet for business: compare location, power, Wi-Fi, access and booking terms before you request.',
    category: 'Travel tips',
    datePublished: '2026-11-05',
    readingMinutes: 4,
    body: [
      {
        type: 'p',
        text: 'A shortlet can be a better base than a hotel for a business trip: more space, a kitchen and a workspace. The details below help you pick one that supports your schedule.',
      },
      { type: 'h2', text: 'Pick the area around your meetings' },
      {
        type: 'p',
        text: 'Victoria Island is known for business districts, conferences and embassies. Ikeja suits trips built around corporate offices or the airport, and Yaba suits tech and campus visits. Staying close to where you will spend your days matters more than any amenity.',
      },
      { type: 'h2', text: 'Confirm power and Wi-Fi' },
      {
        type: 'p',
        text: 'Reliable power and internet decide whether you can work from the apartment. Check the amenities list for 24/7 estate supply, an inverter or a generator, and for Wi-Fi and air conditioning.',
      },
      { type: 'h2', text: 'Look at security and access' },
      {
        type: 'p',
        text: 'Many Lagos stays sit in gated estates with controlled access. Check the listed security amenities, the listing source and any verification badge or status shown, and read the house rules for visitors, which matter if you plan to host a meeting.',
      },
      { type: 'h2', text: 'Plan for longer stays' },
      {
        type: 'p',
        text: 'For a week or more, look for spacious apartments with a proper kitchen and workspace. Areas such as Ajah and Lekki have larger apartments and duplexes suited to extended stays.',
      },
      { type: 'h2', text: 'Book with a clear paper trail' },
      {
        type: 'p',
        text: 'Because the partner confirms your dates before you pay, you know the stay is available before any money moves. You pay within 2 hours of acceptance and can find your booking details and arrival guide in your account, which is handy for expense reports.',
      },
    ],
    related: [
      { label: 'Shortlets in Victoria Island', href: '/lagos/victoria-island' },
      { label: 'Shortlets in Ikeja', href: '/lagos/ikeja' },
      { label: 'Browse Lagos shortlets', href: '/stays' },
      { label: 'Verification and safety', href: '/safety' },
    ],
  },
];

export function getBlogPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find(post => post.slug === slug);
}

export function formatBlogDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
