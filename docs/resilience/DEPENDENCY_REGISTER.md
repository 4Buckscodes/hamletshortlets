# Dependency register

Reviewed 23 December 2026 from the code and existing project documents. "Owner to confirm" marks a fact that is not
visible from the repository. **Contract exit terms have not been reviewed for any provider**; that column says what is
still needed.

Importance: **Critical** = HAMLET cannot take bookings or money. **High** = an important part stops. **Medium/Low** =
inconvenient.

## Critical

| | Supabase | Vercel | Paystack | Domain and DNS (Cloudflare nameservers) |
|---|---|---|---|---|
| **Purpose** | Database, sign-in, files, server functions, scheduled jobs | Hosts and deploys the website | Takes guest payments | `hamlet.rest`: website and email identity |
| **Receives** | All customer, partner, booking and identity data | Page traffic; public configuration only | Guest email, amount, booking reference | Public DNS records |
| **If it disappears** | Bookings, sign-in and records stop. Pages already cached may still show | Site is unreachable; data is safe | No new payments. Bookings and records remain | Site and email are both unreachable |
| **Alternative** | A new Supabase project, self-hosted Supabase, or Postgres plus replacements for auth and storage | Any Node 22 host running `next build` / `next start` (Netlify, Railway, a server) | Flutterwave, Monnify; bank transfer recorded by an admin as a stopgap | Any DNS host; the registrar account is what matters |
| **Migration difficulty** | High. The database moves with standard tools; sign-in, storage and 13 functions need setting up again | Low to medium. Image optimisation and visitor-country currency detection rely on platform features | Medium. Paystack is built into two functions and some database routines | Low if the registrar login is held; impossible quickly if it is not |
| **Recovery** | [BACKUP_AND_RESTORE.md](BACKUP_AND_RESTORE.md) | [DEPLOYMENT_AND_ROLLBACK.md](../DEPLOYMENT_AND_ROLLBACK.md); on a new host set the variables in [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md), then move DNS | [PAYMENT_RECONCILIATION.md](PAYMENT_RECONCILIATION.md) | Log in to the registrar, point the nameservers elsewhere, re-create the records |
| **Exit terms** | Review plan limits, export and deletion terms | Confirm that the plan permits commercial use | Review settlement hold, reserve and account-closure terms | Owner to confirm registrar, renewal date, auto-renew and transfer lock |

## High and below

| Provider | Purpose | Receives | Importance | If it disappears | Alternative | Difficulty | Recovery | Exit terms |
|---|---|---|---|---|---|---|---|---|
| GitHub | Source code, tests, scheduled checks | Code only; the repository is public | High | Deploys and checks stop; the site keeps running | GitLab, Bitbucket; every clone is a full copy | Low | Push a clone to a new host and reconnect Vercel | Standard terms; keep an independent mirror |
| Resend | Booking, partner and operations email | Names, email addresses, booking details | High | Emails stop. Most messages wait in database queues | Postmark, SES, Brevo | Low to medium: four functions call its API | Verify the sending domain with the new provider, change the sender code, replay queues carefully | Owner to confirm |
| RayProp | Extra partner inventory | Search terms; guest details when an external stay is requested | Medium | Partner stays go stale, then disappear; HAMLET's own listings are unaffected | Another inventory provider; HAMLET's own supply | Medium: its data shape is used in public pages | Nothing needed for HAMLET's own listings | Owner to obtain: data-use rights, notice period, what happens to open bookings |
| Google sign-in | One way to sign in | Name and email | Medium | Those users need a password reset by email | Email and password (exists) | Low | Disable the button; tell users to reset | Standard terms; owner to confirm who owns the Google Cloud project |
| Zoho Mail | Staff inbox (planned or in use: owner to confirm) | Support conversations | Medium | Support email stops | Google Workspace, Microsoft 365 | Low | Change the mail DNS records | Owner to confirm |
| Groq | Voice search and listing-writing help | Voice clips and draft listing text | Low | The assistant stops; ordinary search and forms work | Any compatible AI provider | Low | None needed | Check data retention terms |
| Meta Muse | Research and drafting by four assistants ([instructions](../muse-team/README.md)); no connection to HAMLET systems | Public information and drafts only; no guest, host, booking or payment data | Low | Drafting slows; nothing on the site changes | Any capable AI assistant, or a person using the same files | Low | None needed | Owner to confirm: who owns the accounts, chat retention, deletion and use for training |
| ExchangeRate-API | Display-only currency conversion | Nothing personal | Low | Rates go stale; payment is always in NGN | Any rate feed, or manual entry | Low | Enter rates in admin | None needed |
| Google Analytics | Visitor statistics, only after consent | Usage data | Low | Reporting stops | Plausible, Matomo | Low | Remove the ID | Standard terms |
| YouTube, Vimeo, Instagram | Embedded tour videos | Viewer's connection data | Low | That video is missing | Upload to HAMLET's own storage | Low | None needed | None needed |
| Outside developers, contractors and AI agents | Building and operating | Whatever access they are given | High | Work slows; danger only if they are the sole holder of an account | Another engineer, using this repository | Low if documented | [ACCESS_AND_CONTINUITY.md](ACCESS_AND_CONTINUITY.md) | Contracts should assign ownership of the work to HAMLET and require a handover |

## Rules
1. HAMLET, not a contractor, is the registered owner of every account above.
2. No new provider goes live until it has an entry here, including how to leave.
3. For each Critical provider, two trusted people can get in.
4. Prefer standard formats (Postgres, Node, SQL migrations, plain files) over provider-only features.
