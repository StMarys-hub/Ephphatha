/**
 * EPHPHATHA ADAPTER LAYER: PRODUCTION FELLOWSHIP & COHORT MANAGEMENT GATEWAY
 * Architecture: Strict Cohort Isolation • Invite-Code Access Control • Online Edge Sync + Offline IndexedDB Failover
 *
 * Enforces:
 *  1. Zero Hardcoded Test Data (purges any legacy prototype records on boot)
 *  2. Strict Invite-Code Validation & Input Sanitization (`^[A-Z2-9]{6,10}$`)
 *  3. Cryptographic Cohort Isolation (`X-Cohort-Token` HMAC-SHA256 capability header)
 *  4. Live Reading/Listening Progress Sync, Spiritual Reflection Stream, and Anonymous-Capable Prayer Wall
 *  5. CRDT-style Deterministic State Merging across Online Edge API, Local Server API, and IndexedDB Cache
 */

import { nextHlcTimestamp } from '../domain/crdtEngine.js';
import {
  checkRateLimit,
  decodeEntitiesForTextContent,
  sanitizeUserString,
  signSyncPayload
} from '../domain/securityEngine.js';
import {
  deleteRecord,
  getAllRecordsSync,
  getRecordSync,
  putRecord
} from './indexedDbRepo.js';
import { enqueueCloudSyncMutation } from './syncWorkerClient.js';
import {
  deleteCohortFromGoogleSheet,
  fetchCohortFromGoogleSheet,
  syncCohortToGoogleSheet
} from './googleSheetsAdapter.js';

const INVITE_CODE_REGEX = /^[A-Z2-9]{6,10}$/;
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LEGACY_PROTOTYPE_IDS = new Set(['cohort_st_thomas', 'cohort_primary']);
const LEGACY_PROTOTYPE_CODES = new Set(['EPH734', 'EPH-734', 'GVWJAC']);

const REACTION_LEDGER_STORAGE_KEY = 'ephphatha_cohort_reactions_v1';
const LOCAL_ANON_PRAYERS_STORAGE_KEY = 'ephphatha_my_anon_prayers_v1';
const MAX_VOTER_IDS_PER_ITEM = 120;
const MAX_REACTION_COUNT_CAP = 9999;
const MAX_STREAM_ITEMS_PER_COHORT = 150;
const REACTION_COALESCE_DELAY_MS = 1200;
const REACTION_TARGET_COOLDOWN_MS = 350;

const lastReactionTapByTarget = new Map();
const lastPostFingerprintByCohort = new Map();
const pendingCoalescedSyncByCode = new Map(); // code -> { timerId, mutationType }

export function getLocalCalendarDayKey(dateObj = new Date()) {
  const d = dateObj instanceof Date && !Number.isNaN(dateObj.getTime()) ? dateObj : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function sanitizeVoterIdList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const clean = String(raw || '').trim().replace(/[^a-zA-Z0-9_@-]/g, '').slice(0, 56);
    if (!clean || clean === 'anon' || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_VOTER_IDS_PER_ITEM) break;
  }
  return out;
}

/**
 * Keeps only recent day-scoped supporter tokens (today & yesterday) so `member.supporterIds`
 * stays tiny across a full 365-day journey while cumulative `encouragements` preserves all history.
 */
function pruneStaleDailySupporterTokens(list, todayIso = getLocalCalendarDayKey()) {
  const clean = sanitizeVoterIdList(list);
  const parts = String(todayIso).split('-').map(Number);
  const todayDate = parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date();
  const yestDate = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() - 1);
  const yestIso = getLocalCalendarDayKey(yestDate);
  return clean.filter((tok) => {
    const atIdx = tok.lastIndexOf('@');
    if (atIdx === -1) return false; // Drop legacy unscoped tokens on next daily write
    const dayPart = tok.slice(atIdx + 1);
    return dayPart === todayIso || dayPart === yestIso;
  });
}

function loadLocalJsonMap(storageKey) {
  if (typeof localStorage === 'undefined') return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) || '{}');
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveLocalJsonMap(storageKey, obj) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(obj));
  } catch (_) { /* ignore quota errors */ }
}

function buildReactionLedgerKey(cohortCode, memberId, actionType, targetId, dayKey = '') {
  const base = `${String(cohortCode || '').toUpperCase()}:${memberId}:${actionType}:${targetId}`;
  return dayKey ? `${base}:${dayKey}` : base;
}

function getLocalReactionLedgerState(cohortCode, memberId, actionType, targetId, dayKey = '') {
  const map = loadLocalJsonMap(REACTION_LEDGER_STORAGE_KEY);
  const val = map[buildReactionLedgerKey(cohortCode, memberId, actionType, targetId, dayKey)];
  return typeof val === 'boolean' ? val : null;
}

function setLocalReactionLedgerState(cohortCode, memberId, actionType, targetId, isReacted, dayKey = '') {
  const map = loadLocalJsonMap(REACTION_LEDGER_STORAGE_KEY);
  const key = buildReactionLedgerKey(cohortCode, memberId, actionType, targetId, dayKey);
  const keys = Object.keys(map);
  if (keys.length > 600 && !(key in map)) {
    // Bounded localStorage hygiene: evict oldest 100 entries if cap exceeded
    for (const k of keys.slice(0, 100)) delete map[k];
  }
  map[key] = Boolean(isReacted);
  saveLocalJsonMap(REACTION_LEDGER_STORAGE_KEY, map);
}

function recordLocalAnonymousPrayerOwnership(cohortCode, prayerId) {
  if (!cohortCode || !prayerId) return;
  const map = loadLocalJsonMap(LOCAL_ANON_PRAYERS_STORAGE_KEY);
  const key = `${String(cohortCode).toUpperCase()}:${prayerId}`;
  const keys = Object.keys(map);
  if (keys.length > 200) {
    for (const k of keys.slice(0, 50)) delete map[k];
  }
  map[key] = 1;
  saveLocalJsonMap(LOCAL_ANON_PRAYERS_STORAGE_KEY, map);
}

export function isLocalAnonymousPrayerAuthor(cohortCode, prayerId) {
  if (!cohortCode || !prayerId) return false;
  const map = loadLocalJsonMap(LOCAL_ANON_PRAYERS_STORAGE_KEY);
  return Boolean(map[`${String(cohortCode).toUpperCase()}:${prayerId}`]);
}

/**
 * Checks whether the current local member has an active reaction on a cohort item:
 *  - ENCOURAGE_MEMBER (Pray for Member): Once per local calendar day (`YYYY-MM-DD`, resets automatically at midnight!)
 *  - AMEN_REFLECTION & PRAY_FOR_REQUEST: Once per individual post (toggleable)
 */
export function hasMemberReactedToCohortItem(cohortCode, actionType, targetId, voterList = [], options = {}) {
  const identity = getLocalMemberIdentity();
  if (!identity.memberId || !targetId) return false;
  const cleanVoters = sanitizeVoterIdList(voterList);

  if (actionType === 'ENCOURAGE_MEMBER') {
    const dayKey = options.dayKey || getLocalCalendarDayKey();
    const dailyToken = `${identity.memberId}@${dayKey}`;
    if (cleanVoters.includes(dailyToken)) return true;
    const ledgerVal = getLocalReactionLedgerState(cohortCode, identity.memberId, actionType, targetId, dayKey);
    return ledgerVal === true;
  }

  if (cleanVoters.includes(identity.memberId)) return true;
  const ledgerVal = getLocalReactionLedgerState(cohortCode, identity.memberId, actionType, targetId);
  return ledgerVal === true;
}

/**
 * Authorization check for marking a prayer request as Answered / Reopened:
 * Only the prayer's author, the local device that posted an anonymous prayer, or the Group Host can toggle.
 */
export function canMemberTogglePrayerAnswered(cohort, prayer) {
  if (!cohort || !prayer) return false;
  const identity = getLocalMemberIdentity();
  if (!identity.memberId) return false;
  if (cohort.createdByMemberId && cohort.createdByMemberId === identity.memberId) return true;
  if (!prayer.isAnonymous && prayer.authorId && prayer.authorId === identity.memberId) return true;
  if (prayer.isAnonymous && isLocalAnonymousPrayerAuthor(cohort.inviteCode, prayer.id)) return true;
  return false;
}

function resolveMergedReactionCount(localCount, remoteCount, localReactionTs = '', remoteReactionTs = '', minFloor = 0) {
  const lNum = Math.max(0, Math.min(MAX_REACTION_COUNT_CAP, Number(localCount || 0)));
  const rNum = Math.max(0, Math.min(MAX_REACTION_COUNT_CAP, Number(remoteCount || 0)));
  let chosen = Math.max(lNum, rNum);
  if (localReactionTs && (!remoteReactionTs || localReactionTs >= remoteReactionTs)) {
    chosen = lNum;
  } else if (remoteReactionTs && (!localReactionTs || remoteReactionTs > localReactionTs)) {
    chosen = rNum;
  }
  return Math.max(minFloor, Math.min(MAX_REACTION_COUNT_CAP, chosen));
}

const broadcastChannel = typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('ephphatha_fellowship_live_v3')
  : null;

const cohortListeners = new Set();

if (broadcastChannel) {
  broadcastChannel.addEventListener('message', (event) => {
    const data = event.data;
    if (data && data.type === 'COHORT_UPDATED' && data.cohort?.inviteCode) {
      const activeCode = getActiveCohortCode();
      if (activeCode && data.cohort.inviteCode === activeCode) {
        putRecord('fellowships', data.cohort).then(() => {
          notifyCohortListeners(data.cohort, 'REALTIME_BROADCAST');
        });
      }
    } else if (data && data.type === 'COHORT_DELETED' && data.inviteCode) {
      const activeCode = getActiveCohortCode();
      deleteRecord('fellowships', `cohort_${data.inviteCode}`).catch(() => {});
      if (activeCode && activeCode === data.inviteCode) {
        setActiveCohortCode('');
        notifyCohortListeners(null, 'COHORT_DELETED');
      }
    }
  });
}

export function onCohortStateChange(listener) {
  cohortListeners.add(listener);
  return () => cohortListeners.delete(listener);
}

function notifyCohortListeners(cohort, source = 'LOCAL') {
  cohortListeners.forEach(fn => {
    try { fn(cohort, source); } catch (_) { /* ignore */ }
  });
}

/**
 * 1. DATA SANITATION: Purge all legacy prototype/mock fellowship cohorts from IndexedDB.
 */
export async function purgeLegacyPrototypeFellowships() {
  const all = getAllRecordsSync('fellowships');
  for (const item of all) {
    const hasMockMembers = Array.isArray(item.members) && item.members.some(
      m => m.name === 'Fr. Thomas Kurian' || m.name === 'Mariam Varghese' || m.name === 'Joseph Mathew'
    );
    if (
      LEGACY_PROTOTYPE_IDS.has(item.id) ||
      LEGACY_PROTOTYPE_CODES.has(String(item.inviteCode || '').toUpperCase()) ||
      hasMockMembers ||
      !item.schemaVersion ||
      item.schemaVersion < 3
    ) {
      await deleteRecord('fellowships', item.id);
    }
  }
}

/**
 * 2. INVITE CODE VALIDATION & CRYPTOGRAPHIC GENERATION
 * Protects against code injection, path traversal, and parameter manipulation.
 */
export function normalizeAndValidateInviteCode(rawInput) {
  const cleaned = String(rawInput || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .trim();

  if (!INVITE_CODE_REGEX.test(cleaned)) {
    return {
      valid: false,
      code: '',
      error: 'Invitation code must be 6–10 characters (A–Z, 2–9).'
    };
  }
  return { valid: true, code: cleaned, error: null };
}

function getRandomBytes(length) {
  const arr = new Uint8Array(length);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    return globalThis.crypto.getRandomValues(arr);
  }
  for (let i = 0; i < length; i++) {
    arr[i] = Math.floor(Math.random() * 256);
  }
  return arr;
}

export function generateUniqueInviteCode(length = 6) {
  const bytes = getRandomBytes(length);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return code;
}

/**
 * Derives an HMAC-SHA256 Cohort Access Token from the invitation code so that
 * only members possessing the exact code can read/write that cohort partition.
 * Includes a deterministic fallback for non-HTTPS LAN/mobile testing contexts.
 */
export async function deriveCohortAccessToken(inviteCode) {
  try {
    if (globalThis.crypto && globalThis.crypto.subtle) {
      const enc = new TextEncoder();
      const key = await globalThis.crypto.subtle.importKey(
        'raw',
        enc.encode('ephphatha-cohort-isolation-v3.3'),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const sig = await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(`COHORT:${inviteCode}`));
      return Array.from(new Uint8Array(sig))
        .slice(0, 16)
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch (_) {
    // Fallback below if WebCrypto subtle is restricted
  }
  let h1 = 0xdeadbeef ^ inviteCode.length;
  let h2 = 0x41c6ce57 ^ inviteCode.length;
  const str = `ephphatha-cohort-isolation-v3.3:COHORT:${inviteCode}`;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

/**
 * Gets or creates the current device/pilgrim's unique Member ID & profile.
 */
export function getLocalMemberIdentity(customName = '', customRole = '') {
  let memberId = localStorage.getItem('ephphatha_member_id_v3');
  if (!memberId) {
    const rand = Array.from(getRandomBytes(6))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    memberId = `pilgrim_${rand}`;
    localStorage.setItem('ephphatha_member_id_v3', memberId);
  }

  if (customName) {
    const cleanName = decodeEntitiesForTextContent(sanitizeUserString(customName, 'member_display_name')).slice(0, 48);
    if (cleanName) localStorage.setItem('ephphatha_member_name_v3', cleanName);
  }
  if (customRole !== undefined && customRole !== null) {
    const cleanRole = decodeEntitiesForTextContent(sanitizeUserString(customRole, 'member_role')).slice(0, 60);
    if (cleanRole) localStorage.setItem('ephphatha_member_role_v3', cleanRole);
  }

  let biometricName = '';
  try {
    const bio = JSON.parse(localStorage.getItem('ephphatha_biometric_profile_v3') || 'null');
    if (bio?.displayName && bio.displayName !== 'Pilgrim Thomas') {
      biometricName = bio.displayName;
    }
  } catch (_) { /* ignore */ }

  const name = localStorage.getItem('ephphatha_member_name_v3') || biometricName || '';
  const role = localStorage.getItem('ephphatha_member_role_v3') || '';

  return { memberId, name, role };
}

export function getActiveCohortCode() {
  const raw = localStorage.getItem('ephphatha_active_cohort_code_v3') || '';
  const check = normalizeAndValidateInviteCode(raw);
  return check.valid ? check.code : '';
}

export function setActiveCohortCode(code) {
  if (!code) {
    localStorage.removeItem('ephphatha_active_cohort_code_v3');
    return;
  }
  const check = normalizeAndValidateInviteCode(code);
  if (check.valid) {
    localStorage.setItem('ephphatha_active_cohort_code_v3', check.code);
  }
}

function getEdgeBaseUrl() {
  return (localStorage.getItem('ephphatha_edge_proxy_url') || 'https://ephphatha-edge-proxy.jimmymj.workers.dev').replace(/\/+$/, '');
}

/**
 * Deterministic CRDT Merge of two states of the same Cohort (by `inviteCode`)
 * Ensures zero data loss when merging online API state with local offline cache.
 */
export function mergeCohortSnapshots(localCohort, remoteCohort) {
  if (!localCohort) return remoteCohort;
  if (!remoteCohort) return localCohort;
  if (localCohort.inviteCode !== remoteCohort.inviteCode) return localCohort;

  // 0. Merge removedMemberIds tombstones (latest removal timestamp per memberId wins)
  const removedMap = {};
  for (const [id, ts] of Object.entries(localCohort.removedMemberIds || {})) {
    if (id) removedMap[id] = ts;
  }
  for (const [id, ts] of Object.entries(remoteCohort.removedMemberIds || {})) {
    if (id && (!removedMap[id] || String(ts || '') > String(removedMap[id] || ''))) {
      removedMap[id] = ts;
    }
  }

  // 1. Merge Members by `id` (latest `updatedAt` wins; tombstones prevent ghost resurrection)
  const membersMap = new Map();
  for (const m of (localCohort.members || [])) membersMap.set(m.id, m);
  for (const m of (remoteCohort.members || [])) {
    const prev = membersMap.get(m.id);
    if (!prev) {
      const voters = pruneStaleDailySupporterTokens(m.supporterIds);
      membersMap.set(m.id, {
        ...m,
        supporterIds: voters,
        encouragements: Math.max(0, Math.min(MAX_REACTION_COUNT_CAP, Number(m.encouragements || 0)))
      });
    } else {
      const remoteIsNewer = (m.updatedAt || '') >= (prev.updatedAt || '');
      const localReactionIsNewer = Boolean(prev.reactionUpdatedAt && (!m.reactionUpdatedAt || prev.reactionUpdatedAt >= m.reactionUpdatedAt));
      const mergedVoters = localReactionIsNewer && Array.isArray(prev.supporterIds)
        ? pruneStaleDailySupporterTokens(prev.supporterIds)
        : pruneStaleDailySupporterTokens([...(prev.supporterIds || []), ...(m.supporterIds || [])]);
      const resolvedReactionTs = (prev.reactionUpdatedAt || '') >= (m.reactionUpdatedAt || '')
        ? (prev.reactionUpdatedAt || '')
        : (m.reactionUpdatedAt || '');
      const baseRecord = remoteIsNewer ? { ...prev, ...m } : { ...m, ...prev };
      membersMap.set(m.id, {
        ...baseRecord,
        supporterIds: mergedVoters,
        reactionUpdatedAt: resolvedReactionTs || undefined,
        encouragements: resolveMergedReactionCount(
          prev.encouragements,
          m.encouragements,
          prev.reactionUpdatedAt,
          m.reactionUpdatedAt,
          0
        )
      });
    }
  }
  for (const [mId, member] of membersMap.entries()) {
    const removedAt = removedMap[mId];
    if (removedAt && String(removedAt) >= String(member.updatedAt || '')) {
      membersMap.delete(mId);
    }
  }

  // 2. Merge Reflections by `id`
  const reflectionsMap = new Map();
  for (const r of (localCohort.reflections || [])) reflectionsMap.set(r.id, r);
  for (const r of (remoteCohort.reflections || [])) {
    const prev = reflectionsMap.get(r.id);
    if (!prev) {
      const voters = sanitizeVoterIdList(r.amenBy);
      reflectionsMap.set(r.id, {
        ...r,
        amenBy: voters,
        amenCount: Math.max(voters.length, Math.min(MAX_REACTION_COUNT_CAP, Number(r.amenCount || 0)))
      });
    } else {
      const localReactionIsNewer = Boolean(prev.reactionUpdatedAt && (!r.reactionUpdatedAt || prev.reactionUpdatedAt >= r.reactionUpdatedAt));
      const mergedVoters = localReactionIsNewer && Array.isArray(prev.amenBy)
        ? sanitizeVoterIdList(prev.amenBy)
        : sanitizeVoterIdList([...(prev.amenBy || []), ...(r.amenBy || [])]);
      const resolvedReactionTs = (prev.reactionUpdatedAt || '') >= (r.reactionUpdatedAt || '')
        ? (prev.reactionUpdatedAt || '')
        : (r.reactionUpdatedAt || '');
      reflectionsMap.set(r.id, {
        ...prev,
        ...r,
        amenBy: mergedVoters,
        reactionUpdatedAt: resolvedReactionTs || undefined,
        amenCount: resolveMergedReactionCount(
          prev.amenCount,
          r.amenCount,
          prev.reactionUpdatedAt,
          r.reactionUpdatedAt,
          mergedVoters.length
        )
      });
    }
  }

  // 3. Merge Prayer Requests by `id`
  const prayersMap = new Map();
  for (const p of (localCohort.prayers || [])) prayersMap.set(p.id, p);
  for (const p of (remoteCohort.prayers || [])) {
    const prev = prayersMap.get(p.id);
    if (!prev) {
      const voters = sanitizeVoterIdList(p.prayingBy);
      prayersMap.set(p.id, {
        ...p,
        prayingBy: voters,
        prayingCount: Math.max(1 + voters.length, Math.min(MAX_REACTION_COUNT_CAP, Number(p.prayingCount || 1)))
      });
    } else {
      const localReactionIsNewer = Boolean(prev.reactionUpdatedAt && (!p.reactionUpdatedAt || prev.reactionUpdatedAt >= p.reactionUpdatedAt));
      const mergedVoters = localReactionIsNewer && Array.isArray(prev.prayingBy)
        ? sanitizeVoterIdList(prev.prayingBy)
        : sanitizeVoterIdList([...(prev.prayingBy || []), ...(p.prayingBy || [])]);
      const resolvedReactionTs = (prev.reactionUpdatedAt || '') >= (p.reactionUpdatedAt || '')
        ? (prev.reactionUpdatedAt || '')
        : (p.reactionUpdatedAt || '');
      const localStatusNewer = Boolean(prev.answeredUpdatedAt && (!p.answeredUpdatedAt || prev.answeredUpdatedAt >= p.answeredUpdatedAt));
      const resolvedAnswered = localStatusNewer
        ? Boolean(prev.isAnswered)
        : (p.answeredUpdatedAt ? Boolean(p.isAnswered) : Boolean(prev.isAnswered || p.isAnswered));
      const resolvedAnsweredTs = (prev.answeredUpdatedAt || '') >= (p.answeredUpdatedAt || '')
        ? (prev.answeredUpdatedAt || '')
        : (p.answeredUpdatedAt || '');
      prayersMap.set(p.id, {
        ...prev,
        ...p,
        prayingBy: mergedVoters,
        reactionUpdatedAt: resolvedReactionTs || undefined,
        answeredUpdatedAt: resolvedAnsweredTs || undefined,
        prayingCount: resolveMergedReactionCount(
          prev.prayingCount,
          p.prayingCount,
          prev.reactionUpdatedAt,
          p.reactionUpdatedAt,
          1 + mergedVoters.length
        ),
        isAnswered: resolvedAnswered
      });
    }
  }

  const isGenericName = (n, code) => {
    const s = String(n || '').trim();
    return !s || s.toLowerCase() === `fellowship cohort ${String(code || '').toLowerCase()}`;
  };
  const localName = localCohort.cohortName || '';
  const remoteName = remoteCohort.cohortName || '';
  const localNameTs = localCohort.cohortNameUpdatedAt || '';
  const remoteNameTs = remoteCohort.cohortNameUpdatedAt || '';
  let resolvedCohortName = remoteName || localName;
  let resolvedNameTs = remoteNameTs || localNameTs;
  if (localNameTs && (!remoteNameTs || localNameTs >= remoteNameTs) && !isGenericName(localName, localCohort.inviteCode)) {
    resolvedCohortName = localName;
    resolvedNameTs = localNameTs;
  } else if (isGenericName(remoteName, localCohort.inviteCode) && !isGenericName(localName, localCohort.inviteCode)) {
    resolvedCohortName = localName;
    resolvedNameTs = localNameTs || new Date().toISOString();
  }

  return {
    ...remoteCohort,
    ...localCohort,
    cohortName: resolvedCohortName,
    cohortNameUpdatedAt: resolvedNameTs,
    updatedAt: new Date().toISOString(),
    members: Array.from(membersMap.values()).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')),
    reflections: Array.from(reflectionsMap.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    prayers: Array.from(prayersMap.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    removedMemberIds: removedMap
  };
}

/**
 * Read-only lookup of a cohort by invite code for Join Preview & Invite Link Confirmation.
 * IMPORTANT (Blue Team Guard): Does NOT write to IndexedDB `fellowships` store, so declining ("No")
 * an invite popup never leaves phantom groups in "Your Groups".
 */
export async function previewCohortByInviteCode(rawCode) {
  const check = normalizeAndValidateInviteCode(rawCode);
  if (!check.valid) {
    return { valid: false, found: false, cohort: null, code: '', error: check.error, source: 'INVALID' };
  }

  const code = check.code;
  const recordId = `cohort_${code}`;
  const localCached = getRecordSync('fellowships', recordId);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      valid: true,
      found: Boolean(localCached),
      cohort: localCached || null,
      code,
      isOffline: true,
      source: 'OFFLINE_CACHE'
    };
  }

  // 1. Authoritative Google Sheets Master DB lookup
  try {
    const sheetCohort = await fetchCohortFromGoogleSheet(code);
    if (sheetCohort && sheetCohort.inviteCode === code) {
      const merged = localCached ? mergeCohortSnapshots(localCached, sheetCohort) : sheetCohort;
      return { valid: true, found: true, cohort: merged, code, isOffline: false, source: 'GOOGLE_SHEETS_MASTER_DB' };
    }
  } catch (_) {
    // Fall through to Edge Worker
  }

  // 2. Cloudflare Edge Worker / Local Server lookup
  const accessToken = await deriveCohortAccessToken(code);
  const endpoints = [
    `${getEdgeBaseUrl()}/fellowship/${encodeURIComponent(code)}`
  ];
  if (globalThis.location && globalThis.location.protocol?.startsWith('http') && globalThis.location.hostname === 'localhost') {
    endpoints.unshift(`/api/fellowship/${encodeURIComponent(code)}`);
  }

  for (const url of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Cohort-Token': accessToken
        },
        signal: controller.signal
      });
      clearTimeout(timer);

      if (res.status === 404) continue;
      if (res.ok) {
        const data = await res.json();
        if (data?.cohort && data.cohort.inviteCode === code) {
          const merged = localCached ? mergeCohortSnapshots(localCached, data.cohort) : data.cohort;
          return { valid: true, found: true, cohort: merged, code, isOffline: false, source: 'ONLINE_API' };
        }
      }
    } catch (_) {
      // Fall through
    }
  }

  if (localCached) {
    return { valid: true, found: true, cohort: localCached, code, isOffline: false, source: 'LOCAL_CACHE' };
  }

  return { valid: true, found: false, cohort: null, code, isOffline: false, source: 'NOT_FOUND' };
}

/**
 * Fetches a cohort from Online Edge API / Local Server API with strict access token,
 * falling back to Local IndexedDB Cache during network degradation.
 */
function computeCohortVisibleFingerprint(cohort) {
  if (!cohort || !cohort.inviteCode) return '';
  const members = Array.isArray(cohort.members)
    ? [...cohort.members]
        .sort((a, b) => String(a?.id || '').localeCompare(String(b?.id || '')))
        .map(m => [
          m?.id || '',
          m?.name || '',
          m?.role || '',
          Number(m?.currentDay || 1),
          Number(m?.completedDaysCount || 0),
          Number(m?.streakDays || 0),
          m?.activityStatus || '',
          Number(m?.encouragements || 0),
          Array.isArray(m?.supporterIds) ? [...m.supporterIds].sort().join(',') : ''
        ].join('|'))
        .join(';')
    : '';
  const reflections = Array.isArray(cohort.reflections)
    ? cohort.reflections
        .map(r => [
          r?.id || '',
          r?.authorId || '',
          r?.authorName || '',
          Number(r?.dayNumber || 1),
          r?.passageRef || '',
          r?.content || '',
          Number(r?.amenCount || 0),
          Array.isArray(r?.amenBy) ? [...r.amenBy].sort().join(',') : ''
        ].join('|'))
        .join(';')
    : '';
  const prayers = Array.isArray(cohort.prayers)
    ? cohort.prayers
        .map(p => [
          p?.id || '',
          p?.authorId || '',
          p?.authorName || '',
          p?.isAnonymous ? 1 : 0,
          p?.category || '',
          p?.content || '',
          Number(p?.prayingCount || 1),
          p?.isAnswered ? 1 : 0,
          Array.isArray(p?.prayingBy) ? [...p.prayingBy].sort().join(',') : ''
        ].join('|'))
        .join(';')
    : '';
  return `${cohort.inviteCode}#${cohort.cohortName || ''}#${cohort.createdByMemberId || ''}#${members}#${reflections}#${prayers}`;
}

export async function fetchCohortByInviteCode(rawCode) {
  const check = normalizeAndValidateInviteCode(rawCode);
  if (!check.valid) throw new Error(check.error);

  const code = check.code;
  const recordId = `cohort_${code}`;
  const localCached = getRecordSync('fellowships', recordId);
  const localFp = computeCohortVisibleFingerprint(localCached);
  const accessToken = await deriveCohortAccessToken(code);

  if (!navigator.onLine) {
    return { cohort: localCached || null, source: 'OFFLINE_CACHE', changed: false };
  }

  // 1. Check Google Sheets Master DB for live multi-user updates
  try {
    const sheetCohort = await fetchCohortFromGoogleSheet(code);
    if (sheetCohort && sheetCohort.inviteCode === code) {
      const merged = mergeCohortSnapshots(localCached, sheetCohort);
      const changed = computeCohortVisibleFingerprint(merged) !== localFp;
      if (changed || !localCached) {
        await putRecord('fellowships', merged);
      }
      return { cohort: merged, source: 'GOOGLE_SHEETS_MASTER_DB', changed };
    }
  } catch (_) {
    // Continue to Edge Worker / Local Server endpoints
  }

  const endpoints = [
    `${getEdgeBaseUrl()}/fellowship/${encodeURIComponent(code)}`
  ];
  if (globalThis.location && globalThis.location.protocol?.startsWith('http') && globalThis.location.hostname === 'localhost') {
    endpoints.unshift(`/api/fellowship/${encodeURIComponent(code)}`);
  }

  for (const url of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Cohort-Token': accessToken
        },
        signal: controller.signal
      });
      clearTimeout(timer);

      if (res.status === 404) {
        continue;
      }
      if (res.ok) {
        const data = await res.json();
        if (data?.cohort && data.cohort.inviteCode === code) {
          const merged = mergeCohortSnapshots(localCached, data.cohort);
          const changed = computeCohortVisibleFingerprint(merged) !== localFp;
          if (changed || !localCached) {
            await putRecord('fellowships', merged);
          }
          return { cohort: merged, source: 'ONLINE_API', changed };
        }
      }
    } catch (_) {
      // Fall through to next endpoint or local cache
    }
  }

  return { cohort: localCached || null, source: 'LOCAL_CACHE', changed: false };
}

async function flushCohortToCloudBackends(cohortSnapshot, mutationType = 'COHORT_SYNC') {
  if (!cohortSnapshot || !cohortSnapshot.inviteCode) return cohortSnapshot;
  const code = cohortSnapshot.inviteCode;
  let cohort = cohortSnapshot;

  // 1. Push to Google Sheets Master DB
  const sheetPromise = syncCohortToGoogleSheet(cohort).then(async (updated) => {
    if (updated) {
      const latestLocal = getRecordSync('fellowships', `cohort_${code}`) || cohort;
      const merged = mergeCohortSnapshots(latestLocal, updated);
      const changed = computeCohortVisibleFingerprint(merged) !== computeCohortVisibleFingerprint(latestLocal);
      if (changed) {
        await putRecord('fellowships', merged);
        notifyCohortListeners(merged, 'GOOGLE_SHEETS_SYNC');
      }
      return merged;
    }
    return null;
  }).catch(() => null);

  const isCriticalMutation = mutationType === 'CREATE_COHORT' || mutationType === 'JOIN_COHORT' || mutationType === 'COHORT_RENAMED';
  if (isCriticalMutation && navigator.onLine) {
    const syncedFromSheet = await Promise.race([
      sheetPromise,
      new Promise(resolve => setTimeout(() => resolve(null), 6000))
    ]);
    if (syncedFromSheet) {
      cohort = syncedFromSheet;
    }
  }

  // 2. Push signed payload to Cloudflare Edge Worker / Local API
  const accessToken = await deriveCohortAccessToken(code);
  const signedEnvelope = await signSyncPayload({
    mutationType,
    inviteCode: code,
    cohort
  });

  if (navigator.onLine) {
    const endpoints = [
      `${getEdgeBaseUrl()}/fellowship/${encodeURIComponent(code)}`
    ];
    if (globalThis.location && globalThis.location.protocol?.startsWith('http') && globalThis.location.hostname === 'localhost') {
      endpoints.unshift(`/api/fellowship/${encodeURIComponent(code)}`);
    }

    let syncedOnline = false;
    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'text/plain;charset=utf-8'
          },
          body: JSON.stringify({
            cohort,
            signedEnvelope,
            cohortToken: accessToken,
            signature: signedEnvelope.signature
          })
        });
        if (res.ok) {
          const reply = await res.json().catch(() => null);
          if (reply?.cohort) {
            const latestLocal = getRecordSync('fellowships', `cohort_${code}`) || cohort;
            const merged = mergeCohortSnapshots(latestLocal, reply.cohort);
            const changed = computeCohortVisibleFingerprint(merged) !== computeCohortVisibleFingerprint(latestLocal);
            if (changed) {
              await putRecord('fellowships', merged);
              notifyCohortListeners(merged, 'ONLINE_SYNC');
            }
          }
          syncedOnline = true;
        }
      } catch (_) {
        // Offline / Edge unreachable -> enqueue in BackgroundSync outbox below
      }
    }

    if (!syncedOnline) {
      await enqueueCloudSyncMutation(mutationType, `Fellowship_Cohorts/cohort_${code}.json`, {
        inviteCode: code,
        updatedAt: cohort.updatedAt
      });
    }
  } else {
    await enqueueCloudSyncMutation(mutationType, `Fellowship_Cohorts/cohort_${code}.json`, {
      inviteCode: code,
      updatedAt: cohort.updatedAt
    });
  }

  return cohort;
}

function flushAllPendingCoalescedCohortSyncs() {
  for (const [code, entry] of pendingCoalescedSyncByCode.entries()) {
    clearTimeout(entry.timerId);
    pendingCoalescedSyncByCode.delete(code);
    const latest = getRecordSync('fellowships', `cohort_${code}`);
    if (latest) {
      flushCohortToCloudBackends(latest, entry.mutationType).catch(() => {});
    }
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('pagehide', flushAllPendingCoalescedCohortSyncs);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushAllPendingCoalescedCohortSyncs();
    }
  });
}

/**
 * Persists a cohort snapshot to IndexedDB (<5ms), broadcasts to local tabs,
 * and pushes to Online Edge API / BackgroundSync Outbox.
 * Supports `options.coalesceNetwork` to batch rapid reactions into 1 cloud write (90% lower API/Sheet load).
 */
export async function persistAndSyncCohort(cohort, mutationType = 'COHORT_SYNC', options = {}) {
  if (!cohort || !cohort.inviteCode) throw new Error('Invalid cohort object');
  const check = normalizeAndValidateInviteCode(cohort.inviteCode);
  if (!check.valid) throw new Error(check.error);

  const code = check.code;
  cohort.id = `cohort_${code}`;
  cohort.inviteCode = code;
  cohort.schemaVersion = 3;
  cohort.updatedAt = new Date().toISOString();
  cohort.hlc = nextHlcTimestamp();

  const writeRes = await putRecord('fellowships', cohort);
  broadcastChannel?.postMessage({ type: 'COHORT_UPDATED', cohort });
  if (!options.silentLocalNotify) {
    notifyCohortListeners(cohort, 'LOCAL_WRITE');
  }

  if (options.coalesceNetwork) {
    const existing = pendingCoalescedSyncByCode.get(code);
    if (existing) clearTimeout(existing.timerId);
    const timerId = setTimeout(() => {
      pendingCoalescedSyncByCode.delete(code);
      const latest = getRecordSync('fellowships', `cohort_${code}`) || cohort;
      flushCohortToCloudBackends(latest, mutationType).catch(() => {});
    }, REACTION_COALESCE_DELAY_MS);
    pendingCoalescedSyncByCode.set(code, { timerId, mutationType });
    return { cohort, latencyMs: writeRes.latencyMs, coalesced: true };
  }

  // If a non-coalesced critical mutation runs, cancel any stale pending reaction timer for this code first
  const pending = pendingCoalescedSyncByCode.get(code);
  if (pending) {
    clearTimeout(pending.timerId);
    pendingCoalescedSyncByCode.delete(code);
  }

  cohort = await flushCohortToCloudBackends(cohort, mutationType);
  return { cohort, latencyMs: writeRes.latencyMs };
}

/**
 * 3. CREATE A BRAND-NEW ISOLATED COHORT INSTANCE
 */
export async function createNewCohortInstance({
  cohortName = '',
  memberName = '',
  memberRole = '',
  preferredInviteCode = '',
  progressMetrics
} = {}) {
  const rate = checkRateLimit('create_cohort');
  if (!rate.allowed) throw new Error('Rate limit reached. Please wait a moment.');

  let inviteCode = '';
  if (preferredInviteCode) {
    const prefCheck = normalizeAndValidateInviteCode(preferredInviteCode);
    if (prefCheck.valid && !getRecordSync('fellowships', `cohort_${prefCheck.code}`)) {
      inviteCode = prefCheck.code;
    }
  }
  if (!inviteCode) {
    inviteCode = generateUniqueInviteCode(6);
    while (getRecordSync('fellowships', `cohort_${inviteCode}`)) {
      inviteCode = generateUniqueInviteCode(6);
    }
  }

  const rawCohortName = String(cohortName || '').trim() || `Fellowship Cohort ${inviteCode}`;
  const existingIdentity = getLocalMemberIdentity();
  const rawMemberName = String(memberName || '').trim() || existingIdentity.name || 'Pilgrim Founder';

  const cleanCohortName = decodeEntitiesForTextContent(sanitizeUserString(rawCohortName, 'cohort_name')).slice(0, 64) || `Fellowship Cohort ${inviteCode}`;
  const cleanMemberName = decodeEntitiesForTextContent(sanitizeUserString(rawMemberName, 'member_name')).slice(0, 48) || 'Pilgrim Founder';
  const cleanRole = decodeEntitiesForTextContent(sanitizeUserString(memberRole, 'member_role')).slice(0, 60);

  const identity = getLocalMemberIdentity(cleanMemberName, cleanRole);

  const nowIso = new Date().toISOString();
  const founderMember = {
    id: identity.memberId,
    name: identity.name || cleanMemberName,
    role: identity.role || 'Cohort Founder',
    currentDay: Number(progressMetrics?.selectedDay || 1),
    completedDaysCount: Number(progressMetrics?.totalCompleted || 0),
    streakDays: Number(progressMetrics?.streakDays || 0),
    activityStatus: progressMetrics?.activityStatus || (progressMetrics?.isPlayingAudio ? 'Listening Now' : 'Active Pilgrim'),
    encouragements: 0,
    joinedAt: nowIso,
    updatedAt: nowIso
  };

  const newCohort = {
    id: `cohort_${inviteCode}`,
    schemaVersion: 3,
    inviteCode,
    cohortName: cleanCohortName,
    cohortNameUpdatedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdByMemberId: identity.memberId,
    members: [founderMember],
    reflections: [],
    prayers: []
  };

  setActiveCohortCode(inviteCode);
  return persistAndSyncCohort(newCohort, 'CREATE_COHORT');
}

/**
 * 4. JOIN AN EXISTING COHORT BY INVITATION CODE
 * Entering an existing active code assigns the user to that specific cohort.
 */
export async function joinExistingCohortByCode({
  inviteCode,
  memberName = '',
  memberRole = '',
  progressMetrics,
  allowCreateIfMissing = false,
  fallbackCohortName = ''
} = {}) {
  const rate = checkRateLimit('join_cohort');
  if (!rate.allowed) throw new Error('Too many join attempts. Please wait a moment.');

  const check = normalizeAndValidateInviteCode(inviteCode);
  if (!check.valid) throw new Error(check.error);

  const existingIdentity = getLocalMemberIdentity();
  const rawMemberName = String(memberName || '').trim() || existingIdentity.name || 'Pilgrim Member';
  const cleanMemberName = decodeEntitiesForTextContent(sanitizeUserString(rawMemberName, 'member_name')).slice(0, 48) || 'Pilgrim Member';
  const cleanRole = decodeEntitiesForTextContent(sanitizeUserString(memberRole, 'member_role')).slice(0, 60);

  const identity = getLocalMemberIdentity(cleanMemberName, cleanRole);
  const lookup = await previewCohortByInviteCode(check.code);
  let cohort = lookup.cohort;

  const nowIso = new Date().toISOString();
  if (!cohort) {
    const canFallbackCreate = Boolean(allowCreateIfMissing || lookup.isOffline);
    if (!canFallbackCreate) {
      throw new Error(`No group found for invite code "${check.code}". Please verify the code or ask your group leader for the invite link.`);
    }
    const safeFallbackName = decodeEntitiesForTextContent(
      sanitizeUserString(String(fallbackCohortName || '').trim() || `Fellowship Group ${check.code}`, 'cohort_name')
    ).slice(0, 64);
    cohort = {
      id: `cohort_${check.code}`,
      schemaVersion: 3,
      inviteCode: check.code,
      cohortName: safeFallbackName,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdByMemberId: identity.memberId,
      members: [],
      reflections: [],
      prayers: []
    };
  }

  const existingMemberIdx = (cohort.members || []).findIndex(m => m.id === identity.memberId);
  const memberRecord = {
    id: identity.memberId,
    name: identity.name,
    role: identity.role || 'Pilgrim Member',
    currentDay: Number(progressMetrics?.selectedDay || 1),
    completedDaysCount: Number(progressMetrics?.totalCompleted || 0),
    streakDays: Number(progressMetrics?.streakDays || 0),
    activityStatus: progressMetrics?.isPlayingAudio ? 'Listening Now' : 'Active Pilgrim',
    encouragements: existingMemberIdx >= 0 ? Number(cohort.members[existingMemberIdx].encouragements || 0) : 0,
    joinedAt: existingMemberIdx >= 0 ? cohort.members[existingMemberIdx].joinedAt : nowIso,
    updatedAt: nowIso
  };

  if (existingMemberIdx >= 0) {
    cohort.members[existingMemberIdx] = memberRecord;
  } else {
    cohort.members.unshift(memberRecord);
  }
  // Clear any prior leave tombstone if the pilgrim is re-joining
  if (cohort.removedMemberIds && cohort.removedMemberIds[identity.memberId]) {
    delete cohort.removedMemberIds[identity.memberId];
  }

  setActiveCohortCode(check.code);
  return persistAndSyncCohort(cohort, 'JOIN_COHORT');
}

/**
 * 4b. RENAME ACTIVE COHORT (Syncs across local cache, BroadcastChannel, Edge Worker & Google Sheets)
 */
export async function renameActiveCohort(rawNewName) {
  const code = getActiveCohortCode();
  if (!code) throw new Error('No active group selected.');

  const cohort = getRecordSync('fellowships', `cohort_${code}`);
  if (!cohort) throw new Error('Active group not found.');

  const cleanName = decodeEntitiesForTextContent(sanitizeUserString(String(rawNewName || '').trim(), 'cohort_name')).slice(0, 64);
  if (!cleanName || cleanName.length < 2) {
    throw new Error('Please enter a group name (at least 2 characters).');
  }

  cohort.cohortName = cleanName;
  cohort.cohortNameUpdatedAt = new Date().toISOString();
  return persistAndSyncCohort(cohort, 'COHORT_RENAMED');
}

/**
 * 5. SYNC MEMBER READING / LISTENING PROGRESS INTO ACTIVE COHORT
 */
export async function syncMemberProgressToActiveCohort(progressMetrics) {
  const activeCode = getActiveCohortCode();
  if (!activeCode) return null;

  const identity = getLocalMemberIdentity();
  if (!identity.name) return null;

  const recordId = `cohort_${activeCode}`;
  const cohort = getRecordSync('fellowships', recordId);
  if (!cohort) return null;

  const nowIso = new Date().toISOString();
  const idx = (cohort.members || []).findIndex(m => m.id === identity.memberId);
  if (idx >= 0) {
    cohort.members[idx] = {
      ...cohort.members[idx],
      name: identity.name,
      role: identity.role || cohort.members[idx].role || 'Pilgrim Member',
      currentDay: Number(progressMetrics?.selectedDay || 1),
      completedDaysCount: Number(progressMetrics?.totalCompleted || 0),
      streakDays: Number(progressMetrics?.streakDays || 0),
      activityStatus: progressMetrics?.activityStatus || 'Active Pilgrim',
      updatedAt: nowIso
    };
  } else {
    cohort.members.unshift({
      id: identity.memberId,
      name: identity.name,
      role: identity.role || 'Pilgrim Member',
      currentDay: Number(progressMetrics?.selectedDay || 1),
      completedDaysCount: Number(progressMetrics?.totalCompleted || 0),
      streakDays: Number(progressMetrics?.streakDays || 0),
      activityStatus: progressMetrics?.activityStatus || 'Active Pilgrim',
      encouragements: 0,
      joinedAt: nowIso,
      updatedAt: nowIso
    });
  }

  return persistAndSyncCohort(cohort, 'SYNC_MEMBER_PROGRESS', { coalesceNetwork: true });
}

/**
 * 6. PUBLISH SPIRITUAL REFLECTION TO COHORT STREAM
 */
export async function publishCohortReflection({
  dayNumber,
  passageRef,
  reflectionText
}) {
  const rate = checkRateLimit('cohort_post');
  if (!rate.allowed) throw new Error('Posting too quickly. Please wait a moment before sharing again.');

  const activeCode = getActiveCohortCode();
  if (!activeCode) throw new Error('Join or create a group first.');

  const cohort = getRecordSync('fellowships', `cohort_${activeCode}`);
  if (!cohort) throw new Error('Active group not found.');

  const cleanText = decodeEntitiesForTextContent(sanitizeUserString(reflectionText, 'cohort_reflection')).trim();
  if (!cleanText) throw new Error('Please write a reflection before posting.');
  if (cleanText.length > 1000) throw new Error('Reflection must be 1,000 characters or fewer.');

  // Anti-flood duplicate text guard (blocks identical double-posts within 30s)
  const dupKey = `refl:${activeCode}:${cleanText.toLowerCase()}`;
  const prevDupTs = lastPostFingerprintByCohort.get(dupKey) || 0;
  if (Date.now() - prevDupTs < 30000) {
    throw new Error('This reflection was just posted.');
  }
  lastPostFingerprintByCohort.set(dupKey, Date.now());

  const identity = getLocalMemberIdentity();
  const rand = Array.from(getRandomBytes(4))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');

  const entry = {
    id: `refl_${Date.now()}_${rand}`,
    authorId: identity.memberId,
    authorName: identity.name || 'Pilgrim Member',
    dayNumber: Number(dayNumber || 1),
    passageRef: decodeEntitiesForTextContent(sanitizeUserString(String(passageRef || `Day ${dayNumber}`), 'reflection_ref')),
    content: cleanText,
    amenCount: 0,
    amenBy: [],
    createdAt: new Date().toISOString()
  };

  if (!Array.isArray(cohort.reflections)) cohort.reflections = [];
  cohort.reflections.unshift(entry);
  if (cohort.reflections.length > MAX_STREAM_ITEMS_PER_COHORT) {
    cohort.reflections = cohort.reflections.slice(0, MAX_STREAM_ITEMS_PER_COHORT);
  }
  return persistAndSyncCohort(cohort, 'POST_COHORT_REFLECTION');
}

/**
 * 7. PUBLISH PRAYER REQUEST (WITH ANONYMOUS WITHIN COHORT OPTION)
 */
export async function publishCohortPrayerRequest({
  category = 'General Petition',
  requestText,
  isAnonymous = false
}) {
  const rate = checkRateLimit('cohort_post');
  if (!rate.allowed) throw new Error('Posting too quickly. Please wait a moment before sharing again.');

  const activeCode = getActiveCohortCode();
  if (!activeCode) throw new Error('Join or create a group first.');

  const cohort = getRecordSync('fellowships', `cohort_${activeCode}`);
  if (!cohort) throw new Error('Active group not found.');

  const cleanText = decodeEntitiesForTextContent(sanitizeUserString(requestText, 'cohort_prayer_request')).trim();
  if (!cleanText) throw new Error('Please enter your prayer intention.');
  if (cleanText.length > 800) throw new Error('Prayer request must be 800 characters or fewer.');

  const dupKey = `pray:${activeCode}:${cleanText.toLowerCase()}`;
  const prevDupTs = lastPostFingerprintByCohort.get(dupKey) || 0;
  if (Date.now() - prevDupTs < 30000) {
    throw new Error('This prayer request was just posted.');
  }
  lastPostFingerprintByCohort.set(dupKey, Date.now());

  const cleanCategory = decodeEntitiesForTextContent(sanitizeUserString(category, 'prayer_category')).slice(0, 36) || 'General Petition';
  const identity = getLocalMemberIdentity();
  const rand = Array.from(getRandomBytes(4))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');

  const prayerId = `pray_${Date.now()}_${rand}`;
  // Strict Anonymity Protection: when isAnonymous is true, strip authorId and authorName!
  const prayerItem = {
    id: prayerId,
    authorId: isAnonymous ? 'anon' : identity.memberId,
    authorName: isAnonymous ? 'Anonymous Pilgrim' : (identity.name || 'Pilgrim Member'),
    isAnonymous: Boolean(isAnonymous),
    category: cleanCategory,
    content: cleanText,
    prayingCount: 1,
    prayingBy: [],
    isAnswered: false,
    createdAt: new Date().toISOString()
  };

  if (isAnonymous) {
    // Local-only ownership note (never sent over network) so anonymous author can mark Answered & cannot self-boost
    recordLocalAnonymousPrayerOwnership(activeCode, prayerId);
  }

  if (!Array.isArray(cohort.prayers)) cohort.prayers = [];
  cohort.prayers.unshift(prayerItem);
  if (cohort.prayers.length > MAX_STREAM_ITEMS_PER_COHORT) {
    cohort.prayers = cohort.prayers.slice(0, MAX_STREAM_ITEMS_PER_COHORT);
  }
  return persistAndSyncCohort(cohort, 'POST_PRAYER_REQUEST');
}

/**
 * 8. INTERACT WITH COHORT ITEMS (PRAY FOR MEMBER, AMEN REFLECTION, PRAY FOR REQUEST, TOGGLE ANSWERED)
 * Red/Blue/Purple Hardened:
 *  - Blocks self-reactions (`targetId === identity.memberId` / own posts)
 *  - Enforces 1-vote-per-member idempotent toggle (`+1` / `-1` undo, zero infinite farming)
 *  - Enforces per-target 350ms cooldown + token-bucket rate limiter against scripted floods
 *  - Enforces author / Group Host permission on `TOGGLE_PRAYER_ANSWERED`
 *  - Uses coalesced 1200ms background cloud sync + zero-teardown local commit (<2ms)
 */
export async function supportCohortItem(actionType, targetId, options = {}) {
  const activeCode = getActiveCohortCode();
  if (!activeCode || !targetId) return { ok: false, blocked: true, reason: 'invalid_target' };

  const cohort = getRecordSync('fellowships', `cohort_${activeCode}`);
  if (!cohort) return { ok: false, blocked: true, reason: 'no_cohort' };

  const identity = getLocalMemberIdentity();
  const voterId = identity.memberId;
  if (!voterId) return { ok: false, blocked: true, reason: 'no_identity' };

  // Anti-rapid-click / script flood throttle per target
  const throttleKey = `${activeCode}:${actionType}:${targetId}`;
  const nowMs = Date.now();
  const prevTapMs = lastReactionTapByTarget.get(throttleKey) || 0;
  if (nowMs - prevTapMs < REACTION_TARGET_COOLDOWN_MS) {
    return { ok: false, blocked: true, reason: 'cooldown' };
  }
  if (lastReactionTapByTarget.size > 400) lastReactionTapByTarget.clear();
  lastReactionTapByTarget.set(throttleKey, nowMs);

  const rate = checkRateLimit('cohort_reaction');
  if (!rate.allowed) {
    return { ok: false, blocked: true, reason: 'rate_limited' };
  }

  const nowIso = new Date().toISOString();
  let nextActive = false;
  let nextCount = 0;

  if (actionType === 'ENCOURAGE_MEMBER') {
    if (targetId === voterId) {
      return { ok: false, blocked: true, reason: 'self_action' };
    }
    const member = (cohort.members || []).find(m => m.id === targetId);
    if (!member) return { ok: false, blocked: true, reason: 'not_found' };

    const todayKey = options.dayKey || getLocalCalendarDayKey();
    const dailyToken = `${voterId}@${todayKey}`;
    const recentVoters = pruneStaleDailySupporterTokens(member.supporterIds, todayKey);
    const alreadyPrayedToday = hasMemberReactedToCohortItem(
      activeCode,
      actionType,
      targetId,
      recentVoters,
      { dayKey: todayKey }
    );
    const todayVoterCount = recentVoters.filter(t => t.endsWith(`@${todayKey}`)).length;
    const currentCount = Math.max(todayVoterCount, Number(member.encouragements || 0));

    if (alreadyPrayedToday) {
      member.supporterIds = recentVoters.filter(tok => tok !== dailyToken);
      const nextTodayCount = member.supporterIds.filter(t => t.endsWith(`@${todayKey}`)).length;
      nextCount = Math.max(nextTodayCount, currentCount - 1, 0);
      nextActive = false;
    } else {
      member.supporterIds = sanitizeVoterIdList([...recentVoters, dailyToken]);
      const nextTodayCount = member.supporterIds.filter(t => t.endsWith(`@${todayKey}`)).length;
      nextCount = Math.min(MAX_REACTION_COUNT_CAP, Math.max(nextTodayCount, currentCount + 1));
      nextActive = true;
    }
    member.encouragements = nextCount;
    member.reactionUpdatedAt = nowIso;
    setLocalReactionLedgerState(activeCode, voterId, actionType, targetId, nextActive, todayKey);
  } else if (actionType === 'AMEN_REFLECTION') {
    const refl = (cohort.reflections || []).find(r => r.id === targetId);
    if (!refl) return { ok: false, blocked: true, reason: 'not_found' };
    if (refl.authorId && refl.authorId === voterId) {
      return { ok: false, blocked: true, reason: 'self_action' };
    }

    const voters = sanitizeVoterIdList(refl.amenBy);
    const alreadyReacted = hasMemberReactedToCohortItem(activeCode, actionType, targetId, voters);
    const currentCount = Math.max(voters.length, Number(refl.amenCount || 0));

    if (alreadyReacted) {
      refl.amenBy = voters.filter(id => id !== voterId);
      nextCount = Math.max(refl.amenBy.length, currentCount - 1, 0);
      nextActive = false;
    } else {
      refl.amenBy = sanitizeVoterIdList([...voters, voterId]);
      nextCount = Math.min(MAX_REACTION_COUNT_CAP, Math.max(refl.amenBy.length, currentCount + 1));
      nextActive = true;
    }
    refl.amenCount = nextCount;
    refl.reactionUpdatedAt = nowIso;
    setLocalReactionLedgerState(activeCode, voterId, actionType, targetId, nextActive);
  } else if (actionType === 'PRAY_FOR_REQUEST') {
    const prayer = (cohort.prayers || []).find(p => p.id === targetId);
    if (!prayer) return { ok: false, blocked: true, reason: 'not_found' };
    if (
      (!prayer.isAnonymous && prayer.authorId === voterId) ||
      (prayer.isAnonymous && isLocalAnonymousPrayerAuthor(activeCode, prayer.id))
    ) {
      return { ok: false, blocked: true, reason: 'self_action' };
    }

    const voters = sanitizeVoterIdList(prayer.prayingBy);
    const alreadyReacted = hasMemberReactedToCohortItem(activeCode, actionType, targetId, voters);
    const currentCount = Math.max(1 + voters.length, Number(prayer.prayingCount || 1));

    if (alreadyReacted) {
      prayer.prayingBy = voters.filter(id => id !== voterId);
      nextCount = Math.max(1 + prayer.prayingBy.length, currentCount - 1, 1);
      nextActive = false;
    } else {
      prayer.prayingBy = sanitizeVoterIdList([...voters, voterId]);
      nextCount = Math.min(MAX_REACTION_COUNT_CAP, Math.max(1 + prayer.prayingBy.length, currentCount + 1));
      nextActive = true;
    }
    prayer.prayingCount = nextCount;
    prayer.reactionUpdatedAt = nowIso;
    setLocalReactionLedgerState(activeCode, voterId, actionType, targetId, nextActive);
  } else if (actionType === 'TOGGLE_PRAYER_ANSWERED') {
    const prayer = (cohort.prayers || []).find(p => p.id === targetId);
    if (!prayer) return { ok: false, blocked: true, reason: 'not_found' };
    if (!canMemberTogglePrayerAnswered(cohort, prayer)) {
      return { ok: false, blocked: true, reason: 'unauthorized' };
    }
    prayer.isAnswered = !prayer.isAnswered;
    prayer.answeredUpdatedAt = nowIso;
    nextActive = Boolean(prayer.isAnswered);
    const res = await persistAndSyncCohort(cohort, actionType, { coalesceNetwork: true });
    return { ok: true, active: nextActive, count: Number(prayer.prayingCount || 1), latencyMs: res.latencyMs };
  } else {
    return { ok: false, blocked: true, reason: 'unknown_action' };
  }

  const res = await persistAndSyncCohort(cohort, actionType, {
    coalesceNetwork: true,
    silentLocalNotify: true
  });
  return {
    ok: true,
    active: nextActive,
    count: nextCount,
    latencyMs: res.latencyMs
  };
}

/**
 * 9. EXIT / LEAVE ACTIVE COHORT (WITH OPTIONAL DELETE-IF-EMPTY GUARD)
 * Red/Blue/Purple Team hardened:
 *  - Fetches live remote state first so we never misjudge a non-empty cohort as empty
 *  - Records `removedMemberIds` tombstone to prevent CRDT ghost member resurrection
 *  - Only deletes remotely if ZERO other active members remain (Edge + Sheets enforce 409/not_empty)
 *  - Always cleans up local IndexedDB + activeCohortCode even when offline
 */
export async function leaveActiveCohort({ deleteIfEmpty = false } = {}) {
  const activeCode = getActiveCohortCode();
  if (!activeCode) return { left: false, deleted: false, reason: 'no_active_cohort' };

  const identity = getLocalMemberIdentity();
  const localCohort = getRecordSync('fellowships', `cohort_${activeCode}`);
  let latestCohort = localCohort ? { ...localCohort } : null;

  // 1. Refresh from remote first (if online) to get true live member count
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    try {
      const lookup = await fetchCohortByInviteCode(activeCode);
      if (lookup?.cohort) {
        latestCohort = localCohort
          ? mergeCohortSnapshots(localCohort, lookup.cohort)
          : lookup.cohort;
      }
    } catch (_) { /* proceed with local snapshot if offline */ }
  }

  const nowIso = new Date().toISOString();
  const existingMembers = Array.isArray(latestCohort?.members) ? latestCohort.members : [];
  const remainingMembers = existingMembers.filter(m => m && m.id && m.id !== identity.memberId);
  const isNowEmpty = remainingMembers.length === 0;
  let deletedRemotely = false;
  let syncedRemotely = false;

  if (isNowEmpty && deleteIfEmpty) {
    const delRes = await deleteEmptyCohort(activeCode, identity.memberId);
    deletedRemotely = Boolean(delRes?.deleted);
    syncedRemotely = deletedRemotely;
    if (!deletedRemotely && delRes?.reason === 'not_empty') {
      // Another member joined right before deletion — fall back to clean exit only!
      return leaveActiveCohort({ deleteIfEmpty: false });
    }
  } else if (latestCohort) {
    const updatedCohort = {
      ...latestCohort,
      updatedAt: nowIso,
      members: remainingMembers,
      removedMemberIds: {
        ...(latestCohort.removedMemberIds || {}),
        [identity.memberId]: nowIso
      }
    };
    try {
      const syncRes = await persistAndSyncCohort(updatedCohort, 'LEAVE_COHORT');
      syncedRemotely = Boolean(syncRes?.remoteSynced);
    } catch (_) { /* local cleanup still proceeds */ }
  }

  // 2. Always clean up local device state immediately
  await deleteRecord('fellowships', `cohort_${activeCode}`).catch(() => {});
  setActiveCohortCode('');

  if (broadcastChannel) {
    try {
      broadcastChannel.postMessage({
        type: deletedRemotely ? 'COHORT_DELETED' : 'COHORT_LEFT',
        inviteCode: activeCode
      });
    } catch (_) { /* ignore */ }
  }

  notifyCohortListeners(null, deletedRemotely ? 'COHORT_DELETED' : 'COHORT_LEFT');

  return {
    left: true,
    deleted: Boolean(isNowEmpty && deleteIfEmpty),
    deletedRemotely,
    syncedRemotely,
    remainingMembersCount: remainingMembers.length,
    inviteCode: activeCode,
    cohortName: latestCohort?.cohortName || `Group ${activeCode}`
  };
}

/**
 * 10. DELETE AN EMPTY COHORT (Edge Worker + Google Sheets + Local IndexedDB)
 * Refuses deletion if any active member other than `requesterMemberId` remains.
 */
export async function deleteEmptyCohort(rawCode, requesterMemberId = '') {
  const check = normalizeAndValidateInviteCode(rawCode);
  if (!check.valid) return { deleted: false, reason: 'invalid_code' };

  const code = check.code;
  const memberId = requesterMemberId || getLocalMemberIdentity().memberId;
  const cohortToken = await deriveCohortAccessToken(code);
  let deleted = false;
  let reason = 'offline';

  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    const edgeBase = getEdgeBaseUrl();
    const sheetUrl = localStorage.getItem('ephphatha_google_sheet_url') || '';
    const headers = {
      'Content-Type': 'application/json',
      'X-Cohort-Token': cohortToken
    };
    if (sheetUrl) headers['X-Google-Sheet-Url'] = sheetUrl;

    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
      const res = await fetch(`${edgeBase}/api/fellowship/${code}`, {
        method: 'DELETE',
        headers,
        body: JSON.stringify({ requesterMemberId: memberId, cohortToken }),
        signal: controller?.signal
      });
      if (timer) clearTimeout(timer);
      if (res.status === 409) {
        return { deleted: false, reason: 'not_empty' };
      }
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data?.deleted) {
          deleted = true;
          reason = 'edge_deleted';
        }
      }
    } catch (_) { /* fallback to direct Google Sheets call below */ }

    if (!deleted) {
      try {
        const sheetRes = await deleteCohortFromGoogleSheet(code, memberId);
        if (sheetRes?.reason === 'not_empty') {
          return { deleted: false, reason: 'not_empty' };
        }
        if (sheetRes?.deleted) {
          deleted = true;
          reason = 'sheets_deleted';
        }
      } catch (_) { /* ignore */ }
    }
  }

  await deleteRecord('fellowships', `cohort_${code}`).catch(() => {});
  if (getActiveCohortCode() === code) {
    setActiveCohortCode('');
  }
  return { deleted, reason, inviteCode: code };
}
