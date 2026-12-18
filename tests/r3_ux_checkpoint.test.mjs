import test from 'node:test';
import assert from 'node:assert/strict';

import { ensureAppControllerDom, installMockBrowserEnv } from './helpers/mockDom.mjs';

async function waitFor(predicate, timeoutMs = 2000, stepMs = 15) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise(r => setTimeout(r, stepMs));
  }
  throw new Error('Timed out waiting for async UI condition');
}

function findUndoButton(doc) {
  const toast = doc.getElementById('ephphatha-undo-toast');
  if (!toast || toast.classList.contains('hidden')) return null;
  return toast.querySelector('button');
}

function findActionBtn(card, iconPrefix) {
  return card.querySelectorAll('.verse-actions button').find(b => b.textContent.includes(iconPrefix)) || null;
}

// ============================================================================
// R3.1 & R3.2: appController.js & canonicalBibleController.js UX, Note Protection, Undo
// ============================================================================
test('R3.1 & R3.2: Reading, Vault, Canonical Bible & Search preserve TTS + open editors, protect non-empty notes on body tap, and support Undo toast restoration', async (t) => {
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

  // Seed Day 1 passage (Genesis 1-2) and Canonical Genesis 1 in scripture_cache for instant offline render
  const day1Passage = {
    id: 'Genesis 1-2::NABRE::std',
    reference_en: 'Genesis 1-2',
    reference_ml: 'ഉൽപത്തി 1-2',
    translation_en: 'NABRE',
    translation_ml: 'POC',
    verses: [
      { chapter: 1, verse: 1, ref_en: 'Genesis 1:1', ref_ml: 'ഉൽപത്തി 1:1', en: 'In the beginning, when God created the heavens and the earth.', ml: 'ആദിയിൽ ദൈവം ആകാശവും ഭൂമിയും സൃഷ്ടിച്ചു.' },
      { chapter: 1, verse: 2, ref_en: 'Genesis 1:2', ref_ml: 'ഉൽപത്തി 1:2', en: 'The earth was a formless wasteland, and darkness covered the abyss.', ml: 'ഭൂമി രൂപരഹിതവും ശൂന്യവുമായിരുന്നു.' }
    ]
  };
  await idb.putRecord('scripture_cache', day1Passage);
  await idb.putRecord('scripture_cache', {
    id: 'Genesis 1::NABRE::std',
    reference_en: 'Genesis 1',
    reference_ml: 'ഉൽപത്തി 1',
    translation_en: 'NABRE',
    translation_ml: 'POC',
    verses: [
      { chapter: 1, verse: 1, ref_en: 'Genesis 1:1', ref_ml: 'ഉൽപത്തി 1:1', en: 'In the beginning, when God created the heavens and the earth.', ml: 'ആദിയിൽ ദൈവം ആകാശവും ഭൂമിയും സൃഷ്ടിച്ചു.' },
      { chapter: 1, verse: 3, ref_en: 'Genesis 1:3', ref_ml: 'ഉൽപത്തി 1:3', en: 'Then God said, "Let there be light," and there was light.', ml: 'ദൈവം അരുളിച്ചെയ്തു: പ്രകാശം ഉണ്ടാകട്ടെ.' }
    ]
  });

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('schedule_manifest_v3.json')) {
      return new Response(JSON.stringify({ periods: [], featured_days: {} }), { status: 200 });
    }
    throw new Error(`Offline in test: ${u}`);
  };

  const { christmasSpeechEngine } = await import('../src/adapters/christmasSpeechEngine.js');
  let stopCallCount = 0;
  const origStop = christmasSpeechEngine.stop.bind(christmasSpeechEngine);
  christmasSpeechEngine.stop = () => {
    stopCallCount++;
    return origStop();
  };
  t.after(() => { christmasSpeechEngine.stop = origStop; });

  const appCtrl = await import('../src/ui/appController.js');
  await appCtrl.bootstrapEphphathaApp();

  // Wait for Reading verses to render
  await waitFor(() => env.document.querySelectorAll('#verses-list .verse-card').length >= 2);
  const cards = env.document.querySelectorAll('#verses-list .verse-card');
  const card1 = cards[0];
  const card2 = cards[1];

  // Simulate active continuous TTS + open note editor on verse 2
  christmasSpeechEngine.isPlaying = true;
  stopCallCount = 0;
  const v2NoteBtn = findActionBtn(card2, '📝');
  v2NoteBtn.click();
  const v2Editor = card2.querySelector('.verse-note-editor');
  assert.equal(v2Editor.classList.contains('hidden'), false, 'Verse 2 note editor should be open');

  // --------------------------------------------------------------------------
  // 1. R3.1: Clicking 🔖 on verse 1 updates DOM in-place without stopping TTS or closing verse 2 editor
  // --------------------------------------------------------------------------
  const v1BmBtn = findActionBtn(card1, '🔖');
  v1BmBtn.click();
  await waitFor(() => idb.getAllRecordsSync('bookmarks').length === 1 && card1.classList.contains('verse-highlighted'));

  assert.equal(stopCallCount, 0, 'Clicking 🔖 must NOT call christmasSpeechEngine.stop()');
  assert.equal(card1.classList.contains('verse-highlighted'), true, 'Verse 1 card must highlight in-place');
  assert.equal(v1BmBtn.classList.contains('bookmarked'), true);
  assert.equal(v2Editor.classList.contains('hidden'), false, 'Verse 2 open note editor must NOT be destroyed');
  assert.equal(env.document.querySelectorAll('#verses-list .verse-card')[1], card2, 'Verse cards must update in-place without re-creating DOM');

  // --------------------------------------------------------------------------
  // 2. R3.1: Saving an inline note on verse 1 updates DOM in-place without stopping TTS or closing verse 2 editor
  // --------------------------------------------------------------------------
  const v1NoteBtn = findActionBtn(card1, '📝');
  v1NoteBtn.click();
  const v1Input = card1.querySelector('.verse-note-input');
  const v1SaveBtn = card1.querySelector('.verse-note-editor button');
  v1Input.value = 'God creates light from darkness';
  v1SaveBtn.click();

  await waitFor(() => {
    const bms = idb.getAllRecordsSync('bookmarks');
    return bms.length === 1 && bms[0].note === 'God creates light from darkness' && !card1.querySelector('.verse-note-chip').classList.contains('hidden');
  });
  const savedBmId = idb.getAllRecordsSync('bookmarks')[0].id;

  assert.equal(stopCallCount, 0, 'Saving note must NOT call christmasSpeechEngine.stop()');
  assert.equal(v2Editor.classList.contains('hidden'), false, 'Verse 2 open editor must remain open after saving note on verse 1');
  assert.match(card1.querySelector('.verse-note-chip').textContent, /God creates light from darkness/);

  // --------------------------------------------------------------------------
  // 3. R3.2: Casual tap on verse 1 body NEVER deletes bookmark with non-empty note
  // --------------------------------------------------------------------------
  const v1Editor = card1.querySelector('.verse-note-editor');
  v1Editor.classList.add('hidden');
  card1.querySelector('.verse-body-tappable').click();
  await waitFor(() => !v1Editor.classList.contains('hidden'));

  assert.ok(idb.getRecordSync('bookmarks', savedBmId), 'Body tap must NOT delete bookmark with non-empty note');
  assert.equal(idb.getRecordSync('bookmarks', savedBmId).note, 'God creates light from darkness');
  assert.equal(v1Editor.classList.contains('hidden'), false, 'Body tap on noted verse should reveal note editor instead');

  // --------------------------------------------------------------------------
  // 4. R3.1 & R3.2: Vault 🗑️ deletes without stopping TTS + Undo restores snapshot in IDB, outbox & DOM
  // --------------------------------------------------------------------------
  await idb.clearStore('sync_outbox');
  const vaultDelBtn = env.document.querySelectorAll('#vault-bookmarks-list button').find(b => b.textContent.includes('🗑️'));
  assert.ok(vaultDelBtn, 'Vault bookmark remove button must exist');
  vaultDelBtn.click();

  await waitFor(() => idb.getAllRecordsSync('bookmarks').length === 0 && Boolean(findUndoButton(env.document)));
  assert.equal(stopCallCount, 0, 'Vault delete must NOT call christmasSpeechEngine.stop()');
  assert.equal(card1.classList.contains('verse-highlighted'), false, 'Reading card must un-highlight in-place on Vault delete');
  assert.ok(idb.getAllRecordsSync('sync_outbox').some(m => m.actionType === 'REMOVE_BOOKMARK'));

  const undoBtnVault = findUndoButton(env.document);
  assert.ok(undoBtnVault, '#ephphatha-undo-toast with Undo button must appear on Vault delete');
  undoBtnVault.click();

  await waitFor(() => idb.getAllRecordsSync('bookmarks').length === 1 && card1.classList.contains('verse-highlighted'));
  assert.equal(idb.getRecordSync('bookmarks', savedBmId).note, 'God creates light from darkness');
  assert.equal(card1.classList.contains('verse-highlighted'), true, 'Undo must restore highlight in-place');
  assert.ok(idb.getAllRecordsSync('sync_outbox').some(m => m.actionType === 'ADD_BOOKMARK'));

  // --------------------------------------------------------------------------
  // 5. R3.2: Reading 🔖 explicit delete + Undo toast
  // --------------------------------------------------------------------------
  await idb.clearStore('sync_outbox');
  v1BmBtn.click();
  await waitFor(() => idb.getAllRecordsSync('bookmarks').length === 0 && Boolean(findUndoButton(env.document)));
  assert.ok(idb.getAllRecordsSync('sync_outbox').some(m => m.actionType === 'REMOVE_BOOKMARK'));

  const undoBtnReading = findUndoButton(env.document);
  assert.ok(undoBtnReading, '#ephphatha-undo-toast must appear when deleting via Reading 🔖');
  undoBtnReading.click();
  await waitFor(() => idb.getAllRecordsSync('bookmarks').length === 1 && card1.classList.contains('verse-highlighted'));
  assert.equal(idb.getRecordSync('bookmarks', savedBmId).note, 'God creates light from darkness');

  // --------------------------------------------------------------------------
  // 6. R3.2: Canonical Bible chapter view note protection + Undo + sync_outbox
  // --------------------------------------------------------------------------
  const bibleCtrl = await import('../src/ui/canonicalBibleController.js');
  await bibleCtrl.openCanonicalChapter(1, 1);

  await waitFor(() => env.document.querySelectorAll('#bible-verses-stream .verse-card').length >= 2);
  const bCard1 = env.document.querySelectorAll('#bible-verses-stream .verse-card')[0];
  const bNoteBtn = findActionBtn(bCard1, '📝');
  bNoteBtn.click();
  bCard1.querySelector('.verse-note-input').value = 'Canonical Bible reflection note';
  bCard1.querySelector('.verse-note-editor button').click();

  const canonicalBmId = 'bm_canonical_1_1_v1';
  await waitFor(() => idb.getRecordSync('bookmarks', canonicalBmId)?.note === 'Canonical Bible reflection note' && bCard1.classList.contains('verse-highlighted'));

  // Body tap must NOT delete bookmark with non-empty note
  bCard1.querySelector('.verse-note-editor').classList.add('hidden');
  bCard1.querySelector('.verse-body-tappable').click();
  await waitFor(() => !bCard1.querySelector('.verse-note-editor').classList.contains('hidden'));
  assert.ok(idb.getRecordSync('bookmarks', canonicalBmId), 'Canonical Bible body tap must NOT delete bookmark with non-empty note');
  assert.equal(bCard1.querySelector('.verse-note-editor').classList.contains('hidden'), false);

  // Explicit 🔖 delete + Undo
  await idb.clearStore('sync_outbox');
  findActionBtn(bCard1, '🔖').click();
  await waitFor(() => !idb.getRecordSync('bookmarks', canonicalBmId) && Boolean(findUndoButton(env.document)));
  assert.ok(idb.getAllRecordsSync('sync_outbox').some(m => m.actionType === 'REMOVE_BOOKMARK'));

  const undoBtnBible = findUndoButton(env.document);
  assert.ok(undoBtnBible, '#ephphatha-undo-toast must appear in Canonical Bible view');
  undoBtnBible.click();
  await waitFor(() => idb.getRecordSync('bookmarks', canonicalBmId)?.note === 'Canonical Bible reflection note' && bCard1.classList.contains('verse-highlighted'));
  assert.equal(bCard1.classList.contains('verse-highlighted'), true);
  assert.ok(idb.getAllRecordsSync('sync_outbox').some(m => m.actionType === 'ADD_BOOKMARK'));

  // --------------------------------------------------------------------------
  // 7. R3.2: Canonical Bible Search results save/delete + Undo + sync_outbox
  // --------------------------------------------------------------------------
  // Test deleting a note-less search result bookmark (Genesis 1:3) via search saveBtn + Undo
  await idb.clearStore('sync_outbox');
  const searchInput = env.document.getElementById('bible-search-input');
  searchInput.value = 'light';
  searchInput.dispatchEvent({ type: 'input', bubbles: true });
  env.document.getElementById('btn-search-mode-verses').click();

  await waitFor(() => env.document.querySelectorAll('#bible-verse-search-results .bible-search-result-card').length >= 1);
  const searchCard = env.document.querySelectorAll('#bible-verse-search-results .bible-search-result-card')[0];
  const searchSaveBtn = searchCard.querySelector('.verse-actions button');

  // Save bookmark via Search button
  searchSaveBtn.click();
  const searchBmId = 'bm_canonical_1_1_v3';
  await waitFor(() => Boolean(idb.getRecordSync('bookmarks', searchBmId)) && searchSaveBtn.textContent.includes('Saved'));
  assert.ok(idb.getAllRecordsSync('sync_outbox').some(m => m.actionType === 'ADD_BOOKMARK'));

  // Delete via Search button -> Undo toast + REMOVE_BOOKMARK
  await idb.clearStore('sync_outbox');
  searchSaveBtn.click();
  await waitFor(() => !idb.getRecordSync('bookmarks', searchBmId) && Boolean(findUndoButton(env.document)));
  assert.ok(idb.getAllRecordsSync('sync_outbox').some(m => m.actionType === 'REMOVE_BOOKMARK'));

  const undoBtnSearch = findUndoButton(env.document);
  assert.ok(undoBtnSearch, '#ephphatha-undo-toast must appear on Bible Search un-bookmark');
  undoBtnSearch.click();
  await waitFor(() => Boolean(idb.getRecordSync('bookmarks', searchBmId)) && searchSaveBtn.textContent.includes('Saved'));
  assert.ok(searchSaveBtn.textContent.includes('Saved'));
});

// ============================================================================
// R3.3: periods.js Gospel Checkpoint historical_context overrides
// ============================================================================
test('R3.3: periods.js overrides historical_context for all 24 Gospel Checkpoint days and preserves adjacent Period context', async () => {
  const { buildFull365Curriculum } = await import('../src/domain/periods.js');
  const { scheduleByDay } = buildFull365Curriculum({});

  const johnDays = [99, 100, 101, 102, 103, 104, 105];
  const markDays = [154, 155, 156, 157, 158, 159, 160, 161];
  const matthewDays = [258, 259, 260, 261, 262, 263, 264, 265, 266];
  const allCheckpoints = [...johnDays, ...markDays, ...matthewDays];
  assert.equal(allCheckpoints.length, 24);

  for (const d of johnDays) {
    const dayObj = scheduleByDay[d];
    assert.equal(dayObj.messianic_checkpoint?.gospel, 'John', `Day ${d} must be John checkpoint`);
    const hc = dayObj.historical_context;
    assert.match(hc.era_date, /AD\s*27|AD\s*33/i, `John Day ${d} era_date should reflect Christ's ministry`);
    assert.doesNotMatch(hc.era_date, /1220|Iron Age/i, `John Day ${d} must not contain OT Iron Age date`);
    assert.doesNotMatch(hc.summary, /Conquest\s*&\s*Judges/i, `John Day ${d} must not contain Conquest & Judges OT summary`);
    assert.match(hc.summary, /John|Gospel/i);
    assert.match(hc.summary_ml, /യോഹന്നാൻ|സുവിശേഷ/);
  }

  for (const d of markDays) {
    const dayObj = scheduleByDay[d];
    assert.equal(dayObj.messianic_checkpoint?.gospel, 'Mark', `Day ${d} must be Mark checkpoint`);
    const hc = dayObj.historical_context;
    assert.match(hc.era_date, /AD\s*27|AD\s*33/i, `Mark Day ${d} era_date should reflect Christ's ministry`);
    assert.doesNotMatch(hc.era_date, /1050|United Monarchy/i, `Mark Day ${d} must not contain Royal Kingdom OT date`);
    assert.doesNotMatch(hc.summary, /Royal Kingdom/i, `Mark Day ${d} must not contain Royal Kingdom OT summary`);
    assert.match(hc.summary, /Mark|Gospel/i);
    assert.match(hc.summary_ml, /മർക്കോസ്|സുവിശേഷ/);
  }

  for (const d of matthewDays) {
    const dayObj = scheduleByDay[d];
    assert.equal(dayObj.messianic_checkpoint?.gospel, 'Matthew', `Day ${d} must be Matthew checkpoint`);
    const hc = dayObj.historical_context;
    assert.match(hc.era_date, /6[–-]4\s*BC|AD\s*33/i, `Matthew Day ${d} era_date should reflect Nativity to Great Commission`);
    assert.doesNotMatch(hc.era_date, /722|538\s*BC|Captivit/i, `Matthew Day ${d} must not contain Exile OT date`);
    assert.doesNotMatch(hc.summary, /continues the Exile narrative/i, `Matthew Day ${d} must not contain Exile OT summary`);
    assert.match(hc.summary, /Matthew|Gospel/i);
    assert.match(hc.summary_ml, /മത്തായി|സുവിശേഷ/);
  }

  // Adjacent non-checkpoint days must retain their Period context
  const adjacentChecks = [
    { day: 98, periodName: 'Conquest & Judges' },
    { day: 106, periodName: 'Royal Kingdom' },
    { day: 153, periodName: 'Royal Kingdom' },
    { day: 162, periodName: 'Divided Kingdom' },
    { day: 257, periodName: 'Exile' },
    { day: 267, periodName: 'Return' }
  ];
  for (const { day, periodName } of adjacentChecks) {
    const dayObj = scheduleByDay[day];
    assert.equal(dayObj.messianic_checkpoint, null, `Day ${day} must not be a checkpoint`);
    assert.equal(dayObj.period.name, periodName);
    assert.ok(dayObj.historical_context.summary.includes(periodName), `Day ${day} must retain ${periodName} historical_context`);
  }
});
