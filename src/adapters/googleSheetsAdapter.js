/**
 * EPHPHATHA ADAPTER LAYER: GOOGLE SHEETS MASTER DATABASE SYNC CLIENT
 * Connects the web application to Google Apps Script / Google Sheets backend.
 *
 * Capabilities:
 *  1. User Profile & Passwordless Login: Retrieves past progress, streak, and active cohort when user logs in.
 *  2. Cloud Backup: Syncs progress and reading state to Google Sheets (Users & Progress_Logs tabs).
 *  3. Real-time Multi-User Fellowship Sync: Pulls and pushes cohort reflections, prayers, and member progress.
 *  4. Direct Web App & Edge Proxy Routing: Works directly with Google Apps Script Web App or via Cloudflare Edge Worker.
 */

import { decodeEntitiesForTextContent, sanitizeUserString } from '../domain/securityEngine.js';

export const DEFAULT_SHEETS_URL = 'https://script.google.com/macros/s/AKfycbyNDknOG3kaKl0Fuv94QbM_vd2Z6rh3C4m1ZUYtBURDX6_6ZFwc-BPHUXjyKmI4fsk/exec';

const STORAGE_KEY_SHEETS_URL = 'ephphatha_sheets_sync_url';
const listeners = new Set();

function safeLsGet(key, fallback = '') {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch (_) {
    return fallback;
  }
}

export function onGoogleSheetsSyncStatus(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifySync(status, details = {}) {
  const snapshot = {
    status,
    timestamp: new Date().toISOString(),
    isConfigured: isGoogleSheetsConfigured(),
    url: getGoogleSheetsSyncUrl(),
    isDefault: isDefaultGoogleSheetsUrl(),
    ...details
  };
  listeners.forEach(fn => {
    try { fn(snapshot); } catch (_) { /* ignore */ }
  });
}

export function getCustomGoogleSheetsSyncUrl() {
  if (typeof localStorage === 'undefined') return '';
  return (localStorage.getItem(STORAGE_KEY_SHEETS_URL) || '').trim();
}

export function getGoogleSheetsSyncUrl() {
  const custom = getCustomGoogleSheetsSyncUrl();
  return custom || DEFAULT_SHEETS_URL;
}

export function isDefaultGoogleSheetsUrl() {
  const custom = getCustomGoogleSheetsSyncUrl();
  return !custom || custom === DEFAULT_SHEETS_URL;
}

export function setGoogleSheetsSyncUrl(url) {
  const cleanUrl = String(url || '').trim();
  if (typeof localStorage !== 'undefined') {
    if (!cleanUrl || cleanUrl === DEFAULT_SHEETS_URL) {
      localStorage.removeItem(STORAGE_KEY_SHEETS_URL);
    } else {
      localStorage.setItem(STORAGE_KEY_SHEETS_URL, cleanUrl);
    }
  }
  notifySync('CONFIGURED', { url: getGoogleSheetsSyncUrl(), isDefault: isDefaultGoogleSheetsUrl() });
}

export function resetGoogleSheetsSyncUrl() {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(STORAGE_KEY_SHEETS_URL);
  }
  notifySync('CONFIGURED', { url: DEFAULT_SHEETS_URL, isDefault: true });
}

export function isGoogleSheetsConfigured() {
  return Boolean(getGoogleSheetsSyncUrl());
}

function getCandidateEndpoints() {
  const endpoints = [];
  const directUrl = getGoogleSheetsSyncUrl();
  if (directUrl) {
    endpoints.push({ url: directUrl, isDirect: true });
  }

  // Edge Proxy route
  const edgeProxy = (safeLsGet('ephphatha_edge_proxy_url') || 'https://ephphatha-edge-proxy.jimmymj.workers.dev').replace(/\/+$/, '');
  endpoints.push({ url: `${edgeProxy}/api/sheet-proxy`, isDirect: false });

  // Local development route
  if (typeof window !== 'undefined' && window.location && window.location.hostname === 'localhost') {
    endpoints.push({ url: '/api/sheet-proxy', isDirect: false });
  }

  return endpoints;
}

/**
 * Universal dispatcher for Google Sheets Web App actions.
 * Supports direct Google Apps Script Web App calls (using text/plain to bypass preflight CORS)
 * as well as proxy routing.
 */
async function callSheetsBackend(action, payload = {}, options = {}) {
  const endpoints = getCandidateEndpoints();
  if (endpoints.length === 0) {
    return { ok: false, status: 0, error: 'No Google Sheets backend configured' };
  }

  const directUrl = getGoogleSheetsSyncUrl();
  const useKeepalive = Boolean(options && options.keepalive);
  let lastStatus = 0;
  let lastError = 'Could not connect to Google Sheets backend';

  for (const ep of endpoints) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);

      const targetUrl = ep.url;
      const headers = { 'Accept': 'application/json' };
      let body = null;

      if (ep.isDirect) {
        // Direct call to Google Apps Script Web App:
        // Use POST with text/plain to prevent browser preflight (OPTIONS) failure!
        body = JSON.stringify({ action, payload });
        headers['Content-Type'] = 'text/plain;charset=utf-8';
      } else {
        // Calling Edge Worker or Local Proxy — pass sheetUrl in JSON body with text/plain to avoid CORS OPTIONS preflight!
        body = JSON.stringify({ action, payload, sheetUrl: directUrl || undefined });
        headers['Content-Type'] = 'text/plain;charset=utf-8';
      }

      const res = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body,
        redirect: 'follow',
        keepalive: useKeepalive,
        signal: controller.signal
      });
      clearTimeout(timeout);

      const status = typeof res?.status === 'number' ? res.status : (res?.ok ? 200 : 500);
      const is2xx = Boolean(res?.ok) && status >= 200 && status < 300;
      const json = await res.json().catch(() => null);

      if (is2xx) {
        if (json && json.ok !== false && (json.ok === true || json.status === 'ok')) {
          return { ...json, status };
        }
        lastStatus = status;
        lastError = (json && json.error) || 'Backend returned non-ok response';
        if (json && json.ok === false && json.retryable !== true && json.authError) {
          return { ok: false, status, error: lastError, data: json.data || null, authError: json.authError };
        }
      } else {
        lastStatus = status;
        lastError = (json && json.error) || `HTTP ${status}`;
      }
    } catch (err) {
      lastError = err?.message || lastError;
      // If direct POST fails with network/CORS error, try GET fallback for direct calls
      if (ep.isDirect && !useKeepalive) {
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 9000);
          const getUrl = new URL(ep.url);
          getUrl.searchParams.set('action', action);
          getUrl.searchParams.set('payload', JSON.stringify(payload));

          const getRes = await fetch(getUrl.toString(), {
            method: 'GET',
            redirect: 'follow',
            signal: controller.signal
          });
          clearTimeout(timeout);

          const getStatus = typeof getRes?.status === 'number' ? getRes.status : (getRes?.ok ? 200 : 500);
          const isGet2xx = Boolean(getRes?.ok) && getStatus >= 200 && getStatus < 300;
          const json = await getRes.json().catch(() => null);

          if (isGet2xx) {
            if (json && json.ok !== false && (json.ok === true || json.status === 'ok')) {
              return { ...json, status: getStatus };
            }
            lastStatus = getStatus;
            lastError = (json && json.error) || 'Backend returned non-ok response';
          } else {
            lastStatus = getStatus;
            lastError = (json && json.error) || `HTTP ${getStatus}`;
          }
        } catch (getErr) {
          lastError = getErr?.message || lastError;
        }
      }
    }
  }

  return { ok: false, status: lastStatus, error: lastError };
}

/**
 * Flush an outbox batch via POST (`syncOutbox` action) with optional `keepalive`.
 * Returns `{ ok, status, data, error }`.
 */
export async function postSyncOutboxBatch(batchPayload, { keepalive = false } = {}) {
  const resp = await callSheetsBackend('syncOutbox', batchPayload, { keepalive: Boolean(keepalive) });
  return {
    ok: Boolean(resp && resp.ok === true),
    status: resp?.status || (resp?.ok ? 200 : 0),
    data: resp?.data || null,
    error: resp?.error || ''
  };
}

/**
 * 1. PING / TEST GOOGLE SHEETS CONNECTION
 */
export async function testGoogleSheetsConnection(customUrl) {
  const urlToTest = String(customUrl || getGoogleSheetsSyncUrl() || '').trim();
  if (!urlToTest) {
    return { ok: false, error: 'Please enter a Google Apps Script Web App URL.' };
  }

  // 1. Try POST (text/plain)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(urlToTest, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'ping' }),
      redirect: 'follow',
      signal: controller.signal
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data && data.ok) {
        notifySync('CONNECTED', { title: data.spreadsheetTitle, id: data.spreadsheetId });
        return { ok: true, data };
      }
    }
  } catch (_) {}

  // 2. Try GET Fallback (bypasses all browser preflights / CORS blocks)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const sep = urlToTest.includes('?') ? '&' : '?';
    const getRes = await fetch(`${urlToTest}${sep}action=ping`, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal
    });
    clearTimeout(timer);

    if (getRes.ok) {
      const data = await getRes.json().catch(() => null);
      if (data && data.ok) {
        notifySync('CONNECTED', { title: data.spreadsheetTitle, id: data.spreadsheetId });
        return { ok: true, data };
      }
    }
    return { ok: false, error: 'Google Sheet responded, but returned invalid status.' };
  } catch (err) {
    return { ok: false, error: `Connection failed: ${err.message || 'Network timeout'}` };
  }
}

/**
 * 2. USER LOGIN: Retrieve profile and all completed days when user logs back in
 */
export async function loginAndRetrieveUserData(displayNameOrId, credentialId = '', options = {}) {
  const { email = '', pinHash = '' } = options || {};
  if (!displayNameOrId && !credentialId && !email) return { ok: false, found: false };

  notifySync('LOGGING_IN', { name: displayNameOrId || email || credentialId });
  const resp = await callSheetsBackend('login', {
    userId: credentialId || undefined,
    displayName: displayNameOrId || undefined,
    email: email || undefined,
    pinHash: pinHash || undefined
  });

  if (resp && resp.ok && resp.data && resp.data.found) {
    notifySync('USER_RETRIEVED', {
      user: resp.data.user,
      completedCount: resp.data.completedCount
    });
    return {
      ok: true,
      found: true,
      user: resp.data.user,
      progressMap: resp.data.progressMap || {},
      completedCount: resp.data.completedCount || 0,
      cohort: resp.data.cohort || null
    };
  }

  return {
    ok: Boolean(resp && resp.ok),
    found: false,
    authError: resp?.data?.authError || resp?.authError || '',
    ambiguous: Boolean(resp?.data?.ambiguous)
  };
}

/**
 * 3. SAVE / BACKUP USER PROFILE & PROGRESS LOGS TO GOOGLE SHEET
 */
export async function syncUserDataToGoogleSheet(userProfile, progressMap) {
  if (!userProfile) return null;

  const payload = {
    user: {
      userId: userProfile.credentialIdHex || userProfile.userId || safeLsGet('ephphatha_member_id_v3'),
      displayName: userProfile.displayName || safeLsGet('ephphatha_member_name_v3') || 'Pilgrim',
      email: userProfile.email || '',
      pinHash: userProfile.pinHash || undefined,
      authMethod: userProfile.authMethod || 'WebAuthn / Passkey',
      streakDays: Number(userProfile.streakDays || 0),
      graceShields: Number(userProfile.graceShields !== undefined ? userProfile.graceShields : 2),
      activeCohortCode: userProfile.activeCohortCode || safeLsGet('ephphatha_active_cohort_code_v3'),
      lastActiveDay: Number(userProfile.selectedDay || safeLsGet('ephphatha_selected_day', '1') || 1),
      preferredBibleVersion: userProfile.preferredBibleVersion || safeLsGet('ephphatha_preferred_bible_version', 'NABRE') || 'NABRE',
      langPreference: userProfile.langPreference || safeLsGet('ephphatha_lang_mode', 'bilingual') || 'bilingual',
      verseWeight: userProfile.verseWeight || safeLsGet('ephphatha_verse_weight', 'strong') || 'strong',
      showLatinVulgate: userProfile.showLatinVulgate !== undefined ? userProfile.showLatinVulgate : (safeLsGet('ephphatha_show_latin') === 'true'),
      readingStartDate: userProfile.readingStartDate !== undefined ? String(userProfile.readingStartDate || '') : safeLsGet('ephphatha_reading_start_date', '')
    },
    progress: progressMap ? Object.values(progressMap) : []
  };

  notifySync('SYNCING_USER', { displayName: payload.user.displayName });
  const resp = await callSheetsBackend('syncUser', payload);
  if (resp && resp.ok) {
    notifySync('USER_SYNCED', { userId: payload.user.userId });
    return resp.data;
  }
  return null;
}

/**
 * 4. PULL COHORT FROM GOOGLE SHEET (With updates from multiple users)
 */
export async function fetchCohortFromGoogleSheet(inviteCode) {
  if (!inviteCode) return null;
  const cleanCode = String(inviteCode).toUpperCase().replace(/[^A-Z0-9]/g, '').trim();

  const resp = await callSheetsBackend('getCohort', { inviteCode: cleanCode });
  if (resp && resp.ok && resp.data && resp.data.cohort) {
    return resp.data.cohort;
  }
  return null;
}

/**
 * 5. PUSH COHORT (Members, Reflections, Prayers) TO GOOGLE SHEET
 */
export async function syncCohortToGoogleSheet(cohort) {
  if (!cohort || !cohort.inviteCode) return null;

  const resp = await callSheetsBackend('saveCohort', { cohort });
  if (resp && resp.ok && resp.data && resp.data.cohort) {
    return resp.data.cohort;
  }
  return null;
}

/**
 * 5b. DELETE AN EMPTY COHORT FROM GOOGLE SHEET (Server enforces empty-only guard)
 */
export async function deleteCohortFromGoogleSheet(inviteCode, requesterMemberId = '') {
  if (!inviteCode) return { deleted: false, reason: 'missing_code' };
  const cleanCode = String(inviteCode).toUpperCase().replace(/[^A-Z0-9]/g, '').trim();

  const resp = await callSheetsBackend('deleteCohort', {
    inviteCode: cleanCode,
    requesterMemberId: String(requesterMemberId || '').trim()
  });
  if (resp && resp.ok && resp.data) {
    return resp.data;
  }
  return { deleted: false, reason: resp?.error || 'unreachable' };
}

/**
 * 6. SINGLE-ACTION QUICK PROGRESS SYNC
 */
export async function syncDayProgressToGoogleSheet({
  userId,
  dayNumber,
  completed,
  audioTimestampSec = 0,
  inviteCode = '',
  memberMetrics = null
}) {
  return callSheetsBackend('syncProgress', {
    userId,
    dayNumber,
    completed,
    audioTimestampSec,
    inviteCode,
    memberMetrics
  });
}
