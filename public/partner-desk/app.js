/* ==========================================================================
   HAMLET · Partner Desk — event wiring, keyboard shortcuts and boot
   ========================================================================== */
'use strict';

function isTypingTarget(t) {
  if (!t || !t.tagName) return false;
  const tag = t.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable;
}

/* --------------------------------------------------------------------------
   Click delegation
   -------------------------------------------------------------------------- */
function handleDocumentClick(ev) {
  const target = ev.target;
  if (!target || !target.closest) return;

  /* Click on the modal backdrop itself closes the dialog */
  const backdrop = target.closest('[data-modal-backdrop]');
  if (backdrop && target === backdrop) {
    closeModal();
    return;
  }

  /* Sidebar scrim */
  if (target.id === 'scrim') {
    closeSidebar();
    return;
  }

  const actionEl = target.closest('[data-action]');
  if (!actionEl) {
    if (ui.notifOpen && !target.closest('.notif-pop')) closeNotif();
    return;
  }

  if (actionEl.disabled || actionEl.getAttribute('aria-disabled') === 'true') return;

  const action = actionEl.dataset.action;
  const fn = Object.prototype.hasOwnProperty.call(ACTIONS, action) ? ACTIONS[action] : null;
  if (!fn) return;

  ev.preventDefault();
  fn(actionEl, ev);
}

/* --------------------------------------------------------------------------
   Form submissions
   -------------------------------------------------------------------------- */
function handleDocumentSubmit(ev) {
  const form = ev.target;
  if (!form || form.tagName !== 'FORM') return;
  if (form.id === 'listing-form') {
    ev.preventDefault();
    submitListingForm(form, ev.submitter || null);
  } else if (form.id === 'profile-form') {
    ev.preventDefault();
    submitProfileForm(form);
  } else if (form.id === 'payout-form') {
    ev.preventDefault();
    submitPayoutForm(form);
  }
}

/* --------------------------------------------------------------------------
   Keyboard: shortcuts, escape stack and modal focus trap
   -------------------------------------------------------------------------- */
function trapModalFocus(ev) {
  const root = document.getElementById('modal-root');
  const modal = root ? root.querySelector('.modal') : null;
  if (!modal) return;
  const selector = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const focusables = Array.from(modal.querySelectorAll(selector)).filter(el => el.offsetParent !== null || el === document.activeElement);
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  if (ev.shiftKey) {
    if (active === first || !modal.contains(active)) {
      ev.preventDefault();
      last.focus();
    }
  } else if (active === last || !modal.contains(active)) {
    ev.preventDefault();
    first.focus();
  }
}

function handleDocumentKeydown(ev) {
  const key = ev.key;
  const mod = ev.ctrlKey || ev.metaKey;

  if (mod && (key === 'k' || key === 'K')) {
    ev.preventDefault();
    if (ui.paletteOpen) closePalette();
    else openPalette();
    return;
  }

  if (key === 'Escape') {
    if (ui.paletteOpen) { ev.preventDefault(); closePalette(); return; }
    if (ui.modal) { ev.preventDefault(); closeModal(); return; }
    if (ui.notifOpen) { closeNotif(); return; }
    const sidebar = document.getElementById('sidebar');
    if (sidebar && sidebar.classList.contains('is-open')) { closeSidebar(); return; }
    return;
  }

  if (ui.modal) {
    if (key === 'Tab') trapModalFocus(ev);
    return;
  }
  if (ui.paletteOpen) return;

  if (key === '/' && !mod && !ev.altKey && !isTypingTarget(ev.target)) {
    ev.preventDefault();
    openPalette();
  }
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */
function initApp() {
  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('submit', handleDocumentSubmit);
  document.addEventListener('input', handleDocumentInput);
  document.addEventListener('change', handleDocumentChange);
  document.addEventListener('keydown', handleDocumentKeydown);

  window.addEventListener('hashchange', () => {
    closeNotif();
    closeSidebar();
    renderApp();
  });

  window.addEventListener('storage', ev => {
    if (ev.key !== STORAGE_KEY) return;
    state = loadState();
    renderApp();
  });

  window.addEventListener('resize', () => {
    const sidebar = document.getElementById('sidebar');
    if (window.innerWidth > 1080 && sidebar && sidebar.classList.contains('is-open')) closeSidebar();
  });

  if (!location.hash) {
    try { history.replaceState(null, '', '#/overview'); } catch (err) { /* file:// may restrict history */ }
  }

  clampCalendarCursor();
  renderApp();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
