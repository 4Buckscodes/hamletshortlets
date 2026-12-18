/* ==========================================================================
   HAMLET · Partner Desk — Calendar view
   ========================================================================== */
'use strict';

function calendarView() {
  const now = new Date();
  const today = startOfDay(now);
  const todayIso = isoOf(today);
  const y = ui.calCursor.y, m = ui.calCursor.m;
  const first = new Date(y, m, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const blocked = new Set(state.calendar.blocked);
  const live = liveListing();
  const rate = live ? Number(live.price) || 48000 : 48000;
  const canPrev = y > now.getFullYear() || (y === now.getFullYear() && m > now.getMonth());
  const canNext = y < now.getFullYear() + 2 || (y === now.getFullYear() + 2 && m < now.getMonth());

  let openNights = 0, blockedFuture = 0;
  let cells = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span class="cal-dow">${d}</span>`).join('');
  for (let i = 0; i < offset; i++) cells += '<span class="cal-day is-empty" aria-hidden="true"></span>';

  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(y, m, d);
    const iso = isoOf(date);
    const isToday = iso === todayIso;
    const isPast = date < today;
    const isBlocked = blocked.has(iso);
    if (isPast) {
      cells += `<span class="cal-day is-past" aria-label="${esc(fmtLong(date))} — past"><span class="cal-num">${d}</span></span>`;
      continue;
    }
    if (isBlocked) blockedFuture++; else openNights++;
    const stateLabel = isBlocked ? `${icon('lock', 10)} Blocked` : `${icon('check', 10)} Open`;
    const aria = `${fmtLong(date, true)} — ${isBlocked ? 'blocked, activate to open' : 'open, activate to block'}`;
    cells += `<button type="button" class="cal-day ${isToday ? 'is-today' : ''} ${isBlocked ? 'is-blocked' : 'is-open'}" data-action="toggle-date" data-date="${iso}" aria-pressed="${isBlocked}" aria-label="${esc(aria)}">
      <span class="cal-num">${d}</span>
      ${isToday ? '<span class="cal-today-tag">Today</span>' : `<span class="cal-hover ${isBlocked ? 'is-unblock' : ''}" aria-hidden="true">${icon(isBlocked ? 'check' : 'lock', 12)}</span>`}
      <span class="cal-rate">${naira(rate)}</span>
      <span class="cal-state">${stateLabel}</span>
    </button>`;
  }

  const trailing = (7 - ((offset + daysInMonth) % 7)) % 7;
  for (let i = 0; i < trailing; i++) cells += '<span class="cal-day is-empty" aria-hidden="true"></span>';

  const weekend = nextWeekend(now);
  const weekendBlocked = weekend.filter(w => blocked.has(isoOf(w))).length;
  const weekendStatus = weekendBlocked === 0 ? 'Open' : weekendBlocked === weekend.length ? 'Blocked' : 'Partly open';
  let earliestOpen = null;
  for (let i = 0; i < 120; i++) {
    const d = addDays(today, i);
    if (!blocked.has(isoOf(d))) { earliestOpen = d; break; }
  }
  const earliestLabel = !earliestOpen ? 'None soon' : isoOf(earliestOpen) === todayIso ? 'Today' : `${DOW_SHORT[earliestOpen.getDay()]} ${fmtDayMonth(earliestOpen)}`;

  const monthTitle = fmtMonthYear(y, m);
  const stayLabel = live ? listingFacts(live).areaShort : 'Your stay';

  return `<div class="page">
    <header class="page-head">
      <div class="page-head-copy">
        <div class="eyebrow">Calendar</div>
        <h1 class="hero-title">Own your calendar. <em>Keep it bookable.</em></h1>
        <p class="hero-sub">Open nights are bookable nights. Click any upcoming date to block it for yourself or open it back up for guests — changes apply instantly.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" type="button" data-action="go" data-route="requests">${icon('inbox', 16)} Booking requests</button>
        <button class="btn btn-gold" type="button" data-action="go" data-route="studio">${icon('share', 16)} Share your stay</button>
      </div>
    </header>

    <div class="cal-layout">
      <section class="card cal-card reveal reveal-1" aria-label="${esc(monthTitle)} availability">
        <div class="cal-head">
          <div class="cal-month-nav">
            <button class="icon-btn" type="button" data-action="cal-prev" aria-label="Previous month" ${canPrev ? '' : 'disabled'}>${icon('chevronLeft', 18)}</button>
            <div class="cal-month-label">${esc(monthTitle)}<span>${esc(live ? live.title : 'Select a date to manage availability')}</span></div>
            <button class="icon-btn" type="button" data-action="cal-next" aria-label="Next month" ${canNext ? '' : 'disabled'}>${icon('chevronRight', 18)}</button>
          </div>
          <div class="cal-tools">
            <button class="btn btn-ghost btn-sm" type="button" data-action="cal-today">${icon('calendar', 14)} Today</button>
          </div>
        </div>
        <div class="cal-grid">${cells}</div>
        <div class="cal-legend">
          <span><i class="sq sq-open"></i>Open</span>
          <span><i class="sq sq-today"></i>Today</span>
          <span><i class="sq sq-blocked"></i>Blocked</span>
          <span class="tip">Click a future date to open or block it</span>
        </div>
      </section>

      <aside class="cal-side">
        <section class="card reveal reveal-2" aria-label="Month summary">
          <div class="card-head">
            <div><h2 class="card-title">${esc(monthTitle)} at a glance</h2><p class="card-sub">Nights a guest could book right now.</p></div>
            <span class="chip chip-gold">${esc(stayLabel)}</span>
          </div>
          <div class="cal-stats">
            <div class="cal-stat is-open"><strong>${openNights}</strong><span>Open nights</span></div>
            <div class="cal-stat is-blocked"><strong>${blockedFuture}</strong><span>Blocked</span></div>
            <div class="cal-stat"><strong>${daysInMonth}</strong><span>Nights total</span></div>
          </div>
          <div class="cal-quick">
            <button class="btn btn-ghost" type="button" data-action="cal-block-weekend">${icon('calendar', 15)} Block this weekend</button>
            <button class="btn btn-ghost" type="button" data-action="cal-clear">${icon('refresh', 15)} Clear blocked dates</button>
          </div>
          <div class="cal-tip">${icon('info', 15)}<span>Blocked dates are instantly unavailable to guests on HAMLET. Opening a date puts it straight back on sale at your nightly rate.</span></div>
        </section>

        <section class="paper calc-card reveal reveal-3" aria-label="Hosting note">
          <div class="calc-top">
            <div>
              <div class="paper-eyebrow">${icon('sparkles', 13)} Hosting note</div>
              <h2 class="paper-title">Open nights are <em>bookable nights.</em></h2>
            </div>
            <div class="calc-badge">${icon('calendar', 20)}</div>
          </div>
          <p class="paper-text">Block only the dates you truly need. A fuller calendar gives weekend planners more ways to say yes — and gives you more chances to earn.</p>
          <div class="calc-results">
            <div class="calc-result"><span>This weekend</span><b>${esc(weekendStatus)}</b></div>
            <div class="calc-result"><span>Earliest open night</span><b>${esc(earliestLabel)}</b></div>
            <div class="calc-result"><span>Nightly rate</span><b>${naira(rate)}</b></div>
          </div>
        </section>
      </aside>
    </div>
  </div>`;
}

APP_VIEWS.calendar = calendarView;
