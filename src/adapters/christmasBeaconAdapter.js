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

import { getGoogleSheetsSyncUrl } from './googleSheetsAdapter.js?v=3.6.1';
import {
  CHRISTMAS_SPECIAL_CONFIG,
  getChristmasStats,
  loadChristmasProgress
} from '../domain/christmasSpecial.js?v=3.6.5';

const STORAGE_KEY_ANON_ID = 'ephphatha_xmas_anon_device_id';
const STORAGE_KEY_READER_NAME = 'ephphatha_xmas_reader_name';
const STORAGE_KEY_LAST_OPEN_PING = 'ephphatha_xmas_last_open_ping_ms';
const DEFAULT_EDGE_PROXY_URL = 'https://ephphatha-edge-proxy.jimmymj.workers.dev';
const OPEN_PING_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes

let debounceTimer = null;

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
 * Queues a silent progress beacon to Google Sheets (via Cloudflare Edge geo enrichment).
 * @param {{ eventType?: 'app_open'|'open_day'|'toggle_day'|'set_name', lastOpenedDay?: number, langMode?: string, progressMap?: object }} opts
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
