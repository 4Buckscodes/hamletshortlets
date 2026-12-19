# Security Review (production catalogue, 2026-12-19, read-only)

| ID | Item | Evidence | Disposition |
|----|------|----------|-------------|
| S-01 | SECURITY DEFINER inventory | 118 in `public`; 0 without fixed `search_path`; 6 anon-executable (`get_public_property_calendar`, `get_unavailable_property_ids`, `record_share_link_visit`, `resolve_public_share_link`, `resolve_referral_code`, `submit_property_enquiry`); of 72 authenticated-executable, 68 check `auth.uid()`/`has_role` and 4 are intentionally public | Guarded by `anon_function_surface.test.ts` (new checks added) |
| S-02 | 7 tables RLS-on with no policy (`customer_email_notifications`, `external_booking_request_sources`, `paystack_checkout_references`, `provider_listings`, `provider_partner_assignments`, `provider_sync_runs`, `rayprop_booking_notification_outbox`) | No anon/authenticated table privileges (verified) | ACCEPTED_EXCEPTION. Owner: engineering. Risk low (service-role only). Future: add explicit deny policies to silence advisor |
| S-03 | `public.public_properties` definer view | Owner `hamlet_public_view_owner`, `security_barrier`, anon has no raw `properties` access, no owner-private columns | ACCEPTED_EXCEPTION. Risk low. Guard: `public_properties_confidentiality` test |
| S-04 | `pg_net` in `public` | `restrict_pg_net_to_trusted_roles` applied | ACCEPTED_EXCEPTION; relocation risks breaking cron/webhook jobs; revisit with a staging rehearsal |
| S-05 | `resolve_referral_code` returns `partner_id` to anon | Contract tests assert it | ACCEPTED_EXCEPTION. Risk: profile UUID disclosure per valid code; owner engineering; future: drop field after updating `partner_network_registration` test |
| S-06 | Leaked-password protection disabled | Advisor | BLOCKED_EXTERNAL: Supabase Auth dashboard toggle |
| S-07 | Admin reconcile RPC missing in prod | See register F-01 | Fixed by CP-01 (applied, verified) |
| S-08 | Share-visit throttle | Already present in prod (identical body); earlier finding retracted | No change needed |
| S-09 | `npm audit --omit=dev`: `satori` moderate (SVG escaping) | Server-side flyer rendering of first-party text; upgrade is a breaking major | ACCEPTED_EXCEPTION. Owner engineering; future: upgrade with flyer visual regression |

No secret values were read or printed. Secret-scan of the diff: none added.
| S-10 | Next API routes | See register H-01. Authorisation lives in the database; route checks are defence in depth | Reviewed, no change |
| S-11 | Edge functions without JWT verification | See register H-02. `admin-send-email` and `rayprop-listings` keep `verify_jwt=true` | Reviewed, no change |
| S-12 | `/api/public/rayprop-listings` unthrottled at the Next layer | Upstream edge function rate-limits; cost exposure is RayProp API quota | ACCEPTED_EXCEPTION. Owner engineering. Future: Vercel firewall rate-limit rule (dashboard) |
| S-13 | Performance advisors | 44 unindexed FKs, 10 unused indexes, 4 multi-policy tables | ACCEPTED_EXCEPTION. Future: add covering indexes for hot FKs (`bookings`, `property_share_events`, `share_attribution_sessions`) once query plans show need; consolidate policies only with an RLS test rewrite |
