/* ==========================================================================
   HAMLET · Partner Desk — Owner–agent deals view
   ========================================================================== */
'use strict';

function calcOutputs(calc) {
  const rate = Math.max(0, Number(calc.rate) || 0);
  const nights = clamp(Math.round(Number(calc.nights) || 1), 1, 31);
  const commission = clamp(Number(calc.commission) || 0, 0, 50);
  const gross = rate * nights;
  const yourCommission = gross * (commission / 100);
  const ownerShare = gross - yourCommission;
  return { rate, nights, commission, gross, yourCommission, ownerShare };
}

function dealsView() {
  const live = liveListing();
  const invites = state.deals.invites || [];
  const calc = state.deals.calc;
  const out = calcOutputs(calc);
  const shareOpen = !!(live && live.networkShare);
  const stayName = live ? listingFacts(live).areaShort : 'your stay';

  const networkCopy = live
    ? (shareOpen
      ? "Other vetted partners can see this stay in their deals desk and pitch it to owners and guests. <strong>You keep control of pricing and availability</strong> — nothing changes on your public listing."
      : "<strong>Only you can pitch this stay right now.</strong> Open the network to let other vetted partners bring you opportunities — you keep control of pricing and availability.")
    : 'Add and publish a stay first, then you can open it to the HAMLET partner network.';

  const networkCard = `<section class="card reveal reveal-1" aria-label="Partner network sharing">
    <div class="card-head">
      <div><h2 class="card-title">Partner network sharing</h2><p class="card-sub">Let vetted HAMLET partners pitch your stay.</p></div>
      <span class="chip ${shareOpen ? 'chip-ok' : 'chip-muted'}">${shareOpen ? 'Network open' : 'Network closed'}</span>
    </div>
    ${live ? `<div class="network-row">
      <img src="${esc(photoOf(live))}" alt="">
      <div class="network-info"><strong>${esc(live.title)}</strong><span>${esc(live.area)} · ${naira(live.price)} / night</span></div>
      <button class="switch" type="button" role="switch" aria-checked="${shareOpen}" aria-label="Open ${esc(live.title)} to the partner network" data-action="toggle-network" data-id="${esc(live.id)}"></button>
    </div>` : ''}
    <p class="network-copy">${networkCopy}</p>
  </section>`;

  const inviteLines = invites.length
    ? invites.slice(0, 4).map(inv => `<div class="pipe-invite">${icon('user', 12)}<span>${esc(inv.name || 'Unnamed invite')}</span><small>${esc(relTime(inv.ts))}</small></div>`).join('')
    : '<div class="pipeline-empty">No invites yet. Share your link with an owner or agent to start a conversation.</div>';

  const pipelineCard = `<section class="card reveal reveal-2" aria-label="Deal pipeline">
    <div class="card-head">
      <div><h2 class="card-title">Deal pipeline</h2><p class="card-sub">Owner and agent conversations, from first hello to handshake.</p></div>
      <span class="card-kicker">${plural(invites.length, 'invite', 'invites')} sent</span>
    </div>
    <div class="pipeline">
      <div class="pipeline-col">
        <div class="pipeline-head">Invited <b>${invites.length}</b></div>
        ${invites.length ? inviteLines : '<div class="pipeline-empty">No invites yet. Share your link with an owner or agent to start a conversation.</div>'}
      </div>
      <div class="pipeline-col">
        <div class="pipeline-head">In conversation <b>0</b></div>
        <div class="pipeline-empty">When an owner or agent replies to your invite, the conversation moves here.</div>
      </div>
      <div class="pipeline-col">
        <div class="pipeline-head">Deal agreed <b>0</b></div>
        <div class="pipeline-empty">Nothing agreed yet. Closed deals will show the stay, the split and the start date.</div>
      </div>
    </div>
    <div class="steps-grid">
      <div class="deal-step">
        <div class="deal-step-top"><span class="mini-ic">${icon('send', 15)}</span><span class="n">01</span></div>
        <strong>Invite</strong>
        <p>Send your link to an owner or agent whose stay belongs on HAMLET.</p>
      </div>
      <div class="deal-step">
        <div class="deal-step-top"><span class="mini-ic">${icon('handshake', 15)}</span><span class="n">02</span></div>
        <strong>Agree the split</strong>
        <p>Use the calculator as a starting point, then confirm terms together.</p>
      </div>
      <div class="deal-step">
        <div class="deal-step-top"><span class="mini-ic">${icon('wallet', 15)}</span><span class="n">03</span></div>
        <strong>Co-book &amp; track</strong>
        <p>Keep the conversation, the stay and the payout visible in one desk.</p>
      </div>
    </div>
  </section>`;

  const calcCard = `<aside class="paper calc-card reveal reveal-3" aria-label="Commission calculator">
    <div class="calc-top">
      <div>
        <div class="paper-eyebrow">${icon('sparkles', 13)} Deal calculator</div>
        <h2 class="paper-title">What could a <em>co-booking</em> be worth?</h2>
      </div>
      <div class="calc-badge">${icon('handshake', 20)}</div>
    </div>
    <p class="paper-text">A quick, illustrative estimate to anchor the conversation before you agree a split with an owner or agent.</p>
    <div class="calc-fields">
      <div>
        <div class="calc-field-head"><label for="calc-rate">Nightly rate</label><output id="calc-rate-out">${naira(out.rate)}</output></div>
        <input class="calc-input" id="calc-rate" type="number" min="1000" step="1000" inputmode="numeric" value="${out.rate}" data-calc="rate">
      </div>
      <div>
        <div class="calc-field-head"><label for="calc-nights">Nights booked per month</label><output id="calc-nights-out">${plural(out.nights, 'night', 'nights')}</output></div>
        <input type="range" class="calc-range" id="calc-nights" min="1" max="26" step="1" value="${out.nights}" data-calc="nights">
      </div>
      <div>
        <div class="calc-field-head"><label for="calc-commission">Your commission</label><output id="calc-commission-out">${out.commission}%</output></div>
        <input type="range" class="calc-range" id="calc-commission" min="5" max="25" step="1" value="${out.commission}" data-calc="commission">
      </div>
    </div>
    <div class="calc-results" aria-live="polite">
      <div class="calc-result"><span>Gross stay value</span><b id="calc-gross">${naira(out.gross)}</b></div>
      <div class="calc-result"><span>Owner's share (before fees)</span><b id="calc-owner">${naira(out.ownerShare)}</b></div>
      <div class="calc-result"><span>Your commission</span><b id="calc-your">${naira(out.yourCommission)}</b></div>
      <div class="calc-result is-total"><span>Your estimate per month</span><b id="calc-total">${naira(out.yourCommission)}</b></div>
    </div>
    <p class="calc-note">Illustrative only — before payment fees, taxes and any split with another agent. Final figures are confirmed at booking. Nothing here is a guarantee of earnings.</p>
  </aside>`;

  return `<div class="page">
    <header class="page-head">
      <div class="page-head-copy">
        <div class="eyebrow">Owner–agent deals</div>
        <h1 class="hero-title">Good stays travel <em>by word of mouth.</em></h1>
        <p class="hero-sub">Open ${esc(stayName)} to HAMLET's vetted partner network, keep track of owner and agent conversations, and see what a deal could be worth before you shake on it.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" type="button" data-action="go" data-route="studio">${icon('share', 16)} Share your stay</button>
        <button class="btn btn-gold" type="button" data-action="deal-invite-open">${icon('users', 16)} Invite owner or agent</button>
      </div>
    </header>
    <div class="deals-grid">
      <div class="deals-main">${networkCard}${pipelineCard}</div>
      <div class="deals-side">${calcCard}</div>
    </div>
  </div>`;
}

APP_VIEWS.deals = dealsView;
