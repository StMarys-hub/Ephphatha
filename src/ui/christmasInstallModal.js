/**
 * EPHPHATHA CHRISTMAS SPECIAL: INSTALL APP BANNER & ANIMATED APPLE iOS WALKTHROUGH
 * - Detects Apple (iPhone / iPad / Safari) vs Android / Desktop
 * - Triggers native PWA install prompt when available (`window.__ephphathaInstallPrompt`)
 * - Provides an interactive, animated 3-step Apple Safari "Add to Home Screen" guide
 *   with English + Malayalam instructions for families & seniors.
 */

let appleAnimTimer = null;
let currentAppleStep = 1;
let isAppleAutoPlaying = true;
let activePlatformTab = 'apple';
let toastCallback = null;
let installBannerDismissedInMemory = false;
let waShareDismissedInMemory = false;

export const APPLE_LOGO_SVG = `<svg class="xmas-apple-logo-svg" viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.32c.67-.81 1.12-1.94 1-3.07-.96.04-2.13.64-2.82 1.45-.61.71-1.15 1.86-1 2.96 1.07.08 2.16-.54 2.82-1.34z"/></svg>`;

export const WHATSAPP_LOGO_SVG = `<svg class="xmas-wa-logo-svg" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm5.76 14.01c-.24.68-1.42 1.3-1.96 1.38-.5.08-1.14.11-1.84-.11-.42-.14-.97-.32-1.67-.62-2.94-1.27-4.86-4.23-5.01-4.43-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.78-.37.2 0 .39 0 .56.01.18.01.42-.07.66.5.24.59.83 2.04.9 2.19.07.15.12.32.02.52-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.03 1.12 1 2.07 1.31 2.37 1.46.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.39-.25.66-.15.27.1 1.72.81 2.01.96.3.15.49.22.56.34.07.12.07.7-.17 1.38z"/></svg>`;

export function buildBethlehemWhatsAppShareUrl(completedCount = 0) {
  const appUrl = window.location.origin + window.location.pathname;
  const progressLine = completedCount > 0
    ? `I’ve completed ${completedCount} of 25 readings so far — come walk with me toward Bethlehem! 🌟`
    : 'Come walk this peaceful 25-day journey toward Bethlehem with me! 🌟';

  const message = [
    '✝️ Praise be to Jesus Christ! • ഈശോ മിശിഹായ്ക്ക് സ്തുതിയായിരിക്കട്ടെ!',
    '',
    '🌟 *Journey to Bethlehem — 25-Day Christmas Bible Reading*',
    '📖 *ബെത്‌ലഹേമിലേക്കുള്ള യാത്ര (ഡിസംബർ 1 – 25)*',
    '',
    '_“And she gave birth to her firstborn son… and laid him in a manger.”_ — Luke 2:7',
    '',
    'Let’s prepare our hearts for Christmas together with short daily Scripture readings (English NABRE/RSV-2CE & മലയാളം POC Bible), quiet reflections, and Bethlehem prayers.',
    '',
    progressLine,
    '',
    '👉 Open Ephphatha:',
    appUrl
  ].join('\n');

  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function renderInstalledWhatsAppShareBannerHtml(completedCount = 0) {
  if (!isStandalonePwa() || waShareDismissedInMemory) return '';
  try {
    if (sessionStorage.getItem('ephphatha_xmas_wa_dismissed') === '1') return '';
  } catch (_) { /* ignore */ }
  const waUrl = buildBethlehemWhatsAppShareUrl(completedCount);

  return `
    <aside class="xmas-wa-share-banner" id="xmas-wa-share-banner" aria-label="Share the Joy of Bethlehem on WhatsApp">
      <div class="xmas-wa-share-left">
        <div class="xmas-wa-icon-badge" aria-hidden="true">${WHATSAPP_LOGO_SVG}</div>
        <div class="xmas-wa-share-text">
          <div class="xmas-wa-share-title">Share the Joy of Bethlehem</div>
          <p class="xmas-wa-share-sub">
            Invite family &amp; friends to walk this 25-day Christmas Bible journey together
          </p>
        </div>
      </div>
      <div class="xmas-wa-share-actions">
        <a
          href="${waUrl}"
          target="_blank"
          rel="noopener noreferrer"
          class="xmas-wa-share-btn"
          id="btn-xmas-whatsapp-share"
        >
          ${WHATSAPP_LOGO_SVG}
          <span>Share on WhatsApp</span>
        </a>
        <button
          type="button"
          class="xmas-install-dismiss-btn"
          id="btn-xmas-dismiss-wa-share"
          aria-label="Close WhatsApp share banner"
          title="Close"
        >
          ✕
        </button>
      </div>
    </aside>
  `;
}

export function isStandalonePwa() {
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  } catch (_) {
    return false;
  }
}

export function isAppleTouchDevice() {
  try {
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/i.test(ua);
    const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    return isIOS || isIPadOS;
  } catch (_) {
    return false;
  }
}

export function renderChristmasInstallBannerHtml() {
  if (isStandalonePwa() || installBannerDismissedInMemory) return '';
  try {
    if (sessionStorage.getItem('ephphatha_xmas_install_dismissed') === '1') return '';
  } catch (_) { /* ignore */ }

  const isApple = isAppleTouchDevice();

  return `
    <aside class="xmas-install-banner" id="xmas-install-banner" aria-label="Install Ephphatha Christmas App">
      <div class="xmas-install-banner-left">
        <div class="xmas-install-icon" aria-hidden="true">📲</div>
        <div class="xmas-install-text">
          <div class="xmas-install-title">
            <span>Install Journey to Bethlehem</span>
            <span class="xmas-install-pill">✦ SANCTUARY APP</span>
          </div>
          <p class="xmas-install-sub">
            1-Tap Home Screen launch • Peaceful full-screen reading • Works offline
          </p>
        </div>
      </div>

      <div class="xmas-install-banner-actions">
        <button type="button" class="xmas-install-primary-btn" id="btn-xmas-open-install">
          ${isApple ? `${APPLE_LOGO_SVG}<span>How to Install (iPhone)</span>` : `<span>📲 Install App</span>`}
        </button>
        ${!isApple ? `
          <button type="button" class="xmas-install-apple-btn" id="btn-xmas-open-apple-guide" title="Animated step-by-step guide for iPhone and iPad">
            ${APPLE_LOGO_SVG}<span>Apple Guide</span>
          </button>
        ` : ''}
        <button type="button" class="xmas-install-dismiss-btn" id="btn-xmas-dismiss-install" aria-label="Dismiss install banner" title="Dismiss">
          ✕
        </button>
      </div>
    </aside>
  `;
}

function stopAppleStepAnimation() {
  if (appleAnimTimer) {
    clearInterval(appleAnimTimer);
    appleAnimTimer = null;
  }
}

function setAppleStep(stepNum, { pauseAuto = false } = {}) {
  currentAppleStep = stepNum;
  if (pauseAuto) {
    isAppleAutoPlaying = false;
    stopAppleStepAnimation();
  }

  const modal = document.getElementById('xmas-install-modal-backdrop');
  if (!modal) return;

  const phone = modal.querySelector('.xmas-ios-phone');
  if (phone) {
    phone.setAttribute('data-step', String(stepNum));
  }

  modal.querySelectorAll('[data-apple-step-btn]').forEach(btn => {
    const s = Number(btn.getAttribute('data-apple-step-btn'));
    const active = s === stepNum;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  modal.querySelectorAll('[data-apple-caption]').forEach(el => {
    const s = Number(el.getAttribute('data-apple-caption'));
    el.classList.toggle('active', s === stepNum);
  });

  const playToggle = modal.querySelector('#btn-xmas-ios-autoplay');
  if (playToggle) {
    playToggle.textContent = isAppleAutoPlaying ? '⏸ Pause' : '▶ Play Animation';
    playToggle.setAttribute('aria-pressed', isAppleAutoPlaying ? 'true' : 'false');
  }
}

function startAppleStepAnimation() {
  stopAppleStepAnimation();
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) {
    isAppleAutoPlaying = false;
    setAppleStep(currentAppleStep);
    return;
  }
  isAppleAutoPlaying = true;
  setAppleStep(currentAppleStep);
  appleAnimTimer = setInterval(() => {
    const next = currentAppleStep >= 3 ? 1 : currentAppleStep + 1;
    setAppleStep(next);
  }, 3600);
}

function switchInstallPlatformTab(tab) {
  activePlatformTab = tab;
  const modal = document.getElementById('xmas-install-modal-backdrop');
  if (!modal) return;

  modal.querySelectorAll('[data-install-tab]').forEach(btn => {
    const isSelected = btn.getAttribute('data-install-tab') === tab;
    btn.classList.toggle('active', isSelected);
    btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
  });

  const applePanel = modal.querySelector('#xmas-install-panel-apple');
  const otherPanel = modal.querySelector('#xmas-install-panel-other');
  if (applePanel) applePanel.classList.toggle('hidden', tab !== 'apple');
  if (otherPanel) otherPanel.classList.toggle('hidden', tab !== 'other');

  if (tab === 'apple') {
    startAppleStepAnimation();
  } else {
    stopAppleStepAnimation();
  }
}

function closeChristmasInstallModal() {
  stopAppleStepAnimation();
  const modal = document.getElementById('xmas-install-modal-backdrop');
  if (modal) modal.remove();
}

async function triggerNativePwaInstall() {
  const promptEvt = window.__ephphathaInstallPrompt;
  if (!promptEvt) return false;
  try {
    promptEvt.prompt();
    const choice = await promptEvt.userChoice;
    window.__ephphathaInstallPrompt = null;
    if (choice && choice.outcome === 'accepted') {
      closeChristmasInstallModal();
      document.getElementById('xmas-install-banner')?.remove();
      if (toastCallback) toastCallback('🎉 Ephphatha installed! Launch it anytime from your Home Screen.');
      return true;
    }
  } catch (_) { /* ignore */ }
  return false;
}

export function openChristmasInstallModal({ defaultTab = null, showToast = null } = {}) {
  if (showToast) toastCallback = showToast;
  closeChristmasInstallModal();

  const startTab = defaultTab || (isAppleTouchDevice() ? 'apple' : 'other');
  const hasNativePrompt = Boolean(window.__ephphathaInstallPrompt);

  const backdrop = document.createElement('div');
  backdrop.id = 'xmas-install-modal-backdrop';
  backdrop.className = 'xmas-modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'xmas-install-modal-title');

  backdrop.innerHTML = `
    <div class="xmas-install-modal">
      <div class="xmas-install-modal-header">
        <div>
          <span class="xmas-install-modal-kicker">✦ INSTALL ON YOUR DEVICE</span>
          <h3 id="xmas-install-modal-title">Add Journey to Bethlehem to Home Screen</h3>
        </div>
        <button type="button" class="xmas-modal-close-btn" id="btn-xmas-close-install-modal" aria-label="Close install guide">✕</button>
      </div>

      <div class="xmas-install-tabs" role="tablist" aria-label="Device Platform">
        <button type="button" class="xmas-install-tab-btn" role="tab" data-install-tab="apple" aria-selected="${startTab === 'apple'}">
          ${APPLE_LOGO_SVG}<span>Apple (iPhone / iPad)</span>
        </button>
        <button type="button" class="xmas-install-tab-btn" role="tab" data-install-tab="other" aria-selected="${startTab === 'other'}">
          <span>🤖 Android / Desktop</span>
        </button>
      </div>

      <!-- APPLE iPHONE / iPAD ANIMATED WALKTHROUGH (iOS 18 CONTEXT) -->
      <div id="xmas-install-panel-apple" class="xmas-install-panel ${startTab === 'apple' ? '' : 'hidden'}">
        <div class="xmas-safari-tip">
          <strong>Where is the Share button on iPhone?</strong>
          <ul style="margin: 6px 0 0 16px; padding: 0; line-height: 1.45;">
            <li><strong>Safari (Compact bar — <code>•••</code> at bottom-right):</strong> Tap <strong>•••</strong> (three dots) at the bottom-right → then tap <strong>Share (⬆)</strong>.</li>
            <li><strong>Safari (Classic bar):</strong> Tap <strong>Share (⬆)</strong> directly at the bottom-center.</li>
            <li><strong>Chrome / WhatsApp:</strong> In Chrome, Share (⬆) is at the top-right. In WhatsApp, tap the <strong>Safari compass (🧭)</strong> at bottom-right first.</li>
          </ul>
          <p class="lang-ml" lang="ml" style="margin: 6px 0 0; font-size: 0.8rem; opacity: 0.92;">ഐഫോൺ സഫാരിയിൽ താഴെ വലതുവശത്തുള്ള <strong>•••</strong> (മൂന്ന് കുത്തുകൾ) അമർത്തി <strong>Share (⬆)</strong> തിരഞ്ഞെടുക്കുക (അല്ലെങ്കിൽ താഴെ നടുവിലെ Share (⬆) അമർത്തുക).</p>
        </div>

        <!-- LIVE ANIMATED iOS 18 iPHONE MOCKUP -->
        <div class="xmas-ios-stage" aria-label="Animated 3-step Apple iOS 18 Safari installation demonstration">
          <div class="xmas-ios-phone" data-step="1">
            <div class="xmas-ios-notch" aria-hidden="true"></div>

            <!-- Screen Base: Ephphatha Preview -->
            <div class="xmas-ios-screen">
              <div class="xmas-ios-mini-hero">
                <span class="xmas-ios-mini-star">✦</span>
                <div class="xmas-ios-mini-title">Journey to Bethlehem</div>
                <div class="xmas-ios-mini-sub">25-Day Christmas Reading</div>
              </div>

              <!-- STEP 1 CALLOUT: Points directly to iOS 18 Bottom-Center Share icon -->
              <div class="xmas-ios-step1-callout" aria-hidden="true">
                <span>Tap Share (⬆) below</span>
                <span class="xmas-ios-callout-arrow">↓</span>
              </div>

              <!-- STEP 2 OVERLAY: iOS 18 Share Sheet sliding up -->
              <div class="xmas-ios-sheet" aria-hidden="true">
                <div class="xmas-ios-sheet-handle"></div>
                <div class="xmas-ios-sheet-row muted"><span>Copy</span><span>⧉</span></div>
                <div class="xmas-ios-sheet-row highlight-row">
                  <span>Add to Home Screen</span>
                  <span class="xmas-ios-plus-box">＋</span>
                  <span class="xmas-tap-ring step2-ring"></span>
                </div>
                <div class="xmas-ios-sheet-row muted"><span>Add Bookmark</span><span>📖</span></div>
              </div>

              <!-- STEP 3 OVERLAY: Confirm Add & Home Screen Pop -->
              <div class="xmas-ios-homescreen" aria-hidden="true">
                <div class="xmas-ios-add-bar">
                  <span class="muted-txt">Cancel</span>
                  <strong>Add to Home</strong>
                  <span class="ios-add-btn">
                    Add
                    <span class="xmas-tap-ring step3-ring"></span>
                  </span>
                </div>
                <div class="xmas-ios-app-grid">
                  <div class="xmas-ios-dummy-app"></div>
                  <div class="xmas-ios-dummy-app"></div>
                  <div class="xmas-ios-new-app">
                    <div class="xmas-ios-app-icon">
                      <span>Ω</span>
                      <i class="xmas-sparkle s1">✦</i>
                      <i class="xmas-sparkle s2">✦</i>
                    </div>
                    <span class="xmas-ios-app-name">Ephphatha</span>
                  </div>
                  <div class="xmas-ios-dummy-app"></div>
                </div>
              </div>
            </div>

            <!-- iOS 18 Safari Bottom Address Pill -->
            <div class="xmas-ios18-url-bar" aria-hidden="true">
              <span>🔒 ephphatha</span>
            </div>

            <!-- STEP 1 TOOLBAR: iOS 18 Safari Bottom Bar with Pulsing Share Icon -->
            <div class="xmas-ios-safari-bar" aria-hidden="true">
              <span>‹</span>
              <span>›</span>
              <span class="xmas-ios-share-target">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 3v12" />
                  <path d="M8 7l4-4 4 4" />
                  <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
                </svg>
                <span class="xmas-tap-ring step1-ring"></span>
              </span>
              <span>📖</span>
              <span>❐</span>
            </div>
          </div>

          <!-- Step Controls -->
          <div class="xmas-ios-controls">
            <div class="xmas-ios-step-pills" role="group" aria-label="Installation animation steps">
              <button type="button" class="xmas-ios-step-pill active" data-apple-step-btn="1" aria-pressed="true">1. Share (⬆)</button>
              <button type="button" class="xmas-ios-step-pill" data-apple-step-btn="2" aria-pressed="false">2. Add to Home</button>
              <button type="button" class="xmas-ios-step-pill" data-apple-step-btn="3" aria-pressed="false">3. Tap Add</button>
            </div>
            <button type="button" class="xmas-ios-autoplay-btn" id="btn-xmas-ios-autoplay" aria-pressed="true">⏸ Pause</button>
          </div>
        </div>

        <!-- Bilingual Step Cards -->
        <ol class="xmas-install-steps-list">
          <li class="xmas-install-step-item active" data-apple-caption="1">
            <span class="xmas-step-num">1</span>
            <div>
              <strong>Tap ••• (bottom-right) → Share (⬆) — or tap Share (⬆) at bottom-center</strong>
              <p class="lang-ml" lang="ml">താഴെ വലതുവശത്തുള്ള ••• അമർത്തി Share (⬆) തിരഞ്ഞെടുക്കുക (അല്ലെങ്കിൽ താഴെ നടുവിലെ Share (⬆) അമർത്തുക).</p>
            </div>
          </li>
          <li class="xmas-install-step-item" data-apple-caption="2">
            <span class="xmas-step-num">2</span>
            <div>
              <strong>Scroll down the menu and tap “Add to Home Screen” (＋)</strong>
              <p class="lang-ml" lang="ml">മെനു താഴേക്ക് സ്ക്രോൾ ചെയ്ത് “Add to Home Screen” (＋) തിരഞ്ഞെടുക്കുക.</p>
            </div>
          </li>
          <li class="xmas-install-step-item" data-apple-caption="3">
            <span class="xmas-step-num">3</span>
            <div>
              <strong>Tap “Add” at the top-right — Ephphatha is on your Home Screen!</strong>
              <p class="lang-ml" lang="ml">മുകളിൽ വലതുവശത്തുള്ള “Add” അമർത്തുക — ഹോം സ്ക്രീനിൽ ആപ്പ് എത്തും!</p>
            </div>
          </li>
        </ol>
      </div>

      <!-- ANDROID / DESKTOP PANEL -->
      <div id="xmas-install-panel-other" class="xmas-install-panel ${startTab === 'other' ? '' : 'hidden'}">
        ${hasNativePrompt ? `
          <div class="xmas-native-install-box">
            <p>Your browser supports instant 1-tap installation!</p>
            <button type="button" class="xmas-primary-btn" id="btn-xmas-trigger-native-install" style="width:100%;">
              <span>📲 Install Ephphatha Now</span>
            </button>
          </div>
        ` : ''}

        <ol class="xmas-install-steps-list">
          <li class="xmas-install-step-item active">
            <span class="xmas-step-num">1</span>
            <div>
              <strong>Android (Chrome / Edge):</strong> Tap the <strong>⋮ menu</strong> at top-right → tap <strong>“Install app”</strong> or <strong>“Add to Home screen”</strong>.
              <p class="lang-ml" lang="ml">ആൻഡ്രോയിഡിൽ: മുകളിലെ ⋮ മെനു തുറന്ന് “Install app” അമർത്തുക.</p>
            </div>
          </li>
          <li class="xmas-install-step-item active">
            <span class="xmas-step-num">2</span>
            <div>
              <strong>Windows / Mac (Chrome / Edge):</strong> Click the <strong>Install icon (⊕)</strong> on the right side of the browser address bar.
              <p class="lang-ml" lang="ml">കമ്പ്യൂട്ടറിൽ: അഡ്രസ്സ് ബാറിന്റെ വലതുവശത്തുള്ള Install (⊕) ഐക്കൺ ക്ലിക്ക് ചെയ്യുക.</p>
            </div>
          </li>
        </ol>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  backdrop.querySelector('#btn-xmas-close-install-modal')?.addEventListener('click', closeChristmasInstallModal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeChristmasInstallModal();
  });

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      closeChristmasInstallModal();
      document.removeEventListener('keydown', onKeyDown);
    }
  };
  document.addEventListener('keydown', onKeyDown);

  backdrop.querySelectorAll('[data-install-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      switchInstallPlatformTab(btn.getAttribute('data-install-tab'));
    });
  });

  backdrop.querySelectorAll('[data-apple-step-btn]').forEach(btn => {
    btn.addEventListener('click', () => {
      setAppleStep(Number(btn.getAttribute('data-apple-step-btn')), { pauseAuto: true });
    });
  });

  backdrop.querySelectorAll('[data-apple-caption]').forEach(li => {
    li.addEventListener('click', () => {
      setAppleStep(Number(li.getAttribute('data-apple-caption')), { pauseAuto: true });
    });
  });

  backdrop.querySelector('#btn-xmas-ios-autoplay')?.addEventListener('click', () => {
    if (isAppleAutoPlaying) {
      isAppleAutoPlaying = false;
      stopAppleStepAnimation();
      setAppleStep(currentAppleStep);
    } else {
      startAppleStepAnimation();
    }
  });

  backdrop.querySelector('#btn-xmas-trigger-native-install')?.addEventListener('click', async () => {
    const installed = await triggerNativePwaInstall();
    if (!installed && toastCallback) {
      toastCallback('Use your browser menu (⋮ → Install app) to finish installing.');
    }
  });

  switchInstallPlatformTab(startTab);
}

export function bindChristmasInstallBannerEvents(container, { showToast = null } = {}) {
  if (showToast) toastCallback = showToast;

  container.querySelector('#btn-xmas-open-install')?.addEventListener('click', async () => {
    if (!isAppleTouchDevice() && window.__ephphathaInstallPrompt) {
      const ok = await triggerNativePwaInstall();
      if (ok) return;
    }
    openChristmasInstallModal({
      defaultTab: isAppleTouchDevice() ? 'apple' : 'other',
      showToast
    });
  });

  container.querySelector('#btn-xmas-open-apple-guide')?.addEventListener('click', () => {
    openChristmasInstallModal({ defaultTab: 'apple', showToast });
  });

  container.querySelector('#btn-xmas-footer-install')?.addEventListener('click', () => {
    openChristmasInstallModal({
      defaultTab: 'apple',
      showToast
    });
  });

  container.querySelector('#btn-xmas-dismiss-install')?.addEventListener('click', () => {
    installBannerDismissedInMemory = true;
    try {
      sessionStorage.setItem('ephphatha_xmas_install_dismissed', '1');
    } catch (_) { /* ignore */ }
    document.getElementById('xmas-install-banner')?.remove();
  });

  container.querySelector('#btn-xmas-dismiss-wa-share')?.addEventListener('click', () => {
    waShareDismissedInMemory = true;
    try {
      sessionStorage.setItem('ephphatha_xmas_wa_dismissed', '1');
    } catch (_) { /* ignore */ }
    document.getElementById('xmas-wa-share-banner')?.remove();
  });
}
