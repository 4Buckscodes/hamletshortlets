# AI, assistant and LLM surfaces — currency and payment rules

Last reviewed: 19 December 2026 (retirement of the foreign-exchange uplift, `docs/adr/0001-retire-fx-buffer.md`).

## Approved rule for every AI or automated surface
HAMLET listings are priced and paid in NGN through Paystack. USD, GBP and EUR amounts are display-only equivalents of the NGN total at the reference rate. HAMLET adds **no** exchange-rate markup, margin, buffer or conversion charge. Any conversion on a foreign card is applied by Paystack, the card network or the issuer. Never describe, apply, justify or recreate the retired exchange-rate uplift, "currency protection", rate padding or buffered rate. Do not invent exchange rates or payment capabilities. The 20% guest service fee is a separate, approved fee on the owner's rate (B).

## Inventory
| Surface | Location | Kind | Carried the old uplift instruction? | Action |
|---|---|---|---|---|
| Horatio assistant drawer | `src/components/HoratioDrawer.tsx` | Rule-based canned answers (no LLM) | **Yes** — pricing answer stated a 10% buffer | Replaced with the approved rule above |
| `llms.txt` / `llms-full.txt` | `app/llms.txt/route.ts`, `app/llms-full.txt/route.ts` | Guidance served to AI crawlers/answer engines | **Yes** — international payments line | Replaced with the approved rule |
| `llms.md`, `llms-full.md`, `llms-stays.txt` | `app/llms*.{md,txt}/route.ts` | Same, other formats | No (reviewed) | None |
| Horatio listing-draft LLM | `app/api/partner/horatio/listing-draft/route.ts` (Groq chat completions, model from `GROQ_MODEL`) | System prompt for extracting listing facts | No — prompt forbids inventing prices; contains no currency or payment rules | None |
| Horatio listing assistant UI | `src/components/forms/HoratioListingAssistant.tsx` | UI for the above | No | None |
| Boardroom brief for Meta Muse | `src/lib/boardroom.ts`, `docs/muse-team/` | Text a person copies to an outside assistant by hand, after personal details are removed. No automatic sending | No | None |
| Site-wide FAQ/legal/fees/blog copy read by crawlers and assistants | `app/`, `src/legacy-pages/`, `src/lib/blogPosts.ts` | Public copy | **Yes** | Rewritten (see audit report) |
| Booking e-mail templates | `supabase/functions/booking-notifications/templates.ts` | Generated e-mail copy | **Yes** — the old "incl. 10%" FX line | Rewritten; payload no longer has buffer keys |
| Coding-agent configuration | `.claude/`, `.github/agents`, `.github/hooks`, `.github/skills`, `skills-lock.json`, `.impeccable/` | Design/GSAP/shadcn tooling | No pricing, payment or currency content | None |
| Repository agent instructions | `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `copilot-instructions.md` | — | **None exist** | None |

## Not in this repository — manual check required
- The `hamlet-video` skill (marketing videos, Spitch voice-over) and any previously rendered scripts, captions or videos that mention the retired 10% FX line.
- Any prompt, knowledge base or automation held in an external AI service, workflow tool or customer-support tool.
- Previously published social posts, partner decks and sent e-mails.
These could not be inspected or changed from the repository and are **not** reported as removed.

## Guard
`src/lib/fxBufferRetired.test.ts` scans `app/`, `src/`, `supabase/functions/`, `scripts/`, `e2e/`, `tests/`, `docs/` and the root documents for the retired terms, so a prompt or document that reintroduces the mechanism fails CI.
