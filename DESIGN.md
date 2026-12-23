---
name: HAMLET
description: Verified Lagos shortlets. Your stay, sorted.
colors:
  ink: "#0e1f3b"
  ink-deep: "#091528"
  paper: "#f4f3ef"
  surface: "#faf9f6"
  sand: "#eae8e1"
  line: "#dcd9d0"
  line-soft: "#e8e6df"
  field-line: "#8a867b"
  muted: "#5a6578"
  navy: "#0e1f3b"
  gold: "#b8923a"
  gold-ink: "#7a5c14"
  navy-deep: "#091528"
  on-ink-accent: "#d4b268"
  ok: "#256b43"
  ok-soft: "#e1eee4"
  warn: "#8a5a00"
  warn-soft: "#f4e9cf"
  bad: "#a8261c"
  bad-soft: "#f5e0dc"
  night-page: "#0b1322"
  night-surface: "#111b2e"
  night-sand: "#16223a"
  night-text: "#ece9e1"
  night-muted: "#a5aebf"
  night-gold: "#d4b268"
typography:
  display:
    fontFamily: "Newsreader Variable, Newsreader, Georgia, serif"
    fontSize: "clamp(44px, 6vw, 84px)"
    fontWeight: 420
    lineHeight: 0.98
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Newsreader Variable, Newsreader, Georgia, serif"
    fontSize: "clamp(30px, 3.6vw, 44px)"
    fontWeight: 420
    lineHeight: 1.05
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Newsreader Variable, Newsreader, Georgia, serif"
    fontSize: "22px"
    fontWeight: 480
    lineHeight: 1.2
  body:
    fontFamily: "Hanken Grotesk Variable, Hanken Grotesk, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.65
  meta:
    fontFamily: "Hanken Grotesk Variable, Hanken Grotesk, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Hanken Grotesk Variable, Hanken Grotesk, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    letterSpacing: "0.01em"
rounded:
  media: "4px"
  control: "6px"
  card: "6px"
spacing:
  section: "96px"
  section-mobile: "56px"
  gutter: "64px"
components:
  button-primary:
    backgroundColor: "{colors.navy}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
  button-ghost:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
---

# Design System: HAMLET

## Overview

A calm, residential, high-end platform for booking verified Lagos shortlets. Warm stone neutrals carry the page, thin hairlines organise it, and one deep midnight-navy accent with champagne gold as a small second voice marks every action. Nothing is decorated: no gradients, no shadows, no cards inside cards, no stamps, no numbered markers (except true steps), no all-caps labels, no arrows on buttons.

## Colors

- **Paper, surface, sand** form a flat warm-stone ground. Sections are separated by `line` hairlines, and `sand` marks the single quieter band (belief section, footer, page headers).
- **Lagoon** (`#0e1f3b`) is the only accent: primary buttons, links on hover, the wordmark full stop, verification marks. White text on it passes 8:1. In dark mode it lightens to `night-gold`.
- **Ink** is text and the rare dark panel (`ink-panel`), with `on-ink-accent` for accent text on that panel.
- Status colours (ok, warn, bad) appear only as status, always with a word.

## Typography

Newsreader (a text serif with real optical character) carries headlines and stay titles at regular weight, in one voice, with no italic or colour accent on a single word. Hanken Grotesk carries body and interface text at 16px with a 62ch measure. Labels are sentence case, 13px, semibold. Type scale: 13 / 14 / 16 / 18 / 22 / 26 / fluid 30-44 / fluid 44-84.

## Layout

Flat sections, 1240px shell, generous vertical rhythm. Lists use hairline-separated rows (bookings, places, promises); stays use a grid whose lead listing spans two columns. Search is one bar on laptops and one small pill that opens a sheet on phones.

## Elevation

None. Hierarchy comes from type, space and hairlines. Overlays (drawers, sheets) are the only layered surfaces.

## Motion

Motion library handles hover and press on buttons, links, chips and photos (200 to 400ms, small distances, `MotionConfig reducedMotion="user"`). GSAP ScrollTrigger drives the one scroll motion: a short fade-and-rise for content below the fold, batched, and a 6% hero parallax on wide screens. Everything stops under `prefers-reduced-motion`, including the area ticker.

## Do's and Don'ts

- Do keep one accent, hairlines and plain sentence-case labels.
- Do show verification and "nothing to pay until accepted" where a guest hesitates.
- Don't add gradients, nested cards, pulsing dots or looping motion. A gradient is allowed only as the dark field behind text on a photo.
- Don't add shadows except the two shared ones: `--hm-shadow-photo` on photos, and `--hm-shadow-float` on things that float above the page (search bar, sheets, menus, the booking card). Buttons, fields, chips, notices, tables and text cards are flat with hairlines.
- Don't give the partner desk or admin console their own colours. Their `--pd-*` values point at the site tokens: navy acts (gold in dark mode), gold only marks.
- Don't put text on stay card photos. There is one stay card (`StayCardView`): a photo and three one-row lines (name; area with bed and guest icons; nightly price, or the stay total once dates are chosen). Anything more belongs on the stay page. Its only label is "Verified by HAMLET".
- Don't build a second stay search. The homepage and the stays page share `StaySearch`, with voice inside the field and the same date picker everywhere.
- Don't make pickers or menus see-through. Only the header and the search bar use glass.
- Don't style Horatio per page. The guide panel, listing helper and voice search share one mark (`HoratioMark`) and one stylesheet (`src/components/site/horatio.css`).
- Don't put the mascot anywhere but on Horatio. He is the cream house with the gold mic, always on teal (`#0f5560`). In the interface he is flat (`HoratioFace`: his face alone under 32px). The 3D picture appears once, on the floating button. Never mirror, recolour or give him a second pose.
- Don't number sections unless the content is a sequence.

## Navigation and support

- **Header:** four links, "Partner with us" as plain text, Horatio, and one filled button. A gold line marks the current page. Safety and the blog live in the phone menu and the footer.
- **Phone menu:** two levels. Three main links in the serif, everything else smaller in two columns. Help and account actions sit at the bottom, near the thumb.
- **Partner and admin side menus:** every item has an icon. A count appears only when something is waiting.
- **Partner booking:** always `PartnerRequestCard` with `useBookingReplies`. Order: guest, dates, the partner's rate, then the answer. While a guest waits, Accept is the only filled button above the fold.
- **Rows with many actions:** one action that fits the status, then a "…" menu (`PartnerListingRow`). On phones the action is a round icon button with an accessible name.
- **Queues:** waiting first, empty ones folded away. A failed count shows "–" with a reason, never 0.
- **Horatio on phones and tablets** (`HoratioButton`): a floating button on guest pages, above the booking bar and cookie notice. He peeks from the edge while the page scrolls down, and leaves for the support band, open menus and typing. He moves only as he arrives, never in a loop. Not shown on account, sign-in, partner or admin pages.
- **Asking Horatio:** type or send a voice note (15 seconds at most). One round button: mic when the field is empty, send otherwise. A request for a stay gets a link to the matching search, never a claim about what is available.
- **Support band** (`SupportBand`): always navy, above the footer. The Lagos skyline lights its windows at night in Lagos, and the clock shows the real time there. Never add invented activity, reply times or online status.
- **Stays page controls on phones:** search, then one row with Filters and areas. Sort sits beside the results heading.
- **No listing counts:** guest pages never say how many listings there are, in total, by area or in search results. Say when nothing matches.

## Stay page and booking request

- One booking form per screen size: the card from 1024px, the bottom bar and its sheet below that. Never both.
- The total sits beside the button that sends the request, and stays in view in the sheet. Do not repeat it in the price lines above.
- Optional fields open on request. Errors about dates sit under the dates.
- Key facts are plain icon-and-text items, not pills. Pills are for things that can be tapped.
- `RequestTimeline` is the only "what happens next" list after a request. Steps state real rules only.

## My bookings

- Each booking has at most one main button, chosen by `bookingNextStep`. Never add a second beside it; put it under More.
- A deadline sits directly above the button it applies to.
- When there is nothing to do, say so. Do not invent an action.
