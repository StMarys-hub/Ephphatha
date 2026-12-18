import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { webcrypto } from 'node:crypto';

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
  const key = await webcrypto.subtle.importKey(
    'raw',
    enc.encode('ephphatha-cohort-isolation-v3.3'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await webcrypto.subtle.sign('HMAC', key, enc.encode(`COHORT:${inviteCode}`));
  return Array.from(new Uint8Array(sig))
    .slice(0, 16)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

// ============================================================================
// Purple Probe 1 (R1.1 & R2.3): End-to-end Worker /api/sheet-proxy malformed JSON,
// 200 { ok: false }, network abort -> syncWorkerClient retains outbox
// ============================================================================
test('Purple R1.1 & R2.3: syncWorkerClient + googleSheetsAdapter + Worker /api/sheet-proxy retain outbox on malformed 200 JSON, 200 { ok: false }, and network abort', async (t) => {
  const env = installMockBrowserEnv({ onLine: true });
  t.after(() => env.teardown());

  const workerMod = await import(pathToFileURL(path.resolve('scripts/cloudflare-edge-worker.js')).href);
  const worker = workerMod.default;
  const idb = await import('../src/adapters/indexedDbRepo.js');
  const syncClient = await import('../src/adapters/syncWorkerClient.js');

  await idb.clearStore('sync_outbox');
  const mut = await syncClient.enqueueCloudSyncMutation(
    'MARK_DAY_COMPLETE',
    'appDataFolder/progress_log.json',
    { dayNumber: 7, completed: true }
  );

  const gasUrl = 'https://script.google.com/macros/s/AKfycbPurpleProbe999/exec';
  env.localStorage.setItem('ephphatha_sheets_sync_url', gasUrl);

  let gasMode = 'malformed_200';
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.endsWith('/api/sheet-proxy')) {
      return worker.fetch(
        new Request(u, {
          method: init.method || 'POST',
          headers: { ...(init.headers || {}), 'CF-Connecting-IP': '10.9.0.1' },
          body: init.body
        }),
        { GOOGLE_SHEETS_WEBAPP_URL: gasUrl },
        { waitUntil() {} }
      );
    }
    if (u === gasUrl) {
      if (gasMode === 'malformed_200') {
        return new Response('<html>not json</html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
      }
      if (gasMode === 'ok_false_200') {
        return new Response(JSON.stringify({ ok: false, error: 'GAS write rejected' }), { status: 200 });
      }
      if (gasMode === 'abort') {
        const err = new Error('Network abort');
        err.name = 'AbortError';
        throw err;
      }
    }
    throw new Error(`Unexpected fetch: ${u}`);
  };

  for (const mode of ['malformed_200', 'ok_false_200', 'abort']) {
    gasMode = mode;
    const res = await syncClient.flushSyncOutboxNow('MANUAL_FLUSH');
    assert.equal(res, null, `Mode ${mode} must return null`);
    const remaining = idb.getAllRecordsSync('sync_outbox');
    assert.equal(remaining.length, 1, `Mode ${mode} must retain outbox item`);
    assert.equal(remaining[0].id, mut.id);
  }
});

// ============================================================================
// Purple Probe 2 (R1.2): Worker POST /fellowship/:inviteCode preserves ctx receiver
// and swallows upstream rejection cleanly inside ctx.waitUntil
// ============================================================================
test('Purple R1.2: Worker POST /fellowship/:inviteCode invokes ctx.waitUntil with ctx receiver and resolves cleanly when GAS fetch throws', async (t) => {
  const prevFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = prevFetch; });

  const workerMod = await import(pathToFileURL(path.resolve('scripts/cloudflare-edge-worker.js')).href);
  const worker = workerMod.default;
  const gasUrl = 'https://script.google.com/macros/s/AKfycbPurpleProbe999/exec';
  const code = 'PRB234';
  const token = await computeCohortHmac(code);

  let waitPromise = null;
  const strictCtx = {
    waitUntil(p) {
      if (this !== strictCtx) {
        throw new TypeError('Illegal invocation: detached waitUntil');
      }
      waitPromise = p;
    }
  };

  globalThis.fetch = async () => {
    throw new Error('Upstream GAS socket reset');
  };

  const req = new Request(`https://edge.example.com/fellowship/${code}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Cohort-Token': token,
      'CF-Connecting-IP': '10.9.0.2'
    },
    body: JSON.stringify({
      cohort: { inviteCode: code, cohortName: 'Probe Cohort', members: [], reflections: [], prayers: [] }
    })
  });

  const res = await worker.fetch(req, { GOOGLE_SHEETS_WEBAPP_URL: gasUrl }, strictCtx);
  assert.equal(res.status, 200);
  assert.ok(waitPromise instanceof Promise);
  await assert.doesNotReject(() => waitPromise);
});

// ============================================================================
// Purple Probe 3 (R1.3 & R1.4 & R2.1): GAS email case/whitespace, constant-time
// token bypass probes, and mixed syncoutbox lock discipline
// ============================================================================
test('Purple R1.3, R1.4 & R2.1: GAS normalizes email/pinHash case & whitespace, rejects partial/whitespace admin tokens, and executes mixed syncoutbox under single ScriptLock', () => {
  const ss = new MockSpreadsheet();
  const gas = createGasTestHarness({
    scriptProperties: { EPHPHATHA_ADMIN_TOKEN: 'SuperSecretAdminToken_2026' },
    spreadsheet: ss
  });

  // Email case + whitespace & pinHash case normalization
  gas.callPost({
    action: 'saveUser',
    payload: {
      user: {
        userId: 'uid_email_ws',
        displayName: 'Anna George',
        email: '  Anna.George@Example.COM  ',
        pinHash: '  ABCD1234EF567890  '
      }
    }
  });
  const loginOk = gas.callPost({
    action: 'login',
    payload: {
      userId: 'new_device_id',
      email: '  anna.george@example.com ',
      pinHash: 'abcd1234ef567890'
    }
  });
  assert.equal(loginOk.data.found, true);
  assert.equal(loginOk.data.user.userId, 'uid_email_ws');

  // Wrong / missing pinHash fails closed
  const wrongPin = gas.callPost({
    action: 'login',
    payload: { userId: 'new_device_id', email: 'anna.george@example.com', pinHash: 'abcd1234ef567891' }
  });
  assert.equal(wrongPin.data.found, false);
  assert.equal(wrongPin.data.authError, 'Invalid PIN');

  const noPin = gas.callPost({
    action: 'login',
    payload: { userId: 'new_device_id', email: 'anna.george@example.com' }
  });
  assert.equal(noPin.data.found, false);
  assert.equal(noPin.data.authError, 'Invalid PIN');

  // Admin token bypass probes: whitespace secret, missing, partial prefix, longer prefix, whitespace token
  const gasWhitespaceSecret = createGasTestHarness({ scriptProperties: { EPHPHATHA_ADMIN_TOKEN: '   ' } });
  assert.equal(gasWhitespaceSecret.callGet({ action: 'getchristmasstats', adminToken: '' }).ok, false);
  assert.equal(gasWhitespaceSecret.callGet({ action: 'cleanupchristmasstats', adminToken: 'x' }).ok, false);

  for (const badParams of [
    { action: 'getchristmasstats' },
    { action: 'getchristmasstats', adminToken: 'SuperSecret' },
    { action: 'getchristmasstats', adminToken: 'SuperSecretAdminToken_2026_extra' },
    { action: 'getchristmasstats', adminToken: '   ' }
  ]) {
    assert.equal(gas.callGet(badParams).ok, false);
  }
  assert.equal(gas.callGet({ action: 'getchristmasstats', adminToken: 'SuperSecretAdminToken_2026' }).ok, true);

  // Mixed syncoutbox (MARK_DAY_COMPLETE + Fellowship_Cohorts) holds single outer lock without premature release
  gas.lockState.events.length = 0;
  gas.lockState.nestedDetected = false;
  const outboxRes = gas.callPost({
    action: 'syncOutbox',
    payload: {
      userId: 'uid_email_ws',
      items: [
        {
          id: 'out_1',
          actionType: 'MARK_DAY_COMPLETE',
          targetShard: 'appDataFolder/progress_log.json',
          payload: { userId: 'uid_email_ws', dayNumber: 12, completed: true }
        },
        {
          id: 'out_2',
          actionType: 'COHORT_UPDATE',
          targetShard: 'Ephphatha_Master_DB/Fellowship_Cohorts',
          payload: {
            cohort: { inviteCode: 'PRB777', cohortName: 'St. Luke Group', members: [], reflections: [], prayers: [] }
          }
        }
      ]
    }
  });
  assert.equal(outboxRes.ok, true);
  assert.equal(outboxRes.data.processedCount, 2);
  assert.equal(gas.lockState.nestedDetected, false);
  assert.equal(gas.lockState.depth, 0);
  assert.equal(gas.lockState.events.filter(e => e.op === 'waitLock').length, 1);
  assert.equal(gas.lockState.events.filter(e => e.op === 'releaseLock').length, 1);
});

// ============================================================================
// Purple Probe 4 (R1.5): Real node:crypto webcrypto pre-login -> AbortError ->
// cross-device sign-in -> auto-migrate -> locked-journal typed overwrite refusal
// ============================================================================
test('Purple R1.5: Real WebCrypto pre-login encrypt, AbortError profile/ciphertext preservation, cross-device auto-migrate, and typed locked-journal save refusal', async (t) => {
  const env = installMockBrowserEnv({ onLine: false });
  t.after(() => env.teardown());
  ensureAppControllerDom(env.document);

  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true, writable: true });
  env.window.crypto = webcrypto;

  env.location.search = '?mode=full';
  env.localStorage.setItem('ephphatha_selected_day', '1');
  env.localStorage.setItem('ephphatha_poc_scripture_v335', 'true');
  env.localStorage.setItem('ephphatha_scripture_vault_seeded_v380', '1');

  const idb = await import('../src/adapters/indexedDbRepo.js');
  const sec = await import('../src/domain/securityEngine.js');
  await idb.clearStore('journals_encrypted');
  await idb.clearStore('sync_outbox');

  const existingLocal = {
    displayName: 'Local Pilgrim',
    credentialIdHex: 'local_keep_111',
    rawIdBase64: Buffer.from('raw1').toString('base64')
  };
  env.localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(existingLocal));
  env.navigator.credentials.get = async () => {
    const e = new Error('User cancelled');
    e.name = 'AbortError';
    throw e;
  };

  const prePlain = 'Real WebCrypto prayer note';
  const preEnv = await sec.encryptJournalReflection(prePlain, 'default-device-credential');
  await idb.putRecord('journals_encrypted', { id: 'journal_day_4', dayNumber: 4, episodeTitle: 'Day 4', ...preEnv });

  const lockedEnv = await sec.encryptJournalReflection('Other device secret', 'other_device_seed_999');
  await idb.putRecord('journals_encrypted', { id: 'journal_day_2', dayNumber: 2, episodeTitle: 'Day 2', ...lockedEnv });

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('schedule_manifest_v3.json')) {
      return new Response(JSON.stringify({ periods: [], featured_days: {} }), { status: 200 });
    }
    if (!env.navigator.onLine) throw new Error('Offline');
    return new Response(JSON.stringify({
      ok: true,
      data: {
        found: true,
        user: { userId: 'cross_dev_uid_888', displayName: 'Cross Device Mary', email: 'mary@example.com' },
        progressMap: {},
        completedCount: 0
      }
    }), { status: 200 });
  };

  const appCtrl = await import('../src/ui/appController.js');
  await appCtrl.bootstrapEphphathaApp();

  // Offline sign-in with AbortError preserves existing profile & ciphertext
  env.navigator.onLine = false;
  env.document.getElementById('input-auth-login-name').value = 'mary@example.com';
  env.document.getElementById('input-auth-login-pin').value = '1234';
  env.document.getElementById('form-auth-signin').dispatchEvent({ type: 'submit', bubbles: false });

  await waitFor(() => env.document.getElementById('auth-modal-alert').textContent.includes('Welcome back'));
  assert.deepEqual(JSON.parse(env.localStorage.getItem('ephphatha_biometric_profile_v3')), existingLocal);
  assert.equal((await sec.tryDecryptJournalReflection(idb.getRecordSync('journals_encrypted', 'journal_day_4'), 'default-device-credential')).text, prePlain);

  // Online cross-device sign-in adopts canonical userId and auto-migrates pre-login journal
  env.navigator.onLine = true;
  env.document.getElementById('form-auth-signin').dispatchEvent({ type: 'submit', bubbles: false });
  await waitFor(() => JSON.parse(env.localStorage.getItem('ephphatha_biometric_profile_v3') || 'null')?.credentialIdHex === 'cross_dev_uid_888');

  const decNew = await sec.tryDecryptJournalReflection(idb.getRecordSync('journals_encrypted', 'journal_day_4'), 'cross_dev_uid_888');
  assert.equal(decNew.ok, true);
  assert.equal(decNew.text, prePlain);

  // Locked journal refuses overwrite even if user types into textarea
  await appCtrl.selectDay(2);
  const ta = env.document.getElementById('journal-textarea');
  assert.equal(ta.dataset.journalLocked, 'true');
  ta.value = 'Attempted overwrite text';
  const beforeCipher = idb.getRecordSync('journals_encrypted', 'journal_day_2').ciphertext;
  env.document.getElementById('btn-save-journal').click();
  await new Promise(r => setTimeout(r, 35));
  assert.equal(idb.getRecordSync('journals_encrypted', 'journal_day_2').ciphertext, beforeCipher);
});

// ============================================================================
// Purple Probe 5 (R2.2, R2.4, R2.5): Multi-param SW key, audioEngine seek restore,
// and Tier 2 multi-segment partial failure fallback
// ============================================================================
test('Purple R2.2, R2.4 & R2.5: sw.js preserves non-v params, audioEngine restores seek on loadedmetadata, and Tier 2 partial failure falls back cleanly', async (t) => {
  // 1. sw.js multi-query-param normalization
  const swCode = fs.readFileSync(path.resolve('sw.js'), 'utf8');
  const sandbox = {
    URL,
    Request: class {},
    Response: class {},
    caches: { async open() {}, async keys() { return []; }, async delete() {}, async match() {} },
    fetch: async () => ({}),
    self: { location: { href: 'https://ex.com/sw.js', origin: 'https://ex.com' }, skipWaiting() {}, clients: { claim: async () => {} }, addEventListener() {} }
  };
  sandbox.globalThis = sandbox;
  vm.runInContext(`${swCode}\nglobalThis.__sw = { getNormalizedCacheKey };`, vm.createContext(sandbox));
  const { getNormalizedCacheKey } = sandbox.__sw;

  assert.equal(getNormalizedCacheKey('https://ex.com/src/ui/appBoot.js?v=3.8.0&foo=1'), 'https://ex.com/src/ui/appBoot.js?foo=1');
  assert.equal(getNormalizedCacheKey('https://ex.com/src/ui/appBoot.js?foo=1&v=3.8.0'), 'https://ex.com/src/ui/appBoot.js?foo=1');
  assert.equal(getNormalizedCacheKey('https://ex.com/src/ui/appBoot.js?v=3.8.0&v=3.7.8'), 'https://ex.com/src/ui/appBoot.js');

  // 2. audioEngine loadedmetadata seek restore + ratechange
  const env = installMockBrowserEnv({
    onLine: true,
    fetchImpl: async () => new Response(new Uint8Array(8), { status: 206 })
  });
  t.after(() => env.teardown());

  const { EphphathaAudioEngine } = await import('../src/adapters/audioEngine.js');
  const engine = new EphphathaAudioEngine();
  engine.setAudioSource('ml');
  engine.loadDayAudio({
    day_number: 365,
    episode_title: 'New Jerusalem',
    period: { code: '12', name: 'The Church' },
    gdrive_audio_file_id: 'RealDriveFileIdDay365END',
    audio_duration_sec: 1400
  }, 125, false, null);
  engine.htmlAudio.duration = 1400;
  engine.htmlAudio.emit('loadedmetadata');
  assert.equal(engine.htmlAudio.currentTime, 125);
  assert.equal(env.mediaSession.positionCalls.at(-1).position, 125);
  engine.htmlAudio.playbackRate = 1.5;
  engine.htmlAudio.emit('ratechange');
  assert.equal(env.mediaSession.positionCalls.at(-1).playbackRate, 1.5);

  // 3. Tier 2 multi-segment partial failure falls back cleanly without partial cache pollution
  const idb = await import('../src/adapters/indexedDbRepo.js');
  await idb.clearStore('scripture_cache');
  const gw = await import(`../src/adapters/bibleFailoverGateway.js?purple=${Date.now()}`);
  gw.circuitBreakerState.forceTier1Fail = true;
  gw.circuitBreakerState.forceTier2Fail = false;
  gw.circuitBreakerState.forceTier3Fail = true;

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('Genesis%201')) return new Response(JSON.stringify({ verses: [{ chapter: 1, verse: 1, text: 'Gen 1:1' }] }), { status: 200 });
    if (u.includes('Genesis%202')) return new Response('Upstream error', { status: 500 });
    if (u.includes('Genesis%203')) return new Response(JSON.stringify({ verses: [{ chapter: 3, verse: 1, text: 'Gen 3:1' }] }), { status: 200 });
    throw new Error('Offline');
  };

  const t2PartialFail = await gw.fetchPassageWithFailover('Genesis 1-3', 'ഉൽപത്തി 1-3', { forceRefresh: true, preferredVersion: 'NABRE' });
  assert.equal(t2PartialFail.activeTier, 4);
  assert.equal(idb.getRecordSync('scripture_cache', 'Genesis 1-3::WEB::std'), null);
});

// ============================================================================
// Purple Probe 6 (R3.1, R3.2, R3.3): Whitespace note vs non-empty note, rapid
// toggles while TTS active, Search note-bearing Undo, and 365-day manifest check
// ============================================================================
test('Purple R3.1, R3.2 & R3.3: Whitespace note allows body-tap delete, rapid toggles preserve TTS, Search Undo restores note, and all 365 manifest days are OT-leak-free on checkpoints', async (t) => {
  // 1. Check ALL 365 days with real schedule_manifest_v3.json
  const { buildFull365Curriculum, PDF_AUDIO_FOLDERS_15 } = await import('../src/domain/periods.js');
  const manifest = JSON.parse(fs.readFileSync(path.resolve('data/schedule_manifest_v3.json'), 'utf8'));
  const { scheduleByDay } = buildFull365Curriculum(manifest);
  const otLeakRegex = /Conquest\s*&\s*Judges|Royal Kingdom|Divided Kingdom|Exile narrative|1220|1050|722|538\s*BC|Iron Age|United Monarchy|Babylonian Captiv/i;

  let checkpointDays = 0;
  for (let day = 1; day <= 365; day++) {
    const folder = PDF_AUDIO_FOLDERS_15.find(f => day >= f.day_start && day <= f.day_end);
    const dayObj = scheduleByDay[day];
    assert.ok(dayObj?.historical_context?.summary);
    if (folder.is_checkpoint) {
      checkpointDays++;
      assert.equal(dayObj.messianic_checkpoint?.gospel, folder.gospel);
      for (const field of ['era_date', 'geography', 'lineage', 'summary', 'summary_ml']) {
        assert.equal(otLeakRegex.test(dayObj.historical_context[field]), false, `Day ${day} ${field} leaked OT context`);
      }
    }
  }
  assert.equal(checkpointDays, 24);

  // 2. Reading & Search UX probes
  const env = installMockBrowserEnv({ onLine: false });
  t.after(() => env.teardown());
  ensureAppControllerDom(env.document);

  env.location.search = '?mode=full';
  env.localStorage.setItem('ephphatha_selected_day', '1');
  env.localStorage.setItem('ephphatha_poc_scripture_v335', 'true');
  env.localStorage.setItem('ephphatha_scripture_vault_seeded_v380', '1');
  env.localStorage.setItem('ephphatha_preferred_bible_version', 'NABRE');
  env.localStorage.setItem('ephphatha_nabre_default_migrated_v373b', '1');

  const idb = await import('../src/adapters/indexedDbRepo.js');
  await idb.clearStore('bookmarks');
  await idb.clearStore('sync_outbox');
  await idb.clearStore('scripture_cache');

  await idb.putRecord('scripture_cache', {
    id: 'Genesis 1-2::NABRE::std',
    reference_en: 'Genesis 1-2',
    reference_ml: 'ഉൽപത്തി 1-2',
    translation_en: 'NABRE',
    translation_ml: 'POC',
    verses: [
      { chapter: 1, verse: 1, ref_en: 'Genesis 1:1', ref_ml: 'ഉൽപത്തി 1:1', en: 'In the beginning God created the heavens.', ml: 'ആദിയിൽ ദൈവം സൃഷ്ടിച്ചു.' }
    ]
  });

  globalThis.fetch = async (url) => {
    if (String(url).includes('schedule_manifest_v3.json')) {
      return new Response(JSON.stringify({ periods: [], featured_days: {} }), { status: 200 });
    }
    throw new Error('Offline');
  };

  const { christmasSpeechEngine } = await import('../src/adapters/christmasSpeechEngine.js');
  let stopCalls = 0;
  const origStop = christmasSpeechEngine.stop.bind(christmasSpeechEngine);
  christmasSpeechEngine.stop = () => { stopCalls++; return origStop(); };
  t.after(() => { christmasSpeechEngine.stop = origStop; });

  const appCtrl = await import('../src/ui/appController.js');
  await appCtrl.bootstrapEphphathaApp();

  await waitFor(() => env.document.querySelectorAll('#verses-list .verse-card').length >= 1);
  const card = env.document.querySelector('#verses-list .verse-card');

  christmasSpeechEngine.isPlaying = true;
  stopCalls = 0;

  // Whitespace-only note saves as '' and is NOT treated as protected non-empty note on body tap
  card.querySelector('.verse-note-input').value = '   \t  ';
  card.querySelector('.verse-note-editor button').click();
  await waitFor(() => idb.getAllRecordsSync('bookmarks').length === 1);
  assert.equal(idb.getAllRecordsSync('bookmarks')[0].note, '');
  card.querySelector('.verse-body-tappable').click();
  await waitFor(() => idb.getAllRecordsSync('bookmarks').length === 0);
  assert.equal(stopCalls, 0);

  // Rapid 3x 🔖 toggle while TTS active
  const bmBtn = card.querySelectorAll('.verse-actions button').find(b => b.textContent.includes('🔖'));
  bmBtn.click();
  bmBtn.click();
  bmBtn.click();
  await new Promise(r => setTimeout(r, 30));
  assert.equal(idb.getAllRecordsSync('bookmarks').length, 1);
  assert.equal(stopCalls, 0);

  // Search un-bookmark on a note-bearing canonical bookmark restores note on Undo
  await idb.clearStore('bookmarks');
  const noteBm = {
    id: 'bm_canonical_1_1_v1',
    dayNumber: null,
    pocId: 1,
    chapter: 1,
    periodName: 'Pentateuch',
    referenceEn: 'Genesis 1:1',
    referenceMl: 'ഉൽപത്തി 1:1',
    verseNumber: 1,
    en: 'In the beginning God created the heavens.',
    ml: 'ആദിയിൽ ദൈവം സൃഷ്ടിച്ചു.',
    note: 'Preserve search note on Undo'
  };
  await idb.putRecord('bookmarks', noteBm);

  const searchInput = env.document.getElementById('bible-search-input');
  searchInput.value = 'heavens';
  searchInput.dispatchEvent({ type: 'input', bubbles: true });
  env.document.getElementById('btn-search-mode-verses').click();

  await waitFor(() => env.document.querySelectorAll('#bible-verse-search-results .bible-search-result-card').length >= 1);
  const searchSaveBtn = env.document.querySelector('#bible-verse-search-results .bible-search-result-card .verse-actions button');
  searchSaveBtn.click();

  await waitFor(() => !idb.getRecordSync('bookmarks', noteBm.id));
  const undoBtn = env.document.getElementById('ephphatha-undo-toast')?.querySelector('button');
  assert.ok(undoBtn);
  undoBtn.click();

  await waitFor(() => idb.getRecordSync('bookmarks', noteBm.id)?.note === 'Preserve search note on Undo');
  assert.equal(idb.getRecordSync('bookmarks', noteBm.id).note, 'Preserve search note on Undo');
});

// ============================================================================
// Gate 2 Repair 1 (R1.1): Concurrent flushSyncOutboxNow() while in-flight
// preserves mid-flight flushTimer and reschedules flush for mid-flight item
// ============================================================================
test('Gate 2 Repair R1.1: concurrent flushSyncOutboxNow() does not clear mid-flight flushTimer and reschedules flush for mid-flight enqueued item', async (t) => {
  const env = installMockBrowserEnv({ onLine: true });
  t.after(() => env.teardown());

  const scheduled15sCallbacks = [];
  let clearTimeoutCount = 0;
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  globalThis.setTimeout = (fn, ms, ...args) => {
    if (Number(ms) === 15000) {
      scheduled15sCallbacks.push(fn);
    }
    return origSetTimeout(fn, ms, ...args);
  };
  globalThis.clearTimeout = (id) => {
    clearTimeoutCount++;
    return origClearTimeout(id);
  };
  t.after(() => {
    globalThis.setTimeout = origSetTimeout;
    globalThis.clearTimeout = origClearTimeout;
  });

  const idb = await import('../src/adapters/indexedDbRepo.js');
  const syncClient = await import('../src/adapters/syncWorkerClient.js');
  await idb.clearStore('sync_outbox');

  const mut1 = await syncClient.enqueueCloudSyncMutation('MARK_DAY_COMPLETE', 'appDataFolder/progress_log.json', { dayNumber: 1, completed: true });

  let resolveFirstPost;
  let postBatches = [];
  globalThis.fetch = (_url, init = {}) => {
    const parsed = JSON.parse(init.body || '{}');
    postBatches.push(parsed);
    if (postBatches.length === 1) {
      return new Promise((resolve) => {
        resolveFirstPost = () => resolve(new Response(JSON.stringify({ ok: true, data: { processedCount: 1 } }), { status: 200 }));
      });
    }
    return Promise.resolve(new Response(JSON.stringify({ ok: true, data: { processedCount: 1 } }), { status: 200 }));
  };

  const p1 = syncClient.flushSyncOutboxNow('MANUAL_FLUSH');
  await waitFor(() => typeof resolveFirstPost === 'function');

  // Enqueue mut2 mid-flight -> schedules a 15s flushTimer
  const mut2 = await syncClient.enqueueCloudSyncMutation('ADD_BOOKMARK', 'appDataFolder/bookmarks.json', { id: 'bm_mid_flight' });
  const clearsBeforeConcurrent = clearTimeoutCount;

  // Concurrent flushSyncOutboxNow() while p1 is in-flight MUST coalesce without clearing mut2's timer
  const p2 = syncClient.flushSyncOutboxNow('MANUAL_FLUSH');
  assert.equal(postBatches.length, 1, 'Concurrent flushSyncOutboxNow must coalesce to the single in-flight POST');
  assert.equal(clearTimeoutCount, clearsBeforeConcurrent, 'Concurrent flushSyncOutboxNow must NOT clear mid-flight flushTimer');

  // Resolve first batch -> mut1 deleted, mut2 survives, and flush is rescheduled for mut2
  const scheduledBeforeResolve = scheduled15sCallbacks.length;
  resolveFirstPost();
  const [env1, env2] = await Promise.all([p1, p2]);
  assert.deepEqual(env2, env1, 'Coalesced flush must resolve to the same envelope');

  assert.equal(idb.getRecordSync('sync_outbox', mut1.id), null, 'First batch item must be deleted');
  assert.ok(idb.getRecordSync('sync_outbox', mut2.id), 'Mid-flight item must survive first flush');
  assert.ok(scheduled15sCallbacks.length > scheduledBeforeResolve, 'Rescheduled debounced flush must be queued after first batch completes with remaining outbox items');

  // Trigger the rescheduled callback to confirm mut2 flushes cleanly on the next cycle
  const rescheduledFn = scheduled15sCallbacks[scheduled15sCallbacks.length - 1];
  rescheduledFn();
  await waitFor(() => idb.getAllRecordsSync('sync_outbox').length === 0);
  assert.equal(idb.getAllRecordsSync('sync_outbox').length, 0, 'Mid-flight item must flush on the rescheduled cycle');
  assert.equal(postBatches.length, 2);
});

// ============================================================================
// Gate 2 Repair 2 (R1.3 & R2.1): GAS rejects default names, blocks email+pinHash
// from claiming legacy orphans, and maps Cohort_Members via mMap in saveCohortUnlocked_
// ============================================================================
test('Gate 2 Repair R1.3 & R2.1: GAS rejects Ephphatha Pilgrim/Pilgrim legacy claims, prevents email+pinHash orphan hijacking, and maps Cohort_Members via mMap in saveCohortUnlocked_', () => {
  const ss = new MockSpreadsheet();
  const usersHeaders = ['user_id', 'display_name', 'email_or_contact', 'auth_method', 'streak_days', 'grace_shields', 'active_cohort_code', 'last_active_day', 'preferred_bible_version', 'lang_preference', 'verse_weight', 'show_latin_vulgate', 'updated_at', 'reading_start_date', 'pin_hash'];
  const orphanEph = new Array(usersHeaders.length).fill('');
  orphanEph[1] = 'Ephphatha Pilgrim';
  orphanEph[4] = 77;
  const orphanPilgrim = new Array(usersHeaders.length).fill('');
  orphanPilgrim[1] = 'Pilgrim';
  orphanPilgrim[4] = 88;
  const orphanMartha = new Array(usersHeaders.length).fill('');
  orphanMartha[1] = 'Martha';
  orphanMartha[4] = 19;

  ss.seedSheet('Users', [usersHeaders, orphanEph, orphanPilgrim, orphanMartha]);
  // Reorder Cohort_Members columns intentionally
  ss.seedSheet('Cohort_Members', [
    ['updated_at', 'invite_code', 'encouragements', 'member_id', 'name', 'completed_count', 'streak_days', 'current_day', 'activity_status', 'role'],
    ['2026-01-01T00:00:00Z', 'COH999', 9, 'm_1', 'Old Name', 1, 1, 1, 'Reading', 'Member']
  ]);

  const gas = createGasTestHarness({ spreadsheet: ss });

  // 1. handleGetUser_ Lookup 4 rejects 'Ephphatha Pilgrim' and 'Pilgrim'
  assert.equal(gas.callPost({ action: 'getUser', payload: { userId: 'new_guest_1', displayName: 'Ephphatha Pilgrim' } }).data.found, false);
  assert.equal(gas.callPost({ action: 'getUser', payload: { userId: 'new_guest_2', displayName: 'Pilgrim' } }).data.found, false);

  // 2. saveUserUnlocked_ rejects claiming 'Ephphatha Pilgrim' and 'Pilgrim'
  const usersSheet = ss.getSheetByName('Users');
  const rowsBeforeDefaultSave = usersSheet.getLastRow();
  gas.callPost({ action: 'saveUser', payload: { user: { userId: 'u_def_1', displayName: 'Ephphatha Pilgrim', streakDays: 1 } } });
  gas.callPost({ action: 'saveUser', payload: { user: { userId: 'u_def_2', displayName: 'Pilgrim', streakDays: 2 } } });
  assert.equal(usersSheet.getLastRow(), rowsBeforeDefaultSave + 2, 'Default/placeholder names must insert new rows instead of claiming orphan rows');
  assert.equal(usersSheet.getRange(2, 5, 1, 1).getValues()[0][0], 77, 'Orphan Ephphatha Pilgrim row must remain untouched');
  assert.equal(usersSheet.getRange(3, 5, 1, 1).getValues()[0][0], 88, 'Orphan Pilgrim row must remain untouched');

  // 3. saveUserUnlocked_ with explicit email + pinHash does NOT claim legacy 'Martha' orphan row
  const rowsBeforeMartha = usersSheet.getLastRow();
  gas.callPost({
    action: 'saveUser',
    payload: {
      user: {
        userId: 'u_martha_new',
        displayName: 'Martha',
        email: 'martha@example.com',
        pinHash: 'hash_martha_123',
        streakDays: 3
      }
    }
  });
  assert.equal(usersSheet.getLastRow(), rowsBeforeMartha + 1, 'Explicit email+pinHash saveUser must NOT claim legacy displayName-only orphan row');
  assert.equal(usersSheet.getRange(4, 1, 1, 1).getValues()[0][0], '', 'Legacy Martha orphan user_id must remain empty');
  assert.equal(usersSheet.getRange(4, 5, 1, 1).getValues()[0][0], 19, 'Legacy Martha orphan streak must remain untouched');

  // 4. saveCohortUnlocked_ (via syncOutbox Fellowship_Cohorts AND via saveCohort) maps Cohort_Members via mMap on reordered headers
  const outboxRes = gas.callPost({
    action: 'syncOutbox',
    payload: {
      items: [
        {
          id: 'coh_out_1',
          actionType: 'COHORT_UPDATE',
          targetShard: 'Ephphatha_Master_DB/Fellowship_Cohorts',
          payload: {
            cohort: {
              inviteCode: 'COH999',
              cohortName: 'Ordered Cohort',
              members: [
                { id: 'm_1', name: 'Simon Peter', role: 'Steward', currentDay: 42, completedDaysCount: 41, streakDays: 14, activityStatus: 'Active', encouragements: 11 }
              ],
              reflections: [],
              prayers: []
            }
          }
        }
      ]
    }
  });
  assert.equal(outboxRes.ok, true);

  const memSheet = ss.getSheetByName('Cohort_Members');
  const mHeaders = memSheet.getRange(1, 1, 1, memSheet.getLastColumn()).getValues()[0];
  const mRow = memSheet.getRange(2, 1, 1, memSheet.getLastColumn()).getValues()[0];
  const col = (h) => mRow[mHeaders.indexOf(h)];
  assert.equal(col('invite_code'), 'COH999');
  assert.equal(col('member_id'), 'm_1');
  assert.equal(col('name'), 'Simon Peter');
  assert.equal(col('role'), 'Steward');
  assert.equal(col('current_day'), 42);
  assert.equal(col('completed_count'), 41);
  assert.equal(col('streak_days'), 14);
  assert.equal(col('activity_status'), 'Active');
  assert.equal(col('encouragements'), 11);

  // Also verify direct saveCohort preserves mMap alignment when adding a second member
  const saveCohRes = gas.callPost({
    action: 'saveCohort',
    payload: {
      cohort: {
        inviteCode: 'COH999',
        cohortName: 'Ordered Cohort',
        members: [
          { id: 'm_2', name: 'Andrew', role: 'Pilgrim Member', currentDay: 5, completedDaysCount: 4, streakDays: 4, activityStatus: 'Reading', encouragements: 3 }
        ]
      }
    }
  });
  assert.equal(saveCohRes.ok, true);
  const mRow2 = memSheet.getRange(3, 1, 1, memSheet.getLastColumn()).getValues()[0];
  assert.equal(mRow2[mHeaders.indexOf('member_id')], 'm_2');
  assert.equal(mRow2[mHeaders.indexOf('name')], 'Andrew');
  assert.equal(mRow2[mHeaders.indexOf('encouragements')], 3);
});

// ============================================================================
// Gate 2 Repair 3 (R2.4): audioEngine.getState().http206HeaderStatus on Day 1
// before loadDayAudio() reports 'HTTP 206 • Ready' (never 'Final Day (365)')
// ============================================================================
test('Gate 2 Repair R2.4: audioEngine.getState() before loadDayAudio() reports HTTP 206 • Ready on Day 1 and Final Day (365) on Day 365', async (t) => {
  const env = installMockBrowserEnv({ onLine: true });
  t.after(() => env.teardown());

  const { EphphathaAudioEngine } = await import('../src/adapters/audioEngine.js');
  const engine = new EphphathaAudioEngine();
  engine.setAudioSource('ml');

  const preLoad = engine.getState();
  assert.equal(preLoad.currentDay, 1);
  assert.equal(preLoad.http206HeaderStatus, 'HTTP 206 • Ready');
  assert.equal(preLoad.http206HeaderStatus.includes('Final Day (365)'), false);

  engine.loadDayAudio({
    day_number: 365,
    episode_title: 'New Jerusalem',
    period: { code: '12', name: 'The Church' },
    gdrive_audio_file_id: '1Ephphatha_Day_365_12_64kbps_HEAAC',
    audio_duration_sec: 1400
  }, 0, false, null);
  assert.equal(engine.getState().http206HeaderStatus, 'HTTP 206 • Final Day (365)');
});

// ============================================================================
// Gate 2 Repair 4 (R1.3 / R1.5): executeCloudLoginAndRestore preserves profile &
// journals on authError 'Invalid PIN' and refuses silent profile creation on
// AbortError + cloudRes { ok: true, data: { found: false } }
// ============================================================================
test('Gate 2 Repair R1.3 & R1.5: executeCloudLoginAndRestore leaves profile & pre-login journals untouched on Invalid PIN and refuses syncUser on AbortError + not found', async (t) => {
  const env = installMockBrowserEnv({ onLine: true });
  t.after(() => env.teardown());
  ensureAppControllerDom(env.document);

  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true, writable: true });
  env.window.crypto = webcrypto;

  env.location.search = '?mode=full';
  env.localStorage.setItem('ephphatha_selected_day', '1');
  env.localStorage.setItem('ephphatha_poc_scripture_v335', 'true');
  env.localStorage.setItem('ephphatha_scripture_vault_seeded_v380', '1');

  const idb = await import('../src/adapters/indexedDbRepo.js');
  const sec = await import('../src/domain/securityEngine.js');
  await idb.clearStore('journals_encrypted');
  await idb.clearStore('sync_outbox');

  const prePlain = 'Pre-login Day 5 prayer reflection';
  const preEnv = await sec.encryptJournalReflection(prePlain, 'default-device-credential');
  await idb.putRecord('journals_encrypted', { id: 'journal_day_5', dayNumber: 5, episodeTitle: 'Day 5', ...preEnv });

  const initialExistingProfile = {
    displayName: 'Existing Steward',
    credentialIdHex: 'existing_steward_hex_01',
    rawIdBase64: Buffer.from('steward-raw-id').toString('base64'),
    authenticatedAt: '2026-01-01T00:00:00.000Z'
  };
  env.localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(initialExistingProfile));

  // credentials.get succeeds (updating authenticatedAt if not restored)
  env.navigator.credentials.get = async () => ({ rawId: new Uint8Array([1, 2, 3]).buffer });

  let backendMode = 'invalid_pin';
  let syncUserCalls = 0;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('schedule_manifest_v3.json')) {
      return new Response(JSON.stringify({ periods: [], featured_days: {} }), { status: 200 });
    }
    const body = init.body ? JSON.parse(init.body) : {};
    if (body.action === 'syncUser') {
      syncUserCalls++;
      return new Response(JSON.stringify({ ok: true, data: {} }), { status: 200 });
    }
    if (backendMode === 'invalid_pin') {
      return new Response(JSON.stringify({
        ok: true,
        data: { found: false, authError: 'Invalid PIN' }
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      ok: true,
      data: { found: false }
    }), { status: 200 });
  };

  // Use a fresh isolated appController module instance so appState starts cleanly from initialExistingProfile
  const appCtrl = await import(`../src/ui/appController.js?gate2_repair=${Date.now()}`);
  await appCtrl.bootstrapEphphathaApp();

  // Case 1: authError 'Invalid PIN' restores prevBiometricProfile and leaves pre-login journal untouched
  env.document.getElementById('input-auth-login-name').value = 'steward@example.com';
  env.document.getElementById('input-auth-login-pin').value = '0000';
  env.document.getElementById('form-auth-signin').dispatchEvent({ type: 'submit', bubbles: false });

  await waitFor(() => env.document.getElementById('auth-modal-alert').textContent.includes('Invalid PIN'));
  assert.deepEqual(
    JSON.parse(env.localStorage.getItem('ephphatha_biometric_profile_v3')),
    initialExistingProfile,
    'Invalid PIN must restore previous ephphatha_biometric_profile_v3 untouched'
  );
  assert.ok(env.document.getElementById('btn-header-auth').textContent.includes('Existing'), 'appState.userProfile must remain unchanged on Invalid PIN');
  const decStillPre = await sec.tryDecryptJournalReflection(idb.getRecordSync('journals_encrypted', 'journal_day_5'), 'default-device-credential');
  assert.equal(decStillPre.ok, true, 'Pre-login journal must NOT be migrated on Invalid PIN');
  assert.equal(decStillPre.text, prePlain);

  // Case 2: AbortError + online cloudRes { ok: true, data: { found: false } } does NOT call syncUserDataToGoogleSheet and surfaces clear error
  backendMode = 'not_found';
  syncUserCalls = 0;
  env.navigator.credentials.get = async () => {
    const e = new Error('User aborted');
    e.name = 'AbortError';
    throw e;
  };
  env.document.getElementById('auth-modal-alert').textContent = '';
  env.document.getElementById('input-auth-login-name').value = 'unknown@example.com';
  env.document.getElementById('input-auth-login-pin').value = '1234';
  env.document.getElementById('form-auth-signin').dispatchEvent({ type: 'submit', bubbles: false });

  await waitFor(() => env.document.getElementById('auth-modal-alert').textContent.includes('Account not found'));
  assert.equal(syncUserCalls, 0, 'AbortError + online not-found must NOT call syncUserDataToGoogleSheet');
  assert.match(env.document.getElementById('auth-modal-alert').textContent, /Account not found and biometric prompt was cancelled/i);
  assert.deepEqual(
    JSON.parse(env.localStorage.getItem('ephphatha_biometric_profile_v3')),
    initialExistingProfile,
    'AbortError + online not-found must leave ephphatha_biometric_profile_v3 untouched'
  );
});
