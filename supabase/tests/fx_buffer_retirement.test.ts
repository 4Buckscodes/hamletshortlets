import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asServiceRole,
  asUser,
  createMigratedTestDb,
  createTestUser,
  resetTestData,
} from './helpers/testDb';

/**
 * Regression suite for the retired FX buffer. HAMLET adds no exchange-rate markup: foreign-currency
 * amounts are display-only equivalents, and the only amount charged is the domestic NGN total.
 */
const adminId = 'aaaaaaaa-0000-4000-8000-000000000001';
const ownerId = 'bbbbbbbb-0000-4000-8000-000000000002';
const guestId = 'ffffffff-0000-4000-8000-000000000006';

const MIGRATION_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../migrations/20261219140000_retire_fx_buffer.sql',
);

describe('FX buffer retirement (database)', () => {
  let db: PGlite;
  let today: string;
  let propertyId: string;
  let seq = 0;

  beforeAll(async () => {
    db = await createMigratedTestDb();
    today = (await db.query<{ d: string }>(`select current_date::text as d`)).rows[0].d;
  });
  afterAll(async () => {
    await db?.close();
  });

  beforeEach(async () => {
    await resetTestData(db);
    await createTestUser(db, { id: adminId, email: 'a@hamlet.test', fullName: 'Admin', role: 'admin' });
    await createTestUser(db, { id: ownerId, email: 'o@hamlet.test', fullName: 'Owner', role: 'partner' });
    await createTestUser(db, { id: guestId, email: 'g@hamlet.test', fullName: 'Guest', role: 'guest' });
    propertyId = await asUser(db, ownerId, async tx => {
      const { rows } = await tx.query<{ id: string }>(
        `select public.submit_partner_property($1::jsonb, $2::jsonb) as id`,
        [
          JSON.stringify({
            title: 'No Markup Residence',
            property_type: 'Apartment',
            area: 'Surulere',
            public_address: '9 Plain Street, Surulere, Lagos',
            nightly_rate: 100_000,
            cleaning_fee: 0,
            mandatory_charges: [],
            refundable_deposit: 50_000,
            bedrooms: 2,
            bathrooms: 2,
            capacity: 4,
            bed_setup: '2 queen beds',
            amenities: ['Wifi'],
            image_urls: ['https://images.example/t.jpg'],
            house_rules: ['No parties'],
          }),
          JSON.stringify({
            authority_basis: 'Registered owner — title deed verified',
            submitted_role: 'Owner',
            docs: [{ label: 'Title deed', status: 'self_reported' }],
          }),
        ],
      );
      return rows[0].id;
    });
    await asUser(db, adminId, tx =>
      tx.query(
        `select public.review_partner_property($1, 'approved', 'Verified ownership, ID, authority, and inspection.', $2::jsonb)`,
        [
          propertyId,
          JSON.stringify({ ownership: 'verified', identity: 'verified', authority: 'verified', inspection: 'verified' }),
        ],
      ),
    );
    // Rates the way production holds them: USD 1,200 and GBP 2,000 NGN per unit, EUR inactive by default.
    await asUser(db, adminId, tx =>
      tx.query(`select public.upsert_exchange_rate_config('USD', 1200, 'test_reference', true, null)`),
    );
    await asUser(db, adminId, tx =>
      tx.query(`select public.upsert_exchange_rate_config('GBP', 2000, 'test_reference', true, null)`),
    );
  });

  const book = (currency: 'NGN' | 'USD' | 'GBP', extra = '', startOffset = 4) => {
    seq += 1;
    const ref = `HML-NOFX-${seq}`;
    return asUser(db, guestId, async tx => {
      const { rows } = await tx.query<{
        id: string;
        guest_total: number;
        settlement_total_ngn: number;
        quoted_guest_total: string;
        converted_base_amount: string;
        international_buffer_rate: string;
        international_buffer_amount: string;
        international_buffer_ngn_equiv: number;
        pricing_rules_version: string;
      }>(
        `insert into public.bookings (reference, property_id, guest_id, check_in, check_out, guest_count, quote_currency ${extra ? ', ' + extra.split('|')[0] : ''})
         values ($1, $2, $3::uuid, ($4::date + $6::int), ($4::date + $6::int + 2), 2, $5 ${extra ? ', ' + extra.split('|')[1] : ''})
         returning id, guest_total, settlement_total_ngn, quoted_guest_total::text,
                   converted_base_amount::text, international_buffer_rate::text,
                   international_buffer_amount::text, international_buffer_ngn_equiv, pricing_rules_version`,
        [ref, propertyId, guestId, today, currency, startOffset],
      );
      return rows[0];
    });
  };

  it('quotes every currency with no uplift: display amount = NGN total / rate, charge = NGN total', async () => {
    // 2 nights x 100,000 = B 200,000; +20% guest service fee = 240,000 NGN.
    const ngn = await book('NGN');
    const usd = await book('USD');
    const gbp = await book('GBP');

    for (const b of [ngn, usd, gbp]) {
      expect(b.guest_total).toBe(240_000);
      expect(b.settlement_total_ngn).toBe(240_000);
      expect(Number(b.international_buffer_rate)).toBe(0);
      expect(Number(b.international_buffer_amount)).toBe(0);
      expect(b.international_buffer_ngn_equiv).toBe(0);
      expect(b.pricing_rules_version).toBe('v3_20pct_guest_fee_no_fx_markup');
    }
    expect(Number(ngn.quoted_guest_total)).toBe(240_000);
    expect(Number(usd.quoted_guest_total)).toBe(200); // 240,000 / 1,200
    expect(Number(gbp.quoted_guest_total)).toBe(120); // 240,000 / 2,000
    expect(Number(usd.converted_base_amount)).toBe(Number(usd.quoted_guest_total));
  });

  it('ignores client-supplied legacy buffer values on insert', async () => {
    const b = await book(
      'USD',
      'international_buffer_rate, international_buffer_amount, international_buffer_ngn_equiv|0.5, 9999, 999999',
    );
    expect(Number(b.international_buffer_rate)).toBe(0);
    expect(Number(b.international_buffer_amount)).toBe(0);
    expect(b.international_buffer_ngn_equiv).toBe(0);
    expect(b.settlement_total_ngn).toBe(240_000);
  });

  it('switching currency refreshes only the display equivalent; the NGN charge is unchanged', async () => {
    const created = await book('NGN');
    const usd = await asUser(db, guestId, async tx => {
      const { rows } = await tx.query<{ r: Record<string, unknown> }>(
        `select public.refresh_booking_fx_quote($1, 'USD') as r`,
        [created.id],
      );
      return rows[0].r;
    });
    expect(usd.quoted_guest_total).toBe(200);
    expect(usd.settlement_total_ngn).toBe(240_000);
    expect(usd).not.toHaveProperty('international_buffer_amount');

    const { rows } = await db.query<{ settlement_total_ngn: number; international_buffer_ngn_equiv: number }>(
      `select settlement_total_ngn, international_buffer_ngn_equiv from public.bookings where id = $1`,
      [created.id],
    );
    expect(rows[0].settlement_total_ngn).toBe(240_000);
    expect(rows[0].international_buffer_ngn_equiv).toBe(0);
  });

  it('confirms a USD-quoted booking on exactly the NGN stay total plus deposit and writes no FX ledger line', async () => {
    const b = await book('USD');
    await asUser(db, ownerId, tx => tx.query(`select public.transition_booking($1, 'awaiting_payment')`, [b.id]));

    const result = await asServiceRole(db, async tx => {
      const { rows } = await tx.query<{ r: { status: string; variance: number } }>(
        `select public.confirm_booking_payment_webhook($1, 'Paystack', 'PSK_NOFX_1', 290000, 3000, 'NGN') as r`,
        [b.id],
      );
      return rows[0].r;
    });
    expect(result.status).not.toBe('flagged_underpayment');
    expect(result.variance).toBe(0);

    const ledger = await db.query<{ record_type: string }>(
      `select record_type from public.booking_payment_records where booking_id = $1`,
      [b.id],
    );
    expect(ledger.rows.some(r => r.record_type === 'international_buffer')).toBe(false);
    expect(ledger.rows.some(r => r.record_type === 'guest_charge')).toBe(true);
  });

  it('flags an under-payment against the NGN total (no separate FX amount is expected)', async () => {
    const b = await book('GBP');
    await asUser(db, ownerId, tx => tx.query(`select public.transition_booking($1, 'awaiting_payment')`, [b.id]));
    const result = await asServiceRole(db, async tx => {
      const { rows } = await tx.query<{ r: { status: string; variance: number } }>(
        `select public.confirm_booking_payment_webhook($1, 'Paystack', 'PSK_NOFX_2', 289999, 0, 'NGN') as r`,
        [b.id],
      );
      return rows[0].r;
    });
    expect(result.status).toBe('flagged_underpayment');
    expect(result.variance).toBe(-1);
  });

  it('no longer stores a buffer rate in the exchange-rate table or accepts manual buffer ledger entries', async () => {
    const cols = await db.query<{ column_name: string }>(
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = 'currency_exchange_rates'`,
    );
    expect(cols.rows.map(r => r.column_name)).not.toContain('buffer_rate');

    const b = await book('NGN');
    await expect(
      asUser(db, adminId, tx =>
        tx.query(
          `select public.record_ledger_adjustment($1, 'international_buffer', 100, 'recorded', 'Attempted manual FX line', null, 0, null)`,
          [b.id],
        ),
      ),
    ).rejects.toThrow(/Unsupported ledger entry type/);
  });

  it('has no active function that still computes or reads a buffer', async () => {
    const { rows } = await db.query<{ proname: string }>(
      `select p.proname
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prokind = 'f'
         and (pg_get_functiondef(p.oid) ilike '%fx_row.buffer_rate%'
              or pg_get_functiondef(p.oid) ilike '%intl_buf%'
              or pg_get_functiondef(p.oid) ilike '%fx_buffer%'
              or pg_get_functiondef(p.oid) ilike '%10pct_fx%')`,
    );
    expect(rows.map(r => r.proname)).toEqual([]);
  });

  it('rebases only unpaid legacy bookings; paid, confirmed and cancelled history is never rewritten', async () => {
    const unpaid = await book('USD', '', 4);
    const confirmed = await book('USD', '', 10);
    const cancelled = await book('GBP', '', 16);
    await asUser(db, ownerId, tx => tx.query(`select public.transition_booking($1, 'awaiting_payment')`, [unpaid.id]));
    await asUser(db, ownerId, tx => tx.query(`select public.transition_booking($1, 'awaiting_payment')`, [confirmed.id]));
    await asServiceRole(db, tx =>
      tx.query(`select public.confirm_booking_payment_webhook($1, 'Paystack', 'PSK_NOFX_3', 290000, 0, 'NGN')`, [confirmed.id]),
    );

    // Recreate legacy (v2) rows exactly as the old trigger would have written them.
    const legacy = `international_buffer_rate = 0.1, international_buffer_amount = 20, international_buffer_ngn_equiv = 24000,
                    quoted_guest_total = 220, settlement_total_ngn = 264000, pricing_rules_version = 'v2_20pct_markup_10pct_fx_buffer'`;
    await db.query(`update public.bookings set ${legacy} where id = any($1::text[])`, [[unpaid.id, confirmed.id, cancelled.id]]);
    await db.query(`update public.bookings set status = 'cancelled' where id = $1`, [cancelled.id]);

    // Re-run the data-rebase statement from the migration.
    const sql = readFileSync(MIGRATION_PATH, 'utf8');
    const start = sql.indexOf('update public.bookings\n  set settlement_total_ngn = guest_total');
    expect(start).toBeGreaterThan(-1);
    const statement = sql.slice(start, sql.indexOf(';', start) + 1);
    await db.query(statement);

    const get = async (id: string) =>
      (
        await db.query<{
          status: string;
          settlement_total_ngn: number;
          international_buffer_ngn_equiv: number;
          quoted_guest_total: string;
          pricing_rules_version: string;
        }>(
          `select status, settlement_total_ngn, international_buffer_ngn_equiv, quoted_guest_total::text, pricing_rules_version
           from public.bookings where id = $1`,
          [id],
        )
      ).rows[0];

    const u = await get(unpaid.id);
    expect(u.status).toBe('awaiting_payment');
    expect(u.settlement_total_ngn).toBe(240_000);
    expect(u.international_buffer_ngn_equiv).toBe(0);
    expect(Number(u.quoted_guest_total)).toBe(200);

    for (const id of [confirmed.id, cancelled.id]) {
      const h = await get(id);
      expect(h.settlement_total_ngn).toBe(264_000);
      expect(h.international_buffer_ngn_equiv).toBe(24_000);
      expect(Number(h.quoted_guest_total)).toBe(220);
      expect(h.pricing_rules_version).toBe('v2_20pct_markup_10pct_fx_buffer');
    }
  });
});
