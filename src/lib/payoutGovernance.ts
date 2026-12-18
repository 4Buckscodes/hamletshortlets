import type { LedgerType, PayoutStatus } from './types';

/**
 * Payout types supported by the core database hardening and already present in
 * the production ledger schema. Keep this allowlist independent of optional
 * payout extensions.
 */
export const CORE_PAYOUTABLE_LEDGER_TYPES = [
  'accommodation_revenue',
  'mandatory_charges',
  'partner_commission',
  'closing_agent_commission',
  'referral_reward',
] as const satisfies readonly LedgerType[];

/**
 * The UI and store retain the owner-agent payout capability. Its database
 * attribution handler is installed only by the separately guarded owner-agent
 * extension after the offer/snapshot schema is present.
 */
export const EXTENSION_PAYOUTABLE_LEDGER_TYPES = [
  'owner_agent_deal_commission',
] as const satisfies readonly LedgerType[];

/**
 * Full application payout surface: core plus the optional owner-agent extension.
 * The core SQL updater fails closed on extension types until that extension is
 * explicitly installed.
 */
export const PAYOUTABLE_LEDGER_TYPES = [
  ...CORE_PAYOUTABLE_LEDGER_TYPES,
  ...EXTENSION_PAYOUTABLE_LEDGER_TYPES,
] as const satisfies readonly LedgerType[];

export type PayoutableLedgerType = (typeof PAYOUTABLE_LEDGER_TYPES)[number];

export const CORE_COMMISSION_PAYOUT_LEDGER_TYPES = [
  'partner_commission',
  'closing_agent_commission',
  'referral_reward',
] as const satisfies readonly LedgerType[];

export const COMMISSION_PAYOUT_LEDGER_TYPES = [
  ...CORE_COMMISSION_PAYOUT_LEDGER_TYPES,
  ...EXTENSION_PAYOUTABLE_LEDGER_TYPES,
] as const satisfies readonly LedgerType[];

/**
 * Manual adjustment remains available for accounting records. Payable lines (commissions and
 * owner settlements) are created only by their workflows, so they are never manual types.
 */
export const MANUAL_LEDGER_ADJUSTMENT_TYPES = [
  'guest_charge',
  'guest_service_fee',
  'provider_charge',
  'hamlet_allocation',
  'payment_reserve',
  'international_buffer',
  'deposit_hold',
  'caution_refund',
  'caution_deduction',
  'commission_reversal',
  'referral_reversal',
  'refund',
] as const satisfies readonly LedgerType[];

export const PAYOUT_STATUS_OPTIONS = [
  'pending',
  'approved',
  'paid',
  'withheld',
  'reversed',
] as const satisfies readonly PayoutStatus[];

export function isPayoutableLedgerType(type: LedgerType | string): type is PayoutableLedgerType {
  return (PAYOUTABLE_LEDGER_TYPES as readonly string[]).includes(type);
}

export function isCorePayoutableLedgerType(type: LedgerType | string): type is (typeof CORE_PAYOUTABLE_LEDGER_TYPES)[number] {
  return (CORE_PAYOUTABLE_LEDGER_TYPES as readonly string[]).includes(type);
}

export function isCommissionPayoutType(type: LedgerType | string): type is (typeof COMMISSION_PAYOUT_LEDGER_TYPES)[number] {
  return (COMMISSION_PAYOUT_LEDGER_TYPES as readonly string[]).includes(type);
}

export function isManualLedgerAdjustmentType(type: LedgerType | string): type is (typeof MANUAL_LEDGER_ADJUSTMENT_TYPES)[number] {
  return (MANUAL_LEDGER_ADJUSTMENT_TYPES as readonly string[]).includes(type);
}

export function assertPayoutStatusCanChange(current: PayoutStatus | null | undefined, next: PayoutStatus): void {
  if (current === 'paid' && next !== 'paid') {
    throw new Error('A paid payout is terminal and cannot change to another payout status.');
  }
  if (current === 'reversed' && next !== 'reversed') {
    throw new Error('A reversed payout is terminal and cannot change to another payout status.');
  }
}

export function payoutBeneficiaryDescription(type: LedgerType | string): string {
  switch (type) {
    case 'partner_commission':
      return 'Property-access partner with a matching written commission agreement';
    case 'closing_agent_commission':
      return 'Closing agent attributed to this booking';
    case 'referral_reward':
      return 'Referrer on the eligible booking reward';
    case 'owner_agent_deal_commission':
      return 'Agent on the accepted owner-agent booking snapshot';
    case 'accommodation_revenue':
    case 'mandatory_charges':
      return 'Owner settlement; this ledger row stores no partner beneficiary';
    default:
      return 'Not a payout-eligible ledger type';
  }
}
