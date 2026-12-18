# Phase 3B — Independent review

**Reviewer:** Claude (AI), appointed by the project owner on 2026-12-18. Not a named human reviewer: if the sign-off gate requires one, this review does not satisfy it on its own.
**Candidate:** PR #265, head `8579e6ee10e176a7e996da789c289d018393b10f` (120 files, +8,739 / −373). Author of the package was a different session, so the reviewer is independent of the implementation author.
**Verdict: CHANGES REQUESTED. Do not merge, apply to production or deploy as it stands.**

## What was verified (and how)
| Check | Result |
|---|---|
| `SHA256SUMS.txt` in the ZIP vs ZIP contents | 17/17 files match |
| Every bundled file vs the PR head commit | 17/17 byte-identical |
| `payout_integrity.test.ts` re-run on the PR head in a clean checkout | 10/10 pass (reproduced independently) |
| Production baseline, read-only catalog queries on `jopnnevqnwrpldrojmdu`, 2026-12-18 | `update_payout_status` and `record_ledger_adjustment` fingerprints **still equal** the values pinned in the guarded proposal; owner `postgres`, `SECURITY DEFINER`, `search_path=""`, ACL = postgres/authenticated/service_role, no `anon`. The 2026-10-23 baseline is still valid for these two functions. |
| Production data today | `booking_payment_records`: **0 rows**; `bookings`: 5; payouts approved/paid: 0. No historical data to repair; blast radius of the payout change is currently nil. |
| Lock order in `update_payout_status` | Booking → referral reward → ledger row, re-check after locking, paid terminal, default-deny extension hooks: sound as written |

Not verified: full 704-test suite and build (taken from the report), the owner-agent extension SQL, the other eight migrations, the UI changes, and real multi-session concurrency. PGlite is single-connection; its `Promise.allSettled` test is not a real race.

## Blocking findings

### B1 — A manually recorded settlement line is payable (High, reproduced)
`record_ledger_adjustment` blocks beneficiary-backed commission types, but still allows `accommodation_revenue` and `mandatory_charges`, which are the types `update_payout_status` pays as owner settlements. Nothing ties a payable line to the real booking totals, enforces one line per booking, or separates who records from who pays.
**Probe 2:** on a completed booking whose real `accommodation_revenue` line was 450,000, an admin recorded a second `accommodation_revenue` entry for 1,350,000 and moved it to `paid`. Both rows exist; the manual one is `paid`.
Effect: one admin can create and pay an owner settlement that was never earned. It is audit-logged, but the package's claim that only verified workflows create payable lines is not true for owner settlements.
Suggested fix: reject payable types in `record_ledger_adjustment`, or mark workflow-created rows and let the updater pay only those; additionally cap/unique-ify owner settlement lines per booking and consider a second-admin approval.

### B2 — Paystack webhook and initialize depend on database objects that do not exist in production (High, verified)
The PR's `paystack-webhook` calls `verify_paystack_checkout_reference` and `paystack-initialize` calls `bind_paystack_checkout_reference`. Both functions and the `paystack_checkout_references` table appear only in `supabase/operations/proposals/paystack_checkout_reference_binding.sql`, which is marked "NOT A DEPLOYABLE MIGRATION". Production has none of them (checked). Both handlers fail closed (503) when the call fails.
Effect: deploying these edge functions before that SQL is applied means **no payment can be initiated or confirmed**. The handlers also create the Paystack transaction before binding, so a binding failure leaves an orphaned provider transaction.
This money path is also **outside the Phase 3B review package** (it covers 17 of 120 files).
Required: one documented release order (SQL first, then functions), a real migration with a version above production's head, and the Paystack changes included in a reviewed scope with their own rehearsal.

### B3 — Approving with a note makes a partner commission unpayable (Medium, reproduced)
`update_payout_status` writes `note = coalesce(clean_note, note)`, then the `partner_commission` check requires `entry_row.note = property_access.commission_note`. After any transition made with a note, the next transition fails.
**Probe 1:** `pending → approved` with note "Ops payout run" succeeds; `approved → paid` is rejected with "Partner commission beneficiary does not match an eligible written property-access commission". The existing tests miss this: they always go straight to `paid`, or approve non-partner types.
Effect: fail-closed, but approve-then-pay is the normal two-step flow, so partner commissions get stuck if the admin UI sends a note.
Suggested fix: stop overwriting `note` (put the payout note in the audit log), or drop `note` from the comparison.

### B4 — Reversed payouts can be re-approved and paid (Medium, reproduced; confirm intent)
Only `paid` is terminal. **Probe 3:** an owner settlement set to `reversed` on a completed booking was then moved to `paid`. If `reversed` is meant to be final (cancel/refund reversals), this reopens the money. Define the allowed-transition table and enforce it; reversed should need an explicit, audited reopen.

## Process findings
- **P1 — Not mergeable.** GitHub reports the PR conflicts with `main` (`mergeable_state: dirty`). It must be rebased and re-tested, so the reviewed SHA will change; this review applies to `8579e6ee` only.
- **P2 — Scope.** 120 files in one PR, with payment, database security, UI, analytics consent, blog and provider-sync changes mixed. Split it so each money or security change has its own reviewed commit.
- **P3 — Guarded SQL sits in the auto-apply folder.** The core payout migration is meant to go through the guarded proposal (fingerprint checks), yet it is also in `supabase/migrations/`. A plain `supabase db push` would apply it and seven other migrations unguarded. Production applied the RayProp outbox as `20261217182520`, while the PR carries it as `20261217150000`, so history drift remains. Resolve the migration history before any push.
- **P4 — No Phase 3B rollback SQL** in `supabase/rollbacks/` (only the 20261212 migrations have one). The package acknowledges this.
- **P5 — Rehearsal.** No disposable Supabase rehearsal or real concurrent-session test has run. The repo's CI workflow already starts a disposable stack (`supabase start`); using it for this SQL is cheap.
- **P6 — Stale dates.** The package header says 2026-10-23; the baseline is now re-verified, so update the dates and fingerprint note.

## Sign-off
| Field | Value |
|---|---|
| Reviewer | Claude (AI), appointed 2026-12-18 |
| Candidate SHA | `8579e6ee10e176a7e996da789c289d018393b10f` |
| Verdict | **Changes requested** (B1, B2, B3, B4 blocking) |
| Scope reviewed | Core payout migration and guarded proposal; Paystack handler diffs (read only); production baseline (read only). Owner-agent extension not reviewed. |
| Approval scope | None. Nothing approved for apply, merge or deploy. |
| Retest needed | Re-review after fixes and rebase; add tests for B1, B3 and B4. |

## Appendix: reproduction (add to `supabase/tests/payout_integrity.test.ts` inside the main `describe`)
The probes reuse that file's helpers (`approveApplication`, `grantPartnerCommission`, `createActiveReferral`, `booking`, `confirm`, `complete`, `line`, `setPayout`).

```ts
async function matrix(ref: string, start: number) {
  await approveApplication(agentId, 'Amaka Agent', 'agent@hamlet.test');
  await approveApplication(cohostId, 'Bisi Cohost', 'cohost@hamlet.test');
  await approveApplication(referrerId, 'Seyi Referrer', 'referrer@hamlet.test');
  await grantPartnerCommission(cohostId);
  await createActiveReferral(referrerId, agentId, referrerCode);
  const b = await booking(ref, start);
  await confirm(b);
  await complete(b.id);
  return b;
}

it('B3: partner commission approved with a note can still be paid', async () => {
  const b = await matrix('HML-PROBE-NOTE', 40);
  const pc = await line(b.id, 'partner_commission');
  await setPayout(pc.id, 'approved');
  await setPayout(pc.id, 'paid'); // currently throws "...written property-access commission..."
});

it('B1: a manual accommodation_revenue entry must not be payable', async () => {
  const b = await matrix('HML-PROBE-MANUAL', 40);
  const real = await line(b.id, 'accommodation_revenue');
  const created = await asUser(db, adminId, tx => tx.query<{ id: string }>(
    `select public.record_ledger_adjustment($1,'accommodation_revenue',$2,'recorded','Manual duplicate settlement',null,0,null) as id`,
    [b.id, real.amount * 3]));
  await expect(setPayout((created as any).rows[0].id, 'paid')).rejects.toThrow(); // currently succeeds
});

it('B4: a reversed owner settlement must not be payable again', async () => {
  const b = await matrix('HML-PROBE-REVERSED', 40);
  const real = await line(b.id, 'accommodation_revenue');
  await setPayout(real.id, 'reversed');
  await expect(setPayout(real.id, 'paid')).rejects.toThrow(); // currently succeeds
});
```

---

## Addendum: findings addressed on 2026-12-18 (not yet independently re-reviewed)

| Finding | Status | Evidence |
| --- | --- | --- |
| B1 duplicate owner settlement payable | Fixed in code and tests | Three regression tests in `supabase/tests/payout_integrity.test.ts`; they fail on the old migration and pass on the fix |
| B2 Paystack binding not deployable | Fixed as an additive migration `20261218110000`; the trigger remains a later proposal | `paystack_checkout_reference_migration.test.ts` (4 tests) |
| B3 payout note overwrote the ledger note | Fixed | regression test |
| B4 reversed was not terminal | Fixed | regression test; `payoutGovernance.test.ts` |
| P4 rollback SQL | Added | `supabase/rollbacks/20261218100000_*`, `20261218110000_*` |
| Stale 2026-10-23 dates and superseded hashes in the package docs | Hashes superseded; recompute before sign-off | see `PHASE_3B_RELEASE_RUNBOOK.md` |

The verdict stays CHANGES REQUESTED until a reviewer other than the author re-checks the fixed migration and signs off. Nothing has been applied to production. See `docs/production-readiness/PHASE_3B_RELEASE_RUNBOOK.md`.
