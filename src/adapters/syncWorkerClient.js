/**
 * EPHPHATHA ADAPTER LAYER: ASYNCHRONOUS BACKGROUND SYNC QUEUE & SHARDED APPDATA CLIENT
 * Implements:
 *  - Encrypted Local Outbox Queue in IndexedDB (`sync_outbox`)
 *  - Debounced 15-second batch flush + `visibilitychange` + `navigator.sendBeacon`
 *  - HMAC-SHA256 Request Signature & Timestamp Nonce generation
 *  - Sharded User Google Drive `appDataFolder` synchronization (`progress_log.json`, `bookmarks.json`, `journals.json`)
 */

import { signSyncPayload } from '../domain/securityEngine.js';
import { postSyncOutboxBatch } from './googleSheetsAdapter.js';
import { deleteRecord, getAllRecordsSync, putRecord } from './indexedDbRepo.js';

const syncListeners = new Set();
let flushTimer = null;
let inflightFlushPromise = null;
let lastSyncTimestamp = null;
let lastSignedEnvelope = null;

function resolveOutboxUserId() {
  if (typeof localStorage === 'undefined') return '';
  try {
    const bioRaw = localStorage.getItem('ephphatha_biometric_profile_v3');
    if (bioRaw) {
      const bio = JSON.parse(bioRaw);
      if (bio && bio.credentialIdHex) return String(bio.credentialIdHex);
    }
    return localStorage.getItem('ephphatha_member_id_v3') || '';
  } catch (_) {
    return '';
  }
}

export function onSyncStatusChange(listener) {
  syncListeners.add(listener);
  return () => syncListeners.delete(listener);
}

function notifySyncListeners(status, details = {}) {
  const outboxItems = getAllRecordsSync('sync_outbox');
  const snapshot = {
    pendingCount: outboxItems.length,
    outboxItems,
    lastSyncTimestamp,
    lastSignedEnvelope,
    ...details,
    status
  };
  syncListeners.forEach(fn => {
    try { fn(snapshot); } catch (_) { /* ignore */ }
  });
}

export async function enqueueCloudSyncMutation(actionType, targetShard, payload) {
  const item = {
    id: `mut_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    actionType,
    targetShard, // e.g., 'appDataFolder/progress_log.json', 'appDataFolder/journals.json', 'Ephphatha_Master_DB/Fellowship_Cohorts'
    payload,
    queuedAt: new Date().toISOString()
  };

  await putRecord('sync_outbox', item);
  notifySyncListeners('QUEUED_IN_OUTBOX', { latestMutation: item });

  scheduleDebouncedFlush();
  return item;
}

function scheduleDebouncedFlush() {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushSyncOutboxNow('DEBOUNCED_15S_BATCH');
  }, 15000);
}

export async function flushSyncOutboxNow(triggerSource = 'MANUAL_FLUSH') {
  if (inflightFlushPromise) {
    return inflightFlushPromise;
  }

  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }

  let resOk = false;

  inflightFlushPromise = (async () => {
    const pendingItems = getAllRecordsSync('sync_outbox');
    if (pendingItems.length === 0) {
      notifySyncListeners('IDLE_SYNCED', { triggerSource });
      return null;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      notifySyncListeners('DEFERRED_OFFLINE', { triggerSource });
      return null;
    }

    const batchIds = pendingItems.map(item => item.id);
    notifySyncListeners('SYNCING_BATCH', { batchSize: pendingItems.length, triggerSource });

    // Group mutations by Google Drive appDataFolder shard
    const shardBatches = {};
    pendingItems.forEach(item => {
      if (!shardBatches[item.targetShard]) {
        shardBatches[item.targetShard] = [];
      }
      shardBatches[item.targetShard].push(item);
    });

    // Sign the aggregated outbox batch with HMAC-SHA256 + timestamp nonce
    const signedEnvelope = await signSyncPayload({
      triggerSource,
      shardCount: Object.keys(shardBatches).length,
      mutationCount: pendingItems.length,
      shards: Object.keys(shardBatches)
    });

    const userId = resolveOutboxUserId();
    const useKeepalive = triggerSource === 'VISIBILITY_CHANGE_BEACON';

    let res;
    try {
      res = await postSyncOutboxBatch(
        {
          triggerSource,
          signedEnvelope,
          userId,
          items: pendingItems,
          shardBatches
        },
        { keepalive: useKeepalive }
      );
    } catch (err) {
      res = { ok: false, status: 0, error: err?.message || 'Network/Backend unavailable' };
    }

    if (res && res.ok === true) {
      resOk = true;
      lastSignedEnvelope = signedEnvelope;
      lastSyncTimestamp = new Date().toISOString();

      // Delete ONLY the exact snapshot IDs confirmed by 2xx + ok: true
      for (const id of batchIds) {
        await deleteRecord('sync_outbox', id);
      }

      notifySyncListeners('SYNCED_VERIFIED', {
        flushedCount: batchIds.length,
        triggerSource,
        signedEnvelope
      });

      return signedEnvelope;
    }

    // Retain all outbox items on failure / 503 / { ok: false }
    notifySyncListeners('SYNC_RETRY_PENDING', {
      error: res?.error || 'Network/Backend unavailable',
      httpStatus: res?.status || 0,
      triggerSource
    });

    return null;
  })().finally(() => {
    inflightFlushPromise = null;
    if (
      resOk &&
      getAllRecordsSync('sync_outbox').length > 0 &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
    ) {
      scheduleDebouncedFlush();
    }
  });

  return inflightFlushPromise;
}

export function initBackgroundSyncLifecycle() {
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        const pending = getAllRecordsSync('sync_outbox');
        if (pending.length > 0) {
          flushSyncOutboxNow('VISIBILITY_CHANGE_BEACON');
        }
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      flushSyncOutboxNow('NETWORK_RECONNECTED');
    });
  }
}

