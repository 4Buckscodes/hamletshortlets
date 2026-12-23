# People, access and continuity

The aim: no one person can lock HAMLET out, and no one person can quietly do serious damage.

## Who should hold what

| Resource | Primary | Backup holder | Not given to |
|---|---|---|---|
| Domain registrar and DNS | Owner | One trusted second person | Developers |
| Supabase organisation | Owner | Second owner-level person | Contractors: use a development project |
| Vercel team | Owner | Second owner-level person | - |
| GitHub repository | Owner | Second admin | Contractors get write access, not admin |
| Paystack | Owner | Finance person with a limited role | Developers: give them test keys only |
| Resend, RayProp, Google Cloud | Owner | Second person | - |
| Backup decryption key | Owner, offline | Second holder, offline | Anyone who can also delete the backups; never store it in GitHub, Supabase or Vercel |
| HAMLET admin role in the app | Named staff, one account each | At least two people | Shared logins |

The names belong in the owner's private register, not in this public file.

**Rules for every account:** individual logins, two-step verification, unique passwords in a password manager, recovery
codes stored offline, and a company-controlled email address as the account owner, not a personal one.

## What the app enforces today
- Roles are guest, partner and admin, checked inside the database. Suspended accounts lose their rights.
- Partners reach only properties they are assigned to. Payouts need a completed stay and verified identity.
- Admin decisions and money changes are recorded in an audit table, visible at `/admin/audit`.

## What it does not do yet
- There is one admin level: any admin can review identity, change roles and mark payouts. Splitting operations, finance
  and super-admin is recommended before hiring staff.
- No second person is required to approve a payout or refund. Until that exists, agree on it as a manual rule: one
  person prepares, another releases the bank transfer.

## Someone joins
1. Decide the least access that lets them do the job; the owner approves it in writing.
2. Create an individual account, turn on two-step verification, note the date and reason in the private register.

## Someone leaves (same day)
1. Suspend their HAMLET account; remove them from GitHub, Vercel, Supabase, Paystack, Resend, DNS and shared mail.
2. Remove personal access tokens, deploy keys and connected apps they created.
3. Rotate every secret they could read, using the table below.
4. Check the admin audit log and recent payouts for the previous 30 days.
5. Confirm work, documents and accounts are in HAMLET's name.

## Rotating a credential
Needs the owner's approval. Do one at a time, at a quiet hour, and test before removing the old one.
[ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md) shows where each one lives.

| Credential | Take care |
|---|---|
| Paystack secret key | It also verifies webhooks. Change it in Supabase at once, then run the payment reconciliation for the whole period |
| Supabase service key and database password | Used by the server functions and by backups. Update both |
| Internal dispatch secret | Held in two places, the function secrets and the database Vault. Either copy is accepted, so change both: an old copy left behind stays valid |
| Resend, RayProp, Groq, exchange-rate keys | Create new, replace, test, delete old |
| Backup key pair | Keep the old private key until every backup made with it has expired |

If a secret was ever pasted in a chat, a commit or a screenshot, treat it as leaked and rotate it.

## Emergencies

| Situation | First steps |
|---|---|
| Owner unavailable | The second holder signs in with their own account. If none exists, only the providers' account recovery is left, which can take days or weeks |
| An admin account is taken over | Suspend it; sign out all sessions in Supabase; pause payouts; rotate secrets; review the audit log |
| A provider locks the account | Keep evidence, contact support, and start the alternative in the dependency register if it is not solved the same day |
| Guest identity documents may be exposed | Restrict access, preserve logs, and call the legal adviser at once: Nigerian data protection law sets a short deadline for reporting |

## Quarterly access review
List everyone with access to each resource above, remove what is not needed, confirm two holders for each critical one,
confirm two-step verification, and record the date below.

| Date | Reviewed by | Removed | Open problems |
|---|---|---|---|
| | | | |
