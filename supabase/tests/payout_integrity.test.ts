import { readFile } from 'node:fs/promises';
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asAnon,
  asServiceRole,
  asUser,
  createCorePayoutTestDb,
  createMigratedTestDb,
  createTestUser,
  resetTestData,
} from './helpers/testDb.ts';

const VERIFIED_ALL = {
  ownership: 'verified',
  identity: 'verified',
  authority: 'verified',
  inspection: 'verified',
};

describe('Phase 3B payout and beneficiary integrity', () => {
  let db: PGlite;
  let adminId: string;
  let ownerId: string;
  let agentId: string;
  let agentCode: string;
  let cohostId: string;
  let referrerId: string;
  let referrerCode: string;
  let guestId: string;
  let propertyId: string;
  let today: string;
  let bookingSequence: number;

  const addDays = (iso: string, days: number) => {
    const date = new Date(`${iso}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };

  async function networkMember(email: string, fullName: string, role: string) {
    const id = await createTestUser(db, { email, fullName, role: 'guest' });
    await asUser(db, id, tx =>
      tx.query(`select * from public.join_partner_network($1, $2, $3)`, [
        role,
        `${fullName} Homes`,
        `+234807${String(id).replace(/\D/g, '').padEnd(7, '7').slice(0, 7)}`,
      ]),
    );
    const { rows } = await db.query<{ referral_code: string }>(
      `select referral_code from public.profiles where id = $1`,
      [id],
    );
    return { id, code: rows[0].referral_code };
  }

  async function approveApplication(userId: string, fullName: string, email: string) {
    const applicationId = await asServiceRole(db, async tx => {
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.partner_applications (
           applicant_id, full_name, email, phone, company, role, areas, properties_count, motivation
         ) values (
           $1::uuid, $2, $3, '+2348099990000', 'Verified Stays', 'Closing Agent', array['Ikoyi'], 0,
           'Closing agent for Ikoyi and Victoria Island stays.'
         )
         returning id`,
        [userId, fullName, email],
      );
      return rows[0].id;
    });
    await asUser(db, adminId, tx =>
      tx.query(`select public.review_partner_application($1::uuid, 'approved', 'Identity verified.')`, [applicationId]),
    );
  }

  async function createProperty() {
    const { rows } = await asUser(db, ownerId, tx =>
      tx.query<{ id: string }>(
        `select public.submit_partner_property($1::jsonb, $2::jsonb) as id`,
        [
          JSON.stringify({
            title: 'Ikoyi Waterfront Two-Bedroom',
            property_type: 'Serviced apartment',
            area: 'Ikoyi',
            public_address: '8 Bourdillon Road, Ikoyi',
            nightly_rate: 150_000,
            cleaning_fee: 25_000,
            mandatory_charges: [{ label: 'Cleaning & turnover (mandatory)', amount: 25_000 }],
            refundable_deposit: 100_000,
            bedrooms: 2,
            bathrooms: 2,
            capacity: 4,
            bed_setup: '2 Queen beds',
            amenities: ['24/7 Power'],
            image_urls: ['/images/prop/living-1.jpg'],
            house_rules: ['No smoking'],
          }),
          JSON.stringify({ authority_basis: 'Registered title deed', submitted_role: 'Owner', docs: [] }),
        ],
      ),
    );
    await asUser(db, adminId, tx =>
      tx.query(
        `select public.review_partner_property($1, 'approved', 'Verified across all four HAMLET pillars.', $2::jsonb)`,
        [propertyId = rows[0].id, JSON.stringify(VERIFIED_ALL)],
      ),
    );
    return propertyId;
  }

  async function booking(reference?: string, offset?: number) {
    bookingSequence += 1;
    const bookingReference = reference ?? `HML-PAYOUT-${bookingSequence}`;
    const start = offset ?? 10 + bookingSequence * 10;
    return asUser(db, guestId, async tx => {
      const { rows } = await tx.query<{
        id: string;
        guest_total: number;
        closing_agent_id: string | null;
        accommodation_subtotal: number;
        owner_agent_deal_commission_ngn: number;
      }>(
        `insert into public.bookings (
           reference, property_id, guest_id, check_in, check_out, guest_count, status, guest_referral_source
         ) values ($1, $2, $3::uuid, $4::date, $5::date, 2, 'requested', $6)
         returning id, guest_total, closing_agent_id::text,
                   accommodation_subtotal, owner_agent_deal_commission_ngn`,
        [bookingReference, propertyId, guestId, addDays(today, start), addDays(today, start + 3), agentCode],
      );
      return { ...rows[0], reference: bookingReference };
    });
  }

  async function confirm(b: { id: string; guest_total: number; reference: string }) {
    await asUser(db, adminId, tx =>
      tx.query(`select public.transition_booking($1, 'awaiting_payment', 'Dates and terms confirmed.')`, [b.id]),
    );
    await asServiceRole(db, tx =>
      tx.query(
        `select public.confirm_booking_payment_webhook($1, 'Paystack', $2, $3::integer + (select refundable_deposit from public.bookings where id = $1), 0, 'NGN')`,
        [b.id, `PSK_${b.reference}`, b.guest_total],
      ),
    );
  }

  const complete = (bookingId: string) =>
    asUser(db, adminId, tx =>
      tx.query(`select public.transition_booking($1, 'completed', 'Stay completed.')`, [bookingId]),
    );

  const line = async (bookingId: string, type: string) => {
    const { rows } = await db.query<{
      id: string;
      amount: number;
      payout_status: string;
      status: string;
      beneficiary_user_id: string | null;
    }>(
      `select id::text, amount, payout_status, status, beneficiary_user_id::text
       from public.booking_payment_records where booking_id = $1 and record_type = $2`,
      [bookingId, type],
    );
    return rows[0];
  };

  const setPayout = (entryId: string, next: string) =>
    asUser(db, adminId, tx =>
      tx.query(`select public.update_payout_status($1::uuid, $2, 'Ops payout run')`, [entryId, next]),
    );

  async function grantPartnerCommission(targetPartnerId: string) {
    await asUser(db, adminId, tx =>
      tx.query(
        `select public.grant_property_assignment($1, $2::uuid, $3, $4, $5)`,
        [
          propertyId,
          targetPartnerId,
          'Guest check-in and concierge operations',
          0.1,
          'Mandate #CM-2026-088 signed 12 Oct 2026',
        ],
      ),
    );
  }

  async function createActiveReferral(referrer: string, referred: string, code: string) {
    await asServiceRole(db, tx =>
      tx.query(
        `insert into public.partner_referrals (
           referrer_partner_id, referred_partner_id, referral_code, status,
           earning_window_days, activated_at, eligibility_starts_at, eligibility_ends_at
         ) values ($1::uuid, $2::uuid, $3, 'active', 90, now(), now(), now() + interval '90 days')`,
        [referrer, referred, code],
      ),
    );
  }

  beforeAll(async () => {
    db = await createMigratedTestDb();
    today = (await db.query<{ today: string }>(`select current_date::text as today`)).rows[0].today;
  });

  beforeEach(async () => {
    await resetTestData(db);
    bookingSequence = 0;
    adminId = await createTestUser(db, { email: 'ops@hamlet.test', fullName: 'HAMLET Ops', role: 'admin' });
    guestId = await createTestUser(db, { email: 'guest@hamlet.test', fullName: 'Ngozi Guest', role: 'guest' });
    ({ id: ownerId } = await networkMember('owner@hamlet.test', 'Chidi Owner', 'property_owner'));
    ({ id: agentId, code: agentCode } = await networkMember('agent@hamlet.test', 'Amaka Agent', 'closing_agent'));
    ({ id: referrerId, code: referrerCode } = await networkMember('referrer@hamlet.test', 'Seyi Referrer', 'property_owner'));
    cohostId = await createTestUser(db, { email: 'cohost@hamlet.test', fullName: 'Bisi Cohost', role: 'partner' });
    await createProperty();
  });

  afterAll(async () => {
    await db?.close();
  });

  it('keeps non-payable manual adjustments and rejects beneficiary-backed commissions and unsupported payouts', async () => {
    const b = await booking('HML-PAYOUT-MANUAL', 20);
    await confirm(b);

    const created = await asUser(db, adminId, async tx => {
      const { rows } = await tx.query<{ id: string }>(
        `select public.record_ledger_adjustment($1, 'provider_charge', 2500, 'recorded',
           'Actual gateway fee correction', 'MANUAL-FEE-1', 0, 'Provider statement reviewed') as id`,
        [b.id],
      );
      return rows[0].id;
    });
    const accountingLine = await db.query<{ record_type: string; beneficiary_user_id: string | null; payout_status: string }>(
      `select record_type, beneficiary_user_id::text, payout_status
       from public.booking_payment_records where id = $1`,
      [created],
    );
    expect(accountingLine.rows[0]).toEqual({
      record_type: 'provider_charge',
      beneficiary_user_id: null,
      payout_status: 'not_applicable',
    });

    const audit = await db.query<{ action: string; target: string; detail: string }>(
      `select action, target, detail from public.admin_audit_log
       where action = 'ledger_adjustment_recorded' and target = $1`,
      [b.reference],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0].detail).toContain('provider_charge (2500 NGN, recorded)');

    await expect(asUser(db, guestId, tx =>
      tx.query(
        `select public.record_ledger_adjustment($1, 'provider_charge', 1000, 'recorded', 'Guest correction attempt')`,
        [b.id],
      ),
    )).rejects.toThrow(/Only active administrators/i);

    const suspendedAdminId = await createTestUser(db, {
      email: 'suspended-admin@hamlet.test',
      fullName: 'Suspended Admin',
      role: 'admin',
    });
    await asServiceRole(db, tx =>
      tx.query(`update public.profiles set account_status = 'suspended' where id = $1::uuid`, [suspendedAdminId]),
    );
    await expect(asUser(db, suspendedAdminId, tx =>
      tx.query(
        `select public.record_ledger_adjustment($1, 'provider_charge', 1000, 'recorded', 'Suspended admin attempt')`,
        [b.id],
      ),
    )).rejects.toThrow(/Only active administrators/i);
    await expect(asUser(db, suspendedAdminId, tx =>
      tx.query(`select public.update_payout_status($1::uuid, 'pending', null)`, [created]),
    )).rejects.toThrow(/Only active administrators/i);

    for (const commissionType of [
      'partner_commission',
      'closing_agent_commission',
      'referral_reward',
    ]) {
      await expect(
        asUser(db, adminId, tx =>
          tx.query(
            `select public.record_ledger_adjustment($1, $2, 1000, 'recorded', 'Manual commission test')`,
            [b.id, commissionType],
          ),
        ),
      ).rejects.toThrow(/Beneficiary-backed commissions must be created by their verified attribution workflow/i);
    }

    await expect(setPayout(created, 'paid')).rejects.toThrow(/Only supported owner settlements and attributable commission/i);

    const { rows: args } = await db.query<{ arguments: string }>(
      `select pg_get_function_arguments('public.record_ledger_adjustment(text,text,integer,text,text,text,integer,text)'::regprocedure) as arguments`,
    );
    expect(args[0].arguments).not.toMatch(/beneficiary/i);
  });

  it('blocks approval before completion and keeps paid terminal across all intermediate-state reversal attempts', async () => {
    const b = await booking('HML-PAYOUT-PAID-TERMINAL', 30);
    await confirm(b);
    const ownerSettlement = await line(b.id, 'accommodation_revenue');

    await expect(asUser(db, guestId, tx =>
      tx.query(`select public.update_payout_status($1::uuid, 'paid', null)`, [ownerSettlement.id]),
    )).rejects.toThrow(/Only active administrators/i);
    await expect(setPayout(ownerSettlement.id, 'invalid')).rejects.toThrow(/Unsupported payout status/i);
    await expect(setPayout(ownerSettlement.id, 'approved')).rejects.toThrow(/booking stay is completed/i);
    await expect(setPayout(ownerSettlement.id, 'paid')).rejects.toThrow(/booking stay is completed/i);

    await complete(b.id);
    await setPayout(ownerSettlement.id, 'paid');
    for (const status of ['pending', 'approved', 'withheld', 'reversed']) {
      await expect(setPayout(ownerSettlement.id, status)).rejects.toThrow(/paid payout is terminal/i);
      expect((await line(b.id, 'accommodation_revenue')).payout_status).toBe('paid');
    }
    // Explicitly exercise the formerly possible paid → pending → reversed bypass.
    await expect(setPayout(ownerSettlement.id, 'pending')).rejects.toThrow(/paid payout is terminal/i);
    await expect(setPayout(ownerSettlement.id, 'reversed')).rejects.toThrow(/paid payout is terminal/i);
    await setPayout(ownerSettlement.id, 'paid');
    expect((await line(b.id, 'accommodation_revenue'))).toMatchObject({ payout_status: 'paid', status: 'settled' });
  });

  it('races a payout request against booking completion without paying an incomplete stay', async () => {
    const b = await booking('HML-PAYOUT-COMPLETION-RACE', 35);
    await confirm(b);
    const ownerSettlement = await line(b.id, 'accommodation_revenue');

    const [payoutAttempt, completionAttempt] = await Promise.allSettled([
      setPayout(ownerSettlement.id, 'paid'),
      complete(b.id),
    ]);

    expect(completionAttempt.status).toBe('fulfilled');
    const afterRace = await db.query<{ booking_status: string; payout_status: string }>(
      `select b.status as booking_status, r.payout_status
       from public.bookings b
       join public.booking_payment_records r on r.booking_id = b.id
       where b.id = $1 and r.id = $2`,
      [b.id, ownerSettlement.id],
    );
    expect(afterRace.rows[0].booking_status).toBe('completed');
    if (payoutAttempt.status === 'rejected') {
      expect(String(payoutAttempt.reason)).toMatch(/booking stay is completed/i);
      // The completion path may move the line to approved in the same transaction;
      // it must not be paid by the request that observed the incomplete stay.
      expect(afterRace.rows[0].payout_status).not.toBe('paid');
    } else {
      expect(afterRace.rows[0].payout_status).toBe('paid');
    }

    // The booking row is now complete, so retrying a request that lost the race
    // is safe; the state must never be paid while the booking is incomplete.
    await setPayout(ownerSettlement.id, 'paid');
    expect((await db.query<{ booking_status: string; payout_status: string }>(
      `select b.status as booking_status, r.payout_status
       from public.bookings b
       join public.booking_payment_records r on r.booking_id = b.id
       where b.id = $1 and r.id = $2`,
      [b.id, ownerSettlement.id],
    )).rows[0]).toEqual({ booking_status: 'completed', payout_status: 'paid' });
  });

  it('pays the five core types only after completion with exact beneficiaries, current eligibility, and identity verification', async () => {
    await approveApplication(agentId, 'Amaka Agent', 'agent@hamlet.test');
    await approveApplication(cohostId, 'Bisi Cohost', 'cohost@hamlet.test');
    await approveApplication(referrerId, 'Seyi Referrer', 'referrer@hamlet.test');
    await grantPartnerCommission(cohostId);
    await createActiveReferral(referrerId, agentId, referrerCode);

    const b = await booking('HML-PAYOUT-COMMISSION-MATRIX', 40);
    expect(b.closing_agent_id).toBe(agentId);
    await confirm(b);

    const accommodation = await line(b.id, 'accommodation_revenue');
    const mandatory = await line(b.id, 'mandatory_charges');
    const partnerCommission = await line(b.id, 'partner_commission');
    const closingCommission = await line(b.id, 'closing_agent_commission');
    expect(partnerCommission).toMatchObject({ beneficiary_user_id: cohostId, payout_status: 'pending' });
    expect(closingCommission).toMatchObject({ beneficiary_user_id: agentId, payout_status: 'pending' });
    expect(accommodation.beneficiary_user_id).toBeNull();
    expect(mandatory.beneficiary_user_id).toBeNull();

    await expect(setPayout(closingCommission.id, 'approved')).rejects.toThrow(/booking stay is completed/i);
    await complete(b.id);
    const referralReward = await line(b.id, 'referral_reward');
    expect(referralReward).toMatchObject({ beneficiary_user_id: referrerId, payout_status: 'pending' });

    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set beneficiary_user_id = $2::uuid where id = $1`, [accommodation.id, cohostId]),
    );
    await expect(setPayout(accommodation.id, 'approved')).rejects.toThrow(/Owner settlement lines cannot carry/i);
    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set beneficiary_user_id = null where id = $1`, [accommodation.id]),
    );

    // A different but identity-verified account cannot be substituted for a commission beneficiary.
    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set beneficiary_user_id = $2::uuid where id = $1`, [partnerCommission.id, agentId]),
    );
    await expect(setPayout(partnerCommission.id, 'approved')).rejects.toThrow(/property-access commission/i);
    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set beneficiary_user_id = $2::uuid where id = $1`, [partnerCommission.id, cohostId]),
    );

    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set beneficiary_user_id = $2::uuid where id = $1`, [closingCommission.id, cohostId]),
    );
    await expect(setPayout(closingCommission.id, 'approved')).rejects.toThrow(/must match the booking closing agent/i);
    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set beneficiary_user_id = $2::uuid where id = $1`, [closingCommission.id, agentId]),
    );

    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set beneficiary_user_id = null where id = $1`, [referralReward.id]),
    );
    await expect(setPayout(referralReward.id, 'approved')).rejects.toThrow(/requires its attributed beneficiary/i);
    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set beneficiary_user_id = $2::uuid where id = $1`, [referralReward.id, cohostId]),
    );
    await expect(setPayout(referralReward.id, 'approved')).rejects.toThrow(/eligible, completed-booking referral reward/i);
    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set beneficiary_user_id = $2::uuid where id = $1`, [referralReward.id, referrerId]),
    );

    for (const payout of [accommodation, mandatory, partnerCommission, closingCommission, referralReward]) {
      await setPayout(payout.id, 'paid');
      expect((await db.query<{ payout_status: string }>(
        `select payout_status from public.booking_payment_records where id = $1`, [payout.id],
      )).rows[0].payout_status).toBe('paid');
    }


  });

  it('keeps owner-agent payout unavailable in core, then enables only the exact accepted-offer snapshot extension', async () => {
    await approveApplication(agentId, 'Amaka Agent', 'agent@hamlet.test');
    await approveApplication(cohostId, 'Bisi Cohost', 'cohost@hamlet.test');

    const offerId = await asServiceRole(db, async tx => {
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.owner_agent_deal_offers (
           property_id, created_by, target_agent_id, commission_type,
           commission_rate_bps, terms_note, expires_at
         ) values ($1, $2::uuid, $3::uuid, 'percentage', 1000,
                   'Signed owner-agent commission terms', now() + interval '2 days')
         returning id::text`,
        [propertyId, ownerId, agentId],
      );
      return rows[0].id;
    });
    await asUser(db, agentId, tx =>
      tx.query(`select public.accept_owner_agent_deal_offer($1::uuid)`, [offerId]),
    );

    const dealBooking = await booking('HML-PAYOUT-OWNER-AGENT-EXTENSION', 60);
    await confirm(dealBooking);
    const ownerAgentCommission = await line(dealBooking.id, 'owner_agent_deal_commission');
    expect(ownerAgentCommission).toMatchObject({ beneficiary_user_id: agentId, payout_status: 'pending' });
    expect(await line(dealBooking.id, 'closing_agent_commission')).toBeUndefined();
    await complete(dealBooking.id);

    // The owner-agent workflow still creates its booking-time ledger line, but
    // core payout hardening does not silently opt into its absent contract.
    await expect(setPayout(ownerAgentCommission.id, 'paid')).rejects.toThrow(/Only supported owner settlements/i);
    await expect(asUser(db, adminId, tx =>
      tx.query(
        `select public.record_ledger_adjustment($1, 'owner_agent_deal_commission', 1000, 'recorded', 'Manual owner-agent commission')`,
        [dealBooking.id],
      ),
    )).rejects.toThrow(/Unsupported ledger entry type/i);

    // Model the production-observed service_role RPC grants for this local wrapper test.
    await db.exec(`
      grant execute on function public.update_payout_status(uuid, text, text) to service_role;
      grant execute on function public.record_ledger_adjustment(text, text, integer, text, text, text, integer, text) to service_role;
    `);
    const extension = await readFile(
      new URL('../operations/proposals/payout_integrity_owner_agent_extension_phase3b.sql', import.meta.url),
      'utf8',
    );
    await db.exec(extension);

    // Wrong but otherwise active and verified recipients cannot steal the deal payout.
    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set beneficiary_user_id = $2::uuid where id = $1`, [ownerAgentCommission.id, cohostId]),
    );
    await expect(setPayout(ownerAgentCommission.id, 'approved')).rejects.toThrow(/beneficiary or amount does not match the booking-time deal snapshot/i);
    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set beneficiary_user_id = $2::uuid where id = $1`, [ownerAgentCommission.id, agentId]),
    );

    const currentAmount = ownerAgentCommission.amount;
    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set amount = amount + 100 where id = $1`, [ownerAgentCommission.id]),
    );
    await expect(setPayout(ownerAgentCommission.id, 'approved')).rejects.toThrow(/beneficiary or amount does not match the booking-time deal snapshot/i);
    await asServiceRole(db, tx =>
      tx.query(`update public.booking_payment_records set amount = $2 where id = $1`, [ownerAgentCommission.id, currentAmount]),
    );

    await expect(asServiceRole(db, tx =>
      tx.query(
        `update public.bookings set owner_agent_deal_commission_ngn = owner_agent_deal_commission_ngn + 1 where id = $1`,
        [dealBooking.id],
      ),
    )).rejects.toThrow(/immutable after booking creation/i);

    // The accepted offer and immutable booking snapshot must also agree on the terms.
    await asServiceRole(db, tx =>
      tx.query(`update public.owner_agent_deal_offers set commission_rate_bps = 2000 where id = $1`, [offerId]),
    );
    await expect(setPayout(ownerAgentCommission.id, 'approved')).rejects.toThrow(/accepted offer and immutable booking-time agreement snapshot/i);
    await asServiceRole(db, tx =>
      tx.query(`update public.owner_agent_deal_offers set commission_rate_bps = 1000 where id = $1`, [offerId]),
    );

    await setPayout(ownerAgentCommission.id, 'paid');
    expect((await line(dealBooking.id, 'owner_agent_deal_commission'))).toMatchObject({
      payout_status: 'paid',
      status: 'settled',
      beneficiary_user_id: agentId,
    });
  });

  it('holds an unverified closing-agent payout and releases the same attributed line after verification', async () => {
    const b = await booking('HML-PAYOUT-IDENTITY-HOLD', 70);
    await confirm(b);
    await complete(b.id);
    const commission = await line(b.id, 'closing_agent_commission');
    expect(commission.payout_status).toBe('pending');
    await expect(setPayout(commission.id, 'approved')).rejects.toThrow(/Complete HAMLET identity verification/i);
    await approveApplication(agentId, 'Amaka Agent', 'agent@hamlet.test');
    await setPayout(commission.id, 'approved');
    expect((await line(b.id, 'closing_agent_commission')).payout_status).toBe('approved');
  });

  it('does not duplicate commission reversals when cancellation, refund, and refund retry touch the existing reversal path', async () => {
    await approveApplication(cohostId, 'Bisi Cohost', 'cohost@hamlet.test');
    await grantPartnerCommission(cohostId);
    const b = await booking('HML-PAYOUT-REVERSAL-IDEMPOTENCY', 80);
    await confirm(b);

    await asUser(db, adminId, tx =>
      tx.query(`select public.transition_booking($1, 'cancelled', 'Operations cancellation')`, [b.id]),
    );
    const afterCancellation = await db.query<{ count: string }>(
      `select count(*)::text as count from public.booking_payment_records
       where booking_id = $1 and record_type = 'commission_reversal'`,
      [b.id],
    );
    expect(Number(afterCancellation.rows[0].count)).toBe(2);

    await asUser(db, adminId, tx =>
      tx.query(`select public.record_booking_refund($1, 100, 'BANK-REFUND-IDEMPOTENT', 'Verified guest refund transfer')`, [b.id]),
    );
    await asUser(db, adminId, tx =>
      tx.query(`select public.record_booking_refund($1, 100, 'BANK-REFUND-IDEMPOTENT', 'Verified guest refund transfer')`, [b.id]),
    );

    const afterRefundReplay = await db.query<{ reversals: string; refunds: string }>(
      `select
         count(*) filter (where record_type = 'commission_reversal')::text as reversals,
         count(*) filter (where record_type = 'refund')::text as refunds
       from public.booking_payment_records where booking_id = $1`,
      [b.id],
    );
    expect(afterRefundReplay.rows[0]).toEqual({ reversals: '2', refunds: '1' });
  });

  it('pins the core production wrapper to the refreshed function baseline and fails closed on local drift', async () => {
    const proposal = await readFile(new URL('../operations/proposals/payout_integrity_phase3a.sql', import.meta.url), 'utf8');
    const migration = await readFile(new URL('../migrations/20261218100000_payout_integrity_terminal_and_beneficiaries.sql', import.meta.url), 'utf8');
    expect(proposal).toContain(migration.trim());
    expect(migration).not.toMatch(/owner_agent_deal_(?:offers|commission|id|agent_id)/i);
    expect(proposal).not.toMatch(/exception\s+when\s+others/i);

    const before = await db.query<{ definition: string }>(
      `select pg_get_functiondef('public.update_payout_status(uuid,text,text)'::regprocedure) as definition`,
    );
    await expect(db.exec(proposal)).rejects.toThrow(/body fingerprint changed from the 2026-10-23 production baseline/i);
    await db.exec('rollback');
    const after = await db.query<{ definition: string }>(
      `select pg_get_functiondef('public.update_payout_status(uuid,text,text)'::regprocedure) as definition`,
    );
    expect(after.rows[0].definition).toBe(before.rows[0].definition);
  });

  it('exposes only the intended updater grant and records its booking-first/referral-reward lock order', async () => {
    const { rows: acl } = await db.query<{ signature: string; is_security_definer: boolean; search_path: string[] | null }>(
      `select p.oid::regprocedure::text as signature, p.prosecdef as is_security_definer, p.proconfig as search_path
       from pg_proc p where p.oid = 'public.update_payout_status(uuid,text,text)'::regprocedure`,
    );
    expect(acl[0].signature.replace(/\s/g, '')).toBe('update_payout_status(uuid,text,text)');
    expect(acl[0].is_security_definer).toBe(true);
    expect(acl[0].search_path).toContain('search_path=""');

    await expect(asAnon(db, tx =>
      tx.query(`select public.update_payout_status(gen_random_uuid(), 'paid', null)`),
    )).rejects.toThrow(/permission denied for function update_payout_status/i);

    const { rows: definition } = await db.query<{ body: string }>(
      `select pg_get_functiondef('public.update_payout_status(uuid,text,text)'::regprocedure) as body`,
    );
    const bookingLock = definition[0].body.indexOf('from public.bookings b');
    const referralRewardLock = definition[0].body.indexOf('from public.partner_referral_rewards r');
    const ledgerLock = definition[0].body.indexOf('from public.booking_payment_records r\n  where r.id = target_entry_id\n  for update');
    expect(bookingLock).toBeGreaterThan(-1);
    expect(referralRewardLock).toBeGreaterThan(bookingLock);
    expect(ledgerLock).toBeGreaterThan(referralRewardLock);
  });
  async function completedMatrixBooking(reference: string) {
    await approveApplication(agentId, 'Amaka Agent', 'agent@hamlet.test');
    await approveApplication(cohostId, 'Bisi Cohost', 'cohost@hamlet.test');
    await approveApplication(referrerId, 'Seyi Referrer', 'referrer@hamlet.test');
    await grantPartnerCommission(cohostId);
    await createActiveReferral(referrerId, agentId, referrerCode);
    const b = await booking(reference, 40);
    await confirm(b);
    await complete(b.id);
    return b;
  }

  it('does not let a manually recorded owner settlement line be created or paid', async () => {
    const b = await completedMatrixBooking('HML-REVIEW-MANUAL');
    for (const type of ['accommodation_revenue', 'mandatory_charges']) {
      await expect(asUser(db, adminId, tx =>
        tx.query(
          `select public.record_ledger_adjustment($1, $2, 1350000, 'recorded', 'Manual duplicate settlement')`,
          [b.id, type],
        ),
      )).rejects.toThrow(/created by the booking payment workflow/i);
    }
    const real = await line(b.id, 'accommodation_revenue');
    await setPayout(real.id, 'paid');

    // Defence in depth: even a duplicate row written outside the RPC cannot be paid a second time.
    const duplicate = await asServiceRole(db, tx =>
      tx.query<{ id: string }>(
        `insert into public.booking_payment_records (booking_id, record_type, amount, status, description)
         values ($1, 'accommodation_revenue', $2, 'recorded', 'Legacy manual duplicate') returning id::text as id`,
        [b.id, real.amount * 3],
      ),
    );
    await expect(setPayout((duplicate as { rows: Array<{ id: string }> }).rows[0].id, 'paid')).rejects.toThrow(/already approved or paid/i);
  });

  it('keeps the ledger note when a payout moves through approved and paid with a payout note', async () => {
    const b = await completedMatrixBooking('HML-REVIEW-NOTE');
    const commission = await line(b.id, 'partner_commission');
    const before = (await db.query<{ note: string | null }>(
      `select note from public.booking_payment_records where id = $1`, [commission.id],
    )).rows[0].note;
    await setPayout(commission.id, 'approved'); // setPayout passes the note 'Ops payout run'
    await setPayout(commission.id, 'paid');
    const after = (await db.query<{ note: string | null; payout_status: string }>(
      `select note, payout_status from public.booking_payment_records where id = $1`, [commission.id],
    )).rows[0];
    expect(after.payout_status).toBe('paid');
    expect(after.note).toBe(before);
    const audit = await db.query<{ detail: string }>(
      `select detail from public.admin_audit_log where action = 'payout_approved' and target = $1`, [b.id],
    );
    expect(audit.rows[0].detail).toContain('Ops payout run');
  });

  it('keeps a reversed payout terminal and allows an idempotent reversed request', async () => {
    const b = await completedMatrixBooking('HML-REVIEW-REVERSED');
    const real = await line(b.id, 'accommodation_revenue');
    await setPayout(real.id, 'reversed');
    for (const status of ['pending', 'approved', 'paid', 'withheld']) {
      await expect(setPayout(real.id, status)).rejects.toThrow(/reversed payout is terminal/i);
    }
    await setPayout(real.id, 'reversed');
    expect((await line(b.id, 'accommodation_revenue')).payout_status).toBe('reversed');
  });

});

describe('Phase 3B core payout migration without owner-agent schema', () => {
  let coreDb: PGlite;

  beforeAll(async () => {
    coreDb = await createCorePayoutTestDb();
  });

  afterAll(async () => {
    await coreDb?.close();
  });

  it('applies and executes core hardening with no owner-agent relations, snapshots, or ledger type', async () => {
    const migration = await readFile(
      new URL('../migrations/20261218100000_payout_integrity_terminal_and_beneficiaries.sql', import.meta.url),
      'utf8',
    );
    expect(migration).not.toMatch(/owner_agent_deal_(?:offers|commission|id|agent_id)/i);

    const { rows: schema } = await coreDb.query<{
      offers_table: string | null;
      owner_agent_booking_columns: string;
      ledger_constraint: string;
    }>(
      `select
         to_regclass('public.owner_agent_deal_offers')::text as offers_table,
         (select count(*)::text from information_schema.columns
          where table_schema = 'public' and table_name = 'bookings'
            and column_name like 'owner_agent_deal_%') as owner_agent_booking_columns,
         (select pg_get_constraintdef(oid) from pg_constraint
          where conrelid = 'public.booking_payment_records'::regclass
            and conname = 'booking_payment_records_type_check') as ledger_constraint`,
    );
    expect(schema[0].offers_table).toBeNull();
    expect(schema[0].owner_agent_booking_columns).toBe('0');
    expect(schema[0].ledger_constraint).not.toContain('owner_agent_deal_commission');

    const { rows: hook } = await coreDb.query<{ extension_type: boolean }>(
      `select public.is_payout_extension_type('owner_agent_deal_commission') as extension_type`,
    );
    expect(hook[0].extension_type).toBe(false);

    const admin = await createTestUser(coreDb, {
      email: 'core-only-admin@hamlet.test',
      fullName: 'Core Only Admin',
      role: 'admin',
    });
    await expect(asUser(coreDb, admin, tx =>
      tx.query(`select public.update_payout_status(gen_random_uuid(), 'paid', null)`),
    )).rejects.toThrow(/Ledger entry not found/i);
  });
});
