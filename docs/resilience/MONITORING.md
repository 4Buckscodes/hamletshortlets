# Monitoring: is HAMLET up?

## What is checked

`https://hamlet.rest/api/health` runs three checks:

| Check | Question it answers |
|---|---|
| `database` | Does the database service answer? |
| `internal_listings` | Can a visitor read HAMLET's own listings? Having none is not a fault. |
| `partner_catalogue` | Is the partner (RayProp) catalogue function reachable? |

The answer is kept for about a minute, so a change can take that long to show.

The partner check only asks "are you there?". It costs nothing against the partner's paid allowance,
but it cannot tell whether partner listings are correct or up to date.

The GitHub uptime check also opens the home page and `/stays`.

## What the status means

| Status | Meaning | Web code | What to do |
|---|---|---|---|
| `healthy` | All three checks pass | 200 | Nothing |
| `degraded` | Our own listings work; partner listings may be missing | 200 | Look into it the same day |
| `down` | Visitors cannot read our own listings | 503 | Act now |

## Turn on the GitHub check

Do this after `/api/health` is live on the site, otherwise the check reports "down".

1. In GitHub: **Settings, Secrets and variables, Actions, Variables**.
2. Add a repository variable `UPTIME_ENABLED` with the value `true`.
3. Optional: add `UPTIME_TARGET_URL` to check another address. The default is `https://hamlet.rest`.
4. In **Actions, Uptime check**, press **Run workflow** once and confirm it passes.
5. Make sure the responders below watch the repository's issues, or GitHub will not tell them.

It runs every 30 minutes. When the site is down it opens one issue labelled `uptime`, comments at
most every 6 hours while it stays down, and closes the issue on recovery. A `degraded` site only
shows a warning on the run; it does not open an issue.

To turn it off, set `UPTIME_ENABLED` to `false`.

## Add an outside monitor (recommended)

GitHub's schedule can run late or skip, and GitHub switches schedules off in a public repository
after 60 days without activity. An outside monitor does not depend on GitHub.

1. Create an account with a free uptime service (UptimeRobot and Better Stack are examples). Check
   that the free plan allows business use.
2. Add an HTTP monitor for `https://hamlet.rest/api/health`.
3. Alert when the code is not 200. Check every 5 minutes if the plan allows.
4. Send alerts to the phone and email of both responders.
5. Optional: add a second, lower-priority alert when the page contains `"degraded"`.

## Who responds

| Role | Name | Phone / email |
|---|---|---|
| First responder | _owner to fill in_ | _owner to fill in_ |
| Backup, if no reply in 30 minutes | _owner to fill in_ | _owner to fill in_ |

This repository is public. Keep personal phone numbers in a private record and name it here instead.

## First five minutes of an incident

1. **Confirm.** Open `https://hamlet.rest/api/health` and the home page on a phone using mobile
   data. Note the time and which check says `down`.
2. **Say you have it.** Tell the backup responder, and comment on the `uptime` issue. Do not post
   technical details or keys there.
3. **Did we just deploy?** If the trouble started after a release, use Vercel's Instant Rollback to
   the last good deployment: see
   [Deployment and rollback](../DEPLOYMENT_AND_ROLLBACK.md), section 5, Option B. The rest of that
   document records the original domain move; do not follow its full revert (Option A) without a
   developer.
4. **No recent deploy?** Check the status pages of Vercel and Supabase. If `database` is down, the
   problem is most likely at Supabase or in the site's database settings.
5. **Only `partner_catalogue` is down?** Our own listings still work. Do not roll back for this;
   check the function in Supabase and raise it with RayProp if needed.

Do not change or delete production data while trying to fix an outage.

## Not monitored yet

A "healthy" answer says nothing about these. Check them by hand:

- Payment webhooks (whether payments are being recorded).
- The email and notification queue.
- How fresh the partner listing copy is.
- Scheduled jobs.
- Sign-in, booking requests, photo delivery and the partner and admin screens.
