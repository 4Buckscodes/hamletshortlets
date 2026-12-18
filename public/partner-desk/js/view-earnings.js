/* ==========================================================================
   HAMLET · Partner Desk — Earnings & referrals view
   ========================================================================== */
'use strict';

function earningsView() {
  const connected = !!state.payout.connected;
  const bank = state.payout.bank || 'Your bank';
  const last4 = String(state.payout.accountNumber || '').slice(-4);
  const code = state.partner.referralCode || 'HAM-AR7K2';

  const balanceSub = connected
    ? "No bookings yet, so there's nothing to withdraw. When a guest checks in, your payout is queued automatically to your connected account."
    : "No bookings yet, so there's nothing to withdraw. Connect your payout details now, and when a guest checks in your payout is queued automatically.";

  const balanceFoot = connected
    ? `<span class="chip chip-ok">${icon('checkCircle', 13)} Payout connected</span><span class="link-muted">${esc(bank)} ending ${esc(last4)}</span>`
    : `<button class="btn btn-gold btn-sm" type="button" data-action="go" data-route="profile" data-focus="payout-card">${icon('bank', 15)} Connect payout details</button><span class="chip chip-warn">Payout not connected</span>`;

  const balanceCard = `<section class="card balance-card earn-main reveal reveal-1" aria-label="Available balance">
    <span class="balance-watermark" aria-hidden="true">₦</span>
    <div class="balance-label"><span class="pulse-dot"></span> Available balance</div>
    <div class="balance-amount">₦0</div>
    <p class="balance-sub">${esc(balanceSub)}</p>
    <div class="balance-foot">${balanceFoot}</div>
    <div class="balance-mini">
      <div><span>Pending clearance</span><strong>₦0</strong></div>
      <div><span>Paid out to date</span><strong>₦0</strong></div>
      <div><span>Next payout</span><strong>${connected ? 'After first stay' : 'Not scheduled'}</strong></div>
    </div>
  </section>`;

  const referralCard = `<aside class="paper referral-card earn-side reveal reveal-2" aria-label="Refer a partner">
    <div class="paper-eyebrow">${icon('gift', 13)} Refer a partner</div>
    <h2 class="paper-title">Good taste is <em>better shared.</em></h2>
    <p class="paper-text">Know an owner or agent with a stay worth shouting about? Invite them to HAMLET Partners with your code.</p>
    <div class="ref-code">
      <div class="ref-code-copy"><span>Your referral code</span><strong>${esc(code)}</strong></div>
      <button class="icon-btn" type="button" data-action="copy-referral" aria-label="Copy referral code ${esc(code)}" title="Copy code">${icon('copy', 16)}</button>
    </div>
    <div class="rep-actions">
      <button class="btn btn-ink btn-sm" type="button" data-action="copy-referral">${icon('copy', 15)} Copy code</button>
      <button class="btn btn-paper-ghost btn-sm" type="button" data-action="referral-whatsapp">${icon('whatsapp', 15)} Invite on WhatsApp</button>
    </div>
    <div class="referral-foot">Referral rewards are confirmed by the HAMLET partnerships team and credited here once they qualify. Rewards are shown before any applicable taxes.</div>
  </aside>`;

  const ledgerCard = `<section class="card ledger-card reveal reveal-3" aria-label="Payout ledger">
    <div class="card-head">
      <div><h2 class="card-title">Payout ledger <span class="count">0</span></h2><p class="card-sub">Every booking payout and referral credit will be listed here.</p></div>
      <span class="chip chip-muted">All time</span>
    </div>
    <div class="ledger-empty">
      <div class="empty-icon">${icon('wallet', 24)}</div>
      <strong>No transactions yet</strong>
      <p>Your ledger starts with your first confirmed stay. Until then, everything here stays at ₦0.</p>
      <button class="btn btn-gold btn-sm" type="button" data-action="go" data-route="studio">${icon('share', 14)} Share your stay</button>
    </div>
    <div class="payout-steps">
      <div class="payout-step"><span class="n">01</span><strong>Guest checks in</strong><span>HAMLET collects the stay payment from the guest and confirms the booking.</span></div>
      <div class="payout-step"><span class="n">02</span><strong>Payout is queued</strong><span>Your share is calculated and moves to pending clearance in this ledger.</span></div>
      <div class="payout-step"><span class="n">03</span><strong>Money lands</strong><span>Your payout is sent to the bank account saved on your profile and marked paid here.</span></div>
    </div>
  </section>`;

  return `<div class="page">
    <header class="page-head">
      <div class="page-head-copy">
        <div class="eyebrow">Earnings &amp; referrals</div>
        <h1 class="hero-title">Paid for the stays <em>you share.</em></h1>
        <p class="hero-sub">Bookings, referrals and payouts in one clean ledger. No statements to chase, no mystery numbers — just what you've earned and what comes next.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" type="button" data-action="go" data-route="profile" data-focus="payout-card">${icon('bank', 16)} Payout settings</button>
        <button class="btn btn-gold" type="button" data-action="go" data-route="studio">${icon('share', 16)} Share your stay</button>
      </div>
    </header>
    <div class="earn-grid">
      ${balanceCard}
      ${referralCard}
    </div>
    ${ledgerCard}
  </div>`;
}

APP_VIEWS.earnings = earningsView;
