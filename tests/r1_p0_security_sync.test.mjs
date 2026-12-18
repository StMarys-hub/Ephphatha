import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { ensureAppControllerDom, installMockBrowserEnv } from './helpers/mockDom.mjs';
import { createGasTestHarness, MockSpreadsheet } from './helpers/gasVm.mjs';

async function waitFor(predicate, timeoutMs = 2500, stepMs = 15) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise(r => setTimeout(r, stepMs));
  }
  throw new Error('Timed out waiting for async condition');
}

async function computeCohortHmac(inviteCode) {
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

// ============================================================================
// R1.1: syncWorkerClient.flushSyncOutboxNow() & googleSheetsAdapter
// ============================================================================
test('R1.1: syncWorkerClient retains outbox on 503 and 200 { ok: false }, deletes only flushed batch on 200 { ok: true }, coalesces concurrent flushes, and uses fetch keepalive', async (t) => {
  const env = installMockBrowserEnv({ onLine: true });
  t.after(() => env.teardown());

  const idb = await import('../src/adapters/indexedDbRepo.js');
  const syncClient = await import('../src/adapters/syncWorkerClient.js');

  await idb.clearStore('sync_outbox');

  const statuses = [];
  const unsub = syncClient.onSyncStatusChange((snap) => {
    statuses.push({ status: snap.status, pendingCount: snap.pendingCount });
  });
  t.after(unsub);

  // 1. 503 from backend -> outbox MUST retain items
  const mut1 = await syncClient.enqueueCloudSyncMutation('MARK_DAY_COMPLETE', 'appDataFolder/progress_log.json', { dayNumber: 1, completed: true });
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls++;
    return new Response(JSON.stringify({ ok: false, retryable: true }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  const res503 = await syncClient.flushSyncOutboxNow('MANUAL_FLUSH');
  assert.equal(res503, null, '503 flush should return null');
  assert.ok(fetchCalls >= 1, 'flushSyncOutboxNow must issue network POST');
  assert.equal(idb.getAllRecordsSync('sync_outbox').length, 1, '503 must retain outbox items');
  assert.equal(idb.getRecordSync('sync_outbox', mut1.id).id, mut1.id);
  assert.ok(statuses.some(s => s.status === 'SYNC_RETRY_PENDING' && s.pendingCount === 1));

  // 2. 200 { ok: false } -> outbox MUST retain items
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: false, error: 'GAS write failed' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
  const resOkFalse = await syncClient.flushSyncOutboxNow('MANUAL_FLUSH');
  assert.equal(resOkFalse, null, '200 { ok: false } must be treated as failure');
  assert.equal(idb.getAllRecordsSync('sync_outbox').length, 1, '200 { ok: false } must retain outbox items');

  // 3. 200 { ok: true } with mid-flight enqueue + concurrent flush coalescing + keepalive
  let resolvePost;
  let postCount = 0;
  let observedKeepalive = null;
  globalThis.fetch = (_url, init = {}) => {
    postCount++;
    observedKeepalive = init.keepalive;
    return new Promise((resolve) => {
      resolvePost = () => resolve(new Response(JSON.stringify({ ok: true, data: { processedCount: 1 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }));
    });
  };

  const p1 = syncClient.flushSyncOutboxNow('VISIBILITY_CHANGE_BEACON');
  const p2 = syncClient.flushSyncOutboxNow('MANUAL_FLUSH');
  await waitFor(() => typeof resolvePost === 'function');
  assert.equal(postCount, 1, 'Concurrent flushSyncOutboxNow calls must coalesce to a single POST');
  assert.equal(observedKeepalive, true, 'VISIBILITY_CHANGE_BEACON must use fetch keepalive: true');

  // Enqueue a brand-new mutation while POST is in-flight
  const midFlightMut = await syncClient.enqueueCloudSyncMutation('ADD_BOOKMARK', 'appDataFolder/bookmarks.json', { id: 'bm_mid' });
  resolvePost();

  const [env1, env2] = await Promise.all([p1, p2]);
  assert.ok(env1 && env1.signature, 'Confirmed 2xx flush should return signedEnvelope');
  assert.deepEqual(env2, env1, 'Coalesced flush should resolve to same envelope');

  const remaining = idb.getAllRecordsSync('sync_outbox');
  assert.equal(remaining.length, 1, 'Only flushed batch IDs should be deleted; mid-flight item must survive');
  assert.equal(remaining[0].id, midFlightMut.id);
  assert.ok(statuses.some(s => s.status === 'SYNCED_VERIFIED'));
});

// ============================================================================
// R1.2 & R2.3: cloudflare-edge-worker.js
// ============================================================================
test('R1.2 & R2.3: Cloudflare Edge Worker uses ctx.waitUntil on fellowship save and returns 503 on GAS failures in /api/sheet-proxy', async (t) => {
  const prevFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = prevFetch; });

  const workerMod = await import(pathToFileURL(path.resolve(process.cwd(), 'scripts/cloudflare-edge-worker.js')).href);
  const worker = workerMod.default;
  const gasUrl = 'https://script.google.com/macros/s/AKfycbMockDeploymentId123456/exec';

  // 1. POST /fellowship/:inviteCode calls ctx.waitUntil with GAS saveCohort Promise
  const inviteCode = 'TEST24';
  const cohortToken = await computeCohortHmac(inviteCode);
  let waitUntilArg = null;
  let gasSaveBody = null;

  globalThis.fetch = async (url, init) => {
    if (String(url) === gasUrl) {
      gasSaveBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  const mockCtx = {
    waitUntil(promise) {
      waitUntilArg = promise;
    }
  };

  const postFellowshipReq = new Request(`https://edge.example.com/fellowship/${inviteCode}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Cohort-Token': cohortToken,
      'CF-Connecting-IP': '10.0.0.1'
    },
    body: JSON.stringify({
      cohort: {
        inviteCode,
        cohortName: 'St. Thomas Parish',
        members: [],
        reflections: [],
        prayers: []
      }
    })
  });

  const postRes = await worker.fetch(postFellowshipReq, { GOOGLE_SHEETS_WEBAPP_URL: gasUrl }, mockCtx);
  assert.equal(postRes.status, 200);
  assert.ok(waitUntilArg instanceof Promise, 'ctx.waitUntil must receive the GAS save Promise');
  await waitUntilArg;
  assert.equal(gasSaveBody?.action, 'saveCohort');
  assert.equal(gasSaveBody?.payload?.cohort?.inviteCode, inviteCode);

  // 2. POST /fellowship/:inviteCode handles missing ctx cleanly without throwing
  gasSaveBody = null;
  const postNoCtxReq = new Request(`https://edge.example.com/fellowship/${inviteCode}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Cohort-Token': cohortToken,
      'CF-Connecting-IP': '10.0.0.2'
    },
    body: JSON.stringify({
      cohort: { inviteCode, cohortName: 'Fallback Parish', members: [], reflections: [], prayers: [] }
    })
  });
  const noCtxRes = await worker.fetch(postNoCtxReq, { GOOGLE_SHEETS_WEBAPP_URL: gasUrl }, undefined);
  assert.equal(noCtxRes.status, 200);
  assert.equal(gasSaveBody?.action, 'saveCohort');

  // 3. /api/sheet-proxy on GAS network error -> 503 { ok: false, retryable: true } (NO volatile RAM 200)
  globalThis.fetch = async () => { throw new Error('Network unreachable'); };
  const proxyNetErrReq = new Request('https://edge.example.com/api/sheet-proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8', 'CF-Connecting-IP': '10.0.0.3' },
    body: JSON.stringify({ action: 'syncUser', payload: { user: { userId: 'u1', displayName: 'Mary' } }, sheetUrl: gasUrl })
  });
  const proxyNetErrRes = await worker.fetch(proxyNetErrReq, { GOOGLE_SHEETS_WEBAPP_URL: gasUrl }, mockCtx);
  assert.equal(proxyNetErrRes.status, 503);
  const netErrJson = await proxyNetErrRes.json();
  assert.equal(netErrJson.ok, false);
  assert.equal(netErrJson.retryable, true);

  // 4. /api/sheet-proxy on GAS 500 HTML response -> 503 { ok: false, retryable: true }
  globalThis.fetch = async () => new Response('<html><body>500 Server Error</body></html>', {
    status: 500,
    headers: { 'Content-Type': 'text/html' }
  });
  const proxyHtmlReq = new Request('https://edge.example.com/api/sheet-proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8', 'CF-Connecting-IP': '10.0.0.4' },
    body: JSON.stringify({ action: 'syncOutbox', payload: { items: [] }, sheetUrl: gasUrl })
  });
  const proxyHtmlRes = await worker.fetch(proxyHtmlReq, { GOOGLE_SHEETS_WEBAPP_URL: gasUrl }, mockCtx);
  assert.equal(proxyHtmlRes.status, 503);
  const htmlErrJson = await proxyHtmlRes.json();
  assert.equal(htmlErrJson.ok, false);
  assert.equal(htmlErrJson.retryable, true);

  // 5. /api/sheet-proxy on GAS AbortError/timeout -> 503 { ok: false, retryable: true }
  globalThis.fetch = async () => {
    const e = new Error('The operation was aborted');
    e.name = 'AbortError';
    throw e;
  };
  const proxyTimeoutReq = new Request('https://edge.example.com/api/sheet-proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8', 'CF-Connecting-IP': '10.0.0.5' },
    body: JSON.stringify({ action: 'login', payload: { userId: 'u1' }, sheetUrl: gasUrl })
  });
  const proxyTimeoutRes = await worker.fetch(proxyTimeoutReq, { GOOGLE_SHEETS_WEBAPP_URL: gasUrl }, mockCtx);
  assert.equal(proxyTimeoutRes.status, 503);
  const timeoutJson = await proxyTimeoutRes.json();
  assert.equal(timeoutJson.ok, false);
  assert.equal(timeoutJson.retryable, true);

  // 6. /api/sheet-proxy on GAS 200 { ok: true, data: ... } -> proxies 200 cleanly
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, data: { found: true, user: { userId: 'u1' } } }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
  const proxyOkReq = new Request('https://edge.example.com/api/sheet-proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8', 'CF-Connecting-IP': '10.0.0.6' },
    body: JSON.stringify({ action: 'login', payload: { userId: 'u1' }, sheetUrl: gasUrl })
  });
  const proxyOkRes = await worker.fetch(proxyOkReq, { GOOGLE_SHEETS_WEBAPP_URL: gasUrl }, mockCtx);
  assert.equal(proxyOkRes.status, 200);
  const okJson = await proxyOkRes.json();
  assert.equal(okJson.ok, true);
  assert.equal(okJson.data?.user?.userId, 'u1');
});

// ============================================================================
// R1.3, R1.4, R2.1: google-sheets-backend.gs (GAS VM Sandbox)
// ============================================================================
test('R1.3: GAS handleGetUser_ & handleSaveUser_ enforce userId/email+pinHash matching and safe unique-legacy migration', () => {
  const gas = createGasTestHarness();

  // Save two distinct users sharing displayName 'John'
  const saveA = gas.callPost({
    action: 'saveUser',
    payload: {
      user: { userId: 'u1', displayName: 'John', email: 'john1@example.com', pinHash: 'hash_a', streakDays: 5 }
    }
  });
  assert.equal(saveA.ok, true);
  assert.equal(saveA.data.userId, 'u1');

  const saveB = gas.callPost({
    action: 'saveUser',
    payload: {
      user: { userId: 'u2', displayName: 'John', email: 'john2@example.com', pinHash: 'hash_b', streakDays: 12 }
    }
  });
  assert.equal(saveB.ok, true);
  assert.equal(saveB.data.userId, 'u2');

  const usersSheet = gas.ss.getSheetByName('Users');
  assert.equal(usersSheet.getLastRow(), 3, 'Users sheet should have header + 2 distinct John rows');

  // Lookup by userId returns exact row
  const getA = gas.callPost({ action: 'getUser', payload: { userId: 'u1' } });
  assert.equal(getA.data.found, true);
  assert.equal(getA.data.user.userId, 'u1');
  assert.equal(getA.data.user.streakDays, 5);

  // Attacker probing displayName 'John' with a different/new userId MUST NOT match active accounts
  const probeAttack = gas.callPost({ action: 'getUser', payload: { userId: 'new_device', displayName: 'John' } });
  assert.equal(probeAttack.data.found, false, 'displayName-only probe must not hijack active userId accounts');

  // Cross-device login with email + pinHash (even when queryId misses) succeeds on matching pinHash
  const crossDeviceOk = gas.callPost({
    action: 'login',
    payload: { userId: 'brand_new_device_id', email: 'JOHN2@example.com', pinHash: 'hash_b' }
  });
  assert.equal(crossDeviceOk.data.found, true);
  assert.equal(crossDeviceOk.data.user.userId, 'u2');
  assert.equal(crossDeviceOk.data.user.streakDays, 12);

  // Cross-device login with wrong or missing pinHash MUST fail
  const crossDeviceBadPin = gas.callPost({
    action: 'login',
    payload: { userId: 'brand_new_device_id', email: 'john2@example.com', pinHash: 'wrong_hash' }
  });
  assert.equal(crossDeviceBadPin.data.found, false);

  const crossDeviceNoPin = gas.callPost({
    action: 'login',
    payload: { userId: 'brand_new_device_id', email: 'john2@example.com' }
  });
  assert.equal(crossDeviceNoPin.data.found, false);

  // Legacy orphan row policy: unique legacy row with blank user_id, email, pin_hash
  const headers = usersSheet.getRange(1, 1, 1, usersSheet.getLastColumn()).getValues()[0];
  const rowMary = new Array(headers.length).fill('');
  rowMary[headers.indexOf('display_name')] = 'Mary';
  rowMary[headers.indexOf('streak_days')] = 21;
  usersSheet.appendRow(rowMary);

  // Unique legacy lookup succeeds
  const legacyGet = gas.callPost({ action: 'getUser', payload: { displayName: 'mary' } });
  assert.equal(legacyGet.data.found, true);
  assert.equal(legacyGet.data.user.streakDays, 21);

  // Claiming unique legacy row via saveUser assigns canonical userId
  const legacyClaim = gas.callPost({
    action: 'saveUser',
    payload: { user: { userId: 'mary_claimed_id', displayName: 'Mary', streakDays: 22 } }
  });
  assert.equal(legacyClaim.ok, true);
  assert.equal(legacyClaim.data.userId, 'mary_claimed_id');

  // Duplicate legacy orphan rows MUST reject ambiguously
  const dup1 = new Array(headers.length).fill('');
  dup1[headers.indexOf('display_name')] = 'Joseph';
  const dup2 = new Array(headers.length).fill('');
  dup2[headers.indexOf('display_name')] = 'Joseph';
  usersSheet.appendRow(dup1);
  usersSheet.appendRow(dup2);

  const dupGet = gas.callPost({ action: 'getUser', payload: { displayName: 'Joseph' } });
  assert.equal(dupGet.data.found, false, 'Duplicate legacy rows must be rejected ambiguously');

  // 'Ephphatha Pilgrim' default from handleSyncProgress_ must NEVER claim legacy rows
  const orphanDefault = new Array(headers.length).fill('');
  orphanDefault[headers.indexOf('display_name')] = 'Ephphatha Pilgrim';
  orphanDefault[headers.indexOf('streak_days')] = 99;
  usersSheet.appendRow(orphanDefault);
  const rowsBefore = usersSheet.getLastRow();

  gas.callPost({
    action: 'syncProgress',
    payload: { userId: 'new_uid_999', dayNumber: 3, completed: true }
  });
  assert.equal(usersSheet.getLastRow(), rowsBefore + 1, 'syncProgress default Ephphatha Pilgrim must insert new row rather than claiming legacy row');
});

test('R1.4: GAS getchristmasstats & cleanupchristmasstats fail closed without admin token, lock cleanup, and christmasBeaconAdapter handles { ok: false }', async (t) => {
  // 1. Unset EPHPHATHA_ADMIN_TOKEN -> fail closed
  const gasNoSecret = createGasTestHarness({ scriptProperties: {} });
  const unauthGet = gasNoSecret.callGet({ action: 'getchristmasstats' });
  assert.equal(unauthGet.ok, false);
  assert.match(unauthGet.error, /Unauthorized/i);

  const unauthClean = gasNoSecret.callGet({ action: 'cleanupchristmasstats' });
  assert.equal(unauthClean.ok, false);
  assert.match(unauthClean.error, /Unauthorized/i);

  // 2. Configured EPHPHATHA_ADMIN_TOKEN -> wrong/missing token fails closed & never calls clearContents
  const ss = new MockSpreadsheet();
  const xmasSheet = ss.seedSheet('Christmas_25_Stats', [
    ['Device ID', 'Reader Name', 'Device', 'City', 'State / Region', 'Country', 'Postal Code', 'Days Done', 'Progress (%)', 'Completed Days', 'Last Day Read', 'App Mode', 'Language', 'Timezone', 'Visits', 'First Visit', 'Last Active', 'Focus Checks', 'Quiz Attended', 'Christmas Quiz Score'],
    ['dev1', 'Anna', 'iPhone', 'Kochi', 'KL', 'IN', '682001', 5, 20, '1,2,3,4,5', 5, 'PWA', 'ml', 'Asia/Kolkata', 2, '2026-12-05T00:00:00Z', '2026-12-05T00:00:00Z', 1, 'Yes', '4/5']
  ]);
  const gas = createGasTestHarness({ scriptProperties: { EPHPHATHA_ADMIN_TOKEN: 'secret-token-xyz' }, spreadsheet: ss });

  const badGet = gas.callGet({ action: 'getchristmasstats', adminToken: 'wrong-token' });
  assert.equal(badGet.ok, false);
  assert.match(badGet.error, /Unauthorized/i);

  const badClean = gas.callGet({ action: 'cleanupchristmasstats', token: 'wrong-token' });
  assert.equal(badClean.ok, false);
  assert.equal(xmasSheet.clearContentsCount, 0, 'Unauthorized cleanup must never call clearContents');

  // 3. Valid token succeeds and cleanup acquires + releases LockService
  const okGet = gas.callGet({ action: 'getchristmasstats', adminToken: 'secret-token-xyz' });
  assert.equal(okGet.ok, true);
  assert.equal(okGet.data.totalReaders, 1);

  gas.lockState.events.length = 0;
  const okClean = gas.callGet({ action: 'cleanupchristmasstats', adminToken: 'secret-token-xyz' });
  assert.equal(okClean.ok, true);
  assert.ok(xmasSheet.clearContentsCount >= 1);
  assert.ok(gas.lockState.events.some(e => e.op === 'waitLock'));
  assert.ok(gas.lockState.events.some(e => e.op === 'releaseLock'));
  assert.equal(gas.lockState.depth, 0);

  // 4. christmasBeaconAdapter degrades gracefully on { ok: false }
  const env = installMockBrowserEnv({ onLine: true });
  t.after(() => env.teardown());
  env.localStorage.setItem('ephphatha_xmas_fellowship_glimpse_v1', JSON.stringify({
    totalReaders: 14,
    totalReadingsCompleted: 42,
    fetchedAt: Date.now() - 10 * 60 * 1000 // expired TTL
  }));
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
  const beacon = await import('../src/adapters/christmasBeaconAdapter.js');
  const glimpse = await beacon.fetchChristmasFellowshipGlimpse({ forceRefresh: true });
  assert.equal(glimpse.totalReaders, 14, 'Should fall back to cached glimpse cleanly on { ok: false }');
});

test('R2.1 & GAS syncoutbox: handleSyncProgress_ uses LockService + reordered Cohort_Members mMap; syncoutbox avoids nested ScriptLock', () => {
  const ss = new MockSpreadsheet();
  // Intentionally reorder Cohort_Members columns (swap role & encouragements, move updated_at to front)
  ss.seedSheet('Cohort_Members', [
    ['updated_at', 'invite_code', 'encouragements', 'member_id', 'name', 'completed_count', 'streak_days', 'current_day', 'activity_status', 'role'],
    ['2026-01-01T00:00:00Z', 'COH123', 7, 'u_mem_1', 'Old Name', 2, 2, 2, 'Reading', 'Steward']
  ]);

  const gas = createGasTestHarness({ spreadsheet: ss });
  gas.lockState.events.length = 0;

  const syncRes = gas.callPost({
    action: 'syncProgress',
    payload: {
      userId: 'u_mem_1',
      dayNumber: 15,
      completed: true,
      audioTimestampSec: 120,
      inviteCode: 'COH123',
      memberMetrics: {
        name: 'Updated Thomas',
        role: 'Co-Leader',
        currentDay: 15,
        completedDaysCount: 15,
        streakDays: 10,
        activityStatus: 'Active Pilgrim'
      }
    }
  });
  assert.equal(syncRes.ok, true);
  assert.equal(gas.lockState.nestedDetected, false, 'handleSyncProgress_ must not double-acquire ScriptLock');
  assert.equal(gas.lockState.depth, 0, 'Lock must be released cleanly');

  const membersSheet = ss.getSheetByName('Cohort_Members');
  const headers = membersSheet.getRange(1, 1, 1, membersSheet.getLastColumn()).getValues()[0];
  const row = membersSheet.getRange(2, 1, 1, membersSheet.getLastColumn()).getValues()[0];
  const byHeader = (h) => row[headers.indexOf(h)];

  assert.equal(byHeader('invite_code'), 'COH123');
  assert.equal(byHeader('member_id'), 'u_mem_1');
  assert.equal(byHeader('name'), 'Updated Thomas');
  assert.equal(byHeader('role'), 'Co-Leader');
  assert.equal(byHeader('encouragements'), 7, 'Existing encouragements must remain in header-mapped column');
  assert.equal(byHeader('current_day'), 15);
  assert.equal(byHeader('completed_count'), 15);
  assert.equal(byHeader('streak_days'), 10);
  assert.equal(byHeader('activity_status'), 'Active Pilgrim');
  assert.ok(String(byHeader('updated_at')).length > 10);

  // syncoutbox processes mixed items under a single outer ScriptLock without nesting
  gas.lockState.events.length = 0;
  gas.lockState.nestedDetected = false;
  const outboxRes = gas.callPost({
    action: 'syncOutbox',
    payload: {
      items: [
        { id: 'm1', actionType: 'SAVE_USER', payload: { user: { userId: 'u_out_1', displayName: 'Teresa' } } },
        { id: 'm2', actionType: 'SAVE_COHORT', payload: { cohort: { inviteCode: 'COH123', cohortName: 'Grace Group', members: [] } } },
        { id: 'm3', actionType: 'MARK_DAY_COMPLETE', payload: { userId: 'u_out_1', dayNumber: 4, completed: true } }
      ]
    }
  });
  assert.equal(outboxRes.ok, true);
  assert.equal(gas.lockState.nestedDetected, false, 'syncoutbox must use unlocked helpers inside its outer ScriptLock');
  assert.equal(gas.lockState.depth, 0);
});

// ============================================================================
// R1.5: securityEngine.js & appController.js Auth + Journal Migration
// ============================================================================
test('R1.5: securityEngine preserves credentialIdHex on credentials.get and never overwrites profile on AbortError/NotAllowedError', async (t) => {
  const existingProfile = {
    displayName: 'Grace Pilgrim',
    credentialIdHex: 'deadbeef1234567890ab',
    rawIdBase64: Buffer.from('existing-raw-id').toString('base64'),
    authMethod: 'WebAuthn Platform Passkey (Biometric / System PIN)',
    authenticatedAt: '2026-01-01T00:00:00.000Z'
  };

  let createCalled = 0;
  const env = installMockBrowserEnv({
    credentials: {
      get: async () => ({ rawId: new Uint8Array([1, 2, 3]).buffer }),
      create: async () => { createCalled++; return null; }
    }
  });
  t.after(() => env.teardown());

  env.localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(existingProfile));
  const sec = await import('../src/domain/securityEngine.js');

  // 1. credentials.get succeeds -> returns existing credentialIdHex & rawIdBase64 without calling create()
  const okProfile = await sec.authenticateWithDeviceBiometrics('Grace Pilgrim');
  assert.equal(okProfile.credentialIdHex, existingProfile.credentialIdHex);
  assert.equal(okProfile.rawIdBase64, existingProfile.rawIdBase64);
  assert.equal(createCalled, 0);

  // 2. AbortError on credentials.get -> preserves localStorage profile & rethrows AbortError
  env.localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(existingProfile));
  env.navigator.credentials.get = async () => {
    const err = new Error('User aborted');
    err.name = 'AbortError';
    throw err;
  };
  await assert.rejects(
    () => sec.authenticateWithDeviceBiometrics('Grace Pilgrim'),
    (err) => err && err.name === 'AbortError'
  );
  assert.deepEqual(JSON.parse(env.localStorage.getItem('ephphatha_biometric_profile_v3')), existingProfile);

  // 3. NotAllowedError on credentials.create (when no rawIdBase64) -> preserves localStorage profile & rethrows
  const profileNoRaw = { displayName: 'Grace Pilgrim', credentialIdHex: 'keepthisseed1234' };
  env.localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(profileNoRaw));
  env.navigator.credentials.create = async () => {
    const err = new Error('Not allowed');
    err.name = 'NotAllowedError';
    throw err;
  };
  await assert.rejects(
    () => sec.authenticateWithDeviceBiometrics('Grace Pilgrim'),
    (err) => err && err.name === 'NotAllowedError'
  );
  assert.deepEqual(JSON.parse(env.localStorage.getItem('ephphatha_biometric_profile_v3')), profileNoRaw);
});

test('R1.5: appController auto-migrates pre-login journals on sign-in & create-account, guards form-auth-create on NotAllowedError, and never overwrites locked ciphertext', async (t) => {
  const env = installMockBrowserEnv({ onLine: false });
  t.after(() => env.teardown());
  ensureAppControllerDom(env.document);

  // Avoid booting in Christmas mode if system date is Dec 1..25
  env.location.search = '?mode=full';
  env.localStorage.setItem('ephphatha_selected_day', '1');
  env.localStorage.setItem('ephphatha_poc_scripture_v335', 'true');
  env.localStorage.setItem('ephphatha_scripture_vault_seeded_v380', '1');

  const idb = await import('../src/adapters/indexedDbRepo.js');
  const sec = await import('../src/domain/securityEngine.js');
  await idb.clearStore('journals_encrypted');
  await idb.clearStore('sync_outbox');

  // Seed a pre-login journal encrypted with 'default-device-credential'
  const preLoginPlain = 'Lord, open my heart today.';
  const preLoginEnvelope = await sec.encryptJournalReflection(preLoginPlain, 'default-device-credential');
  await idb.putRecord('journals_encrypted', {
    id: 'journal_day_1',
    dayNumber: 1,
    episodeTitle: 'Day 1',
    ...preLoginEnvelope
  });

  // Seed a locked journal encrypted with an unknown passkey
  const unknownEnvelope = await sec.encryptJournalReflection('Secret passkey reflection', 'other-device-hardware-key');
  await idb.putRecord('journals_encrypted', {
    id: 'journal_day_2',
    dayNumber: 2,
    episodeTitle: 'Day 2',
    ...unknownEnvelope
  });

  // Mock fetch offline/minimal for manifest & scripture
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('schedule_manifest_v3.json')) {
      return new Response(JSON.stringify({ periods: [], featured_days: {} }), { status: 200 });
    }
    return new Response(JSON.stringify({
      ok: true,
      data: {
        found: true,
        user: { userId: 'canonical_uid_777', displayName: 'Teresa of Avila', email: 'teresa@example.com' },
        progressMap: {},
        completedCount: 0
      }
    }), { status: 200 });
  };

  const appCtrl = await import('../src/ui/appController.js');
  await appCtrl.bootstrapEphphathaApp();

  // 1. form-auth-create with NotAllowedError must NOT overwrite ephphatha_biometric_profile_v3
  const sentinelProfile = { displayName: 'Existing User', credentialIdHex: 'keep_me_safe_001' };
  env.localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(sentinelProfile));
  env.navigator.credentials.create = async () => {
    const err = new Error('Cancelled');
    err.name = 'NotAllowedError';
    throw err;
  };
  env.document.getElementById('input-auth-reg-name').value = 'New User';
  env.document.getElementById('input-auth-reg-pin').value = '1234';
  env.document.getElementById('chk-auth-enable-biometrics').checked = true;
  env.document.getElementById('form-auth-create').dispatchEvent({ type: 'submit', bubbles: false });

  await waitFor(() => !env.document.getElementById('auth-modal-alert').classList.contains('hidden'));
  assert.deepEqual(
    JSON.parse(env.localStorage.getItem('ephphatha_biometric_profile_v3')),
    sentinelProfile,
    'NotAllowedError in form-auth-create must preserve existing ephphatha_biometric_profile_v3'
  );

  // 2. Sign-in via form-auth-signin auto-migrates 'default-device-credential' journal to canonical userId
  env.navigator.onLine = true;
  env.navigator.credentials.get = async () => ({ rawId: new Uint8Array([9, 8, 7]).buffer });
  env.document.getElementById('input-auth-login-name').value = 'teresa@example.com';
  env.document.getElementById('input-auth-login-pin').value = '4321';
  env.document.getElementById('form-auth-signin').dispatchEvent({ type: 'submit', bubbles: false });

  await waitFor(() => {
    const noteText = env.document.getElementById('user-profile-status-note')?.textContent || '';
    const p = JSON.parse(env.localStorage.getItem('ephphatha_biometric_profile_v3') || 'null');
    return p && p.credentialIdHex === 'canonical_uid_777' && noteText.includes('Cloud Sync Active');
  });

  const migratedRec = idb.getRecordSync('journals_encrypted', 'journal_day_1');
  const decWithNewKey = await sec.tryDecryptJournalReflection(migratedRec, 'canonical_uid_777');
  assert.equal(decWithNewKey.ok, true, 'Migrated journal must decrypt cleanly with canonical userId');
  assert.equal(decWithNewKey.text, preLoginPlain);

  // Verify idempotence: running migration again preserves ability to decrypt and does not corrupt
  if (typeof appCtrl.migratePreLoginJournalsToUserCredential === 'function') {
    const cipherBefore = migratedRec.ciphertext;
    await appCtrl.migratePreLoginJournalsToUserCredential('canonical_uid_777');
    assert.equal(idb.getRecordSync('journals_encrypted', 'journal_day_1').ciphertext, cipherBefore);
  }

  // 3. Locked journal on Day 2 must NOT overwrite ciphertext on save
  await appCtrl.selectDay(2);
  const textarea = env.document.getElementById('journal-textarea');
  assert.equal(textarea.dataset.journalLocked, 'true', 'Failed decrypt must mark textarea locked');
  assert.equal(textarea.value, '', 'Locked journal must not inject error sentinel text into textarea.value');

  const lockedCipherBefore = idb.getRecordSync('journals_encrypted', 'journal_day_2').ciphertext;
  env.document.getElementById('btn-save-journal').click();
  await new Promise(r => setTimeout(r, 40));
  assert.equal(
    idb.getRecordSync('journals_encrypted', 'journal_day_2').ciphertext,
    lockedCipherBefore,
    'saveCurrentDayJournal must never overwrite locked ciphertext'
  );

  // 4. Successful form-auth-create auto-migrates pre-login 'default-device-credential' journal and stores pinHash (never plaintext pin)
  const createPlain = 'Pre-login reflection before account creation.';
  const createPreEnv = await sec.encryptJournalReflection(createPlain, 'default-device-credential');
  await idb.putRecord('journals_encrypted', {
    id: 'journal_day_3',
    dayNumber: 3,
    episodeTitle: 'Day 3',
    ...createPreEnv
  });
  env.document.getElementById('input-auth-reg-name').value = 'Luke Evangelist';
  env.document.getElementById('input-auth-reg-contact').value = 'luke@example.com';
  env.document.getElementById('input-auth-reg-pin').value = '9876';
  env.document.getElementById('chk-auth-enable-biometrics').checked = false;
  env.document.getElementById('form-auth-create').dispatchEvent({ type: 'submit', bubbles: false });

  await waitFor(() => {
    const p = JSON.parse(env.localStorage.getItem('ephphatha_biometric_profile_v3') || 'null');
    const alertText = env.document.getElementById('auth-modal-alert')?.textContent || '';
    return p && p.displayName === 'Luke Evangelist' && alertText.includes('Account created');
  });

  const createdProfile = JSON.parse(env.localStorage.getItem('ephphatha_biometric_profile_v3'));
  assert.ok(createdProfile.pinHash && createdProfile.pinHash.length >= 32, 'Create account must store pinHash');
  assert.equal(createdProfile.pin, undefined, 'Create account must never store plaintext pin');

  const migratedCreateRec = idb.getRecordSync('journals_encrypted', 'journal_day_3');
  const decCreate = await sec.tryDecryptJournalReflection(migratedCreateRec, createdProfile.credentialIdHex);
  assert.equal(decCreate.ok, true, 'Create account must auto-migrate pre-login journal to new credentialIdHex');
  assert.equal(decCreate.text, createPlain);
});
