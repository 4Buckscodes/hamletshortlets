# HAMLET brand facts and claims rules

The source of truth for the product is `PRODUCT.md` and `docs/PRICING_AND_PAYMENT_CONTRACT.md` **on `main`**, plus the live pages in `app/`. The video branch shares no history with `main` and its copies go stale, so read them with `git show origin/main:PRODUCT.md` before every new script. This file was last checked against `main` on 26 December 2026. If a script needs a fact that isn't here, check those files rather than guessing. Viewers will hold HAMLET to anything a video says.

## What HAMLET is

- **HAMLET** (hamlet.rest) is a trusted shortlet marketplace, starting in Lagos. It's an Abundance Abodes product.
- **Guests:**
  - Nigerians abroad and international visitors, who see prices in USD/GBP and care most about trust.
  - Nigerians travelling to or within Lagos.
  - Lagos residents on short getaways.
- **Partners:** property owners, property managers and closing agents. They join instantly and the partner workspace opens straight away. HAMLET verifies identity before payouts.
- **Horatio** is HAMLET's listing assistant. Partners paste a brief and Horatio drafts the listing form.

## Facts you can state

| Topic | Say | Why it's safe |
|---|---|---|
| Verification | "Look for *Verified by HAMLET*. It appears only when all four checks are complete: ownership, identity, authority to list, and an on-site inspection" | The badge is the only blanket promise. Most stays shown come from a partner feed (RayProp) with no HAMLET checks, and approved does not mean verified |
| Paying | "Request first, pay only when the host says yes" / "₦0 charged until the host accepts" | Guests pay nothing until the partner accepts. Then they have 2 hours to pay through Paystack (they can ask once for 30 more minutes), after uploading one valid ID. The booking is confirmed when the payment is verified |
| Arrival | "The exact address and arrival guide unlock once your booking is confirmed" | The Wayfinder guide unlocks only after a confirmed, paid booking |
| Price clarity | "No fee added at checkout" / "the total is shown before you request" | The displayed guest price already includes the guest service fee |
| Owners' money | "The guest service fee is added on top of your rate, not taken out of it" / "Owners keep their rate whole" | The fee sits on top of the owner's agreed rate. Partner allocations come out of that fee pool, never out of the owner's rate |
| Cleaning and deposit | "Cleaning is its own line; the caution deposit is refundable and itemised" | Both are in the pricing contract. The deposit is paid in the same payment as the stay. Don't give a refund deadline: it isn't decided |
| Foreign currency | "See prices in £ or $ as a guide; you're charged in naira" | USD, GBP and EUR are display-only, with no HAMLET markup. Don't promise that every foreign card works |
| Managers | "Run every property from one place" | The partner workspace covers requests, availability and earnings |
| Agents | "Get credited for the stays you close" / "commission" / "referral rewards" | True, and no number attached |
| Listing status | "Submitted for review" after a partner submits | It isn't live until verified |
| Telling the host your plans | "Say it in your request" | The booking form has an optional "Arrival time or requests" note. The button says "Request to book" and the hint says "Nothing is charged now" |
| Wi-Fi and backup power | "Check the listing for Wi-Fi and backup power. Not sure? Ask before you pay" | Both are listed per home under amenities. Never promise that every home has them, or that they never fail |
| Shoots, meetings, celebrations | "Check the house rules, then tell the host" | The standard rules are valid ID, guests within capacity, and **no parties or events**. Never invite people to throw a party or hold an event in a home; "in town for the wedding" is fine |
| Horatio | "Drafts one property per brief; never invents facts; shows what's still needed" | That's how it behaves |

A worked money example is allowed if it uses the pricing contract's own example and is labelled **"Example"**. The film "Where the money goes" does this: a ₦200,000 owner rate plus a ₦40,000 guest service fee, with cleaning and deposit on separate lines.

## Never say

- **"Every home is visited", "every listing is verified", "verified guests" or "48 hours to pay."** These were our lines until December 2026 and are no longer true. The finished videos were corrected on 26 December 2026, so copies downloaded or posted before then are out of date. Point to the badge instead ("Look for the *Verified by HAMLET* badge. It means we've been there"), and say "two hours to pay". For owners, "we visit the property before it goes live" is still fine, because it describes the review of the listing they submit.

- **Any agent or referrer percentage, or HAMLET's own share.** The user asked for these never to appear. Agent earnings are "commission" and "referral rewards", with this fine print wherever earnings come up:
  > *Commission and referral rewards apply to eligible, completed bookings under HAMLET's partner rules.*
- **"0% fees" or "free for owners"** as a promise. The honest version is that the fee is added on top.
- **Invented numbers or proof:** "thousands of guests", "500+ listings", star ratings, reviews, testimonials, earnings claims, "fully booked". HAMLET doesn't have a large live inventory yet, so a listing count is especially risky.
- **"Live" for a listing a partner has just submitted.**
- **Anything implying Horatio writes descriptions from nothing,** handles several properties in one brief, or fills in facts it wasn't given.
- **Guarantees** about power, internet or safety, and "guaranteed bookings", "100% scam-proof" or "risk-free". Say what HAMLET does, not what it promises the outcome will be.

## Labelling

- Stories with characters (a scam victim, an owner abroad) are **"A dramatisation"**.
- Example prices and numbers are **"Example"**.
- 3D cities, maps and UI mock-ups are illustrative. Say so in the doc and caption when it could be mistaken for a real place or a real listing.
- Don't show a sample interior photo as a specific partner's property.

## The URL rule: make hamlet.rest stick

Every piece of HAMLET content has to leave `hamlet.rest` in the viewer's head, not just on the last frame. This is a house rule from the founder, so check it before delivery.

- **Video:** the URL is on screen from the first second to the last (`UrlBug` in `src/cast/kit.tsx`: small pill top-right, always on). It is also **spoken** at least once, and videos over about 20 s get a second spoken mention mid-roll with a big on-screen `UrlCallout` timed to the word. The last line always ends with it ("hamlet dot rest" in the script).
- **Carousels and flyers:** `hamlet.rest` on every slide or flyer, not only the last one.
- **Stories and reels:** same as video; also put it on the link sticker.
- **Captions and posts:** `hamlet.rest` in the first line or the call-to-action line, every time.
- **Write it one way:** lowercase `hamlet.rest`, no `www`, no `https://`. In voice scripts write "hamlet dot rest".
- Owner and partner content shows the root `hamlet.rest` on screen throughout and `hamlet.rest/partners/apply` in the call to action.

## Calls to action

| Audience | Button / line | URL |
|---|---|---|
| Guests | "Find your stay" / "Book Lagos without the gamble" | `hamlet.rest` |
| Owners | "List your property" | `hamlet.rest/partners/apply` |
| Managers | "Bring your portfolio" / "Partner with us" | `hamlet.rest/partners/apply` |
| Agents | "Partner with us" / "Start earning commission" | `hamlet.rest/partners/apply` |
| Horatio | "List with Horatio" | `hamlet.rest/partners/apply` |
| Everyone (brand) | "HAMLET. Your stay, sorted." | `hamlet.rest` |

Instagram is @hamletrest.

## Look and sound

**Palette.** Navy ink and deep night backgrounds, warm paper, gold accents.
- `src/brand.tsx` `C`: ink #0e1f3b, deep #091528, paper #f4f3ef, sand #eae8e1, gold #b8923a, gold2 #d4b268, ok #256b43.
- Films: `GOLD` #e2be6e on `NIGHT` #04070d (`src/film/kit.tsx`).
- 3D: `P` in `src/pro/studio.tsx`, gold #d4a849.

**Type.** Newsreader (serif) for headlines and titles; in `Reveal`, wrap a word in `*stars*` to set it in gold. Hanken Grotesk (sans) for UI, captions and fine print. Both are loaded in `src/brand.tsx`.

**The mark.** A serif "H" (2D `Mark` in brand.tsx; 3D `Mark` in pro/kit.tsx, `stem="gold"`). The wordmark is "HAMLET." with the full stop.

**Voice and tone.** English with a Nigerian vibe: warm, assured, specific to Lagos. Use real places (Lekki, VI, Ikoyi, Yaba, the mainland) and moments (Detty December, flying home, the gate code at night). Short sentences. Calm confidence, not hype. Avoid pidgin unless the user asks.

**Brand lines in use:**
- "Your stay, sorted."
- "Lagos, verified." (only in a video that also explains the badge, or it reads as "every home is verified")
- "Book Lagos without the gamble."
- "List with Horatio."
- "Same as the photos."
- "Find what you need." (closes the use-case series)
