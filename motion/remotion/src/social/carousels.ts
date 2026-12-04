/* Carousel content. Every claim matches HAMLET's site, pricing contract and partner workspace. */

export type Slide =
  | { kind: "cover"; kicker: string; title: string; accent: string; photo: string; sub?: string }
  | { kind: "point"; n?: string; tag?: string; title: string; body: string; bullets?: string[]; tone?: "warn" | "good"; photo?: string }
  | { kind: "cta"; title: string; accent: string; body: string; button: string; url: string; fine?: string };

export type Carousel = { id: string; name: string; theme: "dark" | "light"; slides: Slide[] };

export const CAROUSELS: Carousel[] = [
  {
    id: "spot-fake",
    name: "Guests · How to spot a fake shortlet listing",
    theme: "dark",
    slides: [
      { kind: "cover", kicker: "Guests, save this", title: "How to spot a", accent: "fake shortlet listing.", photo: "penthouse.jpg", sub: "Before you send a kobo." },
      { kind: "point", n: "1", tone: "warn", tag: "Red flag", title: "“Send a deposit to confirm.”", body: "Money is asked for before anyone has confirmed the dates or shown you the place is real." },
      { kind: "point", n: "2", tone: "warn", tag: "Red flag", title: "Photos, but no proof.", body: "Beautiful pictures, yet nobody can say who owns the flat or who is allowed to let it." },
      { kind: "point", n: "3", tone: "warn", tag: "Red flag", title: "“Pay now or lose it.”", body: "Pressure to transfer quickly, to a personal account, with no booking record." },
      { kind: "point", tone: "good", tag: "On HAMLET", title: "Checked before it goes live.", body: "Every listing passes four checks:", bullets: ["Ownership or tenancy rights", "Permission to let", "The person behind the listing", "An on-site visit: photos, backup power, address"] },
      { kind: "point", tone: "good", tag: "On HAMLET", title: "You pay nothing until the host says yes.", body: "Then you pay through Paystack inside your account. Your exact address and arrival guide unlock once the stay is confirmed." },
      { kind: "cta", title: "Book Lagos", accent: "without the gamble.", body: "Verified stays. Simple booking.", button: "Find your stay", url: "hamlet.rest" },
    ],
  },
  {
    id: "ready-to-list",
    name: "Owners · What to have ready before you list",
    theme: "light",
    slides: [
      { kind: "cover", kicker: "Owners, save this", title: "Listing on HAMLET?", accent: "Have these ready.", photo: "hero-sample-bedroom.jpg", sub: "Then it takes a few minutes to submit." },
      { kind: "point", n: "1", title: "A short brief.", body: "Describe the place like you would to a friend: bedrooms, bathrooms, how many guests, what's included. Horatio turns it into your listing draft." },
      { kind: "point", n: "2", title: "Good photos.", body: "Shoot in daylight, every room, straight from your phone. HAMLET optimises them and turns them the right way up. Pick a strong cover." },
      { kind: "point", n: "3", title: "Your price and charges.", body: "Your nightly rate, plus a cleaning fee and a refundable caution deposit if you charge them. Our guest service fee is added on top of your rate, not taken out of it." },
      { kind: "point", n: "4", title: "House rules and dates.", body: "Your house rules, the first date you're available, and who keeps the calendar up to date." },
      { kind: "point", n: "5", title: "Proof you can let it.", body: "Ownership or title evidence, or a signed management mandate from the owner. HAMLET checks this before any listing goes live." },
      { kind: "cta", title: "Got everything?", accent: "List today.", body: "Write the brief, add photos, submit for review.", button: "List your property", url: "hamlet.rest/partners/apply" },
    ],
  },
  {
    id: "front-desk",
    name: "Managers · Your new front desk",
    theme: "dark",
    slides: [
      { kind: "cover", kicker: "For property managers", title: "Six properties.", accent: "One front desk.", photo: "duplex.jpg", sub: "How managers run shortlets on HAMLET." },
      { kind: "point", n: "1", title: "Join as an authorised property manager.", body: "One partner account for every home you look after." },
      { kind: "point", n: "2", title: "Add each property with its mandate.", body: "Upload the owner's signed management mandate. That's how HAMLET knows you're allowed to let it." },
      { kind: "point", n: "3", title: "Let Horatio draft the listings.", body: "Describe each property in your own words. Horatio fills the form and lists anything still missing." },
      { kind: "point", n: "4", title: "Run it all in one workspace.", body: "Requests, availability, bookings and earnings for every property, in one place.", bullets: ["Accept or decline requests", "Keep every calendar current", "Guests pay through HAMLET before a booking is confirmed"] },
      { kind: "cta", title: "One workspace.", accent: "Every property.", body: "Every property is visited and checked before it goes live.", button: "Add your first property", url: "hamlet.rest/partners/apply" },
    ],
  },
  {
    id: "agents-credited",
    name: "Agents · How agents get credited",
    theme: "light",
    slides: [
      { kind: "cover", kicker: "For agents", title: "Your clients ask.", accent: "You get credited.", photo: "living-1.jpg", sub: "How closing agents work on HAMLET." },
      { kind: "point", n: "1", title: "Join as a closing agent.", body: "Your partner workspace opens with Share & Studio, HAMLET's share engine." },
      { kind: "point", n: "2", title: "Pick verified stays to share.", body: "Choose from approved stays whose owners have opened them to the partner network." },
      { kind: "point", n: "3", title: "Share it your way.", body: "A branded property card with your name, a QR code, or straight to WhatsApp. Every link carries your own tracking code." },
      { kind: "point", n: "4", title: "Client books, you're credited.", body: "When a booking made through your link is completed, your commission is recorded in your ledger. It's paid from HAMLET's fee, so the owner's rate stays whole." },
      { kind: "point", tag: "Bonus", tone: "good", title: "Invite other partners.", body: "Bring owners, managers and agents to HAMLET, and you can earn referral rewards on their completed bookings for 90 days." },
      { kind: "cta", title: "Share stays.", accent: "Get credited.", body: "Join HAMLET as a closing agent.", button: "Start sharing", url: "hamlet.rest/partners/apply", fine: "Commission and referral rewards apply to eligible, completed bookings under HAMLET's partner rules. Estimates are not guaranteed payouts." },
    ],
  },
  {
    id: "which-partner",
    name: "Partners · Which partner are you?",
    theme: "dark",
    slides: [
      { kind: "cover", kicker: "Partner with HAMLET", title: "Owner, manager", accent: "or agent?", photo: "hero-sample-lounge.jpg", sub: "Find your way in." },
      { kind: "point", tag: "Property owner", title: "You own the home.", body: "List it, set your price and choose who stays.", bullets: ["Accept or decline every request", "Fee added on top of your rate", "Address private until the guest pays"] },
      { kind: "point", tag: "Authorised property manager", title: "You manage for owners.", body: "Add each property with its signed mandate and run them all from one workspace.", bullets: ["Every property in one place", "Horatio drafts each listing", "Guests pay through HAMLET"] },
      { kind: "point", tag: "Closing agent", title: "You find the guests.", body: "Share verified stays with your own tracked link and get credited for the bookings you close.", bullets: ["Branded cards and QR codes", "Share on WhatsApp in a tap", "Commission recorded in your ledger"] },
      { kind: "point", tone: "good", tag: "Everyone", title: "One account. One standard.", body: "Owners, managers, operators and agents use the same partner account, and every listing is checked before it goes live." },
      { kind: "cta", title: "Find your way in.", accent: "Partner with us.", body: "Choose your role when you sign up.", button: "Partner with HAMLET", url: "hamlet.rest/partners/apply", fine: "Commission and referral rewards apply to eligible, completed bookings under HAMLET's partner rules." },
    ],
  },
];
