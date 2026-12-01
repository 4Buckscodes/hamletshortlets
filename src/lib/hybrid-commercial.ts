/**
 * HAMLET hybrid commercial allocation engine.
 *
 * The shared TypeScript pricing engine owns the accommodation base and guest-fee
 * calculation. This module layers the owner-funded deal and payout allocations on
 * top; the database booking trigger remains the server-side quote authority.
 */

import { calculateGuestPricing, PRICING_RULES_VERSION } from './pricing';

export type OwnerAgentDeal =
  | {
      id: string;
      agentId: string;
      status: 'accepted';
      commissionType: 'percentage';
      commissionBps: number;
    }
  | {
      id: string;
      agentId: string;
      status: 'accepted';
      commissionType: 'fixed';
      fixedAmountNgn: number;
    };

export interface HybridCommercialPolicy {
  /** Existing guest-facing service fee. Keep at 2,000 bps until a signed policy changes it. */
  guestServiceFeeBps: number;
  /** Existing partner closing allocation when no owner-defined deal is attached. */
  standardClosingAgentBps: number;
  /** Existing eligible direct guest-referrer reward, paid from the guest service-fee pool. */
  directReferrerBps: number;
  /** Existing payment settlement reserve budget, reconciled to actual provider fees. */
  paymentReserveBps: number;
}

export const DEFAULT_HYBRID_COMMERCIAL_POLICY: Readonly<HybridCommercialPolicy> = Object.freeze({
  guestServiceFeeBps: 2_000,
  standardClosingAgentBps: 1_000,
  directReferrerBps: 250,
  paymentReserveBps: 250,
});

export interface HybridCommercialInput {
  ownerAccommodationNgn: number;
  mandatoryChargesNgn?: number;
  refundableCautionDepositNgn?: number;
  closingAgentId?: string | null;
  directReferrerId?: string | null;
  eligibleDirectReferrer?: boolean;
  ownerAgentDeal?: OwnerAgentDeal | null;
  policy?: Partial<HybridCommercialPolicy>;
}

export interface HybridCommercialBreakdown {
  ownerAccommodationNgn: number;
  mandatoryChargesNgn: number;
  guestServiceFeeNgn: number;
  guestStayTotalNgn: number;
  refundableCautionDepositNgn: number;
  guestPayableTotalNgn: number;
  ownerAgentDealId: string | null;
  ownerAgentId: string | null;
  ownerAgentCommissionNgn: number;
  standardClosingAgentCommissionNgn: number;
  directReferrerRewardNgn: number;
  paymentReserveBudgetNgn: number;
  hamletAllocationBeforeActualProcessingNgn: number;
  ownerAccommodationProceedsNgn: number;
  ownerMandatoryChargesProceedsNgn: number;
  ownerTotalProceedsNgn: number;
  commercialPath: 'owner_deal' | 'standard_referral' | 'direct';
  rulesVersion: string;
}

function safeNaira(value: number | undefined): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value ?? 0)) : 0;
}

function safeBps(value: number | undefined, fallback: number): number {
  const bps = Number.isFinite(value) ? Math.round(value as number) : fallback;
  if (bps < 0 || bps > 10_000) throw new RangeError('Commercial basis points must be between 0 and 10,000.');
  return bps;
}

function applyBps(amount: number, bps: number): number {
  return Math.floor((amount * bps + 5_000) / 10_000);
}

/**
 * Rules:
 * - An accepted owner-defined deal is paid from the owner's accommodation base.
 * - That same agent does NOT also receive the standard 10% closing-agent allocation.
 * - Without an owner deal, the standard closing-agent allocation remains active.
 * - A distinct eligible direct referrer may receive the existing referral reward.
 * - A single person cannot receive both closing-agent and direct-referrer rewards.
 * - Caution deposits are added to the guest payable total but never enter any fee,
 *   commission, owner-proceeds or HAMLET-revenue calculation.
 * - Payment reserve is a budget only; actual processor fees must be reconciled later.
 */
export function calculateHybridCommercial(input: HybridCommercialInput): HybridCommercialBreakdown {
  const base = safeNaira(input.ownerAccommodationNgn);
  const mandatory = safeNaira(input.mandatoryChargesNgn);
  const deposit = safeNaira(input.refundableCautionDepositNgn);
  const policy = input.policy ?? {};

  const guestServiceFeeBps = safeBps(
    policy.guestServiceFeeBps,
    DEFAULT_HYBRID_COMMERCIAL_POLICY.guestServiceFeeBps,
  );
  const standardClosingAgentBps = safeBps(
    policy.standardClosingAgentBps,
    DEFAULT_HYBRID_COMMERCIAL_POLICY.standardClosingAgentBps,
  );
  const directReferrerBps = safeBps(
    policy.directReferrerBps,
    DEFAULT_HYBRID_COMMERCIAL_POLICY.directReferrerBps,
  );
  const paymentReserveBps = safeBps(
    policy.paymentReserveBps,
    DEFAULT_HYBRID_COMMERCIAL_POLICY.paymentReserveBps,
  );

  if (standardClosingAgentBps + directReferrerBps + paymentReserveBps > guestServiceFeeBps) {
    throw new RangeError('Partner allocations and payment reserve cannot exceed the guest service-fee pool.');
  }

  const deal = input.ownerAgentDeal;
  const validDeal = Boolean(
    deal &&
      deal.status === 'accepted' &&
      deal.agentId &&
      input.closingAgentId === deal.agentId,
  );

  let ownerAgentCommissionNgn = 0;
  if (validDeal && deal) {
    if (deal.commissionType === 'percentage') {
      const dealBps = safeBps(deal.commissionBps, 0);
      ownerAgentCommissionNgn = Math.min(base, applyBps(base, dealBps));
    } else {
      ownerAgentCommissionNgn = Math.min(base, safeNaira(deal.fixedAmountNgn));
    }
  }

  const hasClosingAgent = Boolean(input.closingAgentId);
  const standardClosingAgentCommissionNgn =
    hasClosingAgent && !validDeal ? applyBps(base, standardClosingAgentBps) : 0;

  const sameReferrerAndCloser =
    Boolean(input.closingAgentId) &&
    Boolean(input.directReferrerId) &&
    input.closingAgentId === input.directReferrerId;
  // SQL quote integrity only attributes a direct referrer to a validated closing agent.
  // Keep the preview engine identical: a referrer ID alone must never create a reward.
  const directReferrerRewardNgn =
    hasClosingAgent &&
    input.eligibleDirectReferrer &&
    input.directReferrerId &&
    !sameReferrerAndCloser
      ? applyBps(base, directReferrerBps)
      : 0;

  const guestServiceFeeNgn = guestServiceFeeBps === DEFAULT_HYBRID_COMMERCIAL_POLICY.guestServiceFeeBps
    ? calculateGuestPricing({ accommodationSubtotal: base }).guestServiceFeeNgn
    : applyBps(base, guestServiceFeeBps);
  const paymentReserveBudgetNgn = applyBps(base, paymentReserveBps);
  const hamletAllocationBeforeActualProcessingNgn = Math.max(
    0,
    guestServiceFeeNgn -
      standardClosingAgentCommissionNgn -
      directReferrerRewardNgn -
      paymentReserveBudgetNgn,
  );

  const ownerAccommodationProceedsNgn = Math.max(0, base - ownerAgentCommissionNgn);
  const ownerTotalProceedsNgn = ownerAccommodationProceedsNgn + mandatory;

  return {
    ownerAccommodationNgn: base,
    mandatoryChargesNgn: mandatory,
    guestServiceFeeNgn,
    guestStayTotalNgn: base + guestServiceFeeNgn + mandatory,
    refundableCautionDepositNgn: deposit,
    guestPayableTotalNgn: base + guestServiceFeeNgn + mandatory + deposit,
    ownerAgentDealId: validDeal && deal ? deal.id : null,
    ownerAgentId: validDeal && deal ? deal.agentId : null,
    ownerAgentCommissionNgn,
    standardClosingAgentCommissionNgn,
    directReferrerRewardNgn,
    paymentReserveBudgetNgn,
    hamletAllocationBeforeActualProcessingNgn,
    ownerAccommodationProceedsNgn,
    ownerMandatoryChargesProceedsNgn: mandatory,
    ownerTotalProceedsNgn,
    commercialPath: validDeal ? 'owner_deal' : hasClosingAgent ? 'standard_referral' : 'direct',
    rulesVersion: `hybrid_v2:${PRICING_RULES_VERSION}`,
  };
}
