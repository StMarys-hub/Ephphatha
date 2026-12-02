/**
 * EPHPHATHA CHRISTMAS SPECIAL: ANONYMOUS PROGRESS BEACON ADAPTER (Option A)
 * Sends privacy-preserving, zero-login reading progress heartbeats to the
 * `Christmas_25_Stats` tab in your Ephphatha Google Sheet.
 *
 * Privacy & Resilience Guarantees:
 *  - Zero PII: Uses only a random locally generated anonymous ID (`xmas_...`).
 *  - Never blocks UI: Fire-and-forget async POST with `keepalive: true`.
 *  - Offline-safe: Silently skips when offline or if Google Sheets is unreachable.
 */

import { getGoogleSheetsSyncUrl } from './googleSheetsAdapter.js?v=3.6.0';
import {
  CHRISTMAS_SPECIAL_CONFIG,
  getChristmasStats,
  loadChristmasProgress
} from '../domain/christmasSpecial.js?v=3.6.0';

const STORAGE_KEY_ANON_ID = 'ephphatha_xmas_anon_device_id';
const STORAGE_KEY_LAST_OPEN_PING = 'ephphatha_xmas_last_open_ping_ms';
const OPEN_PING_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes

let debounceTimer = null;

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

async function postBeaconPayload(payload) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

  const targetUrl = getGoogleSheetsSyncUrl();
  if (!targetUrl) return false;

  const body = JSON.stringify({
    action: 'syncchristmasbeacon',
    payload
  });

  try {
    // Use text/plain to avoid CORS preflight failures with Google Apps Script Web Apps
    await fetch(targetUrl, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body
    });
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Queues a silent anonymous progress beacon to Google Sheets.
 * @param {{ eventType?: 'app_open'|'open_day'|'toggle_day', lastOpenedDay?: number, langMode?: string, progressMap?: object }} opts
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
  const delayMs = eventType === 'app_open' ? 1200 : 750;
  debounceTimer = setTimeout(() => {
    postBeaconPayload(payload).catch(() => {});
  }, delayMs);
}
