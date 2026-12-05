# HAMLET Pin UI Integration

## Scope

Introduce selected Pin UI-inspired interactions without replacing HAMLET's existing marketplace, pricing, availability, or booking contracts.

## Implemented in this branch

- Added `src/components/pinui/PinPropertyCard.tsx`, a responsive public-listing card with a multi-image viewer, trust label, available bedroom/bathroom/guest facts, guest-facing nightly price, and a detail-page call to action.
- Added isolated card styles to `src/components/pinui/pin-property-card.css` and loaded them from the App Router layout.
- Switched the homepage's approved HAMLET listings to the new card. Provider-sourced RayProp cards remain on their existing rendering path.
- Added server-rendered component tests for listing details, gallery controls and full-gallery handoff, the four-pillar trust threshold, guest-facing price disclosure, and omission of unavailable facts.

## Existing functionality intentionally retained

- Homepage search still submits to `/stays` using the established `area`, `checkIn`, `checkOut`, and `guests` query parameters.
- Existing date validation and the booking availability lookup remain authoritative.
- The card's `Reserve Now` action opens the existing stay detail route; the guest still submits the existing booking request from that page. It does not create a booking or bypass partner acceptance.
- Price display uses HAMLET's existing `StayNightlyPrice` component and guest-facing public price field. No owner-only rate is passed to the client.
- The card only displays fields present in the public listing contract. It does not invent square footage, ratings, or amenities.

## Pin UI registry components: pending source retrieval

The following registry commands were supplied during planning:

```bash
npx shadcn@latest add "https://www.pinui.xyz/r/search-card.json"
npx shadcn@latest add "https://www.pinui.xyz/r/calendar-card.json"
npx shadcn@latest add "https://www.pinui.xyz/r/cloth-select.json"
```

The registry JSON endpoints were not retrievable from the current integration environment, so the registry components have **not** been installed or represented as exact Pin UI source.

HAMLET now has a small, accessible guest selector (`ClothSelect`) adapted to the existing guest-count contract. It is a HAMLET-native implementation, not a verbatim copy of the full Pin UI cloth engine. The exact registry CSS/source dependency set was not available for verification.

Search and calendar experiences already exist in HAMLET and are wired to production query and availability contracts. Replace or enhance them only after reviewing the exact registry source and adapting its props to those existing contracts.

## Validation required before merge

- Run `npm ci`, `npm run lint`, `npm test`, and `npm run build` (GitHub Actions checks are currently queued/pending for the current head).
- Review the homepage at mobile, tablet, and desktop widths.
- Test image fallback and gallery controls with one, multiple, and broken image URLs.
- Confirm the card price matches the stay detail page's guest-facing nightly price.
- Confirm the CTA reaches the existing stay detail and booking-request flow.
- Do not merge or deploy until checks pass and the visual review is complete.
