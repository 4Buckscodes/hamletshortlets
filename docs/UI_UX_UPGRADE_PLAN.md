# HAMLET UI/UX upgrade plan

Status, 22 December 2026: Phase 1 is done. Phase 2 is done except for renaming old colour tokens, merging duplicate button styles in `globals.css`, and refreshing `.impeccable/design.json`. Phase 3 is done. Phases 4 to 7 have not started.

Added on request: a redesign of Horatio (guide panel, listing helper, voice search).

Decisions: (1) shadows only on photos and floating layers; (2) partner and admin match the guest site; (3) each check is shown on HAMLET listings, and outside listings say our checks have not been completed for them.

## The idea

HAMLET already has a good identity: warm stone, navy, champagne gold, a calm serif. It does not need a new look. It needs the look applied once, everywhere, and the booking path made shorter and more trustworthy.

**Goal:** a guest on a phone can see a real place, trust it, know the full price and send a request without having to work anything out.

**Order of work:** fix what is broken, settle the system, then improve the guest path, then partner and admin.

## How this was checked

The production build was run locally with sample stays and bookings. Fifteen screens were captured at 390px and 1440px, plus the search sheet, the booking sheet and dark mode. Findings marked *code* come from reading source.

Not checked: the live site and live data, real devices, screen readers, real guests, and load speed on a Nigerian mobile network.

## What works and stays

- Palette, type pairing, logo and dark mode.
- The booking sheet's price breakdown, and "No charge until accepted" beside the booking button.
- The sticky booking bar on phones.
- Dates and notes surviving sign-in.
- The "Next step" card in the guest account.

## What is wrong

### Broken now

| # | Where | Problem |
|---|---|---|
| B1 | Stay page | The listing-status notice splits into two squeezed columns on phones. It sits above beds, baths and guests, and touches the facts and booking card on desktop. |
| B2 | Partner sign-up, phone | The header reads "HAMLETPARTNER DESK" and pushes the menu button past the screen edge (ends at 392px on a 390px screen). |
| B3 | Home and stays, desktop | The voice button floats alone above the search bar, leaving an empty band. |
| B4 | Home search sheet, phone | Opening it immediately drops the area list over the dates, guests and search button. |
| B5 | Partner overview, phone | White and gold text over a bright photo is hard to read. |

### Trust and clarity

| # | Where | Problem |
|---|---|---|
| T1 | Stay page | The first thing after the photos can be "does not have all four recorded checks complete". PRODUCT.md says every listing is verified before going live. Both cannot be the message. |
| T2 | Stay cards | "Approved listing" appears on some cards with no explanation. Partner-feed stays carry no label at all. |
| T3 | Stay page, desktop | The same price shows as ₦96K and ₦96,000. |
| T4 | Stay cards, phone | Beds and guest capacity are hidden (*code*), so guests must open each stay to compare. |
| T5 | Booking form | Unavailable dates are only reported after they are picked (*code*). |

### Effort

| # | Where | Problem |
|---|---|---|
| E1 | Stays, desktop | Headline, photo and area strip fill the first screen. No stay is visible at 1440x900. |
| E2 | My bookings, phone | Up to four full-width buttons per booking. "Pay" competes with "Cancel" and "Report an issue". |
| E3 | Stays filters | The phone drawer uses two plain date boxes instead of the main date picker, and "Show results" gives no count (*code*). |
| E4 | Admin and account, phone | One statistic per row makes long pages of mostly zeros. |
| E5 | Partner overview | 103 controls on desktop with ten listings, because every card repeats eight or more actions. The phone page is about 7,900px tall. |

### Consistency

- DESIGN.md says no shadows, gradients, numbered labels or button arrows. The site has all four; `glass.css` and `depth.css` add shadows to nearly everything.
- Guest pages use navy buttons and upright headlines. Partner and admin use gold buttons, gold italics and small capitals. They look like two products.
- The older styles were never removed. `globals.css` redefines the main colours three times, and `!important` appears on about 170 lines across the stylesheets.
- Token names mislead: `--hm-lime`, `--hm-coral` and `--hm-blue` are all navy.
- There are 35 font sizes and 24 different screen-width breakpoints in the CSS.
- Text goes down to 8px on partner and admin screens and 9.5px on phone stay cards. The project's own floor is 11px.
- Many controls are 36 to 42px tall. The project's own target is 44px.

## Design direction

**One HAMLET, quiet by default.**

1. **Depth has a meaning.** Only photo cards and floating layers (sheets, menus, booking card) get a shadow, from one shared value. Forms, notices, chips and tables are flat with hairlines.
2. **Navy acts, gold marks.** Navy is the main button everywhere. Gold is for the logo, small highlights and the dark-mode accent.
3. **One main action per card.** Everything else is a quiet link or sits under "More".
4. **Facts before persuasion.** Photo, name, area, beds, guests, full price, trust status, action.
5. **Fixed scales.** Eight text sizes from 12px up, three corner radii, four breakpoints, 44px controls.

This partly reverses recent shadow and glass work, so it needs approval (decision 1).

## The work

Each phase is one or more small pull requests that can be released or reverted alone.

### Phase 1: Repairs

Fix B1 to B5 and T3. Raise the smallest text to 11px at least and phone controls to 44px.

*Done when:* the five faults are gone at 360, 390, 768 and 1440px in light and dark, with a browser test for the header overflow and the search sheet.

### Phase 2: One system

- Give tokens honest names and one definition, with temporary aliases so nothing breaks.
- Remove dead rules from `globals.css`, then fold `glass.css` and `depth.css` into the kit.
- Move `primary-button` and `secondary-button` uses to the shared `Button`.
- Bring partner and admin onto the same tokens.
- Update DESIGN.md and its outdated sidecar, `.impeccable/design.json`, to match.

*Done when:* before-and-after screenshots of all fifteen screens show only intended changes, and total CSS is smaller.

### Phase 3: Find a stay

- **Cards:** beds and guests visible on phones, one clear trust label, and the stay total once dates are chosen.
- **Stays page:** compact header, so search, filters and the first row of stays show on a laptop's first screen.
- **Search:** one shared component for home and stays; voice becomes a small button inside the field.
- **Filters:** the same date picker everywhere, and "Show 12 stays" on the button.
- **Home:** search and real stays first, then the three promises, then areas.

*Done when:* stays are visible on the first screen at 390x844 and 1440x900, and search takes no more taps than today.

*Built, with these choices:*

- Card details sit below the photo instead of on it. With beds, guests and a total added, text would have covered 69 to 85% of a phone photo.
- After review, card text was cut to three short lines: name; area with bed and guest icons; price, or the stay total once dates are chosen. Baths and the cleaning note are on the stay page.
- Partners share from a small round button on the photo and on the stay page. It opens the media and share page with that stay ready for a flyer.
- The only card label is "Verified by HAMLET", for listings with all four checks recorded. "Approved listing" is gone from cards because it explained nothing.
- The stay total matches the booking form. Listings whose final price HAMLET confirms after the request say "About".
- Voice search on the stays page used to change the address but not the results. It now changes both.

### Phase 4: Trust and request

- **Stay page order:** photos, name and area, key facts, trust panel, amenities, location, rules, deposit. Remove the "01 /" labels.
- **Trust panel:** the four checks as a plain list, each done or not yet done, with a link to what it means.
- **Booking form:** dates and guests first; the note field opens on request. Total always beside the button.
- **After sending:** a short timeline of request sent, partner replies, 2 hours to pay, confirmed.
- **Optional:** blocked days shown in the calendar. This needs a new read-only database function and separate approval.

*Done when:* a guest arriving with dates can send a request from the phone sheet without scrolling, and existing booking, pricing and sign-in tests pass unchanged.

### Phase 5: After booking

- One main action per booking, chosen by its status. Cancel and report move under "More".
- The payment countdown sits directly above "Pay".
- Repeated money lines collapse when the quote is already in naira.
- The same timeline as Phase 4 shows where each booking stands.

*Done when:* every booking status has one obvious next step or clearly says "nothing to do".

### Phase 6: Partner and admin

- Partner overview opens with what needs a reply, then listings as compact rows with one action and a menu.
- Accept and decline stay visible with guest, dates and the partner's earnings.
- Admin queues become a list with waiting items first and empty queues collapsed.

*Done when:* a partner can answer a request from the phone overview in two taps, and no text is below 11px.

### Phase 7: Final pass

Keyboard and screen-reader checks, contrast in both themes, reduced motion, and page weight. The stay page loads 259 kB of JavaScript against 205 kB for the stays list, so the booking form is the first place to look.

*Done when:* there are no serious automated accessibility faults, the booking path works by keyboard alone, and no guest page loads more JavaScript than today.

## Phase 4 as built

- **Order:** photos, name and area, key facts, trust panel, video when there is one, amenities, location, rules and deposit. The same order serves both kinds of stay.
- **Trust panel:** one row per check, name on the left and its state on the right, linking to `/safety#checks`.
- **Booking form:** dates, guests, then "Add arrival time or a request" opens the note. The total sits beside the button and stays in view in the phone sheet. Phones and tablets have the sheet only; the second copy of the form at the end of the page is gone.
- **Dates:** once the calendar has been read, the form says "Open for your dates" or that they are taken. It says nothing when the calendar could not be read.
- **After sending:** request sent, partner replies, 2 hours to pay, stay confirmed. Where HAMLET confirms the price first there is no payment timer in the database, so that timeline does not mention one.
- **Also fixed:** the booking bar covered the end of the footer; short names were pushed to the right on phones; "Lagos, Lagos"; "1 bedrooms"; opening the sheet did not move keyboard focus into it. Photos can be swiped.
- **Not built:** blocked days inside the calendar, which needs a new database function and separate approval.

## Phase 5 as built

- **One next step:** `src/lib/bookingNextStep.ts` decides the main action from the status: pay, arrival guide, leave feedback, find another stay or refresh. Everything else says "Nothing to do". A test covers every status.
- **Paying:** time left and the deadline sit directly above "Pay ₦…", which shows the exact naira amount charged. The box turns red in the last 20 minutes. The guest's own time appears only when it differs from Lagos.
- **More:** extra time, Stay File, report an issue, cancel and references.
- **Money:** one total. Naira is repeated only when the guest is reading another currency.
- **Order and filters:** bookings to pay come first, then upcoming, waiting, past and closed. "Action needed" used to count requests the guest could only wait for; it is now "To pay" and "Waiting".
- **Progress:** `RequestTimeline` in one row. Finished and closed bookings drop it and take less room.
- **Account overview:** three figures share one row on phones, and the payment count leaves out bookings whose time has run out.
- Payment, cancellation and extension calls are unchanged.

## Amenity filter

- `/stays` can be narrowed by swimming pool, 24/7 power, backup power, gym, gated security, security cameras, games, Wi-Fi, air conditioning and parking. A stay must list every one chosen. The choice is kept in the link (`?amenities=pool,gym`).
- `src/lib/amenities.ts` matches both partners' own words and the codes used by outside listings. "Up to 24 hours power" does not count as 24/7 power, and a generator that only pumps water does not count as backup power.
- On 22 December 2026 all 910 outside stays listed Wi-Fi, air conditioning and parking, so those barely narrow the list; they come last.
- Like the other filters it searches the stays already loaded; "Show more shortlets" searches further.
- Cards moved up by a filter could stay invisible, because the scroll fade used remembered positions. It now watches what is on screen.

## Phase 6 as built

- **Partner overview:** guests waiting for a reply come first, with name, dates, nights, guests and the partner's rate. A guest asking for more time to pay comes before new requests, with the minutes left. Then unfinished business, one line each.
- **Two taps to accept:** Accept, then one confirm panel. Declining takes one more tap, to choose a reason, because it cannot be undone.
- **Shared code:** the overview and the booking requests page use the same card and the same replies (`PartnerRequestCard`, `useBookingReplies`), so they cannot drift apart.
- **Listings:** compact rows with one action that fits the status (Share, Resume, Finish or Edit) and a menu for the rest. Six show at first, with filters.
- **Coming up:** the next three stays, from real bookings. It replaces the large photo (problem B5), the four statistics and the month calendar.
- **Admin overview:** one list in order of who is waiting. Empty queues fold into one line. A count that fails to load says so instead of reading as zero.
- **Charts:** drawn at their real width, so labels stay 11px on phones.
- **Measured with ten sample listings and three requests, phone 390px:** partner overview 8,888px to about 3,400px, and 106 controls to 38. Admin overview 2,802px to about 1,400px.
- **Also fixed:** the overview dates were fixed when the site was built, so every later visit had to redraw the page. They now appear once the page has loaded.

## Phase 7 as built

- **Stay page weight:** 262 kB of JavaScript to 197 kB. The calendar keyboard support adds about 1 kB to the home and stays pages. The booking form, the enquiry card and the partner share bar now load the database client when it is needed (`loadBrowserSupabase`), not with the page.
- **Dates by keyboard:** the calendar opened at the end of the page without taking focus, and in the phone booking sheet the Tab key could not reach it. It is now a dialog: arrows by day and week, Page Up and Page Down by month, Enter to pick, Escape to close only the calendar. A browser test covers it.
- **Focus is never lost:** it moves to the confirmation after a request is sent, follows the "Ask question" form, and stays inside the partner and admin menus and search.
- **Labels:** the calendar says the day, month and weekday. Names spoken to a screen reader start with the words on screen where possible.
- **Contrast and size:** four faint texts darkened. Calendar and footer controls are 44px.
- **Checked with axe:** 43 pages, phone and desktop, light and dark, plus the pop-ups. What remains is its strictest naming rule, on controls whose name already contains the visible name (stay cards, the search pill, Horatio).
- **Not covered:** a person using a screen reader, text over photos, and real phones.

## Limits

- No change to pricing, fees, payment, booking rules or the database.
- No invented reviews, ratings, counts or urgency.
- Lint, unit tests, build and browser tests pass before each release.
- Phases 4 and 5 touch the booking and payment screens, so they release separately, never beside payment changes.

## Decisions needed

| # | Question | Recommendation |
|---|---|---|
| 1 | Keep the soft shadows and glass everywhere, or limit them to photos and floating layers? | Limit them. Needed before Phase 2. |
| 2 | Should partner and admin match the guest site (navy buttons, no gold italics)? | Yes. Needed before Phase 2. |
| 3 | Can a listing be live without all four checks? If so, what do guests see? | Show each check plainly and correct the "every listing is verified" wording. Needed before Phase 4. |

Phase 1 depends on none of these.

## How to tell it worked

Compare before and after, using consented analytics where it is switched on:

- stay page views that lead to a request
- requests started and abandoned at sign-in
- accepted requests paid within 2 hours
- partner time to first reply

No baseline exists in the repository. Record one before Phase 3 ships.

## Added after Phase 3 review

Requested by the owner on the Phase 3 result, ahead of Phase 4: shorter cards, a round partner share button, one row of phone controls on the stays page, the support band, a content-height Horatio panel, a simpler header and phone menu, and icons in the partner and admin side menus. The share studio no longer swaps in another stay when the chosen one cannot be shared.
