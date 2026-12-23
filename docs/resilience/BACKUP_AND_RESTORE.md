# Backup and restore

> **Status.** Production has **not yet been backed up or restored** with this system. Only the drill on
> made-up (synthetic) data has been run. Nothing happens automatically until the setup below is done,
> and the system is not proven for HAMLET's real data until the first real backup has been restored.

## Part 1: For the owner

### What it does

Once a day GitHub runs a job that:

1. takes a copy of the database (accounts, listings, bookings, payment records);
2. takes a copy of every uploaded file (property photos, arrival guides, guest identity documents);
3. **locks both** so that only the holder of a private key can open them;
4. sends them to a storage account that belongs to HAMLET and is separate from Supabase and Vercel.

It only reads from production. It never changes or deletes anything there.

**The private key is everything.** If it is lost, every backup is unreadable and nobody can recover it.
If it is stolen together with the backup files, the thief can read customer data.

### Setup (once)

Ask an engineer to sit with you. Do the steps in order.

**1. Create the key** on a trusted computer (install "age" from <https://age-encryption.org>):

```
age-keygen -o hamlet-backup-private-key.txt
```

The screen shows a **public key** starting `age1...`. It only locks files and is safe to share.
The file contains the **private key**, which opens them.

**2. Keep the private key offline, with two named people.**

- Each holder keeps a copy on a USB stick or on paper, in a locked place, in different locations.
- Never put it in GitHub, email, chat, a cloud drive or the backup storage account.
- Delete the file from the computer once both copies are checked.
- Write down who the holders are. Replace a holder's copy when that person leaves (create a new key;
  keep the old one until all backups made with it have expired).

**3. Create the storage.** Choose an S3-compatible provider that is not Supabase or Vercel (for example
Cloudflare R2, Backblaze B2 or Amazon S3).

- Open the account in the company's name, with two-step sign-in and two administrators.
- Create a **private** bucket. Turn on versioning or "object lock" if offered, so files cannot be
  quietly replaced or deleted.
- Create an access key limited to this bucket (upload and read; no delete).
- Add a rule that expires old files (see *Retention*).

**4. Set up GitHub** (repository → Settings).

*Environments* → New environment `production-backup` → limit deployment branches to the main branch.
Do not add "required reviewers": each nightly run would then wait for a click.

Add these **environment secrets**:

| Secret | What goes in it |
| --- | --- |
| `BACKUP_DATABASE_URL` | Supabase → Connect → **Session pooler** string (port 5432) with the database password. Not the transaction pooler (6543). Special characters in the password must be percent-encoded. |
| `SUPABASE_URL` | The project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | The service-role (secret) key. It can read and change everything: treat it like a master key. |
| `BACKUP_S3_ENDPOINT` | The provider's S3 address |
| `BACKUP_S3_BUCKET` | The bucket name |
| `BACKUP_S3_ACCESS_KEY_ID` | From step 3 |
| `BACKUP_S3_SECRET_ACCESS_KEY` | From step 3 |

Add these **repository variables** (Secrets and variables → Actions → Variables):

| Variable | Value |
| --- | --- |
| `BACKUP_AGE_RECIPIENT` | The **public** key `age1...` |
| `BACKUP_S3_REGION` | Only if the provider requires one (default `auto`) |
| `BACKUP_ENABLED` | `true` (add this last; it is the on switch) |

**5. Turn it on and check it.** Actions → *HAMLET Encrypted Backup* → *Run workflow*. It must finish
green, and new files must appear in the bucket under `hamlet/<year>/<month>/<day>/`.
**Then have an engineer restore that first backup** (Part 2) and record it in the drill log. Until
then, treat the backup as unproven.

### Keeping it healthy

- Make sure GitHub failure emails reach someone who will act on them.
- Once a week, look in the bucket for yesterday's files. A missing run sends no email.
- GitHub switches off scheduled jobs in public repositories after 60 days without repository activity.
- Job logs in this repository are public. The scripts print no row counts, file names of customers
  or passwords; keep it that way when changing them.
- Every quarter, run a restore of a real backup and log it.

## Part 2: For the engineer

### What is in a backup

| File | Contents |
| --- | --- |
| `hamlet-db-<time>.dump.age` | `pg_dump` custom format of schemas `public`, `auth`, `storage`, `supabase_migrations` |
| `hamlet-db-<time>.manifest.json` | checksum, server version, exact row counts from the same snapshot, policy/function/trigger/grant counts and digests, role and extension names |
| `hamlet-storage-<time>.tar.age` | `objects/<bucket>/<name>` plus an inner `manifest.json` (path, size, SHA-256) |
| `hamlet-storage-<time>.manifest.json` | checksum and totals only; object names stay inside the encrypted archive |

The database and the files are copied one after the other, not at one instant. An upload made between
them can appear in one and not the other. Listing a bucket while files are being added or removed can
also miss an item until the next run.

The manifests are not signed. Anyone who can write to the bucket could substitute a backup, and
restoring runs the SQL it contains, so protect the bucket and always restore to a scratch database first.

### What is NOT in a backup

| Missing | How to recreate it |
| --- | --- |
| Vault secrets (e.g. `hamlet_email_dispatch_secret`) | Generate a new value, store it in Vault, and set the matching Edge Function secret |
| Edge Function secrets | From the password manager or the provider dashboards. Names are whatever `supabase/functions` reads, e.g. `PAYSTACK_SECRET_KEY`, `RESEND_*`, `RAYPROP_*`, `EXCHANGERATE_API_KEY`, `HAMLET_*` |
| Edge Function code | Deploy from this repository |
| Auth provider settings (Google sign-in, redirect URLs, email templates, SMTP) | Dashboard; see `docs/GOOGLE_OAUTH_SETUP.md` and `supabase/config.toml` |
| Scheduled (cron) jobs | Re-run the scheduling blocks in the migrations that call `cron.schedule`, and the scripts in `supabase/operations/`. Replace the old project URL and key in them first |
| Extensions, Realtime publications, database settings | Enable in the dashboard / from migrations |
| Website settings (Vercel environment variables), DNS | Vercel and registrar |

Keep an offline inventory of secret **names** and where each value can be obtained. Never commit values.

### Check a backup (safe, do this first)

Needs PostgreSQL client and server of the same major version as production or newer (17), plus `age`
and Node 22. Use an **empty local database**:

```
createdb hamlet_check
BACKUP_AGE_IDENTITY_FILE=/path/to/private-key.txt \
RESTORE_DATABASE_URL='postgresql://USER:PASSWORD@localhost:5432/hamlet_check' \
  scripts/resilience/verify-backup.sh hamlet-db-<time>.manifest.json
dropdb hamlet_check
```

It refuses remote hosts (unless `RESTORE_ALLOW_REMOTE_HOST` equals the hostname exactly) and any
database that already has tables in `public`. `Verified: ...` means row counts, policies, functions,
triggers, grants and ownership match the manifest. The restored copy contains real customer data:
use an encrypted computer and drop the database afterwards.

Files: `age -d -i KEY hamlet-storage-<time>.tar.age | tar -x -C <private empty folder>`, then check
each file against the SHA-256 in `manifest.json`. Delete the folder when done.

### Recovering into a NEW Supabase project (UNREHEARSED)

A real Supabase project already has its own `auth` and `storage` tables, so `verify-backup.sh` is not
the tool here: restore `public` in full, but only **data** into `auth` and `storage`. The steps below
have not been run against any Supabase project. Rehearse them on a spare project before relying on them.

1. Pick the backup, check it locally as above, and note its `createdAt`. Put the old site in
   maintenance mode. If the old project still works, do not delete or change it.
2. Create the new project (same Postgres major version). Do not schedule any cron job yet.
3. Prepare it (SQL editor or `psql`):

   ```sql
   create role hamlet_public_view_owner nologin noinherit nobypassrls;
   grant hamlet_public_view_owner to postgres;
   grant create on schema public to hamlet_public_view_owner;
   create schema if not exists supabase_migrations;
   -- A new project grants API roles access to every new table. Remove that first,
   -- or the restored tables end up MORE open than the originals.
   alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
   alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
   alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, service_role;
   ```

   Create any other role listed in the manifest that the project lacks.
4. Decrypt to a private folder on an encrypted disk: `age -d -i KEY -o db.dump <file>.dump.age`.
5. **Accounts first (data only).** `pg_restore -l db.dump > list.txt`, keep only the `TABLE DATA auth`
   and `SEQUENCE SET auth` lines except `auth schema_migrations`, then:

   ```
   PGOPTIONS='-c session_replication_role=replica' pg_restore -L list.txt --data-only -d "$NEW_DB" db.dump
   ```

   A column or table mismatch means Supabase's auth schema has changed since the backup: resolve it by
   hand, do not ignore it.
6. **Application data:** `pg_restore --schema=public --schema=supabase_migrations -d "$NEW_DB" db.dump`.
   Read every error. Errors about default privileges for Supabase-owned roles are likely; anything
   about a table, row, policy, function or grant must be fixed.
7. **HAMLET's own rules inside `auth` and `storage`** are not covered by data-only restores. Generate
   the SQL with `pg_restore --schema-only --schema=auth --schema=storage -f extra.sql db.dump`, then run
   only the `CREATE TRIGGER` statements on `auth.users` that call `public.` functions and the
   `CREATE POLICY` statements on `storage.objects`.
8. **Buckets and files:** restore the data of `storage.buckets` only (same list-file method). Do not
   load `storage.objects` rows; instead upload every file from the archive to its bucket and original
   name with overwrite (upsert) on, which recreates the rows. Names under `objects/_renamed/` are mapped
   in `manifest.json`. No upload script exists yet.
9. `revoke create on schema public from hamlet_public_view_owner;` Delete `db.dump` and `list.txt`.
10. Compare with the manifest:

    ```
    bash -c 'source scripts/resilience/backup-database.sh; echo "set search_path = pg_catalog;"; stats_sql; echo ";"' \
      | psql -X -A -t -q "$NEW_DB"
    ```

    `public.*` row counts must match. Check policies and grants, and run the database security advisor.
11. Recreate everything in *What is NOT in a backup*. Point the website at the new URL and keys and
    redeploy. Update the Paystack webhook URL. Users sign in again; passwords carry over.
12. **Before enabling email cron jobs**, review queued emails in the restored outbox tables, or
    customers may receive old messages again.
13. Reconcile payments (below), test one booking end to end, then reopen.

### Reconciling payments taken in the gap

Anything after the backup's `createdAt` is missing, but the money moved.

1. In Paystack, export all transactions, refunds and transfers from one hour before `createdAt` to now.
2. Match each reference against `paystack_checkout_references` and
   `booking_payment_records.provider_reference`.
3. For each unmatched one, identify the guest and stay (Paystack metadata, confirmation emails),
   recreate the booking and payment record through the normal admin process, and check the dates are
   not double-booked. Refund what cannot be honoured.
4. Check payouts made in the window so that none is paid twice.
5. Ask guests and partners who signed up or uploaded in the window to do so again.

### The drill

`scripts/resilience/restore-drill.sh` needs only PostgreSQL, `age` and Node. It builds a database from
the migrations, fills it with made-up data, backs it up while writes continue, restores it on a second
server and checks that damaged, altered or misdirected restores are refused. GitHub runs it when
migrations or these scripts change, and weekly. It does **not** test a Supabase project, the real
data, the storage upload or the recovery steps above.

### Retention (suggested)

Keep every daily backup for 90 days, set as one expiry rule on the bucket.
Data deleted from HAMLET stays in old backups until they expire: confirm this fits the privacy notice
and legal duties, especially for identity documents.

### Recovery targets (PROPOSALS, need owner approval)

| Target | Proposed | Meaning |
| --- | --- | --- |
| RPO | 24 hours | Up to a day of changes may be lost and must be reconciled |
| RTO | 1 working day | Time to be taking bookings again, once the procedure is rehearsed |

### Drill log

| Date (UTC) | What was restored | Where | Result | By |
| --- | --- | --- | --- | --- |
| 2026-12-23 | Synthetic data, database only | Throwaway local PostgreSQL 16 | Pass, 15 checks | Engineering agent |
