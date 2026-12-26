/**
 * EPHPHATHA UI LAYER: CHRISTMAS SPECIAL ("JOURNEY TO BETHLEHEM") CONTROLLER
 * Ad-hoc December 1-25 Bible Reading Sanctuary.
 *
 * - Displays ONLY the 25-Day "Journey to Bethlehem" plan
 * - Hides/locks the 365-Day curriculum, Fellowship, Audio Bar, Cloud Sync, and Vault
 * - Keeps local-only reading completion (localStorage, zero sign-in required)
 * - Uses Ephphatha's 4-Tier Bible Failover Gateway + authentic local POC offline fallback
 */

import {
  CHRISTMAS_SECTIONS,
  CHRISTMAS_SPECIAL_CONFIG,
  exitChristmasSpecialSession,
  getChristmasDayByNumber,
  getChristmasDayCardVisual,
  getChristmasSectionById,
  getChristmasStats,
  getChristmasTodayInfo,
  isChristmasDayComplete,
  loadChristmasProgress,
  toggleChristmasDayComplete
} from '../domain/christmasSpecial.js';
import {
  ENGLISH_BIBLE_VERSIONS,
  fetchPassageWithFailover,
  getPocChapterVerses,
  initScriptureVault,
  parsePassageSegments
} from '../adapters/bibleFailoverGateway.js';
import {
  APPLE_LOGO_SVG,
  WHATSAPP_LOGO_SVG,
  bindChristmasInstallBannerEvents,
  buildBethlehemWhatsAppShareUrl,
  isStandalonePwa,
  renderChristmasInstallBannerHtml
} from './christmasInstallModal.js';
import {
  initChristmas5AmReminder,
  openMorningReminderModal
} from './christmasReminder.js';
import {
  bumpCachedChristmasGlimpseReadingDelta,
  fetchChristmasFellowshipGlimpse,
  getCachedChristmasFellowshipGlimpse,
  getChristmasReaderName,
  sendChristmasBeacon,
  setChristmasReaderName
} from '../adapters/christmasBeaconAdapter.js';
import { christmasSpeechEngine } from '../adapters/christmasSpeechEngine.js';
import {
  DAILY_FOCUS_STORAGE_KEY,
  YALDA_QUIZ_STORAGE_KEY,
  getChristmasQuizLockedMessage,
  isChristmasQuizUnlocked
} from '../domain/christmasFocusQuiz.js';
import {
  bindDailyFocusEvents,
  closeYaldaQuizModal,
  openYaldaQuizModal,
  renderDailyFocusCardHtml,
  renderOverviewYaldaCardHtml
} from './christmasFocusQuizUi.js';

const VALID_LANG_MODES = ['bilingual', 'en', 'ml'];

function safeStorageGet(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch (_) {
    return fallback;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (_) {
    return false;
  }
}

function getInitialLangMode() {
  const val = safeStorageGet('ephphatha_xmas_lang_mode', 'bilingual');
  return VALID_LANG_MODES.includes(val) ? val : 'bilingual';
}

function getInitialEnglishVersion() {
  const val = safeStorageGet('ephphatha_xmas_en_version_v2', 'NABRE');
  return ENGLISH_BIBLE_VERSIONS.includes(val) ? val : 'NABRE';
}

const christmasState = {
  screen: 'overview', // 'overview' | 'reader'
  selectedDay: 1,
  langMode: getInitialLangMode(),
  englishVersion: getInitialEnglishVersion(),
  progressMap: {},
  isLoadingPassage: false,
  activePassageRequestId: 0,
  speakingVerseKey: null,
  toastTimer: null
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clearHashCleanly() {
  try {
    if (window.location.hash) {
      window.history.pushState({}, '', window.location.pathname + window.location.search);
    }
  } catch (_) { /* ignore */ }
}

function scrollToTopSmoothly() {
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
}

function getSectionEmblemSvg(iconName) {
  switch (iconName) {
    case 'star':
      return `<svg class="xmas-section-emblem" viewBox="0 0 64 64" width="40" height="40" aria-hidden="true">
        <defs>
          <radialGradient id="xmasStarGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#FFF7D6" />
            <stop offset="55%" stop-color="#E8BC5F" />
            <stop offset="100%" stop-color="#C69135" stop-opacity="0" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="24" fill="url(#xmasStarGlow)" opacity="0.35" />
        <path d="M32 4 L35.5 26.5 L58 32 L35.5 37.5 L32 60 L28.5 37.5 L6 32 L28.5 26.5 Z" fill="#F2CA74" />
        <path d="M32 14 L34 29 L48 32 L34 35 L32 50 L30 35 L16 32 L30 29 Z" fill="#FFF7DF" />
        <path d="M18 18 L29 29 M46 18 L35 29 M18 46 L29 35 M46 46 L35 35" stroke="#F2CA74" stroke-width="1.6" stroke-linecap="round" opacity="0.85" />
      </svg>`;
    case 'angel':
      return `<svg class="xmas-section-emblem" viewBox="0 0 64 64" width="40" height="40" aria-hidden="true">
        <ellipse cx="32" cy="12" rx="9" ry="2.6" fill="none" stroke="#F7D788" stroke-width="2" />
        <circle cx="32" cy="20" r="5.5" fill="#F2CA74" />
        <path d="M26 27 C17 20, 8 23, 10 35 C12 42, 20 41, 26 36 Z" fill="#E8BC5F" opacity="0.92" />
        <path d="M38 27 C47 20, 56 23, 54 35 C52 42, 44 41, 38 36 Z" fill="#E8BC5F" opacity="0.92" />
        <path d="M26 27 L38 27 L44 54 C36 57, 28 57, 20 54 Z" fill="#F6D484" />
        <path d="M32 28 L32 55" stroke="#FFF7DF" stroke-width="1.2" opacity="0.45" />
      </svg>`;
    case 'manger':
      return `<svg class="xmas-section-emblem" viewBox="0 0 64 64" width="40" height="40" aria-hidden="true">
        <path d="M16 30 Q32 20 48 30" fill="#F7D788" opacity="0.55" />
        <circle cx="32" cy="24" r="5" fill="#FFF2C6" />
        <path d="M23 30 Q32 34 41 30" stroke="#FFF7DF" stroke-width="2.4" fill="none" stroke-linecap="round" />
        <path d="M14 29 L50 29 L44 41 L20 41 Z" fill="#D9A84E" stroke="#F6D484" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M20 41 L14 54 M44 41 L50 54 M22 41 L42 54 M42 41 L22 54" stroke="#E8BC5F" stroke-width="3" stroke-linecap="round" />
      </svg>`;
    case 'donkey':
    default:
      return `<svg class="xmas-section-emblem" viewBox="0 0 64 64" width="40" height="40" aria-hidden="true">
        <path d="M16 34 C16 28, 22 25, 32 25 L41 25 L46 18 L45 11 L48 16 L51 11 L50 19 L55 23 L52 27 L46 27 L44 35 L46 52 L42 52 L40 39 L24 39 L22 52 L18 52 L20 38 L14 44 L12 42 Z" fill="#E8BC5F" />
        <circle cx="48.5" cy="21" r="1.2" fill="#0E1B30" />
      </svg>`;
  }
}

function getBethlehemHeroSceneSvg() {
  return `<svg class="xmas-hero-sky-svg" viewBox="0 0 680 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient id="bethStarBeam" cx="76%" cy="28%" r="55%">
        <stop offset="0%" stop-color="#FFF7D6" stop-opacity="0.9" />
        <stop offset="22%" stop-color="#F2C86B" stop-opacity="0.45" />
        <stop offset="60%" stop-color="#E6B95E" stop-opacity="0.08" />
        <stop offset="100%" stop-color="#0B1628" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="bethPathGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#F6D484" stop-opacity="0.65" />
        <stop offset="100%" stop-color="#E8BC5F" stop-opacity="0.12" />
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="680" height="220" fill="url(#bethStarBeam)" />
    <g fill="#F8E7B9" opacity="0.72">
      <circle cx="48" cy="36" r="1.5" /><circle cx="112" cy="64" r="1.1" /><circle cx="164" cy="28" r="1.8" />
      <circle cx="235" cy="52" r="1.2" /><circle cx="305" cy="24" r="1.5" /><circle cx="372" cy="48" r="1.1" />
      <circle cx="430" cy="30" r="1.6" /><circle cx="602" cy="40" r="1.4" /><circle cx="642" cy="72" r="1.2" />
      <circle cx="84" cy="102" r="1.1" /><circle cx="272" cy="90" r="1.2" /><circle cx="578" cy="88" r="1.3" />
    </g>
    <polygon points="516,60 462,158 570,158" fill="#F6D484" opacity="0.11" />
    <g transform="translate(516, 60)">
      <path d="M0 -44 L4 -5 L42 0 L4 5 L0 48 L-4 5 L-42 0 L-4 -5 Z" fill="#F6D484" opacity="0.95" />
      <path d="M0 -24 L3 -3 L22 0 L3 3 L0 26 L-3 3 L-22 0 L-3 -3 Z" fill="#FFFDF2" />
      <path d="M-16 -16 L16 16 M16 -16 L-16 16" stroke="#F6D484" stroke-width="1.3" opacity="0.65" />
    </g>
    <path d="M0 175 Q140 132 300 156 T680 144 L680 220 L0 220 Z" fill="#10213A" opacity="0.88" />
    <g fill="#0A1424" opacity="0.95" transform="translate(432, 118)">
      <rect x="6" y="18" width="16" height="16" />
      <path d="M26 14 Q36 4 46 14 L46 34 L26 34 Z" />
      <rect x="49" y="10" width="14" height="24" />
      <path d="M66 16 Q76 7 86 16 L86 34 L66 34 Z" />
      <rect x="90" y="15" width="18" height="19" />
      <rect x="111" y="20" width="15" height="14" />
      <rect x="129" y="14" width="12" height="20" />
      <g fill="#F5C96A" opacity="0.85">
        <rect x="12" y="23" width="3" height="4" />
        <rect x="34" y="20" width="3" height="5" />
        <rect x="54" y="17" width="3" height="4" />
        <rect x="74" y="22" width="3" height="4" />
        <rect x="97" y="22" width="3" height="4" />
        <rect x="116" y="25" width="3" height="3" />
      </g>
    </g>
    <path d="M0 192 Q210 158 430 182 T680 172 L680 220 L0 220 Z" fill="#0B1628" />
    <path d="M510 154 C480 168, 520 184, 468 202 C442 211, 412 216, 390 220 L432 220 C456 214, 488 206, 504 192 C526 174, 504 164, 520 154 Z" fill="url(#bethPathGrad)" />
  </svg>`;
}

function ensureChristmasToastElement() {
  let toast = document.getElementById('xmas-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'xmas-toast';
    toast.className = 'xmas-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }
  return toast;
}

function showChristmasToast(msg) {
  const toast = ensureChristmasToastElement();
  toast.textContent = msg;
  toast.classList.add('is-visible');
  if (christmasState.toastTimer) {
    clearTimeout(christmasState.toastTimer);
  }
  christmasState.toastTimer = setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 3200);
}

function syncSpeechHighlightUi({ isPlaying, currentIndex, lang }) {
  document.querySelectorAll('.xmas-verse-item.is-reading-aloud').forEach(el => {
    el.classList.remove('is-reading-aloud');
  });
  document.querySelectorAll('.xmas-speak-btn.speaking').forEach(btn => {
    btn.classList.remove('speaking');
    btn.setAttribute('aria-pressed', 'false');
    const origLabel = btn.getAttribute('data-orig-label');
    if (origLabel) btn.setAttribute('aria-label', origLabel);
    btn.textContent = '🔊';
  });

  const listenEnBtn = document.getElementById('btn-xmas-listen-en');
  const listenMlBtn = document.getElementById('btn-xmas-listen-ml');
  if (listenEnBtn) {
    const activeEn = isPlaying && lang === 'en';
    listenEnBtn.classList.toggle('is-playing', activeEn);
    listenEnBtn.setAttribute('aria-pressed', activeEn ? 'true' : 'false');
    listenEnBtn.textContent = activeEn ? '⏹ Stop EN' : '▶ Listen EN';
  }
  if (listenMlBtn) {
    const activeMl = isPlaying && lang === 'ml';
    listenMlBtn.classList.toggle('is-playing', activeMl);
    listenMlBtn.setAttribute('aria-pressed', activeMl ? 'true' : 'false');
    listenMlBtn.textContent = activeMl ? '⏹ നിർത്തുക' : '▶ കേൾക്കാം (മല)';
  }

  if (isPlaying && currentIndex >= 0) {
    const activeCard = document.querySelector(`.xmas-verse-item[data-xmas-verse-idx="${currentIndex}"]`);
    if (activeCard) {
      activeCard.classList.add('is-reading-aloud');
      const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      activeCard.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'nearest' });
    }
    const activeBtn = document.querySelector(`.xmas-speak-btn[data-xmas-speak-idx="${currentIndex}"]`);
    if (activeBtn) {
      activeBtn.classList.add('speaking');
      activeBtn.setAttribute('aria-pressed', 'true');
      activeBtn.setAttribute('aria-label', 'Stop continuous verse reading');
      activeBtn.textContent = '⏹';
    }
  }
}

function stopSpeech() {
  christmasSpeechEngine.stop();
  syncSpeechHighlightUi({ isPlaying: false, currentIndex: -1, lang: christmasSpeechEngine.currentLang });
}

function updateTopBarProgressPill() {
  const stats = getChristmasStats(christmasState.progressMap);
  const pill = document.getElementById('header-streak-count');
  if (pill) {
    pill.textContent = `⭐ ${stats.completedCount}/25`;
    pill.title = `Journey to Bethlehem: ${stats.completedCount} of 25 readings completed locally`;
    pill.classList.toggle('xmas-pill-complete', stats.allComplete);
  }
}

function getMilestoneMessage(completedCount) {
  if (completedCount === 25) {
    return {
      badge: '🌟 JOURNEY COMPLETE',
      title: 'You Have Arrived in Bethlehem!',
      body: 'All 25 readings are complete. May the Word made flesh fill your heart and home with lasting Christmas peace and joy.'
    };
  }
  if (completedCount >= 18) {
    return {
      badge: '🌟 FINAL STRETCH',
      title: 'Walking the Road to Bethlehem',
      body: `${25 - completedCount} reading${25 - completedCount === 1 ? '' : 's'} left until Christmas Day. The Star is shining bright overhead!`
    };
  }
  if (completedCount >= 12) {
    return {
      badge: '🕯️ HALFWAY THERE',
      title: 'Growing Deeply in the Christmas Spirit',
      body: `${completedCount} of 25 readings completed locally. Keep walking steadily toward the manger.`
    };
  }
  if (completedCount >= 5) {
    return {
      badge: '⭐ PROMISE COMPLETE',
      title: 'Section 1 Complete — Preparing the Way',
      body: `${completedCount} of 25 readings completed locally. Every day draws you closer to Bethlehem.`
    };
  }
  return null;
}

let glimpseShowTimer = null;
let glimpseHideTimer = null;
let glimpseCleanupTimer = null;
let glimpseRafId1 = null;
let glimpseRafId2 = null;
let glimpseScheduleSeq = 0;
let glimpseRemainingMs = 0;
let glimpseTimerStartedAt = 0;
let lastGlimpseShownAt = 0;
const GLIMPSE_SHOW_DELAY_MS = 1200;
const GLIMPSE_VISIBLE_DURATION_MS = 8200;
const GLIMPSE_REAPPEAR_COOLDOWN_MS = 90 * 1000;

const NATIVITY_STAR_MANGER_SVG = `<svg class="xmas-glimpse-nativity-svg" viewBox="0 0 36 36" width="24" height="24" fill="none" aria-hidden="true">
  <circle class="nativity-halo" cx="18" cy="9" r="6" fill="rgba(246, 212, 132, 0.16)"/>
  <path class="nativity-star" d="M18 2.5L19.1 7.4L23.5 9L19.1 10.6L18 16L16.9 10.6L12.5 9L16.9 7.4L18 2.5Z" fill="#F6D484"/>
  <path class="nativity-beam" d="M18 15.5V22.5" stroke="rgba(246, 212, 132, 0.45)" stroke-width="1" stroke-linecap="round" stroke-dasharray="1.5 2"/>
  <path class="nativity-manger" d="M6.5 28.5L18 19.5L29.5 28.5" stroke="#F6D484" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" opacity="0.88"/>
  <path class="nativity-manger" d="M13.5 29.5L15.6 25.2H20.4L22.5 29.5" stroke="#F6D484" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>
  <path class="nativity-base" d="M12.8 29.5H23.2" stroke="rgba(246, 212, 132, 0.65)" stroke-width="1.2" stroke-linecap="round"/>
  <circle class="nativity-child" cx="18" cy="24.2" r="1.5" fill="#FFF3D1"/>
</svg>`;

function clearFellowshipGlimpseTimers() {
  if (glimpseShowTimer) { clearTimeout(glimpseShowTimer); glimpseShowTimer = null; }
  if (glimpseHideTimer) { clearTimeout(glimpseHideTimer); glimpseHideTimer = null; }
  if (glimpseCleanupTimer) { clearTimeout(glimpseCleanupTimer); glimpseCleanupTimer = null; }
  if (glimpseRafId1) { cancelAnimationFrame(glimpseRafId1); glimpseRafId1 = null; }
  if (glimpseRafId2) { cancelAnimationFrame(glimpseRafId2); glimpseRafId2 = null; }
}

function dismissFellowshipGlimpse(immediate = false) {
  glimpseScheduleSeq++;
  clearFellowshipGlimpseTimers();
  glimpseRemainingMs = 0;
  glimpseTimerStartedAt = 0;
  const el = document.getElementById('xmas-fellowship-glimpse');
  if (!el) return;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.classList.remove('is-visible');
  el.inert = true;
  if (immediate || reducedMotion) {
    el.classList.add('hidden');
  } else {
    glimpseCleanupTimer = setTimeout(() => {
      glimpseCleanupTimer = null;
      el.classList.add('hidden');
    }, 1750);
  }
}

function renderFellowshipGlimpseInnerHtml(glimpse) {
  const toSafeCount = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  };
  if (!glimpse) return '';
  const readers = toSafeCount(glimpse.totalReaders);
  if (readers < 1) return '';
  const readings = toSafeCount(glimpse.totalReadingsCompleted);
  const communities = toSafeCount(glimpse.communitiesCount);
  const finished = toSafeCount(glimpse.finishedAll25Count);

  const statItems = [
    { value: readers.toLocaleString(), label: readers === 1 ? 'pilgrim' : 'with you' }
  ];
  if (readings > 0) {
    statItems.push({ value: readings.toLocaleString(), label: readings === 1 ? 'reading' : 'readings' });
  }
  if (communities > 1) {
    statItems.push({ value: communities.toLocaleString(), label: 'communities' });
  }
  if (finished > 0) {
    statItems.push({ value: finished.toLocaleString(), label: 'reached Bethlehem' });
  }

  const statsHtml = statItems.map((s) => `
    <div class="xmas-glimpse-stat">
      <strong class="xmas-glimpse-stat-num">${s.value}</strong>
      <span class="xmas-glimpse-stat-lbl">${s.label}</span>
    </div>
  `).join('');

  const mlLine = readers === 1
    ? 'ബെത്‌ലഹേമിലേക്കുള്ള ഈ പ്രാർത്ഥനായാത്രയിൽ നിങ്ങൾ തനിച്ചല്ല — സഭ മുഴുവൻ നിങ്ങളോടൊപ്പമുണ്ട്.'
    : `${readers.toLocaleString()} പേർ നിങ്ങളോടൊപ്പം ബെത്‌ലഹേമിലേക്കുള്ള ഈ പ്രാർത്ഥനായാത്രയിലുണ്ട്.`;

  const readerName = getChristmasReaderName();
  const greetingHtml = readerName
    ? `<div class="xmas-glimpse-greeting">Peace be with you, <strong>${escapeHtml(readerName)}</strong> — you are not walking alone.</div>`
    : `<div class="xmas-glimpse-greeting">Peace be with you — <strong>you are not walking alone.</strong></div>`;

  return `
    <div class="xmas-glimpse-emblem" aria-hidden="true">${NATIVITY_STAR_MANGER_SVG}</div>
    <div class="xmas-glimpse-text">
      ${greetingHtml}
      <div class="xmas-glimpse-stats-row">${statsHtml}</div>
      <div class="xmas-glimpse-ml lang-ml" lang="ml">${mlLine}</div>
    </div>
    <button type="button" class="xmas-glimpse-close" aria-label="Dismiss fellowship glimpse" title="Dismiss"><span aria-hidden="true">✕</span></button>
  `;
}

function ensureFloatingFellowshipGlimpseEl() {
  let el = document.getElementById('xmas-fellowship-glimpse');
  if (!el) {
    el = document.createElement('div');
    el.id = 'xmas-fellowship-glimpse';
    el.className = 'xmas-fellowship-glimpse hidden';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('aria-atomic', 'true');
    el.addEventListener('click', (e) => {
      if (e.target.closest('.xmas-glimpse-close') || e.target.closest('#xmas-fellowship-glimpse')) {
        dismissFellowshipGlimpse(false);
      }
    });
    const pauseDismiss = () => {
      if (glimpseHideTimer) {
        clearTimeout(glimpseHideTimer);
        glimpseHideTimer = null;
        if (glimpseTimerStartedAt > 0) {
          glimpseRemainingMs = Math.max(0, glimpseRemainingMs - (Date.now() - glimpseTimerStartedAt));
          glimpseTimerStartedAt = 0;
        }
      }
    };
    const resumeDismiss = () => {
      if (el.classList.contains('is-visible') && !el.matches(':hover') && !el.contains(document.activeElement)) {
        if (glimpseHideTimer) clearTimeout(glimpseHideTimer);
        const delay = Math.max(400, glimpseRemainingMs || 0);
        glimpseTimerStartedAt = Date.now();
        glimpseHideTimer = setTimeout(() => {
          glimpseHideTimer = null;
          dismissFellowshipGlimpse(false);
        }, delay);
      }
    };
    el.addEventListener('mouseenter', pauseDismiss);
    el.addEventListener('mouseleave', resumeDismiss);
    el.addEventListener('focusin', pauseDismiss);
    el.addEventListener('focusout', resumeDismiss);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') dismissFellowshipGlimpse(false);
    });
    document.body.appendChild(el);
  }
  return el;
}

function showFloatingFellowshipGlimpse(glimpse) {
  if (!glimpse || glimpse.totalReaders < 1) return;
  if (christmasState.screen !== 'overview') return;
  const html = renderFellowshipGlimpseInnerHtml(glimpse);
  if (!html) return;

  const el = ensureFloatingFellowshipGlimpseEl();
  clearFellowshipGlimpseTimers();
  el.innerHTML = '';
  el.inert = false;
  el.classList.remove('hidden');
  lastGlimpseShownAt = Date.now();
  glimpseRemainingMs = GLIMPSE_VISIBLE_DURATION_MS;
  glimpseTimerStartedAt = 0;

  glimpseRafId1 = requestAnimationFrame(() => {
    glimpseRafId1 = null;
    if (christmasState.screen !== 'overview') {
      dismissFellowshipGlimpse(true);
      return;
    }
    el.innerHTML = html;
    glimpseRafId2 = requestAnimationFrame(() => {
      glimpseRafId2 = null;
      if (christmasState.screen !== 'overview') {
        dismissFellowshipGlimpse(true);
        return;
      }
      el.classList.add('is-visible');
      glimpseTimerStartedAt = Date.now();
      glimpseHideTimer = setTimeout(() => {
        glimpseHideTimer = null;
        dismissFellowshipGlimpse(false);
      }, glimpseRemainingMs);
    });
  });
}

function scheduleChristmasFellowshipGlimpse() {
  if (christmasState.screen !== 'overview') {
    dismissFellowshipGlimpse(true);
    return;
  }

  // Respect calm cooldown without cancelling an active visible/fading glimpse's timers
  const recentlyShown = lastGlimpseShownAt > 0 && (Date.now() - lastGlimpseShownAt) < GLIMPSE_REAPPEAR_COOLDOWN_MS;
  const cached = getCachedChristmasFellowshipGlimpse();

  // Always refresh silently in background if TTL expired, without forcing a popup during cooldown
  const livePromise = fetchChristmasFellowshipGlimpse().catch(() => cached);
  if (recentlyShown) return;

  const seq = ++glimpseScheduleSeq;
  if (glimpseShowTimer) { clearTimeout(glimpseShowTimer); glimpseShowTimer = null; }

  if (cached && cached.totalReaders >= 1) {
    glimpseShowTimer = setTimeout(() => {
      glimpseShowTimer = null;
      if (seq !== glimpseScheduleSeq) return;
      showFloatingFellowshipGlimpse(cached);
    }, GLIMPSE_SHOW_DELAY_MS);
    return;
  }

  livePromise.then((fresh) => {
    if (seq !== glimpseScheduleSeq) return;
    if (!fresh || fresh.totalReaders < 1) return;
    if (christmasState.screen !== 'overview') return;
    if (lastGlimpseShownAt > 0 && (Date.now() - lastGlimpseShownAt) < GLIMPSE_REAPPEAR_COOLDOWN_MS) return;
    if (glimpseShowTimer) { clearTimeout(glimpseShowTimer); glimpseShowTimer = null; }
    glimpseShowTimer = setTimeout(() => {
      glimpseShowTimer = null;
      if (seq !== glimpseScheduleSeq) return;
      showFloatingFellowshipGlimpse(fresh);
    }, 400);
  });
}

function renderOverviewScreen({ focusSelector = null } = {}) {
  const container = document.getElementById('view-christmas');
  if (!container) return;

  stopSpeech();
  christmasState.screen = 'overview';
  christmasState.progressMap = loadChristmasProgress();

  const stats = getChristmasStats(christmasState.progressMap);
  const todayInfo = getChristmasTodayInfo(christmasState.progressMap);
  const featuredDay = getChristmasDayByNumber(todayInfo.featuredDay);
  const featuredVisual = getChristmasDayCardVisual(featuredDay.day);
  const featuredDone = isChristmasDayComplete(featuredDay.day, christmasState.progressMap);
  const milestone = getMilestoneMessage(stats.completedCount);
  const readerName = getChristmasReaderName();
  let namePromptDismissed = false;
  try {
    namePromptDismissed = sessionStorage.getItem('ephphatha_xmas_name_prompt_dismissed') === '1';
  } catch (_) { /* ignore */ }

  updateTopBarProgressPill();

  const sectionsHtml = CHRISTMAS_SECTIONS.map(section => {
    const sectionDays = section.days.map(d => getChristmasDayByNumber(d));
    const doneInSection = sectionDays.filter(d => isChristmasDayComplete(d.day, christmasState.progressMap)).length;
    const isSectionComplete = doneInSection === sectionDays.length;

    const rowsHtml = sectionDays.map(item => {
      const done = isChristmasDayComplete(item.day, christmasState.progressMap);
      const isToday = todayInfo.calendarDay === item.day;
      const isFeatured = todayInfo.featuredDay === item.day;

      return `
        <div class="xmas-day-row ${done ? 'is-completed' : ''} ${isToday ? 'is-today' : ''}" role="listitem" data-xmas-day-row="${item.day}">
          <button
            type="button"
            class="xmas-check-btn ${done ? 'checked' : ''}"
            data-xmas-toggle="${item.day}"
            aria-pressed="${done ? 'true' : 'false'}"
            aria-label="Mark ${escapeHtml(item.dateLabel)} (${escapeHtml(item.ref)}) as ${done ? 'incomplete' : 'complete'}"
            title="${done ? 'Completed locally — tap to unmark' : 'Tap to mark reading complete locally'}"
          >
            <span class="xmas-check-box" aria-hidden="true">${done ? '✓' : ''}</span>
          </button>

          <button
            type="button"
            class="xmas-day-open-btn"
            data-xmas-open="${item.day}"
          >
            <span class="xmas-day-text-col">
              <span class="xmas-day-top-line">
                <span class="xmas-date-pill ${isToday ? 'today-pill' : ''}">${escapeHtml(item.dateLabel)}</span>
                <strong class="xmas-day-ref">${escapeHtml(item.ref)}</strong>
                ${isToday ? '<span class="xmas-today-badge">TODAY</span>' : (!todayInfo.isDecemberWindow && isFeatured && !done ? '<span class="xmas-today-badge">NEXT</span>' : '')}
                <span class="xmas-day-sep" aria-hidden="true">·</span>
                <em class="xmas-day-subtitle xmas-day-subtitle-inline">${escapeHtml(item.title)}</em>
              </span>
              <em class="xmas-day-subtitle xmas-day-subtitle-mobile">${escapeHtml(item.title)}</em>
              <span class="xmas-day-ml-line lang-ml" lang="ml">${escapeHtml(item.refMl)} • ${escapeHtml(item.titleMl)}</span>
            </span>
            <span class="xmas-day-chevron" aria-hidden="true">›</span>
          </button>
        </div>
      `;
    }).join('');

    return `
      <section class="xmas-section-card ${isSectionComplete ? 'section-complete' : ''}" aria-labelledby="xmas-sec-${section.id}">
        <div class="xmas-section-banner">
          <h3 class="xmas-section-ribbon" id="xmas-sec-${section.id}">
            <span>${escapeHtml(section.title)}</span>
          </h3>
          <span class="xmas-section-count ${isSectionComplete ? 'complete' : ''}">
            ${isSectionComplete ? '✓ ' : ''}${doneInSection}/${sectionDays.length}
          </span>
        </div>

        <div class="xmas-section-meta-row">
          <div>
            <p class="xmas-section-ml lang-ml" lang="ml">${escapeHtml(section.titleMl)}</p>
            <p class="xmas-section-sub">${escapeHtml(section.subtitle)}</p>
          </div>
          <div class="xmas-section-emblem-wrap">
            ${getSectionEmblemSvg(section.icon)}
          </div>
        </div>

        <div class="xmas-days-list" role="list">
          ${rowsHtml}
        </div>
      </section>
    `;
  }).join('');

  container.innerHTML = `
    <div class="xmas-sanctuary-wrap">
      ${renderChristmasInstallBannerHtml()}

      <!-- BETHLEHEM NIGHT HERO CARD -->
      <header class="xmas-hero-card">
        <div class="xmas-hero-art-bg">
          ${getBethlehemHeroSceneSvg()}
        </div>
        <div class="xmas-hero-content">
          <div class="xmas-hero-kicker-row">
            <span class="xmas-special-badge">✦ CHRISTMAS SPECIAL • DECEMBER 1 – 25</span>
            <div class="xmas-hero-kicker-pills">
              <button type="button" class="xmas-reminder-pill-btn" id="btn-xmas-return-main-app" title="Return to the 365-Day Bible in a Year Sanctuary">
                ← 365-Day Bible
              </button>
              <button type="button" class="xmas-reminder-pill-btn" id="btn-xmas-open-5am-reminder" title="Daily 5:00 AM Christmas reading reminder & phone alarm">
                🔔 5:00 AM Reminder
              </button>
              ${readerName ? `
                <button type="button" class="xmas-local-pill xmas-name-edit-pill" id="btn-xmas-edit-name" title="Tap to update your greeting name">
                  👤 ${escapeHtml(readerName)}
                </button>
              ` : `
                <span class="xmas-local-pill" title="Your reading checkmarks stay privately on this device">📱 Local Progress</span>
              `}
            </div>
          </div>

          ${((!readerName && !namePromptDismissed) || christmasState.editingReaderName) ? `
            <form class="xmas-name-greeting-bar" id="form-xmas-reader-name" autocomplete="off">
              <label for="input-xmas-reader-name" class="xmas-name-label">
                ${christmasState.editingReaderName ? 'Update your greeting name' : 'Personalize your greeting <span>(optional)</span>'}:
              </label>
              <div class="xmas-name-input-row">
                <input
                  type="text"
                  id="input-xmas-reader-name"
                  class="xmas-name-input"
                  maxlength="40"
                  value="${escapeHtml(readerName)}"
                  placeholder="Your Name or Family Name"
                />
                <button type="submit" class="xmas-name-save-btn">Save</button>
                <button type="button" class="xmas-name-skip-btn" id="btn-xmas-skip-name" aria-label="Close name prompt" title="Close">✕</button>
              </div>
            </form>
          ` : ''}

          <h2 class="xmas-hero-title">${escapeHtml(CHRISTMAS_SPECIAL_CONFIG.title)}</h2>
          <p class="xmas-hero-subtitle-ml lang-ml" lang="ml">${escapeHtml(CHRISTMAS_SPECIAL_CONFIG.titleMl)} — 25 ദിവസത്തെ ക്രിസ്മസ് ബൈബിൾ വായന</p>

          <blockquote class="xmas-hero-quote">
            <p>${escapeHtml(CHRISTMAS_SPECIAL_CONFIG.heroVerse)}</p>
            <cite>— ${escapeHtml(CHRISTMAS_SPECIAL_CONFIG.heroVerseRef)}</cite>
            <p class="xmas-hero-quote-ml lang-ml" lang="ml">${escapeHtml(CHRISTMAS_SPECIAL_CONFIG.heroVerseMl)}</p>
          </blockquote>

          <!-- Starlight Progress Bar -->
          <div class="xmas-progress-panel" aria-label="25-Day Reading Progress">
            <div class="xmas-progress-header">
              <span class="xmas-progress-label">Starlight Journey Progress</span>
              <strong class="xmas-progress-fraction">${stats.completedCount} / 25 Days (${stats.percent}%)</strong>
            </div>
            <div class="xmas-progress-track" role="progressbar" aria-valuenow="${stats.completedCount}" aria-valuemin="0" aria-valuemax="25">
              <div class="xmas-progress-fill" style="width: ${Math.max(stats.percent, stats.completedCount > 0 ? 4 : 0)}%;"></div>
            </div>
            <div class="xmas-advent-candles" aria-hidden="true">
              <span class="xmas-candle-dot ${stats.completedCount >= 5 ? 'lit' : ''}">✦ Promise (5)</span>
              <span class="xmas-candle-dot ${stats.completedCount >= 12 ? 'lit' : ''}">✦ Preparing (12)</span>
              <span class="xmas-candle-dot ${stats.completedCount >= 17 ? 'lit' : ''}">✦ Waiting (17)</span>
              <span class="xmas-candle-dot ${stats.completedCount >= 25 ? 'lit' : ''}">✦ Bethlehem (25)</span>
            </div>
          </div>

          <!-- Featured Today's Reading CTA Card (Visually Distinct Per Day) -->
          <div
            class="xmas-today-spotlight"
            data-day-palette="${featuredVisual.palette}"
            data-day-pattern="${featuredVisual.pattern}"
          >
            <span class="xmas-day-watermark" aria-hidden="true">${featuredVisual.dayNumPadded}</span>
            <div class="xmas-today-spotlight-info">
              <div class="xmas-today-spotlight-top-row">
                <span class="xmas-day-medallion" aria-hidden="true">${featuredVisual.icon}</span>
                <div class="xmas-today-spotlight-kicker">
                  ${todayInfo.isDecemberWindow ? `TODAY’S READING • ${escapeHtml(featuredDay.dateLabel.toUpperCase())}` : `CONTINUE YOUR JOURNEY • ${escapeHtml(featuredDay.dateLabel.toUpperCase())}`}
                  ${featuredDone ? ' • ✓ COMPLETED' : ''}
                </div>
                <span class="xmas-today-theme-pill">✦ ${escapeHtml(featuredDay.themeWord)}</span>
              </div>
              <div class="xmas-today-spotlight-title">
                ${escapeHtml(featuredDay.ref)} — <em>${escapeHtml(featuredDay.title)}</em>
              </div>
              <div class="xmas-today-spotlight-ml lang-ml" lang="ml">
                ${escapeHtml(featuredDay.refMl)} • ${escapeHtml(featuredDay.titleMl)}
              </div>
            </div>
            <div class="xmas-today-spotlight-actions">
              <button type="button" class="xmas-primary-btn" data-xmas-open="${featuredDay.day}">
                <span>📖 Read ${escapeHtml(featuredDay.dateLabel)}</span>
              </button>
              <button
                type="button"
                class="xmas-secondary-btn ${featuredDone ? 'is-done' : ''}"
                id="btn-xmas-spotlight-toggle"
                data-xmas-toggle="${featuredDay.day}"
                aria-pressed="${featuredDone ? 'true' : 'false'}"
              >
                <span>${featuredDone ? '✓ Completed' : '☐ Mark Done'}</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      ${milestone ? `
        <aside class="xmas-milestone-banner ${stats.allComplete ? 'is-grand-finale' : ''}">
          <div class="xmas-milestone-badge">${escapeHtml(milestone.badge)}</div>
          <h3 class="xmas-milestone-title">${escapeHtml(milestone.title)}</h3>
          <p class="xmas-milestone-body">${escapeHtml(milestone.body)}</p>
        </aside>
      ` : ''}

      <!-- 4 POSTER SECTIONS (25 DAYS TOTAL) -->
      <div class="xmas-sections-stack">
        ${sectionsHtml}
      </div>

      <!-- CHRISTMAS DAY FINALE: JOURNEY TO BETHLEHEM QUIZ & FOCUS SUMMARY -->
      ${renderOverviewYaldaCardHtml(stats, christmasState.langMode)}

      <!-- GRACEFUL DECEMBER-MODE LOCK NOTICE -->
      <footer class="xmas-footer-lock-card">
        <div class="xmas-footer-holly" aria-hidden="true">✦ ❄ ✦</div>
        <p class="xmas-footer-title">Ephphatha Christmas Special Edition (December 1 – 25)</p>
        <p class="xmas-footer-desc">
          Your 25-day reading checkmarks are saved privately and locally on this device — no sign-in required.
          The 365-Day Bible in a Year plan and community features will be available soon after this special Christmas journey.
        </p>
        <div class="xmas-footer-actions">
          ${isStandalonePwa() ? `
            <a
              href="${buildBethlehemWhatsAppShareUrl(stats.completedCount)}"
              target="_blank"
              rel="noopener noreferrer"
              class="xmas-wa-share-btn"
              id="btn-xmas-footer-whatsapp"
            >
              ${WHATSAPP_LOGO_SVG}
              <span>Share the Joy of Bethlehem on WhatsApp</span>
            </a>
          ` : `
            <button type="button" class="xmas-footer-install-btn" id="btn-xmas-footer-install">
              <span>📲 Install Sanctuary App •</span>
              ${APPLE_LOGO_SVG}
              <span>iPhone / iPad Guide</span>
            </button>
          `}
        </div>
      </footer>
    </div>
  `;

  bindOverviewEvents(container);
  bindChristmasInstallBannerEvents(container, { showToast: showChristmasToast });
  scheduleChristmasFellowshipGlimpse();

  if (focusSelector) {
    const focusEl = container.querySelector(focusSelector);
    if (focusEl && typeof focusEl.focus === 'function') {
      focusEl.focus({ preventScroll: true });
    }
  }
}

function bindOverviewEvents(container) {
  container.querySelectorAll('[data-xmas-toggle]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const dayNum = Number(btn.getAttribute('data-xmas-toggle'));
      const isSpotlight = btn.id === 'btn-xmas-spotlight-toggle';
      const result = toggleChristmasDayComplete(dayNum);
      christmasState.progressMap = result.progressMap;
      if (result.saved) {
        bumpCachedChristmasGlimpseReadingDelta(result.completed ? 1 : -1);
      }
      const dayObj = getChristmasDayByNumber(dayNum);
      const stats = getChristmasStats(result.progressMap);
      if (!result.saved) {
        showChristmasToast('⚠️ Could not save locally — browser storage may be restricted.');
      } else if (result.completed) {
        showChristmasToast(
          stats.allComplete
            ? '🌟 Merry Christmas! All 25 Readings Completed!'
            : `⭐ ${dayObj.dateLabel} marked complete locally (${stats.completedCount}/25)`
        );
      } else {
        showChristmasToast(`${dayObj.dateLabel} unmarked (${stats.completedCount}/25)`);
      }
      sendChristmasBeacon({
        eventType: 'toggle_day',
        lastOpenedDay: dayNum,
        langMode: christmasState.langMode,
        progressMap: result.progressMap
      });
      renderOverviewScreen({
        focusSelector: isSpotlight
          ? '#btn-xmas-spotlight-toggle'
          : `.xmas-day-row[data-xmas-day-row="${dayNum}"] [data-xmas-toggle="${dayNum}"]`
      });
    });
  });

  container.querySelectorAll('[data-xmas-open]').forEach(btn => {
    btn.addEventListener('click', () => {
      const dayNum = Number(btn.getAttribute('data-xmas-open'));
      openChristmasDayReader(dayNum);
    });
  });

  container.querySelector('#btn-xmas-return-main-app')?.addEventListener('click', () => {
    exitChristmasSpecialSession();
    clearHashCleanly();
    showChristmasToast('📖 Returning to 365-Day Bible Sanctuary…');
    setTimeout(() => window.location.reload(), 280);
  });

  container.querySelector('#btn-xmas-open-5am-reminder')?.addEventListener('click', () => {
    openMorningReminderModal({
      onOpenDay: (d) => openChristmasDayReader(d),
      showToast: showChristmasToast,
      manualTrigger: true
    });
  });

  container.querySelector('#form-xmas-reader-name')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = container.querySelector('#input-xmas-reader-name');
    const saved = setChristmasReaderName(input?.value || '');
    christmasState.editingReaderName = false;
    if (!saved) {
      try { sessionStorage.setItem('ephphatha_xmas_name_prompt_dismissed', '1'); } catch (_) { /* ignore */ }
    }
    sendChristmasBeacon({
      eventType: 'set_name',
      langMode: christmasState.langMode,
      progressMap: christmasState.progressMap
    });
    showChristmasToast(saved ? `🌟 Praise be to Jesus Christ, ${saved}!` : '👤 Switched to Anonymous');
    renderOverviewScreen();
  });

  container.querySelector('#btn-xmas-skip-name')?.addEventListener('click', () => {
    christmasState.editingReaderName = false;
    try {
      sessionStorage.setItem('ephphatha_xmas_name_prompt_dismissed', '1');
    } catch (_) { /* ignore */ }
    document.getElementById('form-xmas-reader-name')?.remove();
    document.getElementById('btn-xmas-edit-name')?.focus({ preventScroll: true });
  });

  container.querySelector('#btn-xmas-edit-name')?.addEventListener('click', () => {
    try {
      sessionStorage.removeItem('ephphatha_xmas_name_prompt_dismissed');
    } catch (_) { /* ignore */ }
    christmasState.editingReaderName = true;
    renderOverviewScreen({ focusSelector: '#input-xmas-reader-name' });
  });

  container.querySelector('#btn-start-christmas-quiz')?.addEventListener('click', () => {
    launchYaldaQuiz();
  });
}

function launchYaldaQuiz() {
  const gate = isChristmasQuizUnlocked();
  if (!gate.unlocked) {
    showChristmasToast(getChristmasQuizLockedMessage(gate, christmasState.langMode));
    return;
  }

  stopSpeech();
  dismissFellowshipGlimpse(true);
  sendChristmasBeacon({
    eventType: 'yalda_quiz',
    lastOpenedDay: christmasState.selectedDay || 25,
    langMode: christmasState.langMode,
    progressMap: christmasState.progressMap
  });
  openYaldaQuizModal({
    langMode: christmasState.langMode,
    readerName: getChristmasReaderName(),
    showToast: showChristmasToast,
    onQuizFinished: () => {
      sendChristmasBeacon({
        eventType: 'yalda_quiz',
        lastOpenedDay: 25,
        langMode: christmasState.langMode,
        progressMap: christmasState.progressMap
      });
    },
    onComplete: () => {
      if (christmasState.screen === 'overview') {
        renderOverviewScreen();
      }
    }
  });
}

async function openChristmasDayReader(dayNum, { pushHash = true, preserveScroll = false, focusSelector = null } = {}) {
  const container = document.getElementById('view-christmas');
  if (!container) return;

  stopSpeech();
  const day = getChristmasDayByNumber(dayNum);
  const section = getChristmasSectionById(day.sectionId);
  christmasState.screen = 'reader';
  dismissFellowshipGlimpse(true);
  christmasState.selectedDay = day.day;
  christmasState.progressMap = loadChristmasProgress();

  if (pushHash) {
    try {
      const targetHash = `#christmas-day-${day.day}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ xmasDay: day.day }, '', targetHash);
      }
    } catch (_) { /* ignore */ }
  }

  const done = isChristmasDayComplete(day.day, christmasState.progressMap);
  const hasPrev = day.day > 1;
  const hasNext = day.day < 25;
  const prevDay = hasPrev ? getChristmasDayByNumber(day.day - 1) : null;
  const nextDay = hasNext ? getChristmasDayByNumber(day.day + 1) : null;

  const showEn = christmasState.langMode === 'bilingual' || christmasState.langMode === 'en';
  const showMl = christmasState.langMode === 'bilingual' || christmasState.langMode === 'ml';

  updateTopBarProgressPill();

  container.innerHTML = `
    <div class="xmas-reader-wrap">
      <!-- Sticky Sub-Header Navigation -->
      <div class="xmas-reader-topbar">
        <button type="button" class="xmas-back-btn" id="btn-xmas-back-plan">
          <span aria-hidden="true">←</span>
          <span class="xmas-back-label-full">25-Day Plan</span>
          <span class="xmas-back-label-short" aria-hidden="true">Plan</span>
        </button>

        <span class="xmas-reader-day-counter">Day ${day.day} of 25</span>

        <button
          type="button"
          class="xmas-complete-chip ${done ? 'is-done' : ''}"
          id="btn-xmas-reader-top-toggle"
          aria-pressed="${done ? 'true' : 'false'}"
        >
          <span>${done ? '✓ Completed' : '☐ Mark Done'}</span>
        </button>
      </div>

      <!-- Day Hero Header -->
      <header class="xmas-reader-hero">
        <div class="xmas-reader-hero-top">
          <span class="xmas-reader-section-pill">${escapeHtml(section.title)}</span>
          <span class="xmas-reader-theme-pill">✦ ${escapeHtml(day.themeWord)}</span>
        </div>

        <div class="xmas-reader-date-row">
          <span class="xmas-date-pill today-pill">${escapeHtml(day.dateLabel)}</span>
          <h2 class="xmas-reader-ref" id="xmas-reader-heading" tabindex="-1">${escapeHtml(day.ref)}</h2>
        </div>

        <p class="xmas-reader-subtitle">${escapeHtml(day.title)}</p>
        <p class="xmas-reader-subtitle-ml lang-ml" lang="ml">${escapeHtml(day.refMl)} — ${escapeHtml(day.titleMl)}</p>

        <!-- Language & English Version Controls -->
        <div class="xmas-reader-controls">
          <div class="xmas-lang-segmented" role="group" aria-label="Reading Language">
            <button type="button" class="xmas-seg-btn ${christmasState.langMode === 'bilingual' ? 'active' : ''}" data-xmas-lang="bilingual" aria-pressed="${christmasState.langMode === 'bilingual' ? 'true' : 'false'}">Both</button>
            <button type="button" class="xmas-seg-btn ${christmasState.langMode === 'en' ? 'active' : ''}" data-xmas-lang="en" aria-pressed="${christmasState.langMode === 'en' ? 'true' : 'false'}">English</button>
            <button type="button" class="xmas-seg-btn lang-ml ${christmasState.langMode === 'ml' ? 'active' : ''}" lang="ml" data-xmas-lang="ml" aria-pressed="${christmasState.langMode === 'ml' ? 'true' : 'false'}">മലയാളം</button>
          </div>

          ${showEn ? `
            <div class="xmas-ver-segmented" role="group" aria-label="English Bible Translation">
              ${ENGLISH_BIBLE_VERSIONS.map(ver => `
                <button
                  type="button"
                  class="xmas-ver-btn ${christmasState.englishVersion === ver ? 'active' : ''}"
                  data-xmas-ver="${ver}"
                  aria-pressed="${christmasState.englishVersion === ver ? 'true' : 'false'}"
                >${ver === 'RSV2CE' ? 'RSV-2CE' : ver}</button>
              `).join('')}
            </div>
          ` : ''}
        </div>
      </header>

      <!-- Scripture Passage Card -->
      <article class="xmas-scripture-card" aria-label="Scripture Reading">
        <div class="xmas-scripture-card-header">
          <div class="xmas-scripture-title-group">
            <span class="xmas-scripture-label">📖 HOLY SCRIPTURE</span>
            <span class="xmas-scripture-source-badge" id="xmas-scripture-source">Loading…</span>
          </div>
          <div class="xmas-listen-all-group" id="xmas-listen-all-group">
            ${showEn ? `<button type="button" class="xmas-listen-pill-btn" id="btn-xmas-listen-en" aria-pressed="false" title="Listen continuously in English">▶ Listen EN</button>` : ''}
            ${showMl ? `<button type="button" class="xmas-listen-pill-btn lang-ml" lang="ml" id="btn-xmas-listen-ml" aria-pressed="false" title="Listen continuously in Malayalam">▶ കേൾക്കാം (മല)</button>` : ''}
          </div>
        </div>
        <div id="xmas-verses-container" class="xmas-verses-container ${christmasState.langMode === 'ml' ? 'is-ml-only' : ''}" aria-live="polite">
          <div class="xmas-loading-state">
            <span class="xmas-loading-star" aria-hidden="true">✦</span>
            <span>Opening ${escapeHtml(day.ref)}…</span>
          </div>
        </div>
      </article>

      <!-- Daily Reading Focus Check (Season of Suvara) -->
      ${renderDailyFocusCardHtml(day, christmasState.langMode)}

      <!-- Grow in the Christmas Spirit Card -->
      <section class="xmas-spirit-card" aria-label="Grow in the Christmas Spirit">
        <div class="xmas-spirit-header">
          <span class="xmas-spirit-kicker">✦ GROW IN THE CHRISTMAS SPIRIT</span>
          <h3>Pause, Ponder &amp; Live Today’s Word</h3>
        </div>

        <div class="xmas-spirit-block">
          <div class="xmas-spirit-block-label">🕊️ Daily Reflection</div>
          ${showEn ? `<p class="xmas-spirit-text">${escapeHtml(day.reflectionEn)}</p>` : ''}
          ${showMl ? `<p class="xmas-spirit-text-ml lang-ml" lang="ml">${escapeHtml(day.reflectionMl)}</p>` : ''}
        </div>

        <div class="xmas-spirit-block is-action">
          <div class="xmas-spirit-block-label">🕯️ Live the Christmas Spirit Today</div>
          ${showEn ? `<p class="xmas-spirit-text">${escapeHtml(day.spiritActionEn)}</p>` : ''}
          ${showMl ? `<p class="xmas-spirit-text-ml lang-ml" lang="ml">${escapeHtml(day.spiritActionMl)}</p>` : ''}
        </div>

        <div class="xmas-spirit-block is-prayer">
          <div class="xmas-spirit-block-label">🙏 Bethlehem Prayer</div>
          ${showEn ? `<p class="xmas-spirit-prayer">${escapeHtml(day.prayerEn)}</p>` : ''}
          ${showMl ? `<p class="xmas-spirit-prayer-ml lang-ml" lang="ml">${escapeHtml(day.prayerMl)}</p>` : ''}
        </div>
      </section>

      <!-- Bottom Completion, Family Share & Day-to-Day Navigation -->
      <div class="xmas-reader-footer-actions">
        <button
          type="button"
          class="xmas-complete-hero-btn ${done ? 'is-done' : ''}"
          id="btn-xmas-reader-bottom-toggle"
          aria-pressed="${done ? 'true' : 'false'}"
        >
          <span class="xmas-complete-hero-icon" aria-hidden="true">${done ? '⭐' : '☐'}</span>
          <span>${done ? `Completed ${escapeHtml(day.dateLabel)} Locally` : `Mark ${escapeHtml(day.dateLabel)} Reading Complete`}</span>
        </button>

        <button type="button" class="xmas-share-day-btn" id="btn-xmas-share-day">
          <span aria-hidden="true">📤</span>
          <span>Share ${escapeHtml(day.dateLabel)} Reflection &amp; Prayer with Family</span>
        </button>

        <div class="xmas-prev-next-row">
          ${hasPrev ? `
            <button type="button" class="xmas-nav-day-btn" id="btn-xmas-prev-day">
              <span>← ${escapeHtml(prevDay.dateLabel)}</span>
              <small>${escapeHtml(prevDay.ref)}</small>
            </button>
          ` : '<div></div>'}

          ${hasNext ? `
            <button type="button" class="xmas-nav-day-btn is-next" id="btn-xmas-next-day">
              <span>${escapeHtml(nextDay.dateLabel)} →</span>
              <small>${escapeHtml(nextDay.ref)}</small>
            </button>
          ` : `
            <button type="button" class="xmas-nav-day-btn is-next" id="btn-xmas-finish-plan">
              <span>Back to 25-Day Plan ✦</span>
              <small>View your Bethlehem Star</small>
            </button>
          `}
        </div>
      </div>
    </div>
  `;

  if (!preserveScroll) {
    scrollToTopSmoothly();
  }
  bindReaderEvents(container, day);

  if (focusSelector) {
    const focusEl = container.querySelector(focusSelector);
    if (focusEl && typeof focusEl.focus === 'function') {
      focusEl.focus({ preventScroll: true });
    }
  } else if (!preserveScroll) {
    document.getElementById('xmas-reader-heading')?.focus({ preventScroll: true });
  }

  await loadAndRenderScriptureVerses(day);
  if (pushHash) {
    sendChristmasBeacon({
      eventType: 'open_day',
      lastOpenedDay: day.day,
      langMode: christmasState.langMode,
      progressMap: christmasState.progressMap
    });
  }
}

async function shareChristmasDayReflection(day) {
  const shareText = [
    `⭐ Journey to Bethlehem — ${day.dateLabel} (Day ${day.day}/25)`,
    `📖 ${day.ref} — ${day.title}`,
    `${day.refMl} • ${day.titleMl}`,
    '',
    `🕊️ Reflection: ${day.reflectionEn}`,
    '',
    `🕯️ Live It Today: ${day.spiritActionEn}`,
    '',
    `🙏 Prayer: ${day.prayerEn}`
  ].join('\n');

  try {
    if (navigator.share) {
      await navigator.share({
        title: `Journey to Bethlehem — ${day.dateLabel}`,
        text: shareText
      });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareText);
      showChristmasToast('📋 Reflection & prayer copied — ready to share with family!');
      return;
    }
  } catch (_) { /* fallback below */ }

  showChristmasToast('Share is not supported in this browser.');
}

function bindReaderEvents(container, day) {
  const backBtn = document.getElementById('btn-xmas-back-plan');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      clearHashCleanly();
      renderOverviewScreen();
      scrollToTopSmoothly();
    });
  }

  const handleToggle = () => {
    const res = toggleChristmasDayComplete(day.day);
    christmasState.progressMap = res.progressMap;
    if (res.saved) {
      bumpCachedChristmasGlimpseReadingDelta(res.completed ? 1 : -1);
    }
    const stats = getChristmasStats(res.progressMap);
    if (!res.saved) {
      showChristmasToast('⚠️ Could not save locally — browser storage may be restricted.');
    } else if (res.completed) {
      showChristmasToast(
        stats.allComplete
          ? '🌟 Merry Christmas! All 25 Readings Completed!'
          : `⭐ ${day.dateLabel} marked complete locally (${stats.completedCount}/25)`
      );
    } else {
      showChristmasToast(`${day.dateLabel} unmarked (${stats.completedCount}/25)`);
    }
    updateTopBarProgressPill();
    sendChristmasBeacon({
      eventType: 'toggle_day',
      lastOpenedDay: day.day,
      langMode: christmasState.langMode,
      progressMap: res.progressMap
    });

    const topBtn = document.getElementById('btn-xmas-reader-top-toggle');
    if (topBtn) {
      topBtn.classList.toggle('is-done', res.completed);
      topBtn.setAttribute('aria-pressed', res.completed ? 'true' : 'false');
      topBtn.innerHTML = `<span>${res.completed ? '✓ Completed' : '☐ Mark Done'}</span>`;
    }
    const botBtn = document.getElementById('btn-xmas-reader-bottom-toggle');
    if (botBtn) {
      botBtn.classList.toggle('is-done', res.completed);
      botBtn.setAttribute('aria-pressed', res.completed ? 'true' : 'false');
      botBtn.innerHTML = `
        <span class="xmas-complete-hero-icon" aria-hidden="true">${res.completed ? '⭐' : '☐'}</span>
        <span>${res.completed ? `Completed ${escapeHtml(day.dateLabel)} Locally` : `Mark ${escapeHtml(day.dateLabel)} Reading Complete`}</span>
      `;
    }
  };

  document.getElementById('btn-xmas-reader-top-toggle')?.addEventListener('click', handleToggle);
  document.getElementById('btn-xmas-reader-bottom-toggle')?.addEventListener('click', handleToggle);
  document.getElementById('btn-xmas-share-day')?.addEventListener('click', () => shareChristmasDayReflection(day));

  bindDailyFocusEvents(container, day, {
    langMode: christmasState.langMode,
    showToast: showChristmasToast,
    onOpenYaldaQuiz: () => launchYaldaQuiz(),
    onFocusUpdated: () => {
      sendChristmasBeacon({
        eventType: 'focus_check',
        lastOpenedDay: day.day,
        langMode: christmasState.langMode,
        progressMap: christmasState.progressMap
      });
    }
  });

  document.getElementById('btn-xmas-prev-day')?.addEventListener('click', () => {
    if (day.day > 1) openChristmasDayReader(day.day - 1);
  });
  document.getElementById('btn-xmas-next-day')?.addEventListener('click', () => {
    if (day.day < 25) openChristmasDayReader(day.day + 1);
  });
  document.getElementById('btn-xmas-finish-plan')?.addEventListener('click', () => {
    clearHashCleanly();
    renderOverviewScreen();
    scrollToTopSmoothly();
  });

  container.querySelectorAll('[data-xmas-lang]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextMode = btn.getAttribute('data-xmas-lang');
      if (!nextMode || !VALID_LANG_MODES.includes(nextMode) || nextMode === christmasState.langMode) return;
      christmasState.langMode = nextMode;
      safeStorageSet('ephphatha_xmas_lang_mode', nextMode);
      openChristmasDayReader(day.day, {
        pushHash: false,
        preserveScroll: true,
        focusSelector: `[data-xmas-lang="${nextMode}"]`
      });
    });
  });

  container.querySelectorAll('[data-xmas-ver]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextVer = btn.getAttribute('data-xmas-ver');
      if (!nextVer || !ENGLISH_BIBLE_VERSIONS.includes(nextVer) || nextVer === christmasState.englishVersion) return;
      christmasState.englishVersion = nextVer;
      safeStorageSet('ephphatha_xmas_en_version_v2', nextVer);
      openChristmasDayReader(day.day, {
        pushHash: false,
        preserveScroll: true,
        focusSelector: `[data-xmas-ver="${nextVer}"]`
      });
    });
  });
}

/**
 * Authentic offline fallback directly from local bundled POC Malayalam Bible
 * (data/poc/*.json) so offline Christmas readers never see unrelated fallback text.
 */
async function buildLocalPocFallbackVerses(dayRef) {
  const segments = parsePassageSegments(dayRef);
  const out = [];
  for (const seg of segments) {
    const pocMap = await getPocChapterVerses(seg.pocId, seg.chapter);
    if (!pocMap) continue;
    const nums = Object.keys(pocMap)
      .map(Number)
      .filter(n => !Number.isNaN(n))
      .sort((a, b) => a - b);
    const vStart = seg.vStart || 1;
    const vEnd = seg.vEnd || (nums.length ? nums[nums.length - 1] : 1);
    for (const vNum of nums) {
      if (vNum < vStart || vNum > vEnd) continue;
      out.push({
        chapter: seg.chapter,
        verse: vNum,
        ref_en: `${seg.bookEn} ${seg.chapter}:${vNum}`,
        ref_ml: `${seg.bookMl} ${seg.chapter}:${vNum}`,
        en: '',
        ml: pocMap[vNum] || ''
      });
    }
  }
  return out;
}

async function loadAndRenderScriptureVerses(day) {
  const versesEl = document.getElementById('xmas-verses-container');
  const sourceEl = document.getElementById('xmas-scripture-source');
  if (!versesEl) return;

  const reqId = ++christmasState.activePassageRequestId;
  christmasState.isLoadingPassage = true;

  try {
    const result = await fetchPassageWithFailover(day.ref, day.refMl, {
      preferredVersion: christmasState.englishVersion
    });

    if (reqId !== christmasState.activePassageRequestId) return;

    let verses = Array.isArray(result?.verses) ? result.verses : [];
    let usedLocalPocOnly = false;

    // Guard against Tier-4 generic fallback vault substituting Deuteronomy 6 / Mark 7
    if (!verses.length || (result?.tier >= 4 && !verses.some(v => v.ref_en && !v.ref_en.includes(' : ')))) {
      const pocVerses = await buildLocalPocFallbackVerses(day.ref);
      if (pocVerses.length) {
        verses = pocVerses;
        usedLocalPocOnly = true;
      }
    }

    const showEn = christmasState.langMode === 'bilingual' || christmasState.langMode === 'en';
    const showMl = christmasState.langMode === 'bilingual' || christmasState.langMode === 'ml';

    if (sourceEl) {
      const verLabel = christmasState.englishVersion === 'RSV2CE' ? 'RSV-2CE' : christmasState.englishVersion;
      if (usedLocalPocOnly) {
        sourceEl.textContent = 'Offline • POC മലയാളം';
      } else if (christmasState.langMode === 'ml') {
        sourceEl.textContent = 'POC Malayalam Bible';
      } else if (christmasState.langMode === 'en') {
        sourceEl.textContent = `${verLabel} • English`;
      } else {
        sourceEl.textContent = `${verLabel} + POC മലയാളം`;
      }
    }

    if (!verses.length) {
      versesEl.innerHTML = `
        <div class="xmas-empty-state">
          <p>Could not load verses right now. Please check your connection or switch to Malayalam (offline POC Bible).</p>
        </div>
      `;
      return;
    }

    // Detect if passage spans multiple chapters (e.g., Day 17: Genesis 3:15; 12:1-3)
    const chapterKeys = verses.map(v => {
      const r = christmasState.langMode === 'ml'
        ? String(v.ref_ml || v.ref_en || '')
        : String(v.ref_en || v.ref_ml || '');
      const m = r.match(/^(.+?\s+\d+):/);
      if (m) return m[1];
      return v.chapter ? `Chapter ${v.chapter}` : '';
    });
    const distinctChapters = new Set(chapterKeys.filter(Boolean));
    const isMultiChapter = distinctChapters.size > 1;

    let lastChapterKey = '';
    const html = verses.map((v, idx) => {
      const refEn = String(v.ref_en || v.ref || '');
      const refMl = String(v.ref_ml || '');
      const enVerseMatch = refEn.match(/:(\d+)$/);
      const mlVerseMatch = refMl.match(/:(\d+)$/);
      const hasShiftedNumbering = Boolean(
        christmasState.langMode === 'bilingual' &&
        enVerseMatch &&
        mlVerseMatch &&
        enVerseMatch[1] !== mlVerseMatch[1]
      );
      const displayRef = christmasState.langMode === 'ml'
        ? (refMl || refEn || `v.${v.verse || idx + 1}`)
        : (hasShiftedNumbering
          ? `${refEn} · ${refMl}`
          : (refEn || refMl || `v.${v.verse || idx + 1}`));

      const chapterKey = chapterKeys[idx];
      const showChapterDivider = Boolean(chapterKey && chapterKey !== lastChapterKey && (isMultiChapter || idx > 0));
      if (chapterKey) lastChapterKey = chapterKey;

      const enText = (v.en || '').trim();
      const mlText = (v.ml || '').trim();
      const origSpeakLabel = `Read ${displayRef} aloud`;

      return `
        ${showChapterDivider ? `<div class="xmas-chapter-divider ${christmasState.langMode === 'ml' ? 'lang-ml' : ''}" ${christmasState.langMode === 'ml' ? 'lang="ml"' : ''}><span>${escapeHtml(chapterKey)}</span></div>` : ''}
        <div class="xmas-verse-item" data-xmas-verse-idx="${idx}">
          <div class="xmas-verse-meta-row">
            <span class="xmas-verse-num-badge ${christmasState.langMode === 'ml' ? 'lang-ml' : ''}" ${christmasState.langMode === 'ml' ? 'lang="ml"' : ''}>${escapeHtml(displayRef)}</span>
            <button
              type="button"
              class="xmas-speak-btn"
              data-xmas-speak-idx="${idx}"
              data-orig-label="${escapeHtml(origSpeakLabel)}"
              aria-pressed="false"
              title="Listen from this verse (continues automatically)"
              aria-label="${escapeHtml(origSpeakLabel)}"
            >🔊</button>
          </div>
          ${showEn && enText ? `<p class="xmas-verse-en">${escapeHtml(enText)}</p>` : ''}
          ${(showMl || usedLocalPocOnly) && mlText ? `<p class="xmas-verse-ml lang-ml" lang="ml">${escapeHtml(mlText)}</p>` : ''}
        </div>
      `;
    }).join('');

    versesEl.innerHTML = html;

    const startContinuous = (startIdx, lang) => {
      christmasSpeechEngine.startFromVerse(verses, startIdx, lang, {
        onStateChange: syncSpeechHighlightUi,
        onWarning: (msg) => showChristmasToast(msg)
      });
    };

    versesEl.querySelectorAll('[data-xmas-speak-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-xmas-speak-idx'));
        if (!verses[idx]) return;
        const lang = (christmasState.langMode === 'ml' || usedLocalPocOnly) ? 'ml' : 'en';
        startContinuous(idx, lang);
      });
    });

    const listenEnBtn = document.getElementById('btn-xmas-listen-en');
    if (listenEnBtn) {
      listenEnBtn.onclick = () => {
        if (christmasSpeechEngine.isPlaying && christmasSpeechEngine.currentLang === 'en') {
          stopSpeech();
        } else {
          startContinuous(0, 'en');
        }
      };
    }

    const listenMlBtn = document.getElementById('btn-xmas-listen-ml');
    if (listenMlBtn) {
      listenMlBtn.onclick = () => {
        if (christmasSpeechEngine.isPlaying && christmasSpeechEngine.currentLang === 'ml') {
          stopSpeech();
        } else {
          startContinuous(0, 'ml');
        }
      };
    }
  } catch (err) {
    if (reqId !== christmasState.activePassageRequestId) return;
    console.error('Christmas scripture load error:', err);
    versesEl.innerHTML = `
      <div class="xmas-empty-state">
        <p>Unable to load scripture text right now. Please try again.</p>
      </div>
    `;
  } finally {
    if (reqId === christmasState.activePassageRequestId) {
      christmasState.isLoadingPassage = false;
    }
  }
}

function ensureChristmasSpecialStylesheet() {
  if (typeof document === 'undefined' || !document.head) return;
  const existing = document.querySelector('link[data-xmas-stylesheet="true"], link[href*="christmasSpecial.css"]');
  if (existing) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = './src/styles/christmasSpecial.css';
  link.dataset.xmasStylesheet = 'true';
  document.head.appendChild(link);
}

export async function bootstrapChristmasSpecialApp() {
  ensureChristmasSpecialStylesheet();
  christmasState.progressMap = loadChristmasProgress();

  // Activate Christmas Special mode on document root
  document.documentElement.setAttribute('data-mode', 'christmas-special');
  document.title = 'Journey to Bethlehem — Ephphatha Christmas 25-Day Reading';

  // Hide all 365-day views & show only #view-christmas
  ['view-home', 'view-sanctuary', 'view-bible', 'view-curriculum', 'view-fellowship', 'view-vault'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });
  const xmasView = document.getElementById('view-christmas');
  if (xmasView) xmasView.classList.remove('hidden');

  // Clicking the top-left brand emblem returns to the 25-day overview
  const brandBtn = document.getElementById('btn-brand-home');
  if (brandBtn) {
    brandBtn.title = 'Return to Journey to Bethlehem (25-Day Plan)';
    const returnHome = () => {
      if (christmasState.screen !== 'overview') {
        clearHashCleanly();
        renderOverviewScreen();
        scrollToTopSmoothly();
      }
    };
    brandBtn.addEventListener('click', returnHome);
    brandBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        returnHome();
      }
    });
  }

  // Handle browser back/forward between overview and day reader
  window.addEventListener('popstate', () => {
    closeYaldaQuizModal();
    const match = String(window.location.hash || '').match(/^#christmas-day-(\d+)$/);
    if (match) {
      openChristmasDayReader(Number(match[1]), { pushHash: false });
    } else if (christmasState.screen !== 'overview') {
      renderOverviewScreen();
    }
  });

  // Sync local progress, focus checks, and quiz scores across tabs on the same device
  window.addEventListener('storage', (e) => {
    const relevantKeys = [
      CHRISTMAS_SPECIAL_CONFIG.storageKey,
      DAILY_FOCUS_STORAGE_KEY,
      YALDA_QUIZ_STORAGE_KEY
    ];
    if (e.key !== null && !relevantKeys.includes(e.key)) return;
    christmasState.progressMap = loadChristmasProgress();
    if (christmasState.screen === 'overview') {
      renderOverviewScreen();
    } else if (e.key === DAILY_FOCUS_STORAGE_KEY) {
      // Scoped update of focus card only — never interrupt active scripture audio
      const viewEl = document.getElementById('view-christmas');
      const card = viewEl?.querySelector('#xmas-daily-focus-card');
      if (card) {
        const day = getChristmasDayByNumber(christmasState.selectedDay);
        const wrapper = document.createElement('div');
        wrapper.innerHTML = renderDailyFocusCardHtml(day, christmasState.langMode);
        if (wrapper.firstElementChild) {
          card.replaceWith(wrapper.firstElementChild);
          bindDailyFocusEvents(viewEl, day, {
            langMode: christmasState.langMode,
            showToast: showChristmasToast,
            onOpenYaldaQuiz: () => launchYaldaQuiz()
          });
        }
      }
    } else if (e.key === CHRISTMAS_SPECIAL_CONFIG.storageKey || e.key === null) {
      openChristmasDayReader(christmasState.selectedDay, { pushHash: false, preserveScroll: true });
    }
  });

  // Refresh daily opening card & Dec 25 quiz lock automatically after midnight rollover
  let lastRenderedDateKey = new Date().toDateString();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const currentKey = new Date().toDateString();
    if (currentKey === lastRenderedDateKey) return;
    lastRenderedDateKey = currentKey;
    if (christmasState.screen === 'overview') {
      renderOverviewScreen();
    } else {
      openChristmasDayReader(christmasState.selectedDay, { pushHash: false, preserveScroll: true });
    }
  });

  // Preload offline scripture vault in background (non-blocking)
  initScriptureVault().catch(() => {});

  // Check if URL opened directly to a specific day
  const hashMatch = String(window.location.hash || '').match(/^#christmas-day-(\d+)$/);
  if (hashMatch) {
    const dayNum = Math.min(25, Math.max(1, Number(hashMatch[1])));
    await openChristmasDayReader(dayNum, { pushHash: false });
  } else {
    renderOverviewScreen();
  }

  // Initialize daily 5:00 AM morning reminder popup & scheduler
  initChristmas5AmReminder({
    onOpenDay: (d) => openChristmasDayReader(d),
    showToast: showChristmasToast
  });

  // Silent anonymous progress beacon to Google Sheets (`Christmas_25_Stats` tab)
  sendChristmasBeacon({
    eventType: 'app_open',
    langMode: christmasState.langMode,
    progressMap: christmasState.progressMap
  });
}
