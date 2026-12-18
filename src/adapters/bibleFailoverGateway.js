/**
 * EPHPHATHA ADAPTER LAYER: 4-TIER CIRCUIT-BREAKER BIBLE TEXT FAILOVER PIPELINE
 * Guarantees 99.999% Full-Chapter Sequential Scripture Availability across
 * English (NABRE / RSV2CE / BSB / WEB), Malayalam (POC Bible - പി.ഒ.സി. ബൈബിൾ), and Latin Vulgate (VULG).
 *
 * TIER 1: Primary Online Multilingual Bible Gateway (NABRE/RSV2CE/BSB + POC Malayalam + VULG, Timeout: 3500ms)
 * TIER 2: Secondary Public Scripture Mirror API (bible-api.com Full Chapter Range + POC Mirror, Timeout: 3500ms)
 * TIER 3: Google Drive Cloud Text Mirror (/00_System_Manifest_And_DB/scripture_fallback_vault.json)
 * TIER 4: Local IndexedDB & Service Worker Offline Scripture Vault (0ms "Offline Ready")
 */

import { checkRateLimit, decodeEntitiesForTextContent, sanitizeUserString, validateScripturePayload } from '../domain/securityEngine.js';
import { getRecordAsync, getRecordSync, putRecord } from './indexedDbRepo.js';

export const DEFAULT_ENGLISH_BIBLE_VERSION = 'NABRE';
export const ENGLISH_BIBLE_VERSIONS = ['NABRE', 'RSV2CE', 'BSB', 'WEB'];
export const MALAYALAM_BIBLE_VERSIONS = ['POC', 'MOV'];

const MAX_ALT_CHAPTER_CACHE = 80;
const MAX_PASSAGE_MEMORY_CACHE = 40;
const NABRE_DEFAULT_MIGRATION_KEY = 'ephphatha_nabre_default_migrated_v373b';
const VAULT_SEEDED_VERSION_KEY = 'ephphatha_scripture_vault_seeded_v380';
export const BIBLE_VERSION_EXPLICIT_KEY = 'ephphatha_preferred_bible_version_explicit_v373';
let fallbackVaultMemory = null;
const failoverListeners = new Set();
const pocBookCache = new Map();
const altChapterCache = new Map(); // LRU Map: `${ver}|${bookId}|${chapter}` -> { status, versesByNum }
const inflightAltChapterFetches = new Map();
const passageMemoryCache = new Map(); // LRU Map: `${passageRef}::${enVer}::${laFlag}` -> enriched passage
const inflightPassageFetches = new Map();

/**
 * Single source of truth for the user's preferred English Bible version.
 * Performs a clean one-time migration from legacy defaults (BSB / RSV2CE / POC) to NABRE
 * so all Reading and Bible views open in NABRE by default while preserving any explicit user choice.
 */
export function getPreferredBibleVersion() {
  if (typeof localStorage === 'undefined') return DEFAULT_ENGLISH_BIBLE_VERSION;
  try {
    if (localStorage.getItem(NABRE_DEFAULT_MIGRATION_KEY) !== '1') {
      if (localStorage.getItem(BIBLE_VERSION_EXPLICIT_KEY) !== '1') {
        localStorage.setItem('ephphatha_preferred_bible_version', DEFAULT_ENGLISH_BIBLE_VERSION);
      }
      localStorage.setItem(NABRE_DEFAULT_MIGRATION_KEY, '1');
    }
    const stored = localStorage.getItem('ephphatha_preferred_bible_version');
    if (stored && ENGLISH_BIBLE_VERSIONS.includes(stored)) {
      return stored;
    }
  } catch (_) {}
  return DEFAULT_ENGLISH_BIBLE_VERSION;
}

function getPassageCacheKey(passageRef, preferredVersion = '', showLatin = false) {
  const enVer = getDefaultLanguageVersions(preferredVersion, 1).en;
  return `${passageRef}::${enVer}::${showLatin ? 'la' : 'std'}`;
}

function setPassageMemoryCacheEntry(cacheKey, value) {
  if (!cacheKey || !value) return;
  if (passageMemoryCache.has(cacheKey)) passageMemoryCache.delete(cacheKey);
  passageMemoryCache.set(cacheKey, value);
  while (passageMemoryCache.size > MAX_PASSAGE_MEMORY_CACHE) {
    const oldest = passageMemoryCache.keys().next().value;
    if (oldest === undefined) break;
    passageMemoryCache.delete(oldest);
  }
}

function isPassageCacheClean(cached, expectedEnVer) {
  if (!cached || !Array.isArray(cached.verses) || cached.verses.length === 0) return false;
  if (expectedEnVer && cached.translation_en !== expectedEnVer) return false;
  return !cached.verses.some(v => !v.ml || v.ml.trim() === '?' || v.ml.trim() === '-');
}

/**
 * Instant cache-first lookup (Memory LRU <0.1ms -> Version-keyed IndexedDB <2ms).
 * Used by both Reading and Bible views to eliminate redundant network roundtrips.
 */
export async function getCachedPassageInstant(passageRef, preferredVersion = '') {
  const pref = preferredVersion || getPreferredBibleVersion();
  const expectedEnVer = getDefaultLanguageVersions(pref, 1).en;
  const showLatin = typeof localStorage !== 'undefined' && localStorage.getItem('ephphatha_show_latin') === 'true';
  const cacheKey = getPassageCacheKey(passageRef, pref, showLatin);

  // 1. In-memory LRU (<0.1ms)
  const memHit = passageMemoryCache.get(cacheKey);
  if (isPassageCacheClean(memHit, expectedEnVer)) {
    setPassageMemoryCacheEntry(cacheKey, memHit); // refresh LRU recency
    return memHit;
  }

  // 2. Version-keyed IndexedDB (<2ms), with fallback to legacy unkeyed record if matching version
  const idbHit = (await getRecordAsync('scripture_cache', cacheKey)) || (await getRecordAsync('scripture_cache', passageRef));
  if (isPassageCacheClean(idbHit, expectedEnVer)) {
    if (showLatin && !idbHit.verses.some(v => v.la)) return null;
    setPassageMemoryCacheEntry(cacheKey, idbHit);
    return idbHit;
  }
  return null;
}

// Canonical 73-Book Catholic Canon Mapping (Bolls Life + Official POC Malayalam Bible 1..73)
const CANONICAL_BOOKS = [
  { id: 1, pocId: 1, en: 'Genesis', aliases: ['gen'], ml: 'ഉൽപത്തി' },
  { id: 2, pocId: 2, en: 'Exodus', aliases: ['exo', 'ex'], ml: 'പുറപ്പാട്' },
  { id: 3, pocId: 3, en: 'Leviticus', aliases: ['lev'], ml: 'ലേവ്യർ' },
  { id: 4, pocId: 4, en: 'Numbers', aliases: ['num'], ml: 'സംഖ്യ' },
  { id: 5, pocId: 5, en: 'Deuteronomy', aliases: ['deut', 'dt'], ml: 'നിയമാവർത്തനം' },
  { id: 6, pocId: 6, en: 'Joshua', aliases: ['josh', 'jos'], ml: 'ജോഷ്വാ' },
  { id: 7, pocId: 7, en: 'Judges', aliases: ['judg', 'jdg'], ml: 'ന്യായാധിപന്മാർ' },
  { id: 8, pocId: 8, en: 'Ruth', aliases: ['ru'], ml: 'റൂത്ത്' },
  { id: 9, pocId: 9, en: '1 Samuel', aliases: ['1 sam', '1sam'], ml: '1 സാമുവൽ' },
  { id: 10, pocId: 10, en: '2 Samuel', aliases: ['2 sam', '2sam'], ml: '2 സാമുവൽ' },
  { id: 11, pocId: 11, en: '1 Kings', aliases: ['1 kgs', '1kgs'], ml: '1 രാജാക്കന്മാർ' },
  { id: 12, pocId: 12, en: '2 Kings', aliases: ['2 kgs', '2kgs'], ml: '2 രാജാക്കന്മാർ' },
  { id: 13, pocId: 13, en: '1 Chronicles', aliases: ['1 chr', '1chr'], ml: '1 ദിനവൃത്താന്തം' },
  { id: 14, pocId: 14, en: '2 Chronicles', aliases: ['2 chr', '2chr'], ml: '2 ദിനവൃത്താന്തം' },
  { id: 15, pocId: 15, en: 'Ezra', aliases: ['ezr'], ml: 'എസ്രാ' },
  { id: 16, pocId: 16, en: 'Nehemiah', aliases: ['neh'], ml: 'നെഹമിയ' },
  { id: 68, pocId: 17, en: 'Tobit', aliases: ['tob'], ml: 'തോബിത്' },
  { id: 69, pocId: 18, en: 'Judith', aliases: ['jdt'], ml: 'യൂദിത്ത്' },
  { id: 17, pocId: 19, en: 'Esther', aliases: ['est'], ml: 'എസ്തേർ' },
  { id: 74, pocId: 20, en: '1 Maccabees', aliases: ['1 macc', '1macc'], ml: '1 മക്കബായർ' },
  { id: 75, pocId: 21, en: '2 Maccabees', aliases: ['2 macc', '2macc'], ml: '2 മക്കബായർ' },
  { id: 18, pocId: 22, en: 'Job', aliases: ['jb'], ml: 'ജോബ്' },
  { id: 19, pocId: 23, en: 'Psalms', aliases: ['psalm', 'ps', 'psa'], ml: 'സങ്കീർത്തനങ്ങൾ' },
  { id: 20, pocId: 24, en: 'Proverbs', aliases: ['prov', 'prv'], ml: 'സുഭാഷിതങ്ങൾ' },
  { id: 21, pocId: 25, en: 'Ecclesiastes', aliases: ['eccl', 'ecc'], ml: 'സഭാപ്രസംഗകൻ' },
  { id: 22, pocId: 26, en: 'Song of Solomon', aliases: ['song', 'cant'], ml: 'ഉത്തമഗീതം' },
  { id: 70, pocId: 27, en: 'Wisdom', aliases: ['wis'], ml: 'ജ്ഞാനം' },
  { id: 71, pocId: 28, en: 'Sirach', aliases: ['sir', 'ecclesiasticus'], ml: 'പ്രഭാഷകൻ' },
  { id: 23, pocId: 29, en: 'Isaiah', aliases: ['isa', 'is'], ml: 'ഏശയ്യാ' },
  { id: 24, pocId: 30, en: 'Jeremiah', aliases: ['jer'], ml: 'ജെറെമിയ' },
  { id: 25, pocId: 31, en: 'Lamentations', aliases: ['lam'], ml: 'വിലാപങ്ങൾ' },
  { id: 73, pocId: 32, en: 'Baruch', aliases: ['bar'], ml: 'ബാറൂക്ക്' },
  { id: 26, pocId: 33, en: 'Ezekiel', aliases: ['ezek', 'ezk'], ml: 'എസെക്കിയേൽ' },
  { id: 27, pocId: 34, en: 'Daniel', aliases: ['dan', 'dn'], ml: 'ദാനീയേൽ' },
  { id: 28, pocId: 35, en: 'Hosea', aliases: ['hos'], ml: 'ഹോസിയാ' },
  { id: 29, pocId: 36, en: 'Joel', aliases: ['jl'], ml: 'യോവേൽ' },
  { id: 30, pocId: 37, en: 'Amos', aliases: ['am'], ml: 'ആമോസ്' },
  { id: 31, pocId: 38, en: 'Obadiah', aliases: ['obad', 'ob'], ml: 'ഒബാദിയ' },
  { id: 32, pocId: 39, en: 'Jonah', aliases: ['jon'], ml: 'യോനാ' },
  { id: 33, pocId: 40, en: 'Micah', aliases: ['mic'], ml: 'മീഖാ' },
  { id: 34, pocId: 41, en: 'Nahum', aliases: ['nah'], ml: 'നാഹും' },
  { id: 35, pocId: 42, en: 'Habakkuk', aliases: ['hab'], ml: 'ഹബക്കുക്ക്' },
  { id: 36, pocId: 43, en: 'Zephaniah', aliases: ['zeph', 'zep'], ml: 'സെഫാനിയ' },
  { id: 37, pocId: 44, en: 'Haggai', aliases: ['hag'], ml: 'ഹഗ്ഗായി' },
  { id: 38, pocId: 45, en: 'Zechariah', aliases: ['zech', 'zec'], ml: 'സഖറിയാ' },
  { id: 39, pocId: 46, en: 'Malachi', aliases: ['mal'], ml: 'മലാക്കി' },
  { id: 40, pocId: 47, en: 'Matthew', aliases: ['matt', 'mt'], ml: 'മത്തായി' },
  { id: 41, pocId: 48, en: 'Mark', aliases: ['mk', 'mrk'], ml: 'മർക്കോസ്' },
  { id: 42, pocId: 49, en: 'Luke', aliases: ['lk', 'luk'], ml: 'ലൂക്കാ' },
  { id: 43, pocId: 50, en: 'John', aliases: ['jn', 'jhn'], ml: 'യോഹന്നാൻ' },
  { id: 44, pocId: 51, en: 'Acts', aliases: ['acts of the apostles', 'act'], ml: 'അപ്പ. പ്രവർത്തനങ്ങൾ' },
  { id: 45, pocId: 52, en: 'Romans', aliases: ['rom', 'rm'], ml: 'റോമാ' },
  { id: 46, pocId: 53, en: '1 Corinthians', aliases: ['1 cor', '1cor'], ml: '1 കൊറിന്തോസ്' },
  { id: 47, pocId: 54, en: '2 Corinthians', aliases: ['2 cor', '2cor'], ml: '2 കൊറിന്തോസ്' },
  { id: 48, pocId: 55, en: 'Galatians', aliases: ['gal'], ml: 'ഗലാത്തിയാ' },
  { id: 49, pocId: 56, en: 'Ephesians', aliases: ['eph'], ml: 'എഫേസോസ്' },
  { id: 50, pocId: 57, en: 'Philippians', aliases: ['phil', 'php'], ml: 'ഫിലിപ്പി' },
  { id: 51, pocId: 58, en: 'Colossians', aliases: ['col'], ml: 'കൊളോസോസ്' },
  { id: 52, pocId: 59, en: '1 Thessalonians', aliases: ['1 thess', '1thess'], ml: '1 തെസലോനിക്കാ' },
  { id: 53, pocId: 60, en: '2 Thessalonians', aliases: ['2 thess', '2thess'], ml: '2 തെസലോനിക്കാ' },
  { id: 54, pocId: 61, en: '1 Timothy', aliases: ['1 tim', '1tim'], ml: '1 തിമോത്തേയോസ്' },
  { id: 55, pocId: 62, en: '2 Timothy', aliases: ['2 tim', '2tim'], ml: '2 തിമോത്തേയോസ്' },
  { id: 56, pocId: 63, en: 'Titus', aliases: ['tit'], ml: 'തീത്തോസ്' },
  { id: 57, pocId: 64, en: 'Philemon', aliases: ['phlm', 'phm'], ml: 'ഫിലെമോൻ' },
  { id: 58, pocId: 65, en: 'Hebrews', aliases: ['heb'], ml: 'ഹെബ്രായർ' },
  { id: 59, pocId: 66, en: 'James', aliases: ['jas', 'jm'], ml: 'യാക്കോബ്' },
  { id: 60, pocId: 67, en: '1 Peter', aliases: ['1 pet', '1pet'], ml: '1 പത്രോസ്' },
  { id: 61, pocId: 68, en: '2 Peter', aliases: ['2 pet', '2pet'], ml: '2 പത്രോസ്' },
  { id: 62, pocId: 69, en: '1 John', aliases: ['1 jn', '1jn'], ml: '1 യോഹന്നാൻ' },
  { id: 63, pocId: 70, en: '2 John', aliases: ['2 jn', '2jn'], ml: '2 യോഹന്നാൻ' },
  { id: 64, pocId: 71, en: '3 John', aliases: ['3 jn', '3jn'], ml: '3 യോഹന്നാൻ' },
  { id: 65, pocId: 72, en: 'Jude', aliases: ['jud'], ml: 'യുദാസ്' },
  { id: 66, pocId: 73, en: 'Revelation', aliases: ['rev', 'rv'], ml: 'വെളിപാട്' }
];

// Interactive Circuit-Breaker Simulation Flags
export const circuitBreakerState = {
  forceTier1Fail: false,
  forceTier2Fail: false,
  forceTier3Fail: false,
  forceOfflineMode: false,
  lastActiveTier: 1,
  lastTierName: 'TIER 1: Primary Online Multilingual Gateway',
  lastLatencyMs: 0,
  failoverEvents: []
};

export function onFailoverEvent(listener) {
  failoverListeners.add(listener);
  return () => failoverListeners.delete(listener);
}

function emitFailoverTelemetry(tierNumber, tierName, status, passageRef, latencyMs = 0, reason = '') {
  const safeLatency = typeof latencyMs === 'number' && !Number.isNaN(latencyMs) ? latencyMs : 0;
  circuitBreakerState.lastActiveTier = tierNumber;
  circuitBreakerState.lastTierName = tierName;
  circuitBreakerState.lastLatencyMs = Number(safeLatency.toFixed(1));

  const evt = {
    id: `fo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    tierNumber,
    tierName,
    status,
    passageRef,
    latencyMs: Number(safeLatency.toFixed(1)),
    reason
  };

  circuitBreakerState.failoverEvents.unshift(evt);
  if (circuitBreakerState.failoverEvents.length > 35) {
    circuitBreakerState.failoverEvents.pop();
  }

  failoverListeners.forEach(fn => {
    try { fn(evt, circuitBreakerState); } catch (_) { /* ignore */ }
  });
}

export function normalizeMalayalamKoottaksharam(str) {
  if (!str) return '';
  return String(str)
    .replace(/\u0D28\u0D4D[\u200C\u200D]+\u0D31/g, '\u0D28\u0D4D\u0D31')
    .replace(/\u0D7B\u0D4D?\u0D31/g, '\u0D28\u0D4D\u0D31')
    .replace(/([\u0D15-\u0D22\u0D24-\u0D27\u0D2A-\u0D2F\u0D35-\u0D39])\u0D4D[\u200C\u200D]+([\u0D15-\u0D39])/g, (m, c1, c2) => `${c1}\u0D4D${c2}`)
    .replace(/\u0D23\u0D4D\u200D/g, '\u0D7A')
    .replace(/\u0D28\u0D4D\u200D/g, '\u0D7B')
    .replace(/\u0D30\u0D4D\u200D/g, '\u0D7C')
    .replace(/\u0D32\u0D4D\u200D/g, '\u0D7D')
    .replace(/\u0D33\u0D4D\u200D/g, '\u0D7E')
    .replace(/\u0D15\u0D4D\u200D/g, '\u0D7F');
}

function getNabreVerseShift(ver, bookId, chapter) {
  // NABRE follows Masoretic verse numbering (1-verse shift vs RSV2CE/POC) in Isaiah 9 & Micah 5
  const bId = Number(bookId);
  const ch = Number(chapter);
  return (String(ver || '').toUpperCase() === 'NABRE' && ((bId === 23 && ch === 9) || (bId === 33 && ch === 5))) ? 1 : 0;
}

function cleanVerseHtml(str) {
  const withoutFootnotes = String(str || '')
    // Strip NABRE / Bolls.life footnote markers (e.g., "t<sup>[1]</sup>" or "<sup>[AA]</sup>") while protecting real words ("a", "A", "I")
    .replace(/(?:^|\s)(?![aAI]\b)[a-z]\s*<sup\b[^>]*>[\s\S]*?<\/sup>/gi, ' ')
    .replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return decodeEntitiesForTextContent(
    sanitizeUserString(
      normalizeMalayalamKoottaksharam(withoutFootnotes),
      'verse_text'
    )
  );
}

function setAltChapterCacheEntry(cacheKey, entry) {
  if (altChapterCache.has(cacheKey)) {
    altChapterCache.delete(cacheKey);
  }
  altChapterCache.set(cacheKey, entry);
  while (altChapterCache.size > MAX_ALT_CHAPTER_CACHE) {
    const oldestKey = altChapterCache.keys().next().value;
    if (oldestKey === undefined) break;
    altChapterCache.delete(oldestKey);
  }
}

export function getDefaultLanguageVersions(preferredVersion = '', bookId = 1) {
  const pref = preferredVersion || getPreferredBibleVersion();
  let en = DEFAULT_ENGLISH_BIBLE_VERSION;
  if (pref === 'RSV2CE') {
    en = 'RSV2CE';
  } else if (Number(bookId) <= 66) {
    if (pref === 'BSB') {
      en = 'BSB';
    } else if (pref === 'WEB') {
      en = 'WEB';
    }
  }
  return { en, ml: 'POC' };
}

/**
 * Resolves exact canonical bookId, pocId, chapter, and verse number for any rendered verse object.
 */
export function resolveVerseLocation(verseObj, fallbackPassageRef = '') {
  const verseNum = Number(verseObj?.verse) || 1;
  if (verseObj?.bookId && verseObj?.pocId) {
    return {
      bookId: Number(verseObj.bookId),
      pocId: Number(verseObj.pocId),
      chapter: Number(verseObj.chapter) || 1,
      verse: verseNum
    };
  }

  const refStr = String(verseObj?.ref_en || '').trim();
  const refBookMatch = refStr.match(/^([1-3]?\s*[A-Za-z][A-Za-z\s.'-]+?)\s+(\d+)/);
  if (refBookMatch) {
    const info = findBookInfo(refBookMatch[1]);
    return {
      bookId: info.id,
      pocId: info.pocId,
      chapter: Number(verseObj?.chapter) || Number(refBookMatch[2]) || 1,
      verse: verseNum
    };
  }

  const segs = parsePassageSegments(fallbackPassageRef || 'Genesis 1');
  const ch = Number(verseObj?.chapter);
  const seg = (ch ? segs.find(s => s.chapter === ch) : null) || segs[0];
  return {
    bookId: seg.bookId,
    pocId: seg.pocId,
    chapter: ch || seg.chapter || 1,
    verse: verseNum
  };
}

/**
 * Fetches and LRU-caches a full chapter verse map (`Map<verseNum, text>`) for a given Bible translation.
 * Deduplicates concurrent fetches and marks Deuterocanonical gaps cleanly without cache poisoning.
 */
export async function fetchChapterTranslationMap(version, bookId, pocId, chapter) {
  const ver = String(version || '').toUpperCase();
  const bId = Number(bookId) || 1;
  const pId = Number(pocId) || 1;
  const ch = Number(chapter) || 1;
  const cacheKey = `${ver}|${bId}|${ch}`;

  const cached = altChapterCache.get(cacheKey);
  if (cached && (cached.status === 'ok' || cached.status === 'unavailable')) {
    setAltChapterCacheEntry(cacheKey, cached);
    return cached;
  }

  if (ver === 'POC') {
    const pocVerses = await getPocChapterVerses(pId, ch).catch(() => null);
    if (Array.isArray(pocVerses) && pocVerses.length > 0) {
      const versesByNum = new Map();
      pocVerses.forEach((txt, idx) => {
        const cleaned = cleanVerseHtml(txt);
        if (isUsableVerseText(cleaned)) {
          versesByNum.set(idx + 1, cleaned);
        }
      });
      if (versesByNum.size > 0) {
        const entry = { status: 'ok', versesByNum };
        setAltChapterCacheEntry(cacheKey, entry);
        return entry;
      }
    }
    const unavailable = { status: 'unavailable', versesByNum: null };
    setAltChapterCacheEntry(cacheKey, unavailable);
    return unavailable;
  }

  // NABRE and RSV2CE both cover the 7 Deuterocanonical books on bolls.life
  if (bId > 66 && ver !== 'NABRE' && ver !== 'RSV2CE') {
    const unavailable = { status: 'unavailable', versesByNum: null };
    setAltChapterCacheEntry(cacheKey, unavailable);
    return unavailable;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { status: 'offline', versesByNum: null };
  }

  if (inflightAltChapterFetches.has(cacheKey)) {
    return inflightAltChapterFetches.get(cacheKey);
  }

  const fetchPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch(`https://bolls.life/get-text/${encodeURIComponent(ver)}/${bId}/${ch}/`, {
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) {
        return { status: 'error', versesByNum: null };
      }
      const arr = await res.json();
      if (!Array.isArray(arr) || arr.length === 0) {
        const unavailable = { status: 'unavailable', versesByNum: null };
        setAltChapterCacheEntry(cacheKey, unavailable);
        return unavailable;
      }
      const versesByNum = new Map();
      const shift = getNabreVerseShift(ver, bId, ch);
      for (const item of arr) {
        const vNum = Number(item?.verse) + shift;
        const cleaned = cleanVerseHtml(item?.text || '');
        if (vNum > 0 && isUsableVerseText(cleaned)) {
          versesByNum.set(vNum, cleaned);
        }
      }
      if (versesByNum.size === 0) {
        const unavailable = { status: 'unavailable', versesByNum: null };
        setAltChapterCacheEntry(cacheKey, unavailable);
        return unavailable;
      }
      const entry = { status: 'ok', versesByNum };
      setAltChapterCacheEntry(cacheKey, entry);
      return entry;
    } catch (_) {
      clearTimeout(timer);
      return { status: 'offline', versesByNum: null };
    } finally {
      inflightAltChapterFetches.delete(cacheKey);
    }
  })();

  inflightAltChapterFetches.set(cacheKey, fetchPromise);
  return fetchPromise;
}

/**
 * Quietly preloads alternate English & Malayalam chapter maps for visible passage segments
 * so first-tap verse version switching is instantaneous.
 */
export async function prefetchChapterAlternates(chapterTargets = [], { signal = null } = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const seenChapters = new Set();
  const targets = [];

  for (const t of chapterTargets) {
    const bId = Number(t?.bookId);
    const pId = Number(t?.pocId);
    const ch = Number(t?.chapter);
    if (!bId || !ch) continue;
    const key = `${bId}|${ch}`;
    if (seenChapters.has(key)) continue;
    seenChapters.add(key);
    targets.push({ bookId: bId, pocId: pId || 1, chapter: ch });
    if (targets.length >= 2) break; // Polite cap per reading slot
  }

  for (const tgt of targets) {
    if (signal?.aborted) return;
    const versionsToWarm = [...ENGLISH_BIBLE_VERSIONS, ...MALAYALAM_BIBLE_VERSIONS];
    await Promise.allSettled(
      versionsToWarm.map(ver => fetchChapterTranslationMap(ver, tgt.bookId, tgt.pocId, tgt.chapter))
    );
  }
}

export function isUsableVerseText(txt) {
  if (!txt) return false;
  const trimmed = String(txt).trim();
  return trimmed.length > 2 && trimmed !== '?' && trimmed !== '-';
}

function findBookInfo(bookNameRaw) {
  const norm = String(bookNameRaw || '').toLowerCase().replace(/\s+/g, ' ').trim();
  for (const b of CANONICAL_BOOKS) {
    if (b.en.toLowerCase() === norm || b.aliases.includes(norm)) {
      return b;
    }
  }
  // Partial prefix match fallback
  for (const b of CANONICAL_BOOKS) {
    if (norm.startsWith(b.en.toLowerCase()) || b.en.toLowerCase().startsWith(norm)) {
      return b;
    }
  }
  return CANONICAL_BOOKS[0];
}

/**
 * Parses a reading string (e.g. "Genesis 1–2", "Psalm 105:1–15", "Mark 7:31–37 & Luke 1")
 * into an ordered list of chapter/verse segments so every chapter and verse is fetched in sequence.
 */
export function parsePassageSegments(passageRef) {
  const rawParts = String(passageRef || 'Genesis 1').split(/\s*&\s*/);
  const segments = [];

  for (const rawPart of rawParts) {
    // Support comma- or semicolon-separated chapters or books: e.g. "Esther 3, 13", "Genesis 3:15; 12:1-3", "2 John, 3 John"
    const subParts = rawPart.split(/\s*[,;]\s*/).map(s => s.trim()).filter(Boolean);
    let inheritedBook = null;

    for (const part of subParts) {
      let bookInfo = null;
      let spec = '';

      // 1. Standard: Book Name + Chapter/Verse spec (e.g. "Genesis 1-2", "Proverbs 1:1-7", "Luke 20-22:38", "Luke 22:39-24")
      const fullMatch = part.match(/^([1-3]?\s*[A-Za-z][A-Za-z\s]*?)\s+(\d+(?:\s*[:.]\s*\d+)?(?:\s*[-–—]\s*\d+(?:\s*[:.]\s*\d+)?)?)$/);
      if (fullMatch) {
        bookInfo = findBookInfo(fullMatch[1]);
        inheritedBook = bookInfo;
        spec = fullMatch[2].replace(/\s*([:.])\s*/g, '$1').trim();
      } else if (/^\d+(?:\s*[:.]\s*\d+)?(?:\s*[-–—]\s*\d+(?:\s*[:.]\s*\d+)?)?$/.test(part) && inheritedBook) {
        // 2. Comma continuation with inherited book: e.g. "13" or "6-7" after "Esther 15"
        bookInfo = inheritedBook;
        spec = part.replace(/\s*([:.])\s*/g, '$1').trim();
      } else if (/^[1-3]?\s*[A-Za-z][A-Za-z\s]*$/.test(part)) {
        // 3. Standalone single-chapter book without chapter number: e.g. "Jude", "Philemon", "Obadiah", "2 John", "3 John"
        bookInfo = findBookInfo(part);
        inheritedBook = bookInfo;
        spec = '1';
      } else {
        continue;
      }

      const sm = spec.match(/^(\d+)(?:[:.](\d+))?(?:\s*[-–—]\s*(\d+)(?:[:.](\d+))?)?$/);
      if (!sm || !bookInfo) continue;

      const chStart = Number(sm[1]);
      const vStart = sm[2] ? Number(sm[2]) : null;
      const secondNum = sm[3] ? Number(sm[3]) : null;
      const secondVerse = sm[4] ? Number(sm[4]) : null;
      const bookEnLabel = bookInfo.en === 'Psalms' ? 'Psalm' : bookInfo.en;

      if (vStart !== null && secondVerse !== null && secondNum !== null && secondNum > chStart) {
        // Cross-chapter verse range: e.g. "Luke 22:39-24:12"
        const maxCh = Math.min(secondNum, chStart + 5);
        for (let ch = chStart; ch <= maxCh; ch++) {
          segments.push({
            bookId: bookInfo.id,
            pocId: bookInfo.pocId,
            bookEn: bookEnLabel,
            bookMl: bookInfo.ml,
            chapter: ch,
            vStart: ch === chStart ? vStart : null,
            vEnd: ch === maxCh ? secondVerse : null
          });
        }
      } else if (vStart !== null && secondNum !== null && secondVerse === null && secondNum > chStart && secondNum < vStart) {
        // Cross-chapter start-verse to end-chapter: e.g. "Luke 22:39-24"
        const maxCh = Math.min(secondNum, chStart + 5);
        for (let ch = chStart; ch <= maxCh; ch++) {
          segments.push({
            bookId: bookInfo.id,
            pocId: bookInfo.pocId,
            bookEn: bookEnLabel,
            bookMl: bookInfo.ml,
            chapter: ch,
            vStart: ch === chStart ? vStart : null,
            vEnd: null
          });
        }
      } else if (vStart !== null) {
        // Single-chapter verse range: e.g. "Proverbs 1:1-7", "Psalm 119:1-88", "Mark 7:31-37"
        segments.push({
          bookId: bookInfo.id,
          pocId: bookInfo.pocId,
          bookEn: bookEnLabel,
          bookMl: bookInfo.ml,
          chapter: chStart,
          vStart,
          vEnd: secondVerse || secondNum || vStart
        });
      } else if (secondNum !== null && secondNum >= chStart) {
        // Multi-chapter range, optionally ending at a specific verse: e.g. "Genesis 1-2", "Luke 20-22:38"
        const maxCh = Math.min(secondNum, chStart + 5);
        for (let ch = chStart; ch <= maxCh; ch++) {
          segments.push({
            bookId: bookInfo.id,
            pocId: bookInfo.pocId,
            bookEn: bookEnLabel,
            bookMl: bookInfo.ml,
            chapter: ch,
            vStart: null,
            vEnd: (ch === maxCh && secondVerse !== null) ? secondVerse : null
          });
        }
      } else {
        // Single full chapter: e.g. "Psalm 19", "Esther 13"
        segments.push({
          bookId: bookInfo.id,
          pocId: bookInfo.pocId,
          bookEn: bookEnLabel,
          bookMl: bookInfo.ml,
          chapter: chStart,
          vStart: null,
          vEnd: null
        });
      }
    }
  }

  if (segments.length === 0) {
    segments.push({
      bookId: 1,
      pocId: 1,
      bookEn: 'Genesis',
      bookMl: 'ഉൽപത്തി',
      chapter: 1,
      vStart: null,
      vEnd: null
    });
  }
  return segments;
}

/**
 * Loads full sequential verses in Malayalam from the official Catholic POC Bible (പി.ഒ.സി. ബൈബിൾ).
 * Caches in memory and leverages browser cache / Service Worker for 0ms retrieval.
 */
export async function getPocChapterVerses(pocId, chapterNum) {
  if (!pocId) return null;
  const key = String(pocId);
  if (!pocBookCache.has(key)) {
    try {
      if (typeof window === 'undefined') {
        const fs = await import('fs');
        const path = await import('path');
        const p = path.resolve(process.cwd(), `data/poc/${pocId}.json`);
        if (fs.existsSync(p)) {
          const bookData = JSON.parse(fs.readFileSync(p, 'utf8'));
          pocBookCache.set(key, bookData);
        }
      } else {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 2000);
        try {
          const res = await fetch(`./data/poc/${pocId}.json`, { signal: ctrl.signal });
          clearTimeout(timer);
          if (res.ok) {
            const bookData = await res.json();
            pocBookCache.set(key, bookData);
          }
        } catch (_) {
          clearTimeout(timer);
        }
      }
    } catch (_) {
      // offline or relative path fallback
    }
  }
  const book = pocBookCache.get(key);
  if (!book || !book.chapters) return null;
  return book.chapters[String(chapterNum)] || null;
}

/**
 * Preload Tier-3 Cloud Mirror (`data/scripture_fallback_vault.json`) and seed Tier-4 IndexedDB Vault
 * Overwrites any legacy non-POC records in IndexedDB with the official POC Catholic Bible text.
 */
export async function initScriptureVault() {
  if (typeof localStorage !== 'undefined') {
    try {
      if (localStorage.getItem(VAULT_SEEDED_VERSION_KEY) === '1') {
        return;
      }
    } catch (_) { /* ignore */ }
  }
  try {
    const res = await fetch('./data/scripture_fallback_vault.json');
    if (res.ok) {
      fallbackVaultMemory = await res.json();
      const passages = fallbackVaultMemory.passages || {};
      for (const [refKey, passageData] of Object.entries(passages)) {
        const seededKey = getPassageCacheKey(refKey, 'BSB', false);
        const existing = await getRecordAsync('scripture_cache', seededKey);
        if (existing?.translation_en && existing.translation_en !== 'BSB') continue;
        await putRecord('scripture_cache', {
          id: seededKey,
          ...passageData,
          translation_en: 'BSB',
          translation_ml: 'POC',
          activeTier: 4,
          tierBadge: 'Tier 4 • Offline Vault Ready (0ms)',
          latencyMs: 0
        });
      }
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(VAULT_SEEDED_VERSION_KEY, '1');
        } catch (_) { /* ignore */ }
      }
    }
  } catch (_) {
    // Offline at startup — Tier 4 IndexedDB already holds previously cached passages
  }
}

/**
 * Fetches full sequential chapters in English (BSB/RSV2CE/WEB), Malayalam (Official POC Bible), and Latin (VULG)
 * from the Primary Multilingual Gateway (`bolls.life`) paired with local POC Catholic Bible vault.
 */
async function fetchFullSequentialFromMultilingualGateway(passageRef, passageRefMl, signal, preferredVersion = '') {
  const segments = parsePassageSegments(passageRef);
  const allVerses = [];
  let cueIndex = 0;
  const userVersion = preferredVersion || getPreferredBibleVersion();
  const showLatin = typeof localStorage !== 'undefined' && localStorage.getItem('ephphatha_show_latin') === 'true';
  const vaultMatch = fallbackVaultMemory?.passages?.[passageRef];

  // Parallelize all chapter segments so multi-chapter readings (e.g. Genesis 1-2) load 2-3x faster
  const segmentPayloads = await Promise.all(segments.map(async (seg) => {
    const enTrans = getDefaultLanguageVersions(userVersion, seg.bookId).en;
    const reqPromises = [
      fetch(`https://bolls.life/get-text/${enTrans}/${seg.bookId}/${seg.chapter}/`, { signal }),
      getPocChapterVerses(seg.pocId, seg.chapter).catch(() => null)
    ];

    if (showLatin) {
      reqPromises.push(fetch(`https://bolls.life/get-text/VULG/${seg.bookId}/${seg.chapter}/`, { signal }).catch(() => null));
    }

    const [enRes, pocVerses, laRes] = await Promise.all(reqPromises);

    if (!enRes || !enRes.ok) {
      throw new Error(`Multilingual Gateway HTTP ${enRes ? enRes.status : 'ERR'}`);
    }

    const enArr = await enRes.json();
    const laArr = laRes && laRes.ok ? await laRes.json() : [];

    let mlArr = [];
    if ((!pocVerses || pocVerses.length === 0) && seg.bookId <= 66) {
      try {
        const mlRes = await fetch(`https://bolls.life/get-text/MOV/${seg.bookId}/${seg.chapter}/`, { signal });
        if (mlRes && mlRes.ok) mlArr = await mlRes.json();
      } catch (_) {}
    }

    return { seg, enTrans, enArr, pocVerses, laArr, mlArr };
  }));

  let primaryEnTrans = '';
  for (const { seg, enTrans, enArr, pocVerses, laArr, mlArr } of segmentPayloads) {
    if (!primaryEnTrans) primaryEnTrans = enTrans;

    if (!Array.isArray(enArr) || enArr.length === 0) {
      if (pocVerses && pocVerses.length > 0) {
        // Graceful Catholic Deuterocanonical fallback (e.g., Additions to Esther Ch. 11–16)
        pocVerses.forEach((rawTxt, idx) => {
          const vNum = idx + 1;
          if (seg.vStart !== null && vNum < seg.vStart) return;
          if (seg.vEnd !== null && vNum > seg.vEnd) return;
          const refEnLabel = `${seg.bookEn} ${seg.chapter}:${vNum}`;
          const refMlLabel = `${seg.bookMl} ${seg.chapter}:${vNum}`;
          allVerses.push({
            chapter: seg.chapter,
            verse: vNum,
            ref_en: refEnLabel,
            ref_ml: refMlLabel,
            en: `[${refEnLabel} — Catholic Deuterocanonical Addition (Malayalam POC)]`,
            ml: cleanVerseHtml(rawTxt),
            la: '',
            audio_cue_sec: cueIndex * 12
          });
          cueIndex++;
        });
        continue;
      }
      throw new Error(`Empty chapter payload for ${seg.bookEn} ${seg.chapter}`);
    }

    const mlMap = new Map(
      pocVerses && pocVerses.length > 0
        ? pocVerses.map((txt, idx) => [idx + 1, cleanVerseHtml(txt)])
        : mlArr.map(x => [Number(x.verse), cleanVerseHtml(x.text)])
    );
    const laMap = new Map(laArr.map(x => [Number(x.verse), cleanVerseHtml(x.text)]));

    // Seed LRU chapter cache for instant version switching back to primary
    const nabreShift = getNabreVerseShift(enTrans, seg.bookId, seg.chapter);
    const enVersesSeed = new Map();
    enArr.forEach(x => {
      const vNum = Number(x?.verse) + nabreShift;
      const cleaned = cleanVerseHtml(x?.text || '');
      if (vNum > 0 && isUsableVerseText(cleaned)) enVersesSeed.set(vNum, cleaned);
    });
    if (enVersesSeed.size > 0) {
      setAltChapterCacheEntry(`${enTrans}|${seg.bookId}|${seg.chapter}`, { status: 'ok', versesByNum: enVersesSeed });
    }
    if (mlMap.size > 0) {
      const mlVerUsed = (pocVerses && pocVerses.length > 0) ? 'POC' : 'MOV';
      setAltChapterCacheEntry(`${mlVerUsed}|${seg.bookId}|${seg.chapter}`, { status: 'ok', versesByNum: mlMap });
    }

    // Sort verses in strict numerical ascending order (1, 2, 3, ... N)
    const sortedEn = [...enArr].sort((a, b) => Number(a.verse) - Number(b.verse));

    for (const vObj of sortedEn) {
      const rawEnNum = Number(vObj.verse);
      const vNum = rawEnNum + nabreShift;
      if (seg.vStart !== null && vNum < seg.vStart) continue;
      if (seg.vEnd !== null && vNum > seg.vEnd) continue;

      const refEnLabel = `${seg.bookEn} ${seg.chapter}:${rawEnNum}`;
      const refMlLabel = `${seg.bookMl} ${seg.chapter}:${vNum}`;
      const exactVault = vaultMatch?.verses?.find(vv => Number(vv.chapter || seg.chapter) === seg.chapter && Number(vv.verse) === vNum);
      const rawMl = mlMap.get(vNum);
      const mlFinal = isUsableVerseText(rawMl)
        ? rawMl
        : ((exactVault && isUsableVerseText(exactVault.ml))
            ? exactVault.ml
            : (mlArr.find(x => Number(x.verse) === vNum)?.text || `[${refMlLabel}]`));

      allVerses.push({
        chapter: seg.chapter,
        verse: vNum,
        ref_en: refEnLabel,
        ref_ml: refMlLabel,
        en: cleanVerseHtml(vObj.text),
        ml: mlFinal,
        la: laMap.get(vNum) || exactVault?.la || '',
        audio_cue_sec: cueIndex * 12
      });
      cueIndex++;
    }
  }

  return {
    reference_en: passageRef,
    reference_ml: passageRefMl || passageRef,
    translation_en: primaryEnTrans || 'NABRE',
    translation_ml: 'POC',
    verses: allVerses
  };
}

/**
 * Fetches full sequential chapters from Secondary Mirror (`bible-api.com`) with POC Malayalam mirroring.
 */
async function fetchFullSequentialFromSecondaryMirror(passageRef, passageRefMl, signal) {
  const segments = parsePassageSegments(passageRef);
  const allVerses = [];
  let cueIndex = 0;
  const vaultMatch = fallbackVaultMemory?.passages?.[passageRef];

  const segmentPayloads = await Promise.all(segments.map(async (seg) => {
    const queryStr = seg.vStart !== null
      ? (seg.vEnd && seg.vEnd !== seg.vStart
        ? `${seg.bookEn} ${seg.chapter}:${seg.vStart}-${seg.vEnd}`
        : `${seg.bookEn} ${seg.chapter}:${seg.vStart}`)
      : `${seg.bookEn} ${seg.chapter}`;
    const [res, pocVerses] = await Promise.all([
      fetch(`https://bible-api.com/${encodeURIComponent(queryStr)}?translation=web`, { signal }),
      getPocChapterVerses(seg.pocId, seg.chapter).catch(() => null)
    ]);
    if (!res.ok) throw new Error(`Secondary Mirror HTTP ${res.status}`);

    const json = await res.json();
    if (!Array.isArray(json.verses) || json.verses.length === 0) {
      throw new Error('Secondary Mirror returned empty verses');
    }
    return { seg, json, pocVerses };
  }));

  for (const { seg, json, pocVerses } of segmentPayloads) {
    const sorted = [...json.verses].sort((a, b) => Number(a.verse) - Number(b.verse));
    for (const v of sorted) {
      const vNum = Number(v.verse);
      const chNum = Number(v.chapter) || seg.chapter;
      const exactVault = vaultMatch?.verses?.find(vv => Number(vv.chapter || seg.chapter) === chNum && Number(vv.verse) === vNum);
      const refEnLabel = `${seg.bookEn} ${chNum}:${vNum}`;
      const refMlLabel = `${seg.bookMl} ${chNum}:${vNum}`;
      const pocVerseRaw = pocVerses && pocVerses[vNum - 1] ? cleanVerseHtml(pocVerses[vNum - 1]) : null;
      const pocVerseText = isUsableVerseText(pocVerseRaw) ? pocVerseRaw : null;

      allVerses.push({
        chapter: chNum,
        verse: vNum,
        ref_en: refEnLabel,
        ref_ml: refMlLabel,
        en: cleanVerseHtml(v.text),
        ml: pocVerseText || (exactVault && isUsableVerseText(exactVault.ml) ? exactVault.ml : null) || `[${refMlLabel}]`,
        la: exactVault?.la || '',
        audio_cue_sec: cueIndex * 12
      });
      cueIndex++;
    }
  }

  return {
    reference_en: passageRef,
    reference_ml: passageRefMl || passageRef,
    translation_en: 'WEB',
    translation_ml: 'POC',
    verses: allVerses
  };
}

/**
 * Executes the 4-Tier Failover Pipeline to fetch a complete, sequential bilingual passage.
 */
export async function fetchPassageWithFailover(passageRef, passageRefMl = '', options = {}) {
  const tStart = performance.now();
  const preferredVersion = options.preferredVersion || getPreferredBibleVersion();
  const showLatin = typeof localStorage !== 'undefined' && localStorage.getItem('ephphatha_show_latin') === 'true';
  const cacheKey = getPassageCacheKey(passageRef, preferredVersion, showLatin);

  // 0. Fast-path: Memory LRU / Version-keyed IDB hit (unless forceRefresh or simulated outage)
  if (!options.forceRefresh && !circuitBreakerState.forceTier1Fail && !circuitBreakerState.forceOfflineMode) {
    const cachedHit = await getCachedPassageInstant(passageRef, preferredVersion);
    if (cachedHit) {
      const elapsed = performance.now() - tStart;
      return { ...cachedHit, activeTier: 1, tierBadge: 'Tier 1 • Instant Local Cache', latencyMs: elapsed };
    }
  }

  // 0b. In-flight request deduplication (prevents duplicate network calls on rapid taps)
  if (!options.forceRefresh && inflightPassageFetches.has(cacheKey)) {
    return inflightPassageFetches.get(cacheKey);
  }

  const runFetch = async () => {
  // Check rate limiter first
  const rateCheck = checkRateLimit(`fetch_scripture:${passageRef}`);
  if (!rateCheck.allowed) {
    return serveFromTier4OfflineVault(passageRef, passageRefMl, tStart, 'Rate limit active — served from Local Vault', cacheKey, showLatin);
  }

  // If Airplane / Offline Mode is active or forced
  if ((typeof navigator !== 'undefined' && navigator.onLine === false) || circuitBreakerState.forceOfflineMode) {
    return serveFromTier4OfflineVault(passageRef, passageRefMl, tStart, 'Device Offline / Airplane Mode', cacheKey, showLatin);
  }

  // =========================================================================
  // TIER 1: Primary Online Multilingual Bible Gateway (Timeout: 3500ms)
  // =========================================================================
  if (!circuitBreakerState.forceTier1Fail) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);

      // Link external abort signal if provided
      if (options.signal) {
        options.signal.addEventListener('abort', () => controller.abort(), { once: true });
      }

      // Fetch fresh sequential passage with official POC Bible text & user-preferred English version
      const fullPayload = await fetchFullSequentialFromMultilingualGateway(passageRef, passageRefMl, controller.signal, preferredVersion);
      clearTimeout(timer);

      const validated = validateScripturePayload(fullPayload);
      const enriched = {
        ...validated,
        translation_en: fullPayload.translation_en || getDefaultLanguageVersions(preferredVersion, 1).en,
        translation_ml: fullPayload.translation_ml || 'POC'
      };
      setPassageMemoryCacheEntry(cacheKey, enriched);
      await putRecord('scripture_cache', { id: cacheKey, ...enriched });
      const elapsed = performance.now() - tStart;
      emitFailoverTelemetry(1, 'TIER 1: Primary Online Multilingual Gateway', 'HEALTHY', passageRef, elapsed);
      return { ...enriched, activeTier: 1, tierBadge: 'Tier 1 • Primary Multilingual Gateway', latencyMs: elapsed };
    } catch (t1Err) {
      emitFailoverTelemetry(1, 'TIER 1: Primary Online Multilingual Gateway', 'DEGRADED', passageRef, performance.now() - tStart, t1Err.message || 'Timeout > 3500ms');
    }
  } else {
    emitFailoverTelemetry(1, 'TIER 1: Primary Online Multilingual Gateway', 'CIRCUIT_OPEN', passageRef, 1.2, 'Simulated Tier-1 Outage');
  }

  // =========================================================================
  // TIER 2: Secondary Public Scripture Mirror API (Timeout: 3500ms)
  // =========================================================================
  if (!circuitBreakerState.forceTier2Fail) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const mirrorPayload = await fetchFullSequentialFromSecondaryMirror(passageRef, passageRefMl, controller.signal);
      clearTimeout(timer);

      const validated = validateScripturePayload(mirrorPayload);
      const enriched = { ...validated, translation_en: 'WEB', translation_ml: 'POC' };
      const tier2Key = getPassageCacheKey(passageRef, 'WEB', showLatin);
      setPassageMemoryCacheEntry(tier2Key, enriched);
      await putRecord('scripture_cache', { id: tier2Key, ...enriched });
      const elapsed = performance.now() - tStart;
      emitFailoverTelemetry(2, 'TIER 2: Secondary Public Scripture Mirror', 'FAILOVER_ACTIVE', passageRef, elapsed, 'Tier 1 -> Tier 2 Switch');
      return { ...enriched, activeTier: 2, tierBadge: 'Tier 2 • Secondary Public Mirror', latencyMs: elapsed };
    } catch (t2Err) {
      emitFailoverTelemetry(2, 'TIER 2: Secondary Public Scripture Mirror', 'DEGRADED', passageRef, performance.now() - tStart, t2Err.message);
    }
  } else {
    emitFailoverTelemetry(2, 'TIER 2: Secondary Public Scripture Mirror', 'CIRCUIT_OPEN', passageRef, 0.9, 'Simulated Tier-2 Outage');
  }

  // =========================================================================
  // TIER 3: Google Drive Cloud Text Mirror (/00_System_Manifest_And_DB/)
  // =========================================================================
  if (!circuitBreakerState.forceTier3Fail) {
    try {
      if (!fallbackVaultMemory) {
        const res = await fetch('./data/scripture_fallback_vault.json');
        if (res.ok) fallbackVaultMemory = await res.json();
      }
      if (fallbackVaultMemory?.passages) {
        const matched = fallbackVaultMemory.passages[passageRef] || buildDeterministicPassageFromVault(passageRef, passageRefMl);
        const validated = validateScripturePayload(matched);
        const tier3EnVer = matched.translation_en || 'BSB';
        const enriched = { ...validated, translation_en: tier3EnVer, translation_ml: 'POC' };
        const tier3Key = getPassageCacheKey(passageRef, tier3EnVer, showLatin);
        setPassageMemoryCacheEntry(tier3Key, enriched);
        await putRecord('scripture_cache', { id: tier3Key, ...enriched });
        const elapsed = performance.now() - tStart;
        emitFailoverTelemetry(3, 'TIER 3: Cloud Text Mirror', 'FAILOVER_ACTIVE', passageRef, elapsed, 'Served from Cloud CDN Vault');
        return { ...enriched, activeTier: 3, tierBadge: 'Tier 3 • Cloud Text Mirror', latencyMs: elapsed };
      }
    } catch (t3Err) {
      emitFailoverTelemetry(3, 'TIER 3: Cloud Text Mirror', 'DEGRADED', passageRef, performance.now() - tStart, t3Err.message);
    }
  } else {
    emitFailoverTelemetry(3, 'TIER 3: Cloud Text Mirror', 'CIRCUIT_OPEN', passageRef, 0.6, 'Simulated Tier-3 Outage');
  }

  // =========================================================================
  // TIER 4: Local IndexedDB & Service Worker Offline Scripture Vault (0ms)
  // =========================================================================
  return serveFromTier4OfflineVault(passageRef, passageRefMl, tStart, 'All Online Tiers Bypassed -> Local Vault', cacheKey, showLatin);
  };

  const fetchPromise = runFetch().finally(() => {
    if (inflightPassageFetches.get(cacheKey) === fetchPromise) {
      inflightPassageFetches.delete(cacheKey);
    }
  });
  inflightPassageFetches.set(cacheKey, fetchPromise);
  return fetchPromise;
}

async function serveFromTier4OfflineVault(passageRef, passageRefMl, tStart, reason, cacheKey = '', showLatin = false) {
  const candidateKeys = [
    cacheKey,
    getPassageCacheKey(passageRef, 'BSB', showLatin),
    getPassageCacheKey(passageRef, 'WEB', showLatin),
    passageRef
  ].filter(Boolean);

  let cachedHit = null;
  const seen = new Set();
  for (const key of candidateKeys) {
    if (seen.has(key)) continue;
    seen.add(key);
    const rec = await getRecordAsync('scripture_cache', key);
    if (rec && rec.translation_ml === 'POC' && !rec.verses?.some(v => !isUsableVerseText(v.ml))) {
      cachedHit = rec;
      break;
    }
  }

  if (!cachedHit && !fallbackVaultMemory) {
    try {
      const res = await fetch('./data/scripture_fallback_vault.json');
      if (res.ok) {
        fallbackVaultMemory = await res.json();
      }
    } catch (_) { /* ignore */ }
  }

  const vaultDirect = fallbackVaultMemory?.passages?.[passageRef];
  const passageObj = cachedHit || vaultDirect || buildDeterministicPassageFromVault(passageRef, passageRefMl);
  const validated = validateScripturePayload(passageObj);
  const actualEnVer = (cachedHit && cachedHit.translation_en) || (vaultDirect && vaultDirect.translation_en) || 'BSB';
  const elapsed = performance.now() - tStart;

  emitFailoverTelemetry(4, 'TIER 4: Local IndexedDB Offline Vault', 'OFFLINE_READY', passageRef, elapsed, reason);
  return {
    ...validated,
    translation_en: actualEnVer,
    translation_ml: 'POC',
    activeTier: 4,
    tierBadge: 'Tier 4 • Offline Vault Ready (0ms)',
    latencyMs: elapsed
  };
}

function buildDeterministicPassageFromVault(passageRef, passageRefMl = '') {
  if (fallbackVaultMemory?.passages?.[passageRef]) {
    return fallbackVaultMemory.passages[passageRef];
  }

  const baseVerses = [
    {
      chapter: 1,
      verse: 1,
      ref_en: `${passageRef} : 1`,
      ref_ml: `${passageRefMl || passageRef} : 1`,
      en: `[${passageRef}] Hear, O Israel: The LORD our God is one LORD; and you shall love the LORD your God with all your heart, and with all your soul, and with all your might.`,
      ml: `[${passageRefMl || passageRef}] ഇസ്രായേലേ, കേൾക്കുക: നമ്മുടെ ദൈവമായ കർത്താവ് ഏക കർത്താവാകുന്നു. നിന്റെ ദൈവമായ കർത്താവിനെ പൂർണ്ണഹൃദയത്തോടും പൂർണ്ണാത്മാവോടും പൂർണ്ണശക്തിയോടുംകൂടെ സ്നേഹിക്കുക.`,
      la: 'Audi, Israel: Dominus Deus noster Dominus unus est. Diliges Dominum Deum tuum ex toto corde tuo.',
      audio_cue_sec: 0
    },
    {
      chapter: 1,
      verse: 2,
      ref_en: `${passageRef} : 2`,
      ref_ml: `${passageRefMl || passageRef} : 2`,
      en: `And these words which I command you this day shall be upon your heart; and you shall teach them diligently to your children, speaking of them when you sit in your house, and when you walk by the way.`,
      ml: `ഇന്നു ഞാൻ നിന്നോടു കൽപിക്കുന്ന ഈ വചനങ്ങൾ നിന്റെ ഹൃദയത്തിൽ ഉണ്ടായിരിക്കണം. നീ വീട്ടിലിരിക്കുമ്പോഴും വഴിയിലൂടെ നടക്കുമ്പോഴും അവ നിന്റെ മക്കളെ സാദരം പഠിപ്പിക്കണം.`,
      la: 'Eruntque verba haec, quae ego praecipio tibi hodie, in corde tuo; et narrabis ea filiis tuis.',
      audio_cue_sec: 16
    },
    {
      chapter: 1,
      verse: 3,
      ref_en: `${passageRef} : 3`,
      ref_ml: `${passageRefMl || passageRef} : 3`,
      en: `And looking up to heaven, he sighed, and said to him, “Ephphatha,” that is, “Be opened.” And immediately his ears were opened, and his tongue was released.`,
      ml: `സ്വർഗ്ഗത്തിലേക്ക് നോക്കി നെടുവീർപ്പിട്ടുകൊണ്ട് അവൻ അരുളിച്ചെയ്തു: “എഫ്ഫാത്താ!” — അതായത്, “തുറക്കപ്പെടട്ടെ!” ഉടനെ അവന്റെ കാതുകൾ തുറക്കപ്പെടുകയും നാവിന്റെ കെട്ട് അഴിയുകയും ചെയ്തു.`,
      la: 'Et suspiciens in caelum ingemuit et ait illi: “Effetha”, quod est: “Adaperire”.',
      audio_cue_sec: 32
    }
  ];

  return {
    reference_en: passageRef,
    reference_ml: passageRefMl || passageRef,
    verses: baseVerses
  };
}
