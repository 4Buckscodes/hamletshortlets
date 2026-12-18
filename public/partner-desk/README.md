# The Partner Desk — HAMLET.REST

A ground-up reimagining of `hamlet.rest/partners`: the complete partner workspace for **Abdul-Rasheed**, rebuilt as a quiet-luxury hospitality command centre. It is a self-contained, interactive front-end prototype — no build step, no framework, no network calls.

It lives in the HAMLET app's `public/` directory, so it ships with the Next.js site at `/partner-desk/index.html`.

---

## Open it

**Live (once deployed from `main`):** `https://hamletshortlets.vercel.app/partner-desk/index.html`

**Option A — double-click `index.html`.**
Everything the page needs (styles, scripts, QR generator, photos, webfonts) is local and bundled. The webfonts are embedded as data URIs in `css/fonts-embedded.css`, so the typography stays intact even under `file://`.

**Option B — serve the folder.**

```powershell
# from inside public/partner-desk/
npx serve .          # or: python -m http.server 4173
```

Then visit `http://localhost:4173`.

Best viewed at 1440×900. Fully responsive down to 360px (the sidebar becomes an off-canvas drawer at ≤1080px).

---

## The concept

Most partner dashboards feel like generic admin panels: dark grey cards, a pill tab bar, a table. The Partner Desk treats a partner's workspace like the front desk of a well-run boutique hotel — **ink-blue and brass, cream paper, editorial serif headlines, calm spacing, and a single accent used with intent.**

Design tokens:

| Token | Value | Role |
| --- | --- | --- |
| Ink | `#07111f` / `#081425` | App background, sidebar |
| Surface | `#0e1f36` | Cards and panels |
| Cream | `#f2ede2` | Paper surfaces, primary text on dark |
| Brass / Gold | `#d4b268` / `#e7c984` | Primary actions, highlights, focus |
| Muted | `#9da8ba` | Secondary copy |

The bright cream surfaces — the Share & Studio card, flyer preview, referral card, deals calculator, calendar hosting note — act as "paper on the desk", giving the dark UI moments of contrast and warmth.

---

## What's inside

Eight sections, all reachable from the sidebar, the mobile drawer, or the ⌘/Ctrl-K command palette.

### 1. Overview `#/overview`
- Time-aware greeting, dynamic date, and the real account anchor: **1 listing · 1 live · 0 drafts · 0 in review · 0 requests awaiting reply**.
- Four stat cards: **Live on marketplace** (1 of 1), **Awaiting your reply** (0, "Inbox zero"), **Needs correction** (0; 0 drafts · 0 in review), and **Listing views** (last 30 days, 214). The pulse card toggles **7D ↔ 30D** (7D = 52 views, 30D = 214) with an interactive hover tooltip on the chart.
- **Your stay** card: real listing *Spacious Shortlet Apartment @Akoka*, with cover photo, specs, ₦48,000/night, ₦50,000 caution deposit, and live link to the real HAMLET page.
- Add, edit, submit-for-review, withdraw, delete, and toggle **partner-network sharing** on any listing. Editing a live stay updates its price across the desk.
- Mini calendar with real upcoming availability, next actions, and a recent activity feed.
- `+ Add a listing` opens a validated modal (title, area, type, beds, baths, guests, nightly rate, caution deposit, description). New listings start as **drafts**; submitting moves them to **In review**.

### 2. Share & Studio `#/studio`
- One stay, everywhere it belongs: **WhatsApp**, **Instagram (Story 9:16)**, **X (≤280 chars)**, and a print-ready **A5 Flyer with QR**.
- Four tones — **Warm, Breezy, Local, Polished** — rewrite the copy live; every word is editable in place. "Reset copy" restores the original.
- Live channel previews: a WhatsApp phone mock, an Instagram Story frame, an X post card, and a cream flyer with a scannable QR.
- Per-channel actions: copy the message, copy & open (WhatsApp / X), open Instagram, print the flyer, download the QR as a PNG/SVG.
- **Tracked links** per channel (UTM-tagged, with copy buttons) so shares through that link are attributed. Every copy/open is logged against the listing and raises the 30-day share count.
- All copy is generated from the listing's own data; prices and area are never hard-coded in the templates.

### 3. Performance `#/performance`
- Period switch **7D / 30D / 90D** driving all KPIs and the chart (deterministic sample analytics: views 52 / 214 / 431; saves 4 / 18 / 31; shares 3 / 12 / 19+).
- Views-over-time chart with hover tooltip and an accessible data table / legend.
- Traffic-source donut (Search, Direct, Social, Partner shares) with legend.
- Conversion funnel from Views → Saves → Shares → Booking requests.
- Insights card that links straight to Studio, plus a per-stay performance table.

### 4. Booking requests `#/requests`
- Tabs: **All / Needs reply / Upcoming / Archived** with live counts — inbox-zero in the truest, most honest sense (0 requests, 0 awaiting reply).
- Each tab has its own tailored empty state and a next-best action (open calendar, open Share & Studio), so the calm zero-state still tells the partner what to do next.
- A **What happens next** card explains the request → reply → confirmed-booking flow, and a shortcut turns on booking alerts in Profile. If requests ever exist in state, they render in the list and tab counts update.

### 5. Calendar `#/calendar`
- Month view seeded to today, with real open-night calculation: *open nights = nights remaining in month − blocked nights*, weekends included.
- **This weekend** quick-block and **Clear blocked** bulk actions, plus tap/click any future night to toggle it. Past nights and today are locked.
- Month navigation from the current month up to two years ahead (matching the booking window).
- Hosting note (cream paper card) and a mini calendar that can jump straight to a date or back to today.
- Blocked dates persist and feed back into the overview mini calendar.

### 6. Owner–agent deals `#/deals`
- **Partner network sharing** toggle for stays, explaining how vetted HAMLET partners pitch your listing.
- **Invite an owner or agent**: optional name → an editable preview of the invite message and the invite link (carrying your referral code), sent by **Copy invite** or **Send on WhatsApp**. Every invite lands in the pipeline as *Invited*, in one of three columns (Invited → In conversation → Deal agreed).
- **Commission calculator** on a cream paper card: nightly rate, nights, your commission % → your commission vs. owner's share. Clearly labelled *illustrative, before fees and taxes*.
- Activity feed for the deals section.

### 7. Earnings & referrals `#/earnings`
- Honest zero-balance state: **₦0.00** available, pending, and paid — nothing is fabricated.
- Explains how earnings will work once a booking is completed through a shared link, and what's needed to get paid (a verified payout account).
- Referral code **`HAM-AR7K2`** with copy button, shareable referral link, and referral stats (invited/joined — both 0).
- Ledger/payout history table showing the empty state, with a shortcut to Profile & payout.

### 8. Profile & payout `#/profile`
- Editable partner profile: display name, email, phone, city.
- Payout account form with real validation: bank select, **10-digit NUBAN** (spaces stripped automatically, input allows pasted formats), account name. Saving without a valid NUBAN shows inline errors; a saved account is stored locally and reflected in the sidebar identity and earnings checklist.
- Notification preferences (email and WhatsApp toggles) that persist.
- Workspace identity card with avatar initials, partner tier, and member-since date.

### Global chrome
- **⌘K / Ctrl-K command palette**: jump to any section, or run quick actions — Add a listing, Copy listing link, Share your stay, Open HAMLET marketplace, Message your concierge, Reset demo data.
- **Notifications popover** with unread badge, mark-all-read, and click-through targets.
- **Toasts** confirm every action; focus-trapped modals with Escape and backdrop dismissal, keyboard focus-visible rings, skip-to-content link, ARIA live regions, and `prefers-reduced-motion` support.
- **Sidebar footer** keeps the "Prototype · sample data" label and a **Reset demo data** button (confirmation modal) that restores the original seed state.

---

## Project structure

```
public/partner-desk/
├─ index.html                  App shell + script/CSS order
├─ README.md
├─ assets/
│  ├─ fonts/                   Newsreader (roman + italic), Hanken Grotesk (woff2)
│  ├─ images/                  Akoka stay photography (JPG, local)
│  └─ vendor/qrcode.js         Local QR code generator (no CDN)
├─ css/
│  ├─ base.css                 Tokens, chrome, primitives, modals, toasts
│  ├─ fonts-embedded.css       Data-URI @font-face rules for file:// use
│  ├─ overview.css             Overview grid, hero, pulse chart, stays card
│  ├─ pages-a.css              Studio, Performance, Requests
│  ├─ pages-b.css              Calendar, Deals, Earnings, Profile
│  ├─ responsive.css           Breakpoints (≤1080 drawer, ≤760, ≤560, ≤390)
│  └─ extra.css                Fit refinements, donut/legend, mobile tables
└─ js/
   ├─ icons.js                 Inline SVG icon set
   ├─ core.js                  Helpers, seed state, persistence, analytics, ui flags
   ├─ charts.js                Sparkline, bar/area chart, donut, funnel (SVG)
   ├─ copy.js                  Channel/tone copy engine, X 280-char fitting
   ├─ share.js                 QR, flyer, previews, clipboard, tracked links
   ├─ shell.js                 Router, sidebar, topbar, toasts, modal + palette
   ├─ view-*.js                One file per section (8 views)
   ├─ modals.js                Reset, delete, listing, invite modals
   ├─ forms.js                 Form validation, calculator, input delegation
   ├─ actions.js               `ACTIONS` map + delegated click handling
   └─ app.js                   Boot + hashchange wiring
```

Scripts are classic (non-module) and share one global scope; `index.html` loads them in dependency order. State is a single object persisted to `localStorage` under **`hamlet-partner-desk-v1`**.

### Inside the HAMLET repo

- The prototype is plain static output under `public/` — it does not touch the Next.js app, its TypeScript build, ESLint (which only targets `**/*.{ts,tsx}`), or the existing partner routes under `app/partners/`.
- It is compatible with the site's Content-Security-Policy in `next.config.ts`: scripts, styles, fonts, images and the QR library are all same-origin or `data:` URIs, with no eval and no third-party origins.
- All asset paths are relative, so the same files work at `/partner-desk/index.html`, behind a CDN, or opened straight from disk.
- Nothing in this folder is generated at build time; edit these files directly.

---

## Prototype notes & caveats

- **This is a front-end prototype.** There is no backend, auth, or payment provider. Actions simulate real behaviour and persist in `localStorage`.
- **Real anchor:** partner name *Abdul-Rasheed*, one listing (*Spacious Shortlet Apartment @Akoka*, Akoka · Yaba, Lagos — 1 bed · 1 bath · 2 guests, ₦48,000/night, ₦50,000 caution deposit) linking to the real public stay page; **1 live, 0 drafts, 0 in review, 0 booking requests awaiting reply** on first load.
- **Sample analytics:** the Performance numbers, traffic split, funnel and other insights are a deterministic demo dataset for this single-stay account, not live HAMLET metrics. They are labelled as sample data in the UI.
- **No fabricated money:** balances are genuinely ₦0 because this partner has no completed referred bookings on record. The deals calculator is an illustration, labelled "before fees".
- **Real outbound links only:** Stay on HAMLET (`hamlet.rest/stays/...`), Browse stays (`hamlet.rest/stays`), partner concierge on WhatsApp (`wa.me/2348104363712`), Instagram (`@hamletrest`), and X intent. Tracked sharing links add UTM parameters to the real stay URL.
- **Dates are dynamic.** Greeting, header date, calendars and relative timestamps are computed from `new Date()` at load; nothing in the UI hard-codes the current month.
- **Resetting:** the sidebar footer refresh button (or ⌘K → "Reset demo data") opens a confirmation and restores the seed state, clearing all edits, drafts, blocked nights, invites and preferences.
- **Storage:** everything is local to your browser profile. Clearing site data or using a private window returns the desk to its seeded state.
- **Fonts offline:** `css/fonts-embedded.css` is generated from the woff2 files in `assets/fonts/` so direct `file://` opening keeps Newsreader and Hanken Grotesk. If you edit the fonts, regenerate or adjust that file.

---

## Accessibility & interaction details

- Landmarks: skip link, `<aside aria-label>`, `<header>`, `<main id="main">`, labelled nav.
- Modals: `role="dialog" aria-modal="true"`, focus moves to the first field, Tab is trapped, Escape closes, focus returns to the opener, body scroll locks, backdrop click dismisses.
- Command palette: arrow-key navigation, Enter to run, Escape to close.
- All interactive elements are real `<button>`/`<a>` elements; form errors are announced inline and tied to fields with `aria-invalid`/`aria-describedby`.
- Charts expose text summaries/legends and values are repeated in KPI cards and tables.
- `prefers-reduced-motion` collapses animations and transitions.
- Print styles isolate the flyer on an A5 page.
