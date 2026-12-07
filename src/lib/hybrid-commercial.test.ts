import { describe, expect, it } from 'vitest';
import { calculateHybridCommercial } from './hybrid-commercial';

describe('calculateHybridCommercial', () => {
  it('honours an accepted owner deal without paying the same agent twice', () => {
    const result = calculateHybridCommercial({
      ownerAccommodationNgn: 200_000,
      closingAgentId: 'agent-1',
      ownerAgentDeal: {
        id: 'deal-1',
        agentId: 'agent-1',
        status: 'accepted',
        commissionType: 'percentage',
        commissionBps: 3_000,
      },
    });

    expect(result.ownerAgentCommissionNgn).toBe(60_000);
    expect(result.standardClosingAgentCommissionNgn).toBe(0);
    expect(result.ownerAccommodationProceedsNgn).toBe(140_000);
    expect(result.guestServiceFeeNgn).toBe(40_000);
    expect(result.paymentReserveBudgetNgn).toBe(5_000);
    expect(result.hamletAllocationBeforeActualProcessingNgn).toBe(35_000);
    expect(result.commercialPath).toBe('owner_deal');
  });

  it('retains the standard partner allocation when there is no owner deal', () => {
    const result = calculateHybridCommercial({
      ownerAccommodationNgn: 200_000,
      closingAgentId: 'agent-1',
      directReferrerId: 'referrer-1',
      eligibleDirectReferrer: true,
    });

    expect(result.ownerAgentCommissionNgn).toBe(0);
    expect(result.standardClosingAgentCommissionNgn).toBe(20_000);
    expect(result.directReferrerRewardNgn).toBe(5_000);
    expect(result.hamletAllocationBeforeActualProcessingNgn).toBe(10_000);
    expect(result.commercialPath).toBe('standard_referral');
  });

  it('does not pay a referral reward twice to the closing agent', () => {
    const result = calculateHybridCommercial({
      ownerAccommodationNgn: 200_000,
      closingAgentId: 'same-person',
      directReferrerId: 'same-person',
      eligibleDirectReferrer: true,
    });
    expect(result.standardClosingAgentCommissionNgn).toBe(20_000);
    expect(result.directReferrerRewardNgn).toBe(0);
  });

  it('keeps caution deposits outside fees, commissions and owner proceeds', () => {
    const withoutDeposit = calculateHybridCommercial({ ownerAccommodationNgn: 200_000 });
    const withDeposit = calculateHybridCommercial({
      ownerAccommodationNgn: 200_000,
      refundableCautionDepositNgn: 50_000,
    });
    expect(withDeposit.guestPayableTotalNgn - withoutDeposit.guestPayableTotalNgn).toBe(50_000);
    expect(withDeposit.guestServiceFeeNgn).toBe(withoutDeposit.guestServiceFeeNgn);
    expect(withDeposit.ownerTotalProceedsNgn).toBe(withoutDeposit.ownerTotalProceedsNgn);
    expect(withDeposit.hamletAllocationBeforeActualProcessingNgn).toBe(
      withoutDeposit.hamletAllocationBeforeActualProcessingNgn,
    );
  });

  it('caps fixed owner-agent deals at the accommodation base', () => {
    const result = calculateHybridCommercial({
      ownerAccommodationNgn: 80_000,
      closingAgentId: 'agent-1',
      ownerAgentDeal: {
        id: 'deal-fixed',
        agentId: 'agent-1',
        status: 'accepted',
        commissionType: 'fixed',
        fixedAmountNgn: 100_000,
      },
    });
    expect(result.ownerAgentCommissionNgn).toBe(80_000);
    expect(result.ownerAccommodationProceedsNgn).toBe(0);
  });

  it('ignores a deal that was not accepted or does not match the attributed agent', () => {
    const result = calculateHybridCommercial({
      ownerAccommodationNgn: 200_000,
      closingAgentId: 'agent-2',
      ownerAgentDeal: {
        id: 'deal-1',
        agentId: 'agent-1',
        status: 'accepted',
        commissionType: 'percentage',
        commissionBps: 3_000,
      },
    });
    expect(result.ownerAgentCommissionNgn).toBe(0);
    expect(result.standardClosingAgentCommissionNgn).toBe(20_000);
  });
});
