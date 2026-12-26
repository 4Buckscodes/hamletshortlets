# HAMLET Muse team

Four Meta Muse assistants, each with one job. Prepared 26 December 2026. These are instructions for an outside assistant,
not part of the website. Nothing here gives a Muse access to HAMLET.

| Muse | One job | Success is |
|---|---|---|
| [1. Host Finder](1-host-finder.md) | Find homes to list | Listings approved |
| [2. Storyteller](2-storyteller.md) | Bring guests to stay pages | Booking requests |
| [3. Guest Care](3-guest-care.md) | Draft replies, raise urgent problems | Guests answered well |
| [4. Checker](4-checker.md) | Catch mistakes, write the Friday review | Mistakes caught before guests see them |

**Why these four.** On 26 December the live feed showed 2 bookable HAMLET listings. `DEFINITION_OF_DONE.md` suggests 8 to 10
for launch, and records that nobody owns host onboarding or the support inbox. Start with Host Finder and Checker. Add
Guest Care next. Keep Storyteller small until there are more homes to show.

## Set up each Muse
1. Open a separate chat for each one. Paste [house-rules.md](house-rules.md), then that Muse's file.
2. Say: "Follow these for all our HAMLET work. Repeat your job and your three most important limits in your own words."
3. If its answer is wrong, correct it before giving it work. Paste the rules again if it starts to forget them.
4. Do not connect the HAMLET mailbox, Supabase, Paystack, Vercel or GitHub to any Muse. Turn on approval for every action.

## First week
| Day | Muse | Task to give it |
|---|---|---|
| 1 | Checker | "Do one mystery guest walk as a visitor from abroad. Stop before the request." |
| 1 | Host Finder | "Find 10 prospects in Ikate and Lekki. Score them and give me the table." |
| 2 | Host Finder | "Draft messages for the best 5." Pass them to Checker, then send the ones you approve yourself |
| 3 | Guest Care | "Draft replies to these 10 questions." Use made-up questions with no private details |
| 4 | Storyteller | "Draft one video script about paying only after the host confirms." Pass it to Checker |
| 5 | Checker | "Write the Friday review from these handoff notes." Paste the notes |

After two weeks, keep what produced listings, requests or fixed problems. Stop the rest.

## The Boardroom (not live until the owner approves the release)
Horatio can pass a customer's message to the team. It waits at **Admin → Boardroom**.
1. Open the message. If it is marked urgent, phone or WhatsApp the customer first.
2. Choose a Muse. Read the cleaned message and delete any personal detail the cleaner missed. It cannot catch everything.
3. Copy it, and paste it into that Muse's chat.
4. Paste the Muse's draft into **Reply** and check every fact. A reply that still contains [NAME] or [TEAM: ...] cannot be sent.
5. Send the email, or open WhatsApp and then choose **Mark as answered**.

No message is sent to a Muse automatically. **Erase personal details** answers a customer's privacy request.

**Release order:** back up, apply `20261226140000_team_messages_boardroom.sql`, then deploy the website. If the database
part is missing, customers are offered WhatsApp instead. **To undo:** roll back the website. The table can stay, or use
the matching file in `supabase/rollbacks/`, which refuses to delete customer messages.

## What was taken from awesome-muse-skills
Source: https://github.com/aicodedecode/awesome-muse-skills at commit `89322ddad41ddfe4ddcf2df9f62d092cd41b3fce`, an
unofficial community project not run by Meta. It lists 3,467 skills. We opened 26 of its originals, picked by
title; the ones below shaped this pack. All are from its MIT-licensed `skills/` folder. Ideas were rewritten for HAMLET; no
skill was copied whole.

| Used | For |
|---|---|
| `scheduled-approval-gate` | One approval per item; never repeat a stalled action blindly |
| `getting-started-with-muse-skills` | Pasting skills into chat; no secrets |
| `agent-messaging` | The handoff note |
| `lead-scoring`, `partnership-manager` | Host scoring and a specific first message |
| `gsc-performance-report`, `aeo-geo`, `local-seo-specialist` | Search report order, answer-first pages, AI answer test |
| `humanizer`, `video-marketer` | Draft clean-up and video shape |
| `customer-support-playbook`, `support-agent-writer`, `whatsapp-pro` | Triage, reply shape, repeated-question loop |
| `qa-test-planner`, `devils-advocate`, `weekly-review-ritual` | Checking, problem reports, Friday review |

**Left out on purpose:** advice to show testimonials (HAMLET has none), to let support staff approve refunds, and to send
WhatsApp broadcasts. The `skills-imported/` folder was not used: 1,562 of its 2,560 entries state no licence. The project's
referral-code and "free tokens" offers were ignored. Do not install the whole catalogue.

## If it goes wrong
- **A Muse says something false or acts without approval:** stop that chat, correct the public mistake, tell the owner.
- **Private details were pasted:** delete the chat, note what was shared and treat it as a possible privacy incident.
- **Muse disappears:** nothing on HAMLET stops. These files work in any capable assistant, or as a checklist for a person.
- **To undo:** delete the four chats. The Boardroom works without them: a person can write the replies.

When a public rule changes (fees, payment window, deposits), update `house-rules.md` and paste it again.
