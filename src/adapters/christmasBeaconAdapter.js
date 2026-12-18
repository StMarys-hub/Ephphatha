/**
 * EPHPHATHA CHRISTMAS SPECIAL: PROGRESS BEACON ADAPTER (Option 1)
 * Sends reading progress + friendly device label + optional reader name +
 * Cloudflare Edge city/region/country to the `Christmas_25_Stats` tab in Google Sheets.
 *
 * Resilience & Privacy:
 *  - Zero login / zero password required; reader name is completely optional.
 *  - Routes through Cloudflare Edge `/api/christmas-beacon` to attach coarse
 *    city/region/country (`request.cf`) with zero browser location prompt,
 *    with automatic direct fallback to Google Sheets if Edge is unreachable.
 *  - Never blocks UI: fire-and-forget async POST with `keepalive: true`.
 */

import { getGoogleSheetsSyncUrl } from './googleSheetsAdapter.js';
import {
  CHRISTMAS_SPECIAL_CONFIG,
  getChristmasStats,
  loadChristmasProgress
} from '../domain/christmasSpecial.js';
import {
  getDailyFocusStats,
  loadYaldaQuizRecord
} from '../domain/christmasFocusQuiz.js';

const STORAGE_KEY_ANON_ID = 'ephphatha_xmas_anon_device_id';
const STORAGE_KEY_READER_NAME = 'ephphatha_xmas_reader_name';
const STORAGE_KEY_LAST_OPEN_PING = 'ephphatha_xmas_last_open_ping_ms';
const STORAGE_KEY_FELLOWSHIP_GLIMPSE = 'ephphatha_xmas_fellowship_glimpse_v1';
const DEFAULT_EDGE_PROXY_URL = 'https://ephphatha-edge-proxy.jimmymj.workers.dev';
const OPEN_PING_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes
const GLIMPSE_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes stale-while-revalidate

let debounceTimer = null;
let inflightGlimpsePromise = null;
let cachedGlimpseMemory = null;

export function getChristmasReaderName() {
  try {
    return (localStorage.getItem(STORAGE_KEY_READER_NAME) || '').trim().slice(0, 40);
  } catch (_) {
    return '';
  }
}

export function setChristmasReaderName(rawName) {
  const clean = String(rawName || '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  try {
    if (clean) {
      localStorage.setItem(STORAGE_KEY_READER_NAME, clean);
    } else {
      localStorage.removeItem(STORAGE_KEY_READER_NAME);
    }
  } catch (_) { /* ignore */ }
  return clean;
}

function generateAnonymousDeviceId() {
  try {
    const existing = localStorage.getItem(STORAGE_KEY_ANON_ID);
    if (existing && /^xmas_[a-z0-9_-]{8,40}$/i.test(existing)) {
      return existing;
    }
    let rand = '';
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(8);
      window.crypto.getRandomValues(bytes);
      rand = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    } else {
      rand = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    }
    const id = `xmas_${rand}`;
    localStorage.setItem(STORAGE_KEY_ANON_ID, id);
    return id;
  } catch (_) {
    return `xmas_ephemeral_${Date.now().toString(36)}`;
  }
}

function detectCoarsePlatform() {
  try {
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) return 'iOS';
    if (/Android/i.test(ua)) return 'Android';
    return 'Desktop';
  } catch (_) {
    return 'Unknown';
  }
}

function detectFriendlyDeviceLabel() {
  try {
    const ua = navigator.userAgent || '';
    const isIPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isIPhone = /iPhone|iPod/i.test(ua);
    const isAndroid = /Android/i.test(ua);
    const isMac = /Macintosh|Mac OS X/i.test(ua) && !isIPad;
    const isWin = /Windows/i.test(ua);

    let browser = 'Browser';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/CriOS|Chrome/i.test(ua)) browser = 'Chrome';
    else if (/FxiOS|Firefox/i.test(ua)) browser = 'Firefox';
    else if (/Safari/i.test(ua)) browser = 'Safari';

    if (isIPad) {
      const ver = (ua.match(/OS (\d+)_/) || [])[1];
      return `iPad${ver ? ` (iPadOS ${ver})` : ''} • ${browser}`;
    }
    if (isIPhone) {
      const ver = (ua.match(/OS (\d+)_/) || [])[1];
      return `iPhone${ver ? ` (iOS ${ver})` : ''} • ${browser}`;
    }
    if (isAndroid) {
      const ver = (ua.match(/Android (\d+)/) || [])[1];
      return `Android${ver ? ` ${ver}` : ''} • ${browser}`;
    }
    if (isMac) return `Mac • ${browser}`;
    if (isWin) return `Windows • ${browser}`;
    return `Desktop • ${browser}`;
  } catch (_) {
    return 'Unknown Device';
  }
}

function detectInstallMode() {
  try {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    return isStandalone ? 'PWA' : 'Browser';
  } catch (_) {
    return 'Browser';
  }
}

function detectTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
  } catch (_) {
    return 'Unknown';
  }
}

function getCompletedDaysCsv(progressMap) {
  const days = [];
  for (let d = 1; d <= 25; d++) {
    if (progressMap[String(d)]?.completed) {
      days.push(d);
    }
  }
  return days.join(',');
}

function getEdgeBeaconUrl() {
  try {
    const base = (localStorage.getItem('ephphatha_edge_proxy_url') || DEFAULT_EDGE_PROXY_URL).replace(/\/+$/, '');
    return `${base}/api/christmas-beacon`;
  } catch (_) {
    return `${DEFAULT_EDGE_PROXY_URL}/api/christmas-beacon`;
  }
}

async function postBeaconPayload(payload) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

  const sheetsUrl = getGoogleSheetsSyncUrl();
  const edgeUrl = getEdgeBeaconUrl();

  // 1. Primary: Cloudflare Edge Worker `/api/christmas-beacon` (adds city/region/country via request.cf)
  try {
    const edgeResp = await fetch(edgeUrl, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        ...(sheetsUrl ? { 'X-Google-Sheet-Url': sheetsUrl } : {})
      },
      body: JSON.stringify({ action: 'syncchristmasbeacon', payload })
    });
    if (edgeResp && edgeResp.ok) return true;
  } catch (_) { /* fall back to direct Google Sheets below */ }

  // 2. Direct Fallback: Google Sheets Web App URL
  if (!sheetsUrl) return false;
  try {
    await fetch(sheetsUrl, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'syncchristmasbeacon', payload })
    });
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Queues a silent progress & quiz-attendance beacon to Google Sheets (via Cloudflare Edge geo enrichment).
 * @param {{ eventType?: 'app_open'|'open_day'|'toggle_day'|'set_name'|'focus_check'|'yalda_quiz', lastOpenedDay?: number, langMode?: string, progressMap?: object }} opts
 */
export function sendChristmasBeacon({
  eventType = 'app_open',
  lastOpenedDay = null,
  langMode = 'bilingual',
  progressMap = null
} = {}) {
  try {
    if (eventType === 'app_open') {
      const lastPing = Number(localStorage.getItem(STORAGE_KEY_LAST_OPEN_PING) || 0);
      if (Date.now() - lastPing < OPEN_PING_COOLDOWN_MS) {
        return;
      }
      localStorage.setItem(STORAGE_KEY_LAST_OPEN_PING, String(Date.now()));
    }
  } catch (_) { /* ignore */ }

  const map = progressMap || loadChristmasProgress();
  const stats = getChristmasStats(map);
  const focusStats = getDailyFocusStats();
  const yaldaRecord = loadYaldaQuizRecord();
  const quizAttended = Boolean(
    eventType === 'focus_check' ||
    eventType === 'yalda_quiz' ||
    focusStats.answeredCount > 0 ||
    yaldaRecord !== null
  );
  const yaldaQuizScore = yaldaRecord
    ? `${yaldaRecord.bestScore}/${yaldaRecord.totalQuestions}`
    : '';

  const payload = {
    deviceId: generateAnonymousDeviceId(),
    readerName: getChristmasReaderName() || 'Anonymous',
    deviceLabel: detectFriendlyDeviceLabel(),
    planId: CHRISTMAS_SPECIAL_CONFIG.planId,
    completedCount: stats.completedCount,
    percent: stats.percent,
    completedDays: getCompletedDaysCsv(map),
    lastOpenedDay: lastOpenedDay ? Number(lastOpenedDay) : 0,
    platform: detectCoarsePlatform(),
    installMode: detectInstallMode(),
    langMode: String(langMode || 'bilingual'),
    timezone: detectTimezone(),
    focusChecksCount: focusStats.answeredCount,
    quizAttended,
    yaldaQuizScore,
    eventType
  };

  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
  const delayMs = eventType === 'app_open' ? 1200 : 600;
  debounceTimer = setTimeout(() => {
    postBeaconPayload(payload).catch(() => {});
  }, delayMs);
}

function toSafeInt(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

function sanitizeFellowshipGlimpse(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const totalReaders = toSafeInt(raw.totalReaders);
  const activeToday = toSafeInt(raw.activeToday);
  const totalReadingsCompleted = toSafeInt(raw.totalReadingsCompleted);
  const finishedAll25Count = toSafeInt(raw.finishedAll25Count);

  let communitiesCount = 0;
  if (typeof raw.communitiesCount === 'number' && Number.isFinite(raw.communitiesCount)) {
    communitiesCount = toSafeInt(raw.communitiesCount);
  } else if (raw.locationBreakdown && typeof raw.locationBreakdown === 'object' && !Array.isArray(raw.locationBreakdown)) {
    communitiesCount = Object.keys(raw.locationBreakdown)
      .filter((k) => {
        const clean = String(k || '').trim().toLowerCase();
        return clean && clean !== 'unknown' && clean !== 'n/a';
      }).length;
  }

  const rawFetchedAt = Number(raw.fetchedAt);
  return {
    totalReaders,
    activeToday,
    totalReadingsCompleted,
    finishedAll25Count,
    communitiesCount,
    fetchedAt: Number.isFinite(rawFetchedAt) && rawFetchedAt > 0 ? rawFetchedAt : Date.now()
  };
}

/**
 * Instant synchronous read of the last cached Bethlehem Fellowship Glimpse (aggregate integers only).
 */
export function getCachedChristmasFellowshipGlimpse() {
  if (cachedGlimpseMemory && cachedGlimpseMemory.totalReaders > 0) {
    return { ...cachedGlimpseMemory };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_FELLOWSHIP_GLIMPSE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const clean = sanitizeFellowshipGlimpse(parsed);
    if (clean && clean.totalReaders > 0) {
      cachedGlimpseMemory = clean;
      return { ...clean };
    }
    return null;
  } catch (_) {
    return null;
  }
}

/**
 * Optimistically adjusts the cached total readings completed count when the current reader
 * marks a day done or undone so the parish glimpse feels immediately alive.
 */
export function bumpCachedChristmasGlimpseReadingDelta(delta = 0) {
  const d = Math.trunc(Number(delta));
  if (!Number.isFinite(d) || d === 0) return;
  try {
    const current = getCachedChristmasFellowshipGlimpse();
    if (!current) return;
    current.totalReadingsCompleted = Math.max(0, current.totalReadingsCompleted + d);
    // Refresh TTL briefly so an immediate re-render does not race ahead of the 600ms debounced POST beacon
    current.fetchedAt = Date.now();
    cachedGlimpseMemory = current;
    localStorage.setItem(STORAGE_KEY_FELLOWSHIP_GLIMPSE, JSON.stringify(current));
  } catch (_) { /* ignore */ }
}

/**
 * Fetches aggregate-only Bethlehem fellowship progress (`?action=getchristmasstats`)
 * with 5-minute TTL caching, in-flight deduplication, and silent offline fallback.
 * Strictly discards any breakdown strings/PII and stores only aggregate integers.
 */
export async function fetchChristmasFellowshipGlimpse({ forceRefresh = false } = {}) {
  const cached = getCachedChristmasFellowshipGlimpse();
  if (!forceRefresh && cached && (Date.now() - cached.fetchedAt) < GLIMPSE_CACHE_TTL_MS) {
    return cached;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return cached;
  }

  const sheetsUrl = getGoogleSheetsSyncUrl();
  if (!sheetsUrl) return cached;

  if (inflightGlimpsePromise) {
    return inflightGlimpsePromise;
  }

  inflightGlimpsePromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8500);
    try {
      const sep = sheetsUrl.includes('?') ? '&' : '?';
      const resp = await fetch(`${sheetsUrl}${sep}action=getchristmasstats`, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal
      });
      if (!resp || !resp.ok) return cached;
      const json = await resp.json().catch(() => null);
      if (!json || json.ok === false) return cached;
      const payload = json.data ? json.data : json;
      const clean = sanitizeFellowshipGlimpse({ ...payload, fetchedAt: Date.now() });
      if (clean && clean.totalReaders > 0) {
        cachedGlimpseMemory = clean;
        try {
          localStorage.setItem(STORAGE_KEY_FELLOWSHIP_GLIMPSE, JSON.stringify(clean));
        } catch (_) { /* ignore */ }
        return { ...clean };
      }
      return cached;
    } catch (_) {
      return cached;
    } finally {
      clearTimeout(timer);
      inflightGlimpsePromise = null;
    }
  })();

  return inflightGlimpsePromise;
}
