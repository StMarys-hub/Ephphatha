/**
 * EPHPHATHA FULL APP: LAZY-LOADED SPECIAL EDITIONS HUB MODAL
 * Loaded dynamically only when the user clicks "Special Editions" on Home
 * — zero startup JS cost and zero layout impact on the 365-Day Sanctuary.
 */

import { SPECIAL_EDITIONS } from '../domain/specialEditionsRegistry.js?v=3.6.5';
import { setFullAppOverride } from '../domain/christmasSpecial.js?v=3.6.5';

let activeKeyDownHandler = null;
let previousFocusEl = null;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function closeSpecialEditionsModal() {
  if (activeKeyDownHandler) {
    document.removeEventListener('keydown', activeKeyDownHandler);
    activeKeyDownHandler = null;
  }
  document.getElementById('special-editions-modal-backdrop')?.remove();
  if (previousFocusEl && typeof previousFocusEl.focus === 'function') {
    previousFocusEl.focus({ preventScroll: true });
    previousFocusEl = null;
  }
}

export function openSpecialEditionsModal({ showToast = null } = {}) {
  previousFocusEl = document.activeElement;
  closeSpecialEditionsModal();

  const backdrop = document.createElement('div');
  backdrop.id = 'special-editions-modal-backdrop';
  backdrop.className = 'modal-backdrop centered-modal-wrap';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'special-editions-title');

  const cardsHtml = SPECIAL_EDITIONS.map(ed => {
    const isActive = ed.status === 'active';
    const progressText = typeof ed.getProgressLabel === 'function' ? ed.getProgressLabel() : '';
    return `
      <div class="se-card ${isActive ? 'is-active' : 'is-upcoming'}" style="--se-accent: ${escapeHtml(ed.accent)};">
        <div class="se-card-top">
          <span class="se-icon" aria-hidden="true">${ed.icon}</span>
          <div class="se-meta">
            <span class="se-season">${escapeHtml(ed.season)}</span>
            <h4 class="se-title">${escapeHtml(ed.title)}</h4>
            <p class="se-title-ml lang-ml" lang="ml">${escapeHtml(ed.titleMl)}</p>
          </div>
          <span class="se-status-pill ${isActive ? 'active' : ''}">${isActive ? 'ACTIVE' : 'SOON'}</span>
        </div>
        <p class="se-desc">${escapeHtml(ed.description)}</p>
        <div class="se-card-footer">
          <span class="se-progress-txt">${escapeHtml(progressText)}</span>
          ${isActive ? `
            <button type="button" class="ergonomic-btn primary-period se-launch-btn" data-se-launch="${escapeHtml(ed.id)}">
              <span>Open Edition ➔</span>
            </button>
          ` : `
            <span class="se-soon-note">Coming this season</span>
          `}
        </div>
      </div>
    `;
  }).join('');

  backdrop.innerHTML = `
    <div class="se-modal-card">
      <div class="se-modal-header">
        <div>
          <span class="se-modal-kicker">LITURGICAL &amp; SEASONAL JOURNEYS</span>
          <h3 id="special-editions-title" class="se-modal-title">Special Editions</h3>
        </div>
        <button type="button" class="verse-icon-btn se-close-btn" id="btn-close-se-modal" aria-label="Close Special Editions">✕</button>
      </div>

      <p class="se-modal-intro">
        Focused seasonal Bible reading journeys alongside your 365-Day Sanctuary. Your 365-day progress is always preserved safely.
      </p>

      <div class="se-cards-list">
        ${cardsHtml}
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  backdrop.querySelector('#btn-close-se-modal')?.addEventListener('click', closeSpecialEditionsModal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeSpecialEditionsModal();
  });

  activeKeyDownHandler = (e) => {
    if (e.key === 'Escape') {
      closeSpecialEditionsModal();
    }
  };
  document.addEventListener('keydown', activeKeyDownHandler);

  backdrop.querySelectorAll('[data-se-launch]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-se-launch');
      if (id === 'journey-to-bethlehem') {
        setFullAppOverride(false);
        if (typeof showToast === 'function') {
          showToast('🌟 Opening Journey to Bethlehem (25-Day Christmas Special)…');
        }
        setTimeout(() => window.location.reload(), 300);
      }
    });
  });

  backdrop.querySelector('#btn-close-se-modal')?.focus({ preventScroll: true });
}
