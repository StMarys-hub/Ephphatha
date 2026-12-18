import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

import { installMockBrowserEnv } from './helpers/mockDom.mjs';

function walkJsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkJsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      results.push(full);
    }
  }
  return results;
}

// ============================================================================
// R2.2: sw.js precache normalization, exclusions, static ?v= & syntax checks
// ============================================================================
test('R2.2: sw.js getNormalizedCacheKey strips ?v=, matches CORE_ASSETS 100%, and excludes Christmas-only & duplicate YouTube JSON assets', async () => {
  const swPath = path.resolve(process.cwd(), 'sw.js');
  const swCode = fs.readFileSync(swPath, 'utf8');

  const listeners = new Map();
  const cacheMap = new Map();
  const mockCache = {
    async put(key, val) { cacheMap.set(String(key), val); },
    async match(key) { return cacheMap.get(String(key)) || null; }
  };

  const sandbox = {
    URL,
    Request: class MockRequest {
      constructor(url, init = {}) {
        this.url = typeof url === 'string' ? url : url.url;
        this.method = init.method || 'GET';
        this.mode = init.mode || 'cors';
      }
    },
    Response: class MockResponse {},
    caches: {
      async open() { return mockCache; },
      async keys() { return []; },
      async delete() { return true; },
      async match(key) { return mockCache.match(key); }
    },
    fetch: async () => ({ ok: true, status: 200, clone() { return this; } }),
    self: {
      location: { href: 'https://ephphatha.example.com/sw.js', origin: 'https://ephphatha.example.com' },
      skipWaiting() {},
      clients: { claim: async () => {}, matchAll: async () => [] },
      addEventListener(type, fn) { listeners.set(type, fn); }
    }
  };
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${swCode}\nglobalThis.__swInspect = { CACHE_NAME, CORE_ASSETS, getNormalizedCacheKey };`,
    ctx,
    { filename: 'sw.js' }
  );

  const { CACHE_NAME, CORE_ASSETS, getNormalizedCacheKey } = sandbox.__swInspect;
  assert.ok(CACHE_NAME.includes('3.8.0') || CACHE_NAME !== 'ephphatha-sanctuary-v3.7.8', 'CACHE_NAME should be bumped past v3.7.8');

  // 1. getNormalizedCacheKey strips ?v=
  assert.equal(
    getNormalizedCacheKey('https://ephphatha.example.com/src/ui/appBoot.js?v=3.7.8'),
    'https://ephphatha.example.com/src/ui/appBoot.js'
  );
  assert.equal(
    getNormalizedCacheKey('https://ephphatha.example.com/src/styles/main.css?v=3.8.0'),
    'https://ephphatha.example.com/src/styles/main.css'
  );

  // 2. CORE_ASSETS normalized keys match runtime unversioned & versioned requests 100%
  const coreKeySet = new Set(
    CORE_ASSETS.map(asset => getNormalizedCacheKey(new URL(asset, sandbox.self.location.href).href))
  );
  assert.equal(coreKeySet.size, CORE_ASSETS.length, 'Every CORE_ASSETS entry should map to a distinct normalized key');
  assert.equal(
    coreKeySet.has(getNormalizedCacheKey('https://ephphatha.example.com/src/ui/appBoot.js?v=3.7.8')),
    true
  );
  assert.equal(
    coreKeySet.has(getNormalizedCacheKey('https://ephphatha.example.com/src/ui/appController.js?v=9.9.9')),
    true
  );

  // 3. Excluded Christmas-only & unused duplicate YouTube JSON assets
  const excluded = [
    'christmasSpecial.css',
    'christmasSpecialController.js',
    'christmasFocusQuizUi.js',
    'christmasInstallModal.js',
    'christmasReminder.js',
    'christmasFocusQuiz.js',
    'christmasBeaconAdapter.js',
    'youtube_bible_in_a_year_365.json'
  ];
  for (const name of excluded) {
    assert.equal(
      CORE_ASSETS.some(a => a.includes(name)),
      false,
      `CORE_ASSETS must exclude ${name}`
    );
  }

  // Top-level imports of appController.js MUST remain precached
  assert.equal(CORE_ASSETS.some(a => a.includes('christmasSpecial.js')), true);
  assert.equal(CORE_ASSETS.some(a => a.includes('christmasSpeechEngine.js')), true);
});

test('R2.2 Static Invariants: zero internal ?v= query strings in index.html & src/**/*.js and valid JS/GS syntax', () => {
  const root = process.cwd();
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const srcFiles = walkJsFiles(path.join(root, 'src'));

  const violations = [];
  // Check index.html
  const htmlMatches = indexHtml.match(/[^\s"'<>]+\?v=[A-Za-z0-9._-]+/g) || [];
  for (const m of htmlMatches) {
    violations.push(`index.html: ${m}`);
  }

  // Check src/**/*.js (excluding YouTube watch URLs and /audio/:id?v= Drive audio version query)
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      const matches = line.match(/[^\s"'`<>]+\?v=[^\s"'`<>]+/g);
      if (!matches) return;
      for (const m of matches) {
        if (/youtube\.com|youtu\.be/i.test(m)) continue;
        if (/\/audio\/.*?\?v=|\$\{versionTag\}/i.test(line)) continue;
        if (m.includes('?v=${')) continue; // dynamic audio Drive versionTag template in audioEngine.js
        violations.push(`${path.relative(root, file)}:${idx + 1}: ${m}`);
      }
    });
  }

  assert.deepEqual(violations, [], `Found forbidden internal ?v= query strings:\n${violations.join('\n')}`);

  // Eager christmasSpecial.css link should not be in index.html
  assert.equal(
    /<link[^>]+christmasSpecial\.css/i.test(indexHtml),
    false,
    'christmasSpecial.css must be lazy-loaded rather than eagerly linked in index.html'
  );

  // Syntax check (node --check) on all src/**/*.js, sw.js, scripts/cloudflare-edge-worker.js, and VM parse on .gs
  const jsToCheck = [
    ...srcFiles,
    path.join(root, 'sw.js'),
    path.join(root, 'scripts', 'cloudflare-edge-worker.js')
  ];
  for (const f of jsToCheck) {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  }
  const gsCode = fs.readFileSync(path.join(root, 'scripts', 'google-sheets-backend.gs'), 'utf8');
  assert.doesNotThrow(() => new vm.Script(gsCode, { filename: 'scripts/google-sheets-backend.gs' }));
});

// ============================================================================
// R2.4: audioEngine.js MediaSession + bounded CORS Range prefetch + Day 365
// ============================================================================
test('R2.4: audioEngine updates MediaSession position/playbackState on events, issues bounded CORS Range prefetch for Day N+1, and sets prefetchedNextDay=null on Day 365', async (t) => {
  const fetchCalls = [];
  const env = installMockBrowserEnv({
    onLine: true,
    fetchImpl: async (url, init = {}) => {
      fetchCalls.push({ url: String(url), init });
      return new Response(new Uint8Array(64), {
        status: 206,
        headers: { 'Content-Range': 'bytes 0-63/1024' }
      });
    }
  });
  t.after(() => env.teardown());

  const { EphphathaAudioEngine } = await import('../src/adapters/audioEngine.js');
  const engine = new EphphathaAudioEngine();
  engine.setEdgeProxyUrl('https://edge.example.com');
  engine.setAudioSource('ml');

  const scheduleMap = {
    1: {
      day_number: 1,
      episode_title: 'The Creation',
      period: { code: '01', name: 'Early World' },
      gdrive_audio_file_id: 'RealDriveFileIdDay001ABC',
      audio_duration_sec: 1200
    },
    2: {
      day_number: 2,
      episode_title: 'The Fall',
      period: { code: '01', name: 'Early World' },
      gdrive_audio_file_id: 'RealDriveFileIdDay002XYZ',
      audio_duration_sec: 1300
    },
    365: {
      day_number: 365,
      episode_title: 'New Jerusalem',
      period: { code: '12', name: 'The Church' },
      gdrive_audio_file_id: 'RealDriveFileIdDay365END',
      audio_duration_sec: 1400
    }
  };
  if (typeof engine.setScheduleMap === 'function') {
    engine.setScheduleMap(scheduleMap);
  }

  // 1. Load Day 1 -> triggers CORS Range prefetch for Day 2
  engine.loadDayAudio(scheduleMap[1], 0, false, scheduleMap[2]);
  assert.equal(engine.prefetchedNextDay, 2);

  await new Promise(r => setTimeout(r, 30));
  const day2Prefetch = fetchCalls.find(c => c.url.includes('RealDriveFileIdDay002XYZ'));
  assert.ok(day2Prefetch, 'Loading Day 1 must prefetch Day 2 audio URL');
  assert.notEqual(day2Prefetch.init?.mode, 'no-cors', 'Prefetch must NEVER fall back to no-cors');
  assert.match(String(day2Prefetch.init?.headers?.Range || day2Prefetch.init?.headers?.range || ''), /^bytes=0-\d+$/);

  // 2. MediaSession setPositionState & playbackState on loadedmetadata, play, pause, ratechange
  env.mediaSession.positionCalls.length = 0;
  engine.htmlAudio.duration = 1200;
  engine.htmlAudio.currentTime = 45;
  engine.htmlAudio.playbackRate = 1.0;
  engine.htmlAudio.emit('loadedmetadata');
  assert.ok(env.mediaSession.positionCalls.length >= 1, 'loadedmetadata must call setPositionState');
  assert.equal(env.mediaSession.positionCalls.at(-1).duration, 1200);

  engine.htmlAudio.paused = false;
  engine.htmlAudio.emit('play');
  assert.equal(env.mediaSession.playbackState, 'playing');
  assert.ok(env.mediaSession.positionCalls.length >= 2, 'play must call setPositionState');

  engine.htmlAudio.playbackRate = 1.25;
  engine.htmlAudio.emit('ratechange');
  assert.equal(env.mediaSession.positionCalls.at(-1).playbackRate, 1.25, 'ratechange must update setPositionState playbackRate');

  engine.htmlAudio.paused = true;
  engine.htmlAudio.emit('pause');
  assert.equal(env.mediaSession.playbackState, 'paused');

  // 3. Day 365 -> prefetchedNextDay === null, no Day 366 fetch, http206HeaderStatus does NOT say Day 2 Pre-Cached
  const countBefore365 = fetchCalls.length;
  engine.loadDayAudio(scheduleMap[365], 0, false, null);
  await new Promise(r => setTimeout(r, 30));
  assert.equal(engine.prefetchedNextDay, null, 'Day 365 must have prefetchedNextDay === null');
  assert.equal(fetchCalls.length, countBefore365, 'Day 365 must not issue any Day 366 prefetch');

  engine.usingEdgeStream = false; // Force non-stream status branch that previously fell back to `Day ${prefetchedNextDay || 2} Pre-Cached`
  const state365 = engine.getState();
  assert.equal(state365.http206HeaderStatus.includes('Day 2 Pre-Cached'), false, 'Day 365 status must never claim Day 2 Pre-Cached');
});

// ============================================================================
// R2.5: bibleFailoverGateway.js one-time seeding, parallel Tier 2, versioned cache, Tier 4 lazy hydration
// ============================================================================
test('R2.5: bibleFailoverGateway seeds IDB once, fetches Tier 2 segments in parallel, isolates WEB/BSB cache keys, and lazily hydrates Tier 4 offline vault', async (t) => {
  const env = installMockBrowserEnv({ onLine: true });
  t.after(() => env.teardown());

  const idb = await import('../src/adapters/indexedDbRepo.js');
  await idb.clearStore('scripture_cache');

  const vaultPayload = {
    passages: {
      'Genesis 1': {
        reference_en: 'Genesis 1',
        reference_ml: 'ഉൽപത്തി 1',
        translation_en: 'BSB',
        verses: [{ chapter: 1, verse: 1, en: 'In the beginning (BSB Vault)...', ml: 'ആദിയിൽ ദൈവം ആകാശവും ഭൂമിയും സൃഷ്ടിച്ചു.' }]
      }
    }
  };

  let vaultFetchCount = 0;
  const activeTier2Fetches = [];
  let maxConcurrentTier2 = 0;
  let currentConcurrentTier2 = 0;

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('scripture_fallback_vault.json')) {
      vaultFetchCount++;
      return new Response(JSON.stringify(vaultPayload), { status: 200 });
    }
    if (u.includes('bible-api.com')) {
      currentConcurrentTier2++;
      if (currentConcurrentTier2 > maxConcurrentTier2) maxConcurrentTier2 = currentConcurrentTier2;
      activeTier2Fetches.push(u);
      await new Promise(r => setTimeout(r, 25));
      currentConcurrentTier2--;
      const chMatch = u.match(/Genesis%20(\d+)/i);
      const ch = chMatch ? Number(chMatch[1]) : 1;
      return new Response(JSON.stringify({
        verses: [{ chapter: ch, verse: 1, text: `WEB Genesis ${ch}:1 verse text` }]
      }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${u}`);
  };

  // Fresh instance for Boot 1
  const gw1 = await import(`../src/adapters/bibleFailoverGateway.js?t=${Date.now()}_boot1`);

  // Spy on putRecord count via onStorageLatency
  let scripturePutCount = 0;
  const unsubLat = idb.onStorageLatency((m) => {
    if (m.operation === 'OPTIMISTIC_WRITE' && m.storeName === 'scripture_cache') {
      scripturePutCount++;
    }
  });
  t.after(unsubLat);

  // 1. initScriptureVault runs IDB writes on Boot 1 only
  await gw1.initScriptureVault();
  assert.equal(vaultFetchCount, 1);
  assert.ok(scripturePutCount >= 1, 'First boot should seed scripture_cache in IDB');
  assert.equal(env.localStorage.getItem('ephphatha_scripture_vault_seeded_v380'), '1');

  const putsAfterBoot1 = scripturePutCount;
  await gw1.initScriptureVault();
  assert.equal(vaultFetchCount, 1, 'Second boot initScriptureVault must not refetch vault JSON');
  assert.equal(scripturePutCount, putsAfterBoot1, 'Second boot initScriptureVault must perform 0 IDB writes');

  // 2. Tier 2 Promise.all parallel segment fetch for Genesis 1-3
  gw1.circuitBreakerState.forceTier1Fail = true;
  gw1.circuitBreakerState.forceTier2Fail = false;
  gw1.circuitBreakerState.forceTier3Fail = false;

  const t2Multi = await gw1.fetchPassageWithFailover('Genesis 1-3', 'ഉൽപത്തി 1-3', { forceRefresh: true });
  assert.equal(t2Multi.activeTier, 2);
  assert.equal(maxConcurrentTier2, 3, 'Genesis 1-3 Tier 2 must initiate all 3 chapter fetches concurrently via Promise.all');
  assert.deepEqual(t2Multi.verses.map(v => v.chapter), [1, 2, 3], 'Parallel Tier 2 must preserve chapter order');

  // 3. Version-keyed isolation between Tier 2 (WEB) and Tier 3 (BSB)
  const t2Single = await gw1.fetchPassageWithFailover('Genesis 1', 'ഉൽപത്തി 1', { forceRefresh: true, preferredVersion: 'NABRE' });
  assert.equal(t2Single.activeTier, 2);
  assert.equal(t2Single.translation_en, 'WEB');

  gw1.circuitBreakerState.forceTier2Fail = true;
  const t3Single = await gw1.fetchPassageWithFailover('Genesis 1', 'ഉൽപത്തി 1', { forceRefresh: true, preferredVersion: 'NABRE' });
  assert.equal(t3Single.activeTier, 3);
  assert.equal(t3Single.translation_en, 'BSB');

  const webCacheEntry = idb.getRecordSync('scripture_cache', 'Genesis 1::WEB::std');
  const bsbCacheEntry = idb.getRecordSync('scripture_cache', 'Genesis 1::BSB::std');
  assert.ok(webCacheEntry && webCacheEntry.translation_en === 'WEB', 'Tier 2 must store under Genesis 1::WEB::std');
  assert.ok(bsbCacheEntry && bsbCacheEntry.translation_en === 'BSB', 'Tier 3 must store under Genesis 1::BSB::std without overwriting WEB');

  // 4. Boot 2+ starting offline -> Tier 4 lazy hydration from SW precache JSON for uncached vault passage
  await idb.clearStore('scripture_cache');
  const vaultPayload2 = {
    passages: {
      'Psalm 23': {
        reference_en: 'Psalm 23',
        reference_ml: 'സങ്കീർത്തനങ്ങൾ 23',
        translation_en: 'BSB',
        verses: [{ chapter: 23, verse: 1, en: 'The LORD is my shepherd; I shall not want.', ml: 'കർത്താവ് എന്റെ ഇടയനാണ്; എനിക്ക് ഒന്നിനും കുറവുണ്ടാകയില്ല.' }]
      }
    }
  };
  let lazyVaultFetched = false;
  globalThis.fetch = async (url) => {
    if (String(url).includes('scripture_fallback_vault.json')) {
      lazyVaultFetched = true;
      return new Response(JSON.stringify(vaultPayload2), { status: 200 });
    }
    throw new Error('Offline');
  };

  env.navigator.onLine = false;
  const gw2 = await import(`../src/adapters/bibleFailoverGateway.js?t=${Date.now()}_boot2`);
  await gw2.initScriptureVault(); // returns early because ephphatha_scripture_vault_seeded_v380 === '1'
  assert.equal(lazyVaultFetched, false, 'initScriptureVault should skip on Boot 2');

  const t4Offline = await gw2.fetchPassageWithFailover('Psalm 23', 'സങ്കീർത്തനങ്ങൾ 23');
  assert.equal(t4Offline.activeTier, 4);
  assert.equal(lazyVaultFetched, true, 'Tier 4 must lazily hydrate fallbackVaultMemory when Boot 2+ starts offline');
  assert.match(t4Offline.verses[0].en, /shepherd/i);
});
