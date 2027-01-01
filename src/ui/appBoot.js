/**
 * EPHPHATHA CSP-COMPLIANT APPLICATION BOOTSTRAP
 * Extracted from inline <script> blocks in index.html to enable strict `script-src 'self'` CSP
 * and non-blocking asynchronous Google Fonts loading (eliminates render-blocking waterfall
 * and removes duplicate Manjari download since Manjari-*.woff2 is preloaded locally).
 */

const APP_VERSION = '4.0.13';
const RECOVER_KEY = `ephphatha_sw_recover_${APP_VERSION}`;

// 1. Capture native PWA install prompt synchronously
window.__ephphathaInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__ephphathaInstallPrompt = e;
  window.dispatchEvent(new CustomEvent('ephphatha:install-ready'));
});
window.addEventListener('appinstalled', () => {
  window.__ephphathaInstallPrompt = null;
  window.dispatchEvent(new CustomEvent('ephphatha:app-installed'));
});

// 2. Load Google Fonts asynchronously & on-demand (cuts mobile font payload in half)
const OPTIONAL_EN_FONTS = {
  garamond: 'EB+Garamond:ital,wght@0,400;0,600;0,700;1,400',
  literata: 'Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;0,7..72,700;1,7..72,400',
  merriweather: 'Merriweather:ital,wght@0,400;0,700;1,400'
};
const loadedFontSpecs = new Set();

function injectNonBlockingFontSheet(families) {
  const newFamilies = families.filter((f) => f && !loadedFontSpecs.has(f));
  if (!newFamilies.length) return;
  newFamilies.forEach((f) => loadedFontSpecs.add(f));
  const href = `https://fonts.googleapis.com/css2?${newFamilies.map((f) => `family=${f}`).join('&')}&display=swap`;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.media = 'print';
  link.addEventListener('load', () => {
    link.media = 'all';
  }, { once: true });
  document.head.appendChild(link);
}

window.__ensureEnglishFontLoaded = function ensureEnglishFontLoaded(fontKey) {
  const spec = OPTIONAL_EN_FONTS[fontKey];
  if (spec) injectNonBlockingFontSheet([spec]);
};

function loadDeferredEnglishFonts() {
  const coreFamilies = [
    'Crimson+Pro:ital,wght@0,400;0,600;0,700;1,400',
    'Inter:wght@400;500;600;700;800',
    'JetBrains+Mono:wght@400;600'
  ];
  try {
    const activeEnFont = localStorage.getItem('ephphatha_english_font') || 'crimson';
    if (OPTIONAL_EN_FONTS[activeEnFont]) {
      coreFamilies.push(OPTIONAL_EN_FONTS[activeEnFont]);
    }
  } catch (_) { /* ignore */ }
  injectNonBlockingFontSheet(coreFamilies);
}
loadDeferredEnglishFonts();

async function recoverStaleMobileCacheOnce() {
  try {
    if (sessionStorage.getItem(RECOVER_KEY)) return;
    sessionStorage.setItem(RECOVER_KEY, '1');
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update().catch(() => r.unregister())));
    }
    window.location.reload();
  } catch (_) { /* ignore */ }
}

async function boot() {
  try {
    const mod = await import(`./appController.js?v=${APP_VERSION}`);
    window.selectJumpDay = (d) => {
      if (document.documentElement.getAttribute('data-mode') === 'christmas-special') return;
      return mod.selectDay(d);
    };
    await mod.bootstrapEphphathaApp();
  } catch (err) {
    console.error('Ephphatha boot error:', err);
    await recoverStaleMobileCacheOnce();
  }

  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloadedForSw = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloadedForSw) {
        reloadedForSw = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
