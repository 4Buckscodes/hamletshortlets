import { describe, expect, it } from 'vitest';
import {
  assertPayoutStatusCanChange,
  COMMISSION_PAYOUT_LEDGER_TYPES,
  CORE_COMMISSION_PAYOUT_LEDGER_TYPES,
  CORE_PAYOUTABLE_LEDGER_TYPES,
  EXTENSION_PAYOUTABLE_LEDGER_TYPES,
  isCommissionPayoutType,
  isCorePayoutableLedgerType,
  isManualLedgerAdjustmentType,
  isPayoutableLedgerType,
  MANUAL_LEDGER_ADJUSTMENT_TYPES,
  PAYOUTABLE_LEDGER_TYPES,
  PAYOUT_STATUS_OPTIONS,
} from './payoutGovernance';

describe('payout governance surface', () => {
  it('separates the production-schema core allowlist from the retained owner-agent extension', () => {
    expect(CORE_PAYOUTABLE_LEDGER_TYPES).toEqual([
      'accommodation_revenue',
      'mandatory_charges',
      'partner_commission',
      'closing_agent_commission',
      'referral_reward',
    ]);
    expect(EXTENSION_PAYOUTABLE_LEDGER_TYPES).toEqual(['owner_agent_deal_commission']);
    expect(PAYOUTABLE_LEDGER_TYPES).toEqual([
      ...CORE_PAYOUTABLE_LEDGER_TYPES,
      ...EXTENSION_PAYOUTABLE_LEDGER_TYPES,
    ]);
    expect(CORE_COMMISSION_PAYOUT_LEDGER_TYPES).toEqual([
      'partner_commission',
      'closing_agent_commission',
      'referral_reward',
    ]);
    expect(COMMISSION_PAYOUT_LEDGER_TYPES).toEqual([
      ...CORE_COMMISSION_PAYOUT_LEDGER_TYPES,
      'owner_agent_deal_commission',
    ]);

    expect(CORE_PAYOUTABLE_LEDGER_TYPES.every(isCorePayoutableLedgerType)).toBe(true);
    expect(CORE_PAYOUTABLE_LEDGER_TYPES.every(isPayoutableLedgerType)).toBe(true);
    expect(EXTENSION_PAYOUTABLE_LEDGER_TYPES.every(isPayoutableLedgerType)).toBe(true);
    expect(EXTENSION_PAYOUTABLE_LEDGER_TYPES.every(isCorePayoutableLedgerType)).toBe(false);
    expect(COMMISSION_PAYOUT_LEDGER_TYPES.every(isCommissionPayoutType)).toBe(true);
    expect(isPayoutableLedgerType('provider_charge')).toBe(false);
  });

  it('keeps every payable ledger type out of manual adjustments while retaining accounting corrections', () => {
    for (const type of COMMISSION_PAYOUT_LEDGER_TYPES) {
      expect(isManualLedgerAdjustmentType(type)).toBe(false);
      expect(MANUAL_LEDGER_ADJUSTMENT_TYPES).not.toContain(type);
    }
    for (const type of ['accommodation_revenue', 'mandatory_charges'] as const) {
      expect(isManualLedgerAdjustmentType(type)).toBe(false);
      expect(MANUAL_LEDGER_ADJUSTMENT_TYPES).not.toContain(type);
    }
    expect(isManualLedgerAdjustmentType('provider_charge')).toBe(true);
    expect(isManualLedgerAdjustmentType('commission_reversal')).toBe(true);
    expect(isManualLedgerAdjustmentType('refund')).toBe(true);
    expect(isManualLedgerAdjustmentType('unapplied_payment')).toBe(false);
  });

  it('keeps paid terminal for every other payout status and permits an idempotent paid request', () => {
    expect(PAYOUT_STATUS_OPTIONS).toEqual(['pending', 'approved', 'paid', 'withheld', 'reversed']);
    for (const next of PAYOUT_STATUS_OPTIONS.filter(status => status !== 'paid')) {
      expect(() => assertPayoutStatusCanChange('paid', next)).toThrow(/paid payout is terminal/i);
    }
    expect(() => assertPayoutStatusCanChange('paid', 'paid')).not.toThrow();
    expect(() => assertPayoutStatusCanChange('pending', 'paid')).not.toThrow();
  });

  it('keeps reversed terminal for every other payout status and permits an idempotent reversed request', () => {
    for (const next of PAYOUT_STATUS_OPTIONS.filter(status => status !== 'reversed')) {
      expect(() => assertPayoutStatusCanChange('reversed', next)).toThrow(/reversed payout is terminal/i);
    }
    expect(() => assertPayoutStatusCanChange('reversed', 'reversed')).not.toThrow();
  });
});
