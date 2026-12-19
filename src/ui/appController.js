/**
 * EPHPHATHA UI LAYER: REACTIVE APPLICATION CONTROLLER
 * Connects Domain (12 Periods, Grace Streak, WebAuthn + AES-GCM + HMAC Security)
 * and Adapters (IndexedDB <5ms Vault, 4-Tier Bible Failover, HTTP 206 Audio Engine, BackgroundSync).
 */

import { EphphathaAudioEngine, formatSecondsAsTime, normalizeGoogleDriveAudioId } from '../adapters/audioEngine.js';
import {
  BIBLE_VERSION_EXPLICIT_KEY,
  DEFAULT_ENGLISH_BIBLE_VERSION,
  circuitBreakerState,
  fetchPassageWithFailover,
  getCachedPassageInstant,
  getPreferredBibleVersion,
  initScriptureVault,
  onFailoverEvent,
  resolveVerseLocation
} from '../adapters/bibleFailoverGateway.js';
import {
  createNewCohortInstance,
  fetchCohortByInviteCode,
  generateUniqueInviteCode,
  getActiveCohortCode,
  getLocalMemberIdentity,
  joinExistingCohortByCode,
  normalizeAndValidateInviteCode,
  onCohortStateChange,
  publishCohortPrayerRequest,
  publishCohortReflection,
  purgeLegacyPrototypeFellowships,
  renameActiveCohort,
  setActiveCohortCode,
  supportCohortItem,
  syncMemberProgressToActiveCohort
} from '../adapters/fellowshipGateway.js';
import {
  clearStore,
  deleteRecord,
  getAllRecordsMapSync,
  getAllRecordsSync,
  getRecordAsync,
  getRecordSync,
  initLocalVault,
  onStorageLatency,
  putRecord
} from '../adapters/indexedDbRepo.js';
import {
  enqueueCloudSyncMutation,
  flushSyncOutboxNow,
  initBackgroundSyncLifecycle,
  onSyncStatusChange
} from '../adapters/syncWorkerClient.js';
import { buildFull365Curriculum, calculateGraceStreak, getPeriodTokens } from '../domain/periods.js';
import {
  clearReadingStartDateDirty,
  formatIsoDateHuman,
  formatLocalDateIso,
  getCalendarDateIsoForPlanDay,
  getDefaultReadingStartDateIso,
  getReadingScheduleToday,
  isReadingStartDateDirty,
  loadStoredReadingStartDate,
  parseValidIsoDate,
  saveStoredReadingStartDate
} from '../domain/readingPlanSchedule.js';
import {
  getGoogleSheetsSyncUrl,
  getCustomGoogleSheetsSyncUrl,
  isDefaultGoogleSheetsUrl,
  resetGoogleSheetsSyncUrl,
  setGoogleSheetsSyncUrl,
  isGoogleSheetsConfigured,
  testGoogleSheetsConnection,
  loginAndRetrieveUserData,
  syncUserDataToGoogleSheet,
  syncDayProgressToGoogleSheet,
  onGoogleSheetsSyncStatus
} from '../adapters/googleSheetsAdapter.js';
import {
  LECTIO_DIVINA_STEPS,
  shareOrSaveVerseCard,
  mergeCrdtShardMaps,
  nextHlcTimestamp
} from '../domain/crdtEngine.js';
import {
  authenticateWithDeviceBiometrics,
  decodeEntitiesForTextContent,
  decryptJournalReflection,
  encryptJournalReflection,
  getRateLimiterStatus,
  hashPinSha256,
  onSecurityTelemetry,
  sanitizeUserString,
  tryDecryptJournalReflection
} from '../domain/securityEngine.js';
import {
  canonicalState,
  initCanonicalBibleView,
  renderBibleView,
  returnToCatalog,
  openCanonicalChapter,
  applyLanguageModeToReader,
  syncCanonicalCardBookmarkState
} from './canonicalBibleController.js';
import { getCanonicalBookByName, getCanonicalBookByPocId } from '../domain/canonicalBible.js';
import {
  copyTextWithFallback,
  detectInstallPlatform,
  getAppInstallUrl,
  initQrShareModal,
  openQrShareModal
} from './qrShareModal.js';
import { initHelpGuideModal, openHelpGuideModal } from './helpGuideModal.js';
import {
  buildPeriodRecapShareText,
  downloadPeriodRecapCard,
  generatePeriodRecapCardBlob,
  getCompletedPeriodsSummary,
  getPeriodCompletionStats
} from '../domain/periodRecapCard.js';
import {
  attachVerseVersionSwitcher,
  beginVerseVersionScope,
  createVerseActionButton,
  formatVerseRefBadge,
  getActiveVerseTexts,
  schedulePassageVersionPrefetch
} from './verseVersionSwitcher.js';
import {
  bindHiddenModeUnlockGesture,
  isChristmasSpecialActive,
  syncChristmasModeFromUrl
} from '../domain/christmasSpecial.js';
import { christmasSpeechEngine } from '../adapters/christmasSpeechEngine.js';

function safeStorageGet(key, fallback = '') {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch (_) {
    return fallback;
  }
}

function safeStorageSet(key, value) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, String(value));
  } catch (_) {
    /* ignore quota/private-mode errors */
  }
}

const initialReadingStartDate = loadStoredReadingStartDate();
const storedSelectedDayRaw = safeStorageGet('ephphatha_selected_day', '');
const initialTodaySchedule = getReadingScheduleToday(initialReadingStartDate);
const initialSelectedDay = storedSelectedDayRaw
  ? Math.max(1, Math.min(365, Number(storedSelectedDayRaw) || 1))
  : (initialTodaySchedule.scheduledDay || 1);

const appState = {
  theme: safeStorageGet('ephphatha_theme', 'dark') || 'dark', // Default to Soft Matte Slate-Charcoal (#181B20)
  fontScale: safeStorageGet('ephphatha_font_scale', '100') || '100',
  activeTab: 'home', // 'home' | 'sanctuary' | 'bible' | 'curriculum' | 'fellowship' | 'vault'
  inspectorOpen: window.innerWidth >= 1100, // Closed by default on mobile / tablets
  readingStartDate: initialReadingStartDate, // '' means default Jan 1 of current year
  lastScheduleCheckIso: formatLocalDateIso(),
  selectedDay: initialSelectedDay,
  activeReadingSlot: 'narrative', // 'narrative' | 'supplemental' | 'psalm_wisdom'
  langMode: safeStorageGet('ephphatha_lang_mode', 'bilingual') || 'bilingual', // 'bilingual' | 'en' | 'ml'
  showLatinVulgate: safeStorageGet('ephphatha_show_latin', 'false') === 'true', // Default to false
  preferredBibleVersion: getPreferredBibleVersion(),
  verseWeight: safeStorageGet('ephphatha_verse_weight', 'strong') || 'strong',
  englishFont: safeStorageGet('ephphatha_english_font', 'crimson') || 'crimson',
  malayalamFont: safeStorageGet('ephphatha_ml_font', 'manjari') || 'manjari',
  periods: [],
  scheduleByDay: {},
  currentPassageData: null,
  userProfile: null,
  lastIdbLatencyMs: 0.18,
  telemetryFeed: [],
  previewCohortCode: generateUniqueInviteCode(6)
};

const audioEngine = new EphphathaAudioEngine();
if (typeof window !== 'undefined') {
  window.audioEngine = audioEngine;
}

export async function bootstrapEphphathaApp() {
  // 1. Apply eye-soothing theme (#FAF7F2 Parchment or #1E2430 Warm Dusk — Never #000000) & Font Scale
  applyTheme(appState.theme);
  applyFontScale(appState.fontScale);
  applyTypographyAndLanguagePreferences();

  // 1a. Secret URL / 7-tap / Ctrl+Shift+E hidden unlock for full 365-day & Bible features
  syncChristmasModeFromUrl();
  bindHiddenModeUnlockGesture({
    onToggle: (unlockedFull) => {
      const msg = unlockedFull
        ? '🔓 Full 365-Day Sanctuary & 73-Book Bible unlocked…'
        : '🌟 Returning to Journey to Bethlehem (25-Day Plan)…';
      if (document.documentElement.getAttribute('data-mode') === 'christmas-special') {
        let toast = document.getElementById('xmas-toast');
        if (!toast) {
          toast = document.createElement('div');
          toast.id = 'xmas-toast';
          toast.className = 'xmas-toast';
          document.body.appendChild(toast);
        }
        toast.textContent = msg;
        toast.classList.add('is-visible');
      } else {
        showCloudSyncToast(msg);
      }
      setTimeout(() => window.location.reload(), 450);
    }
  });

  // 1b. AD-HOC CHRISTMAS SPECIAL MODE (December 1 - 25: "Journey to Bethlehem")
  // Locks/hides the 365-day curriculum, audio bar, fellowship, auth, and cloud sync;
  // keeps only the 25-day Christmas reading sanctuary with local-only completion tracking.
  if (isChristmasSpecialActive()) {
    document.documentElement.setAttribute('data-mode', 'christmas-special');
    document.getElementById('btn-toggle-theme')?.addEventListener('click', () => {
      applyTheme(appState.theme === 'dark' ? 'light' : 'dark');
    });
    document.getElementById('btn-font-scaler')?.addEventListener('click', () => {
      const order = ['100', '112', '125'];
      const next = order[(order.indexOf(appState.fontScale) + 1) % order.length];
      applyFontScale(next);
    });
    document.getElementById('btn-toggle-fullscreen')?.addEventListener('click', () => {
      toggleFullScreenAppMode();
    });
    document.addEventListener('fullscreenchange', syncFullscreenUiState);
    document.addEventListener('webkitfullscreenchange', syncFullscreenUiState);
    window.addEventListener('resize', syncFullscreenUiState);
    syncFullscreenUiState();

    await initLocalVault().catch(() => {});
    const { bootstrapChristmasSpecialApp } = await import('./christmasSpecialController.js');
    await bootstrapChristmasSpecialApp();
    return;
  }

  // 2. Initialize Local-First IndexedDB Vault (<5ms, synchronous localStorage mirror + bounded IDB open)
  await initLocalVault();
  if (localStorage.getItem('ephphatha_poc_scripture_v335') !== 'true') {
    await clearStore('scripture_cache');
    localStorage.setItem('ephphatha_poc_scripture_v335', 'true');
  }
  initBackgroundSyncLifecycle();

  // 3. Audio Continuous Autoplay & Auto-Complete: When daily audio finishes, mark day complete and advance if auto-advance is enabled
  audioEngine.onEnded(async (finishedDay, meta = {}) => {
    const completedDay = Number(finishedDay) || appState.selectedDay;
    const existing = getRecordSync('progress', String(completedDay));
    const shouldAdvance = Boolean(meta.autoAdvance) && completedDay < 365;

    if (!existing?.completed) {
      await setDayCompletionStatus(completedDay, true, {
        audioTimestampSec: 0,
        toastMessage: shouldAdvance
          ? `✅ Day ${completedDay} Complete • Playing Day ${completedDay + 1}`
          : (completedDay >= 365
            ? '🎉 Day 365 Complete! Journey Finished!'
            : `🌙 Day ${completedDay} Complete • Playback Paused`)
      });
    } else if (shouldAdvance) {
      showCloudSyncToast(`▶ Playing Day ${completedDay + 1}`);
    } else {
      showCloudSyncToast(meta.sleepStopped
        ? `🌙 Sleep Timer: Stopped after Day ${completedDay}`
        : `⏸ Day ${completedDay} Finished (Auto-Advance Off)`);
    }

    if (shouldAdvance) {
      const nextDay = completedDay + 1;
      await selectDay(nextDay, { autoPlay: true, forceAudioLoad: true, scrollToTop: true });
    }
  });

  audioEngine.onSleepExpired(() => {
    showCloudSyncToast('🌙 Sleep timer ended — audio paused');
  });

  // 4. Load saved biometric profile if present
  const savedProfile = localStorage.getItem('ephphatha_biometric_profile_v3');
  if (savedProfile) {
    try { appState.userProfile = JSON.parse(savedProfile); } catch (_) { /* ignore */ }
  }

  // 5. Hydrate deterministic 365-Day Curriculum immediately (0ms) so UI & nav bind without network delay
  const initialCurriculum = buildFull365Curriculum({});
  appState.periods = initialCurriculum.periods;
  appState.scheduleByDay = initialCurriculum.scheduleByDay;
  audioEngine.setScheduleMap?.(appState.scheduleByDay);
  populateDayDropdown();
  renderPeriodsRibbon();

  // 6. Wire Telemetry, Global Controls & Canonical Bible immediately (interactive <50ms)
  wireTelemetryStreams();
  bindGlobalControls();
  initCanonicalBibleView({
    audioEngine,
    showToast: showCloudSyncToast,
    showUndoToast,
    onBookmarkChange: () => renderVaultView()
  });
  if (typeof window !== 'undefined') {
    window.openCanonicalChapter = openCanonicalChapter;
  }

  const shell = document.getElementById('workspace-shell');
  const inspector = document.getElementById('telemetry-inspector');
  if (shell) shell.classList.toggle('inspector-open', appState.inspectorOpen);
  if (inspector) inspector.classList.toggle('hidden', !appState.inspectorOpen);

  onCohortStateChange(() => {
    renderFellowshipView();
  });

  // 7. Paint initial tab & cached local views cleanly before async network tasks
  renderFellowshipView();
  renderCurriculumMapView();
  renderVaultView();
  renderUserProfileBadge();
  renderReadingStartDateSettings();
  renderHomeDashboardView();
  switchMainTab(appState.activeTab);
  initSanctuaryToolbarAutoHideOnScroll();

  // Refresh "Today" indicators automatically across midnight (foreground, focus, or tab return)
  const checkMidnightRollover = () => {
    const nowIso = formatLocalDateIso();
    if (nowIso !== appState.lastScheduleCheckIso) {
      appState.lastScheduleCheckIso = nowIso;
      refreshAllReadingScheduleViews();
    }
  };
  const scheduleNextMidnightTick = () => {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2);
    const delayMs = Math.max(1000, Math.min(86400000, nextMidnight.getTime() - now.getTime()));
    setTimeout(() => {
      checkMidnightRollover();
      scheduleNextMidnightTick();
    }, delayMs);
  };
  scheduleNextMidnightTick();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkMidnightRollover();
  });
  window.addEventListener('focus', checkMidnightRollover);

  // 8. Kick off initial Day render + background hydrations without blocking user taps
  const initialDayPromise = selectDay(appState.selectedDay, { initialBoot: true });
  purgeLegacyPrototypeFellowships().catch(() => {});
  loadDynamicCurriculumManifest().catch(() => {});
  initializeFellowshipOnBoot()
    .then(() => renderFellowshipView())
    .catch(() => {});
  setTimeout(() => {
    initScriptureVault().catch(() => {});
  }, 80);

  initGoogleSheetsSyncOnBoot();
  await initialDayPromise.catch(() => {});
}

async function initGoogleSheetsSyncOnBoot() {
  const sheetsInput = document.getElementById('input-sheets-sync-url');
  if (sheetsInput) {
    sheetsInput.value = getCustomGoogleSheetsSyncUrl();
  }
  updateSheetsSyncStatusBadge();

  onGoogleSheetsSyncStatus(snapshot => {
    updateSheetsSyncStatusBadge(snapshot);
  });

  // If user profile is already signed in (has credentialIdHex) and online, retrieve latest cloud data in background
  const credentialIdHex = appState.userProfile?.credentialIdHex || '';
  const userName = appState.userProfile?.displayName || '';
  if (credentialIdHex && userName && navigator.onLine) {
    try {
      const cloudRes = await loginAndRetrieveUserData(userName, credentialIdHex, {
        email: appState.userProfile?.email || '',
        pinHash: appState.userProfile?.pinHash || ''
      });
      if (cloudRes.found && cloudRes.progressMap) {
        const localProgress = getAllRecordsMapSync('progress');
        const mergeResult = mergeCrdtShardMaps(localProgress, cloudRes.progressMap);
        for (const rec of Object.values(mergeResult.merged)) {
          await putRecord('progress', rec);
        }
        if (cloudRes.user?.activeCohortCode && !getActiveCohortCode()) {
          setActiveCohortCode(cloudRes.user.activeCohortCode);
        }
        const restoredCode = getActiveCohortCode() || cloudRes.user?.activeCohortCode || '';
        if (cloudRes.cohort && cloudRes.cohort.inviteCode) {
          await putRecord('fellowships', {
            id: `cohort_${cloudRes.cohort.inviteCode}`,
            schemaVersion: 3,
            ...cloudRes.cohort
          });
        } else if (restoredCode) {
          await fetchCohortByInviteCode(restoredCode).catch(() => {});
        }
        restoreUserSettingsFromCloudProfile(cloudRes.user);
        refreshGraceStreakHeader();
        renderCurriculumMapView();
        renderDayHeroCard(appState.scheduleByDay[appState.selectedDay]);
        renderHomeDashboardView();
        renderFellowshipView();
        const note = document.getElementById('user-profile-status-note');
        if (note) {
          note.textContent = `✓ Cloud Sync Active: ${userName} (${cloudRes.completedCount} days synced)`;
          note.style.color = 'var(--text-accent)';
        }
      }
    } catch (_) { /* offline / graceful degradation */ }
  }

  // Multi-user Fellowship periodic polling (every 25 seconds when on Fellowship tab)
  setInterval(async () => {
    if (appState.activeTab === 'fellowship' && navigator.onLine && !appState.forceShowCohortGateway) {
      const code = getActiveCohortCode();
      if (code) {
        try {
          await fetchCohortByInviteCode(code);
          renderFellowshipView();
        } catch (_) { /* ignore background poll errors */ }
      }
    }
  }, 25000);
}

function updateSheetsSyncStatusBadge(snapshot) {
  const badge = document.getElementById('sheets-sync-status-badge');
  if (!badge) return;
  const isDefault = isDefaultGoogleSheetsUrl();

  if (snapshot?.status === 'CONNECTED') {
    const title = snapshot?.title || 'Ephphatha_Master_DB';
    badge.textContent = `🟢 Connected: ${title}`;
    badge.style.color = '#10b981';
    badge.style.borderColor = 'rgba(16, 185, 129, 0.4)';
    badge.style.backgroundColor = 'rgba(16, 185, 129, 0.12)';
  } else if (snapshot?.status === 'ERROR') {
    badge.textContent = '🔴 Connection Error';
    badge.style.color = '#ef4444';
    badge.style.borderColor = 'rgba(239, 68, 68, 0.4)';
    badge.style.backgroundColor = 'rgba(239, 68, 68, 0.12)';
  } else if (!isDefault) {
    badge.textContent = '☁️ Custom Sheet Configured';
    badge.style.color = 'var(--text-accent)';
    badge.style.borderColor = 'var(--accent-period-current, rgba(16, 185, 129, 0.3))';
    badge.style.backgroundColor = 'rgba(255, 255, 255, 0.04)';
  } else {
    badge.textContent = '🟢 Master Cloud: Active';
    badge.style.color = '#10b981';
    badge.style.borderColor = 'rgba(16, 185, 129, 0.4)';
    badge.style.backgroundColor = 'rgba(16, 185, 129, 0.12)';
  }
}

async function loadDynamicCurriculumManifest() {
  let manifestJson = {};
  let loadedFromServer = false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch('./data/schedule_manifest_v3.json', { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) {
      manifestJson = await res.json();
      loadedFromServer = true;
      pushTelemetryLog('SCHEDULE_HYDRATED', 'Loaded schedule_manifest_v3.json (Stale-While-Revalidate)');
    }
  } catch (_) {
    clearTimeout(timer);
    pushTelemetryLog('SCHEDULE_OFFLINE_CACHE', 'Hydrated 365-day curriculum from deterministic local manifest');
  }

  if (loadedFromServer) {
    appState.manifest = manifestJson;
    const built = buildFull365Curriculum(manifestJson);
    appState.periods = built.periods;
    appState.scheduleByDay = built.scheduleByDay;
    audioEngine.setScheduleMap?.(appState.scheduleByDay);
    populateDayDropdown();
    const selectEl = document.getElementById('day-select-dropdown');
    if (selectEl) selectEl.value = String(appState.selectedDay);
    renderPeriodsRibbon();
    const activeDaySchedule = appState.scheduleByDay[appState.selectedDay];
    if (activeDaySchedule) {
      renderDayHeroCard(activeDaySchedule);
      if (!audioEngine.isPlaying) {
        audioEngine.loadDayAudio(
          activeDaySchedule,
          getRecordSync('progress', String(appState.selectedDay))?.audioTimestampSec || 0,
          false,
          appState.scheduleByDay[appState.selectedDay + 1] || null
        );
      }
      setText('journal-prompt-text', activeDaySchedule.historical_context?.reflection_prompt || '');
    }
    renderHomeDashboardView();
  }

  // Auto-discover any newly uploaded or replaced audio files in Google Drive
  // Uses user override in localStorage or the shared default gdrive_root_folder_id from schedule_manifest_v3.json
  const savedRootFolderId = localStorage.getItem('ephphatha_root_folder_id') || manifestJson?.gdrive_root_folder_id || '';
  if (savedRootFolderId && audioEngine.edgeProxyBaseUrl && navigator.onLine) {
    fetch(`${audioEngine.edgeProxyBaseUrl}/discover/${encodeURIComponent(savedRootFolderId)}`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data?.dayMap) {
          const verMap = data.dayVersionMap || {};
          for (const [dKey, fId] of Object.entries(data.dayMap)) {
            localStorage.setItem(`ephphatha_gdrive_id_day_${dKey}`, fId);
            const dayRec = appState.scheduleByDay[Number(dKey)];
            if (dayRec) {
              dayRec.gdrive_audio_file_id = fId;
              if (verMap[dKey]) dayRec.gdrive_audio_version = verMap[dKey];
            }
          }
          renderDayHeroCard(appState.scheduleByDay[appState.selectedDay]);
          if (!audioEngine.isPlaying) {
            audioEngine.loadDayAudio(
              appState.scheduleByDay[appState.selectedDay],
              getRecordSync('progress', String(appState.selectedDay))?.audioTimestampSec || 0,
              false,
              appState.scheduleByDay[appState.selectedDay + 1] || null
            );
          }
          pushTelemetryLog('AUTO_DRIVE_DISCOVERY', `Auto-synced ${data.discoveredCount || 0} audio files from audio cloud folder`);
        }
      })
      .catch(() => {});
  }
}

async function initializeFellowshipOnBoot() {
  // Check if user opened a shared Cohort Invitation Deep-Link (`?cohort=XXXXXX&cohortName=...`)
  try {
    const params = new URLSearchParams(window.location.search);
    const urlCohort = params.get('cohort');
    if (urlCohort) {
      const check = normalizeAndValidateInviteCode(urlCohort);
      if (check.valid) {
        const joinInput = document.getElementById('input-join-cohort-code');
        if (joinInput) joinInput.value = check.code;
        appState.forceShowCohortGateway = true;
        appState.pendingInviteCohortName = params.get('cohortName') || '';
        switchMainTab('fellowship');
        showCohortGatewayAlert(`Invitation Code "${check.code}" detected from share link. Enter your name below to join!`, false);
        return;
      }
    }
  } catch (_) { /* ignore */ }

  const activeCode = getActiveCohortCode();
  if (activeCode) {
    try {
      await fetchCohortByInviteCode(activeCode);
      await syncMemberProgressToActiveCohort(getCurrentProgressMetrics());
    } catch (_) { /* offline fallback uses local IndexedDB */ }
  }
}

/* ============================================================================
 * THEME ENGINE & SENIOR-FIRST FONT SCALER
 * ============================================================================ */
function applyTheme(themeMode) {
  appState.theme = themeMode === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', appState.theme);
  localStorage.setItem('ephphatha_theme', appState.theme);

  const themeBtn = document.getElementById('btn-toggle-theme');
  if (themeBtn) {
    themeBtn.textContent = appState.theme === 'dark' ? '☀️' : '🌙';
    themeBtn.title = appState.theme === 'dark'
      ? 'Switch to Warm Parchment Light Mode (#FAF7F2)'
      : 'Switch to Warm Dusk Dark Mode (#1E2430)';
  }

  // Keep mobile status bar / system chrome color in sync with active theme (eliminates black top band in Light Mode)
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', appState.theme === 'dark' ? '#181B20' : '#FAF7F2');
  }

  // Re-apply active period soft background for current theme
  const dayObj = appState.scheduleByDay[appState.selectedDay];
  if (dayObj?.period) {
    applyPeriodColorTokens(dayObj.period);
  }
}

function applyPeriodColorTokens(period) {
  if (!period) return;
  const isDark = appState.theme === 'dark';
  const tokens = getPeriodTokens(period.id, isDark);
  document.documentElement.style.setProperty('--period-color', tokens.accent);
  document.documentElement.style.setProperty('--period-text', tokens.text);
  document.documentElement.style.setProperty('--period-bg-soft', tokens.bgSoft);
}

export function applyTypographyAndLanguagePreferences() {
  const activeVer = appState.preferredBibleVersion || DEFAULT_ENGLISH_BIBLE_VERSION;
  const activeLang = appState.langMode || 'bilingual';
  const activeWeight = appState.verseWeight || 'strong';
  const activeEnFont = appState.englishFont || 'crimson';
  const activeMlFont = appState.malayalamFont || 'manjari';

  document.documentElement.setAttribute('data-verse-weight', activeWeight);
  document.documentElement.setAttribute('data-english-font', activeEnFont);
  document.documentElement.setAttribute('data-malayalam-font', activeMlFont);

  document.querySelectorAll('[data-bible-version]').forEach(btn => {
    const isMatch = btn.getAttribute('data-bible-version') === activeVer;
    btn.classList.toggle('active', isMatch);
    btn.setAttribute('aria-checked', String(isMatch));
  });
  document.querySelectorAll('[data-reading-mode]').forEach(btn => {
    const isMatch = btn.getAttribute('data-reading-mode') === activeLang;
    btn.classList.toggle('active', isMatch);
    btn.setAttribute('aria-checked', String(isMatch));
  });
  document.querySelectorAll('[data-lang-mode]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-lang-mode') === activeLang);
  });
  document.querySelectorAll('button[data-verse-weight]').forEach(btn => {
    const isMatch = btn.getAttribute('data-verse-weight') === activeWeight;
    btn.classList.toggle('active', isMatch);
    btn.setAttribute('aria-checked', String(isMatch));
  });
  document.querySelectorAll('[data-en-font]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-en-font') === activeEnFont);
  });
  document.querySelectorAll('[data-ml-font]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-ml-font') === activeMlFont);
  });
  document.body.setAttribute('data-lang-pref', activeLang);
  document.body.classList.toggle('show-latin-vulgata', Boolean(appState.showLatinVulgate));
}

function applyFontScale(scaleStr) {
  const valid = ['100', '112', '125'].includes(String(scaleStr)) ? String(scaleStr) : '100';
  appState.fontScale = valid;
  document.documentElement.setAttribute('data-font-scale', valid);
  localStorage.setItem('ephphatha_font_scale', valid);

  const fontBtn = document.getElementById('btn-font-scaler');
  if (fontBtn) {
    fontBtn.innerHTML = `AA<span class="scale-pct-label">${valid === '100' ? '' : ' ' + valid + '%'}</span>`;
    fontBtn.title = `Text Size: ${valid}% (Click to cycle 100%, 112%, 125%)`;
  }
}

/* ============================================================================
 * DAY & PERIOD SELECTION + 4-TIER SCRIPTURE LOADING
 * ============================================================================ */
async function setDayCompletionStatus(dayNumber, completed, options = {}) {
  const targetDay = Math.max(1, Math.min(365, Number(dayNumber) || 1));
  const dayStr = String(targetDay);
  const audioTimestampSec = options.audioTimestampSec !== undefined
    ? options.audioTimestampSec
    : Math.floor(audioEngine.currentTimeSec);

  const daySchedule = appState.scheduleByDay[targetDay];
  const dayPeriod = daySchedule?.period || null;
  const wasPeriodComplete = dayPeriod
    ? getPeriodCompletionStats(dayPeriod, getAllRecordsMapSync('progress')).isCompleted
    : false;

  const res = await putRecord('progress', {
    id: dayStr,
    dayNumber: targetDay,
    completed: Boolean(completed),
    audioTimestampSec
  });
  updateIdbLatencyDisplay(res.latencyMs);

  const updatedProgressMap = getAllRecordsMapSync('progress');
  const nowPeriodStats = dayPeriod
    ? getPeriodCompletionStats(dayPeriod, updatedProgressMap)
    : null;

  if (targetDay === appState.selectedDay) {
    renderDayHeroCard(appState.scheduleByDay[appState.selectedDay]);
  }
  refreshGraceStreakHeader();
  renderCurriculumMapView();
  await syncMemberProgressToActiveCohort(getCurrentProgressMetrics());

  const identity = getLocalMemberIdentity();
  const userId = appState.userProfile?.credentialIdHex || identity.memberId;
  const inviteCode = getActiveCohortCode();
  syncDayProgressToGoogleSheet({
    userId,
    dayNumber: targetDay,
    completed: Boolean(completed),
    audioTimestampSec,
    inviteCode,
    memberMetrics: getCurrentProgressMetrics()
  }).catch(() => {});

  const toast = options.toastMessage || (completed ? '☁️ Completed & Synced' : '☁️ Updated');
  showCloudSyncToast(toast);

  await enqueueCloudSyncMutation('MARK_DAY_COMPLETE', 'appDataFolder/progress_log.json', {
    dayNumber: targetDay,
    completed: Boolean(completed)
  });

  if (completed && dayPeriod && !wasPeriodComplete && nowPeriodStats?.isCompleted) {
    markPeriodCelebrated(dayPeriod.id);
    openPeriodRecapModal(dayPeriod, { justCompleted: true });
  }
}

export async function selectDay(dayNum, options = {}) {
  const clamped = Math.max(1, Math.min(365, Number(dayNum) || 1));
  appState.selectedDay = clamped;
  safeStorageSet('ephphatha_selected_day', clamped);

  const daySchedule = appState.scheduleByDay[clamped];
  if (!daySchedule) return;

  // Scroll to top of reading page when changing days
  if (options.scrollToTop || (!options.initialBoot && appState.activeTab === 'sanctuary')) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.getElementById('sanctuary-nav-toolbar')?.classList.remove('toolbar-hidden');
  }

  // 1. Morph Dynamic Period Theme Tokens (--period-color & --period-bg-soft)
  applyPeriodColorTokens(daySchedule.period);

  // 2. Update Period Ribbon & Day Dropdown
  renderPeriodsRibbon();
  const selectEl = document.getElementById('day-select-dropdown');
  if (selectEl) selectEl.value = String(clamped);

  // Ensure active reading slot exists on this day (66 PDF days have 2 readings without a Second Reading)
  if (!daySchedule.readings?.[appState.activeReadingSlot]) {
    appState.activeReadingSlot = 'narrative';
  }

  // 3. Render Day Hero & Historical Context
  renderDayHeroCard(daySchedule);

  // 4. Load Audio Metadata & Saved Timestamp from IndexedDB (<5ms)
  // If audio is currently playing on a DIFFERENT day and caller is just browsing, keep audio uninterrupted
  const savedProgress = getRecordSync('progress', String(clamped));
  const shouldLoadAudio = Boolean(options.forceAudioLoad) || !audioEngine.isPlaying || audioEngine.currentDay === clamped;
  if (shouldLoadAudio) {
    const shouldAutoPlay = options.autoPlay !== undefined ? options.autoPlay : audioEngine.isPlaying;
    audioEngine.loadDayAudio(
      daySchedule,
      savedProgress?.audioTimestampSec || 0,
      shouldAutoPlay,
      appState.scheduleByDay[clamped + 1] || null
    );
  }
  updateJumpToPlayingDayPill();

  // 5. Refresh Grace Streak Banner & Encrypted Prayer Reflection immediately before network fetch
  refreshGraceStreakHeader();
  await loadDayJournalEntry(clamped, daySchedule);

  // 6. Load Active Reading Slot Passage via 4-Tier Failover Pipeline
  await loadActiveReadingSlot(daySchedule);

  if (!options.initialBoot) {
    pushTelemetryLog('DAY_SELECTED', `Switched to Day ${clamped} (${daySchedule.period.name})`);
  }
}

function renderPeriodsRibbon() {
  const strip = document.getElementById('periods-strip');
  if (!strip) return;
  strip.textContent = '';

  const currentPeriodId = appState.scheduleByDay[appState.selectedDay]?.period_id || 1;

  appState.periods.forEach(p => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `period-chip ${p.id === currentPeriodId ? 'active' : ''}`;
    btn.setAttribute('aria-label', `Period ${p.code}: ${p.name}`);

    const dot = document.createElement('span');
    dot.className = 'period-dot';
    dot.style.backgroundColor = p.accent_hex;

    const meta = document.createElement('div');
    meta.className = 'period-chip-meta';

    const codeSpan = document.createElement('span');
    codeSpan.className = 'period-chip-code';
    codeSpan.textContent = `PERIOD ${p.code} • DAYS ${p.day_start}–${p.day_end}`;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'period-chip-name';
    nameSpan.textContent = `${p.name} (${p.name_ml})`;

    meta.appendChild(codeSpan);
    meta.appendChild(nameSpan);
    btn.appendChild(dot);
    btn.appendChild(meta);

    btn.addEventListener('click', () => {
      selectDay(p.day_start);
      const acc = document.getElementById('periods-accordion');
      if (acc) acc.removeAttribute('open');
    });

    strip.appendChild(btn);
  });
}

function populateDayDropdown() {
  const selectEl = document.getElementById('day-select-dropdown');
  if (!selectEl) return;
  const currentVal = selectEl.value || String(appState.selectedDay || 1);
  selectEl.textContent = '';

  const todaySched = getReadingScheduleToday(appState.readingStartDate);
  for (let d = 1; d <= 365; d++) {
    const item = appState.scheduleByDay[d];
    if (!item) continue;
    const opt = document.createElement('option');
    opt.value = String(d);
    const todayMark = todaySched.scheduledDay === d ? ' ★ Today' : '';
    opt.textContent = `Day ${d}${todayMark} — ${item.episode_title} (${item.period.name})`;
    selectEl.appendChild(opt);
  }
  selectEl.value = currentVal;
}

let readingStartDateSyncTimer = null;
let lastSettingsDrawerTrigger = null;

function openSettingsDrawer(triggerEl = null) {
  lastSettingsDrawerTrigger = triggerEl || document.activeElement || null;
  document.getElementById('settings-drawer-backdrop')?.classList.remove('hidden');
  renderReadingStartDateSettings();
}

function closeSettingsDrawer({ restoreFocus = true } = {}) {
  const backdrop = document.getElementById('settings-drawer-backdrop');
  if (!backdrop || backdrop.classList.contains('hidden')) return;
  backdrop.classList.add('hidden');
  if (restoreFocus && lastSettingsDrawerTrigger && typeof lastSettingsDrawerTrigger.focus === 'function') {
    try { lastSettingsDrawerTrigger.focus(); } catch (_) { /* ignore */ }
  }
  lastSettingsDrawerTrigger = null;
}

function renderReadingStartDateSettings() {
  const sched = getReadingScheduleToday(appState.readingStartDate);
  const dateInput = document.getElementById('input-reading-start-date');
  if (dateInput) {
    dateInput.value = sched.startDateIso;
  }

  const jan1Btn = document.getElementById('btn-start-date-jan1');
  if (jan1Btn) {
    const defaultYear = new Date().getFullYear();
    jan1Btn.textContent = `Jan 1, ${defaultYear} (Default)`;
    jan1Btn.classList.toggle('is-active', sched.isDefaultStart);
    jan1Btn.setAttribute('aria-pressed', sched.isDefaultStart ? 'true' : 'false');
  }

  const todayBtn = document.getElementById('btn-start-date-today');
  if (todayBtn) {
    const isTodayStart = sched.startDateIso === sched.todayIso;
    todayBtn.classList.toggle('is-active', isTodayStart);
    todayBtn.setAttribute('aria-pressed', isTodayStart ? 'true' : 'false');
  }

  const summaryEl = document.getElementById('reading-start-date-summary');
  const jumpBtn = document.getElementById('btn-jump-to-today-from-settings');
  const startLabel = formatIsoDateHuman(sched.startDateIso, { includeYear: true });

  if (summaryEl) {
    if (sched.status === 'active' && sched.scheduledDay) {
      const dayItem = appState.scheduleByDay[sched.scheduledDay];
      const periodSuffix = dayItem?.period?.name ? ` • ${dayItem.period.name}` : '';
      const leapNote = sched.isLeapYearDay366 ? ' Dec 31 leap day joins Day 365.' : '';
      summaryEl.textContent = `Day 1 began ${startLabel} · Today is Day ${sched.scheduledDay}${periodSuffix}.${leapNote}`;
    } else if (sched.status === 'upcoming') {
      const dayWord = sched.daysUntilStart === 1 ? 'day' : 'days';
      summaryEl.textContent = `Your 365-day journey begins on ${startLabel} (in ${sched.daysUntilStart} ${dayWord}).`;
    } else {
      summaryEl.textContent = `You finished the 365-day cycle from ${startLabel}! Tap "Jan 1" or "Start Today" to begin a new year.`;
    }
  }

  if (jumpBtn) {
    if (sched.status === 'active' && sched.scheduledDay) {
      jumpBtn.classList.remove('hidden');
      jumpBtn.textContent = `Open Today's Reading (Day ${sched.scheduledDay}) ➔`;
    } else {
      jumpBtn.classList.add('hidden');
    }
  }
}

function openReadingStartDateSettings(triggerEl = null) {
  openSettingsDrawer(triggerEl);
  const section = document.getElementById('drawer-reading-start-date-section');
  if (section) {
    setTimeout(() => {
      section.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('input-reading-start-date')?.focus();
    }, 80);
  }
}

function refreshAllReadingScheduleViews() {
  populateDayDropdown();
  renderReadingStartDateSettings();
  if (appState.scheduleByDay[appState.selectedDay]) {
    renderDayHeroCard(appState.scheduleByDay[appState.selectedDay]);
  }
  renderCurriculumMapView();
  renderHomeDashboardView();
}

function scheduleReadingStartDateCloudSync() {
  if (!appState.userProfile) return;
  clearTimeout(readingStartDateSyncTimer);
  readingStartDateSyncTimer = setTimeout(() => {
    const profilePayload = { ...appState.userProfile, readingStartDate: appState.readingStartDate };
    syncUserDataToGoogleSheet(profilePayload, getAllRecordsMapSync('progress'))
      .then((res) => {
        if (res) clearReadingStartDateDirty();
      })
      .catch(() => { /* stays dirty until next online sync */ });
  }, 400);
}

function applyReadingStartDateChange(rawIso, { toast = true, syncCloud = true } = {}) {
  const defaultIso = getDefaultReadingStartDateIso();
  const parsed = parseValidIsoDate(rawIso);
  if (rawIso && !parsed) {
    if (toast) showCloudSyncToast('⚠️ Please choose a valid date (2000–2100)');
    renderReadingStartDateSettings();
    return;
  }

  const effectiveToStore = (!parsed || parsed.iso === defaultIso) ? '' : parsed.iso;
  appState.readingStartDate = saveStoredReadingStartDate(effectiveToStore, { markDirty: syncCloud });
  if (appState.userProfile) {
    appState.userProfile.readingStartDate = appState.readingStartDate;
  }
  refreshAllReadingScheduleViews();

  const sched = getReadingScheduleToday(appState.readingStartDate);
  if (toast) {
    const startHuman = formatIsoDateHuman(sched.startDateIso, { includeYear: true });
    const msg = sched.scheduledDay
      ? `📅 Start date set to ${startHuman} · Today is Day ${sched.scheduledDay}`
      : (sched.status === 'upcoming'
        ? `📅 Start date set to ${startHuman} (begins in ${sched.daysUntilStart}d)`
        : `📅 Start date set to ${startHuman}`);
    showCloudSyncToast(msg);
  }

  if (syncCloud) {
    scheduleReadingStartDateCloudSync();
  }
}

function renderDayHeroCard(daySchedule) {
  const badgeEl = document.getElementById('hero-period-badge');
  if (badgeEl) {
    badgeEl.textContent = `Period ${daySchedule.period.code} • ${daySchedule.period.name} (${daySchedule.period.span})`;
  }

  const heroRecapBtn = document.getElementById('btn-hero-era-recap');
  if (heroRecapBtn) {
    const periodStats = getPeriodCompletionStats(daySchedule.period, getAllRecordsMapSync('progress'));
    heroRecapBtn.classList.toggle('hidden', !periodStats.isCompleted);
    heroRecapBtn.dataset.periodId = String(daySchedule.period.id);
    heroRecapBtn.textContent = `✦ Era ${daySchedule.period.code} Recap`;
  }

  const folderEl = document.getElementById('hero-gdrive-node');
  const rawStoredId = localStorage.getItem(`ephphatha_gdrive_id_day_${daySchedule.day_number}`);
  const customFileId = normalizeGoogleDriveAudioId(rawStoredId);
  if (customFileId) {
    // Also repair localStorage if it held the old un-stripped URL
    if (customFileId !== rawStoredId) {
      localStorage.setItem(`ephphatha_gdrive_id_day_${daySchedule.day_number}`, customFileId);
    }
    daySchedule.gdrive_audio_file_id = customFileId;
  } else {
    daySchedule.gdrive_audio_file_id = normalizeGoogleDriveAudioId(daySchedule.gdrive_audio_file_id);
  }
  if (folderEl) {
    if (audioEngine.activeAudioSource === 'en') {
      const ytData = audioEngine.youtubeAdapter?.getDayVideoData(daySchedule.day_number);
      folderEl.innerHTML = `🎧 English Audio • Fr. Mike Schmitz <a href="${ytData?.youtube_url || '#'}" target="_blank" rel="noopener" style="color: #cc0000; text-decoration: underline; margin-left: 6px; font-weight: 700;">YouTube ↗</a>`;
    } else {
      folderEl.textContent = `🎧 Audio Reading & Reflection • ${daySchedule.period.name}`;
    }
  }
  const idInput = document.getElementById('input-day-gdrive-id');
  if (idInput) {
    idInput.value = daySchedule.gdrive_audio_file_id || '';
  }

  const titleEn = document.getElementById('hero-title-en');
  if (titleEn) titleEn.textContent = `Day ${daySchedule.day_number}: ${daySchedule.episode_title}`;

  // Current-Day ("Today") Indication & Scheduled Calendar Date Chip
  const todaySched = getReadingScheduleToday(appState.readingStartDate);
  const isTodayDay = todaySched.status === 'active' && todaySched.scheduledDay === daySchedule.day_number;

  const todayPillEl = document.getElementById('hero-today-indicator');
  if (todayPillEl) {
    todayPillEl.classList.toggle('hidden', !isTodayDay);
  }

  const schedDateChip = document.getElementById('hero-scheduled-date-chip');
  const schedDateText = document.getElementById('hero-scheduled-date-text');
  if (schedDateChip) {
    const mappedIso = (isTodayDay && todaySched.isLeapYearDay366)
      ? todaySched.todayIso
      : getCalendarDateIsoForPlanDay(appState.readingStartDate, daySchedule.day_number);
    const mappedHuman = formatIsoDateHuman(mappedIso, { includeYear: true });
    if (schedDateText) {
      schedDateText.textContent = mappedHuman;
    } else {
      schedDateChip.textContent = `📅 ${mappedHuman}`;
    }
    const startHuman = formatIsoDateHuman(todaySched.startDateIso, { includeYear: true });
    schedDateChip.title = `Day ${daySchedule.day_number} falls on ${mappedHuman} (Start Date: ${startHuman}). Tap to change.`;
    schedDateChip.setAttribute('aria-label', `Day ${daySchedule.day_number} scheduled for ${mappedHuman}. Change Reading Plan Start Date.`);
  }

  const jumpTodayNavBtn = document.getElementById('btn-jump-today-day');
  const jumpTodayNavLabel = document.getElementById('btn-jump-today-day-label');
  if (jumpTodayNavBtn) {
    const showJump = todaySched.status === 'active' && Boolean(todaySched.scheduledDay) && todaySched.scheduledDay !== daySchedule.day_number;
    jumpTodayNavBtn.classList.toggle('hidden', !showJump);
    if (showJump && jumpTodayNavLabel) {
      jumpTodayNavLabel.textContent = 'Today';
      jumpTodayNavBtn.title = `Jump to Today's Reading (Day ${todaySched.scheduledDay})`;
      jumpTodayNavBtn.setAttribute('aria-label', `Jump to Today's Reading, Day ${todaySched.scheduledDay}`);
    }
  }

  const titleMl = document.getElementById('hero-title-ml');
  if (titleMl) titleMl.textContent = daySchedule.episode_title_ml || '';

  const ctx = daySchedule.historical_context || {};
  setText('ctx-era-date', ctx.era_date || '');
  setText('ctx-geography', ctx.geography || '');
  setText('ctx-lineage', ctx.lineage || '');
  setText('ctx-summary', `${ctx.summary || ''} ${ctx.summary_ml ? ' — ' + ctx.summary_ml : ''}`);

  // Update Mark Complete Button state
  const progressRec = getRecordSync('progress', String(daySchedule.day_number));
  const isDone = Boolean(progressRec?.completed);
  const completeBtn = document.getElementById('btn-mark-day-complete');
  if (completeBtn) {
    completeBtn.textContent = isDone ? '✅ Done' : '☐ Complete';
    completeBtn.className = isDone ? 'complete-action-btn primary-period' : 'complete-action-btn';
  }

  // Update Reading Slot Tab labels (Concise Scannable Micro-copy)
  const slots = getDayReadingSlots(daySchedule);
  const slotContainer = document.getElementById('reading-slot-tabs');
  if (slotContainer) {
    slotContainer.textContent = '';
    slots.forEach(s => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `slot-tab ${appState.activeReadingSlot === s.key ? 'active' : ''}`;

      const topSpan = document.createElement('span');
      topSpan.textContent = `${s.label}: ${s.ref}`;

      const subSpan = document.createElement('span');
      subSpan.className = 'slot-tab-sub lang-ml';
      subSpan.textContent = s.refMl || '';

      btn.appendChild(topSpan);
      btn.appendChild(subSpan);

      btn.addEventListener('click', () => {
        activateReadingSlot(s.key, daySchedule);
      });

      slotContainer.appendChild(btn);
    });

    const activeSlotBtn = slotContainer.querySelector('.slot-tab.active');
    if (activeSlotBtn) {
      const targetLeft = activeSlotBtn.offsetLeft - (slotContainer.clientWidth - activeSlotBtn.offsetWidth) / 2;
      slotContainer.scrollLeft = Math.max(0, targetLeft);
    }
  }

  renderReaderSectionFooter();
}

/**
 * Returns ordered daily reading section descriptors for the given day schedule.
 */
function getDayReadingSlots(daySchedule) {
  const r = daySchedule?.readings || {};
  const raw = [
    { key: 'narrative', baseLabel: 'First Reading', ref: r.narrative || '', refMl: r.narrative_ml || '' },
    { key: 'supplemental', baseLabel: 'Second Reading', ref: r.supplemental || '', refMl: r.supplemental_ml || '' },
    { key: 'psalm_wisdom', baseLabel: 'Psalm / Proverbs', ref: r.psalm_wisdom || '', refMl: r.psalm_wisdom_ml || '' }
  ].filter(s => Boolean(s.ref));

  return raw.map((s, idx) => ({
    key: s.key,
    label: `${idx + 1}. ${s.baseLabel}`,
    ref: s.ref,
    refMl: s.refMl
  }));
}

/**
 * Smoothly scrolls the Reading view to the page top or reader section tabs bar.
 */
function scrollSanctuaryTo(target = 'top') {
  document.getElementById('sanctuary-nav-toolbar')?.classList.remove('toolbar-hidden');
  if (target === 'reader') {
    const readerCard = document.getElementById('sanctuary-reader-card');
    if (readerCard) {
      const headerOffset = 64;
      const topY = Math.max(0, window.scrollY + readerCard.getBoundingClientRect().top - headerOffset);
      window.scrollTo({ top: topY, behavior: 'smooth' });
      return;
    }
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Switches active reading slot tab, loads its passage, and optionally scrolls cleanly.
 */
function activateReadingSlot(slotKey, daySchedule, { scrollTarget = null } = {}) {
  if (!daySchedule) return;
  appState.activeReadingSlot = slotKey;
  renderDayHeroCard(daySchedule);
  loadActiveReadingSlot(daySchedule);
  if (scrollTarget) {
    scrollSanctuaryTo(scrollTarget);
  }
}

/**
 * Renders quick Back-to-Top and Next Section controls at the bottom of a Day section reading.
 */
function renderReaderSectionFooter(passageData = appState.currentPassageData) {
  const footer = document.getElementById('reader-section-footer');
  if (!footer) return;

  const daySchedule = appState.scheduleByDay[appState.selectedDay];
  const hasVerses = Boolean(passageData?.verses?.length);
  if (!daySchedule || !hasVerses) {
    footer.classList.add('hidden');
    footer.textContent = '';
    return;
  }

  footer.classList.remove('hidden');
  footer.textContent = '';

  const slots = getDayReadingSlots(daySchedule);
  const activeIdx = Math.max(0, slots.findIndex(s => s.key === appState.activeReadingSlot));
  const nextSlot = activeIdx < slots.length - 1 ? slots[activeIdx + 1] : null;
  const isMlOnly = appState.langMode === 'ml';
  const showMlSub = appState.langMode !== 'en';

  const grid = document.createElement('div');
  grid.className = 'reader-section-nav-grid';

  const topBtn = document.createElement('button');
  topBtn.type = 'button';
  topBtn.id = 'btn-reader-back-to-top';
  topBtn.className = 'reader-section-nav-card back-top';
  topBtn.title = 'Return to top of Reading page and section tabs';

  const topHint = document.createElement('span');
  topHint.className = 'reader-section-nav-hint';
  topHint.textContent = '↑ Back to Top';

  const topTitle = document.createElement('span');
  topTitle.className = 'reader-section-nav-title';
  topTitle.textContent = 'Day & Sections';

  topBtn.appendChild(topHint);
  topBtn.appendChild(topTitle);
  topBtn.addEventListener('click', () => scrollSanctuaryTo('top'));
  grid.appendChild(topBtn);

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.id = 'btn-reader-next-section';
  nextBtn.className = 'reader-section-nav-card next-section';

  const nextHint = document.createElement('span');
  nextHint.className = 'reader-section-nav-hint';

  const nextTitle = document.createElement('span');
  nextTitle.className = 'reader-section-nav-title';

  if (nextSlot) {
    nextHint.textContent = 'Next Section ▶';
    nextTitle.textContent = isMlOnly && nextSlot.refMl
      ? `${activeIdx + 2}. ${nextSlot.refMl}`
      : `${nextSlot.label}: ${nextSlot.ref}`;
    if (isMlOnly) nextTitle.classList.add('lang-ml');

    nextBtn.appendChild(nextHint);
    nextBtn.appendChild(nextTitle);

    if (showMlSub && !isMlOnly && nextSlot.refMl) {
      const mlSub = document.createElement('span');
      mlSub.className = 'reader-section-nav-ml lang-ml';
      mlSub.textContent = nextSlot.refMl;
      nextBtn.appendChild(mlSub);
    }

    nextBtn.title = `Scroll up and open ${nextSlot.label}: ${nextSlot.ref}`;
    nextBtn.addEventListener('click', () => {
      activateReadingSlot(nextSlot.key, daySchedule, { scrollTarget: 'reader' });
    });
  } else {
    const dayNum = Number(appState.selectedDay) || 1;
    const isDone = Boolean(getRecordSync('progress', `day_${dayNum}`)?.completed);
    if (!isDone) {
      nextHint.textContent = 'End of Readings ✓';
      nextTitle.textContent = `Complete Day ${dayNum}`;
      nextBtn.title = `Mark Day ${dayNum} as completed`;
      nextBtn.appendChild(nextHint);
      nextBtn.appendChild(nextTitle);
      nextBtn.addEventListener('click', async () => {
        await setDayCompletionStatus(dayNum, true, {
          audioTimestampSec: Math.floor(audioEngine.currentTimeSec)
        });
      });
    } else if (dayNum < 365) {
      const nextDaySchedule = appState.scheduleByDay[dayNum + 1];
      nextHint.textContent = 'Next Day ▶';
      nextTitle.textContent = nextDaySchedule?.episode_title
        ? `Day ${dayNum + 1}: ${nextDaySchedule.episode_title}`
        : `Open Day ${dayNum + 1}`;
      nextBtn.title = `Advance to Day ${dayNum + 1}`;
      nextBtn.appendChild(nextHint);
      nextBtn.appendChild(nextTitle);
      nextBtn.addEventListener('click', async () => {
        await selectDay(dayNum + 1);
        scrollSanctuaryTo('top');
      });
    } else {
      nextHint.textContent = 'Back to Start ↺';
      nextTitle.textContent = `${slots[0].label}: ${slots[0].ref}`;
      nextBtn.title = `Return to ${slots[0].label}`;
      nextBtn.appendChild(nextHint);
      nextBtn.appendChild(nextTitle);
      nextBtn.addEventListener('click', () => {
        activateReadingSlot('narrative', daySchedule, { scrollTarget: 'reader' });
      });
    }
  }

  grid.appendChild(nextBtn);
  footer.appendChild(grid);
}

let activeScriptureAbortController = null;

async function loadActiveReadingSlot(daySchedule) {
  const slotKey = appState.activeReadingSlot;
  const refEn = daySchedule.readings[slotKey] || daySchedule.readings.narrative;
  const refMl = daySchedule.readings[`${slotKey}_ml`] || '';

  // 1. Instant Cache-First Render (Memory LRU <0.1ms -> Version-keyed IndexedDB <2ms)
  // Eliminates redundant network roundtrips & double DOM re-renders when NABRE/preferred version is already cached.
  const cached = await getCachedPassageInstant(refEn, appState.preferredBibleVersion);
  if (cached) {
    appState.currentPassageData = cached;
    renderScriptureVerses(cached);
    return;
  }

  // Show polite loading skeleton if nothing cached yet
  const versesList = document.getElementById('verses-list');
  if (versesList && !versesList.children.length) {
    versesList.innerHTML = `
      <div class="verse-card" style="text-align: center; padding: 2rem 1rem; color: var(--text-secondary);">
        <div style="font-size: 1.25rem; margin-bottom: 0.5rem;">📖</div>
        <p style="font-weight: 600; font-size: 0.95rem; margin-bottom: 0.25rem;">Opening ${refEn}...</p>
        <p style="font-size: 0.8rem;">Loading Malayalam Bible &amp; English Bible...</p>
      </div>
    `;
  }

  // 2. Abort prior in-flight fetch
  if (activeScriptureAbortController) {
    try { activeScriptureAbortController.abort(); } catch (_) {}
  }
  activeScriptureAbortController = new AbortController();

  try {
    const passageData = await fetchPassageWithFailover(refEn, refMl, {
      signal: activeScriptureAbortController.signal,
      preferredVersion: appState.preferredBibleVersion
    });
    if (passageData && passageData.verses?.length) {
      appState.currentPassageData = passageData;
      renderScriptureVerses(passageData);
    }
  } catch (err) {
    if (err.name !== 'AbortError') {
      console.warn('Scripture fetch error:', err);
      const versesList = document.getElementById('verses-list');
      if (versesList && (!appState.currentPassageData?.verses?.length)) {
        versesList.innerHTML = `
          <div class="verse-card" style="text-align: center; padding: 2rem 1rem;">
            <div style="font-size: 1.25rem; margin-bottom: 0.5rem;">⚠️</div>
            <p style="font-weight: 600;">Unable to load ${refEn}</p>
            <p style="font-size: 0.82rem; color: var(--text-secondary); margin-bottom: 1rem;">Please check your connection or tap reload.</p>
            <button type="button" class="ergonomic-btn primary" id="btn-err-retry-passage" style="margin: 0 auto;">🔄 Retry</button>
          </div>
        `;
        document.getElementById('btn-err-retry-passage')?.addEventListener('click', () => {
          loadActiveReadingSlot(daySchedule);
        });
      }
    }
  }
}

function renderScriptureVerses(passageData) {
  christmasSpeechEngine.stop();
  if (!passageData) return;

  const totalVerses = Array.isArray(passageData.verses) ? passageData.verses.length : 0;
  setText('reader-active-ref', `${passageData.reference_en || ''} • ${passageData.reference_ml || ''} (${totalVerses} Verses)`);
  const tierEl = document.getElementById('reader-tier-badge');
  if (tierEl) {
    const tierNum = passageData.activeTier || 1;
    const badgeText = passageData.tierBadge || `Tier ${tierNum} • Canonical Vault`;
    const latencyStr = (typeof passageData.latencyMs === 'number' && !Number.isNaN(passageData.latencyMs))
      ? `${passageData.latencyMs.toFixed(1)}ms`
      : '<1ms';
    tierEl.textContent = `Tier ${tierNum}`;
    tierEl.title = `${badgeText} (${latencyStr})`;
  }

  // Render Quick-Jump Verse Pills
  const jumpBar = document.getElementById('verse-jump-bar');
  const versesList = document.getElementById('verses-list');
  if (!versesList) return;

  if (jumpBar) jumpBar.textContent = '';
  versesList.textContent = '';

  if (!Array.isArray(passageData.verses) || passageData.verses.length === 0) {
    const emptyNotice = document.createElement('div');
    emptyNotice.className = 'empty-verses-notice';
    emptyNotice.style.cssText = 'text-align: center; padding: 2.5rem 1rem; color: var(--text-secondary);';
    emptyNotice.innerHTML = `
      <p style="font-size: 1.05rem; font-weight: 600; margin-bottom: 0.75rem;">📖 Loading Scripture...</p>
      <p style="font-size: 0.84rem; margin-bottom: 1rem;">Retrieving full chapter verses in English and Malayalam Bible.</p>
      <button type="button" class="ergonomic-btn primary" id="btn-retry-verses-load" style="margin: 0 auto; display: inline-flex; align-items: center; gap: 6px;">
        <span>🔄 Reload Chapter</span>
      </button>
    `;
    versesList.appendChild(emptyNotice);
    document.getElementById('btn-retry-verses-load')?.addEventListener('click', () => {
      const schedule = appState.scheduleByDay[appState.selectedDay];
      if (schedule) loadActiveReadingSlot(schedule);
    });
    renderReaderSectionFooter(passageData);
    return;
  }

  try {
    const scopeKey = `reading_${appState.selectedDay}_${appState.activeReadingSlot || 'main'}_${passageData.reference_en || ''}_${passageData.translation_en || appState.preferredBibleVersion || 'POC'}`;
    beginVerseVersionScope('reading', scopeKey);
    const prefetchChaptersMap = new Map();

    const bookmarksMap = getAllRecordsMapSync('bookmarks') || {};
    const distinctChapters = new Set((passageData.verses || []).map(v => v.chapter).filter(Boolean));
    const hasMultipleChapters = distinctChapters.size > 1;
    let lastRenderedChapter = null;
    const jumpFrag = document.createDocumentFragment();
    const cardsFrag = document.createDocumentFragment();

    passageData.verses.forEach((v, idx) => {
      const chKey = v.chapter ? `${v.chapter}_` : '';
      const verseDomId = `verse-card-${chKey}${v.verse}`;
      const bookmarkId = `bm_d${appState.selectedDay}_${passageData.reference_en}_${chKey}v${v.verse}`;
      const existingBookmark = bookmarksMap[bookmarkId] || null;
      const isBookmarked = Boolean(existingBookmark);
      const displayRefEn = v.ref_en || (v.chapter ? `${(passageData.reference_en || '').replace(/\s+\d+.*$/, '')} ${v.chapter}:${v.verse}` : `${passageData.reference_en || ''} : ${v.verse}`);
      const displayRefMl = v.ref_ml || passageData.reference_ml || '';
      const verseLoc = resolveVerseLocation(v, passageData.reference_en);
      if (verseLoc.chapter) {
        prefetchChaptersMap.set(`${verseLoc.bookId}_${verseLoc.chapter}`, {
          bookId: verseLoc.bookId,
          pocId: verseLoc.pocId,
          chapter: verseLoc.chapter
        });
      }

    // Render Chapter Section Header when transitioning chapters in a multi-chapter reading
    if (hasMultipleChapters && v.chapter && v.chapter !== lastRenderedChapter) {
      lastRenderedChapter = v.chapter;
      const chBanner = document.createElement('div');
      chBanner.className = 'chapter-divider-banner';
      const bookTitleEn = displayRefEn.replace(/\s+\d+:\d+$/, '');
      const bookTitleMl = displayRefMl ? displayRefMl.replace(/\s+\d+:\d+$/, '') : '';
      chBanner.textContent = bookTitleMl
        ? `📖 ${bookTitleEn} — Chapter ${v.chapter} • ${bookTitleMl} ${v.chapter}`
        : `📖 ${bookTitleEn} — Chapter ${v.chapter}`;
      cardsFrag.appendChild(chBanner);
    }

    // 1. Quick-Jump Pill
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'verse-pill';
    pill.textContent = hasMultipleChapters && v.chapter ? `${v.chapter}:${v.verse}` : `v.${v.verse}`;
    pill.addEventListener('click', () => {
      const target = document.getElementById(verseDomId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.add('audio-active-verse');
        setTimeout(() => target.classList.remove('audio-active-verse'), 1800);
      }
    });
    jumpFrag.appendChild(pill);

    // 2. Verse Card
    const card = document.createElement('article');
    card.className = `verse-card ${isBookmarked ? 'verse-highlighted' : ''}`;
    card.id = verseDomId;
    card.dataset.verseIndex = String(idx);
    card.dataset.verseNumber = String(v.verse);
    card.dataset.verseRef = displayRefEn;
    card.dataset.bookmarkId = bookmarkId;

    const header = document.createElement('div');
    header.className = 'verse-card-header';

    const numBadge = document.createElement('span');
    numBadge.className = 'verse-num-badge';
    const bookMl = (displayRefMl || '').replace(/\s+\d+(?:[–-]\d+)?(?::\d+(?:[–-]\d+)?)?$/, '').trim();
    const chVersePart = (displayRefEn.match(/(\d+:\d+)$/)?.[1]) || (v.chapter ? `${v.chapter}:${v.verse}` : String(v.verse));
    const fullRefMl = bookMl ? `${bookMl} ${chVersePart}` : displayRefEn;

    const actions = document.createElement('div');
    actions.className = 'verse-actions';

    // Listen Aloud (TTS) button for verse — continues automatically verse by verse
    const speakBtn = createVerseActionButton({
      icon: '🔊',
      title: 'Listen from this verse (continues automatically)',
      onClick: () => {
        if (typeof audioEngine.pause === 'function') {
          audioEngine.pause();
        }
        const speakLang = appState.langMode === 'ml' ? 'ml' : 'en';
        const passageVerses = Array.isArray(passageData.verses) ? passageData.verses : [];
        const liveVerses = passageVerses.map((vv) => {
          const vChKey = vv.chapter ? `${vv.chapter}_` : '';
          const domId = `verse-card-${vChKey}${vv.verse}`;
          const texts = getActiveVerseTexts('reading', domId, vv.en, vv.ml);
          return { en: texts.en, ml: texts.ml };
        });
        christmasSpeechEngine.startFromVerse(liveVerses, idx, speakLang, {
          scopeId: `reading_${appState.selectedDay}_${appState.activeReadingSlot || 'main'}`,
          onStateChange: ({ isPlaying, currentIndex }) => {
            document.querySelectorAll('#verses-list .verse-card.audio-active-verse').forEach(el => {
              el.classList.remove('audio-active-verse');
            });
            document.querySelectorAll('#verses-list [data-reading-speak-idx]').forEach(b => {
              b.classList.remove('is-speaking-verse');
              b.textContent = '🔊';
              b.title = 'Listen from this verse (continues automatically)';
            });
            if (isPlaying && currentIndex >= 0) {
              const activeCard = document.querySelector(`#verses-list .verse-card[data-verse-index="${currentIndex}"]`);
              if (activeCard) {
                activeCard.classList.add('audio-active-verse');
                activeCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }
              const activeBtn = document.querySelector(`#verses-list [data-reading-speak-idx="${currentIndex}"]`);
              if (activeBtn) {
                activeBtn.classList.add('is-speaking-verse');
                activeBtn.textContent = '⏹';
                activeBtn.title = 'Stop continuous verse reading';
              }
            }
          },
          onWarning: (msg) => showCloudSyncToast(msg)
        });
      }
    });
    speakBtn.dataset.readingSpeakIdx = String(idx);

    // Bookmark / Highlight 1-tap button
    const bmBtn = createVerseActionButton({
      icon: '🔖',
      title: isBookmarked ? 'Saved — tap to remove bookmark' : 'Highlight & Bookmark Verse',
      isActive: isBookmarked,
      onClick: async () => {
        const liveTexts = getActiveVerseTexts('reading', verseDomId, v.en, v.ml);
        const res = toggleVerseBookmarkSyncCommit(bookmarkId, displayRefEn, displayRefMl, { ...v, en: liveTexts.en, ml: liveTexts.ml });
        syncReadingVerseBookmarkUi(card, bookmarkId);
        renderVaultView();
        if (res?.deleted) {
          showUndoToast({
            message: res.deleted.note
              ? `Removed bookmark & note (${displayRefEn})`
              : `Removed bookmark (${displayRefEn})`,
            onUndo: async () => {
              const undoPromise = restoreDeletedBookmark(res.deleted);
              syncReadingVerseBookmarkUi(card, bookmarkId, { syncNoteInput: true });
              renderVaultView();
              await undoPromise;
            }
          });
        }
        await res.done;
      }
    });
    bmBtn.dataset.readingBmBtn = 'true';

    // Inline Note button & editor
    const hasNote = Boolean(existingBookmark?.note);
    const noteBtn = createVerseActionButton({
      icon: '📝',
      title: hasNote ? 'View or edit personal note' : 'Add or edit personal note',
      isActive: hasNote
    });
    noteBtn.dataset.readingNoteBtn = 'true';

    const notePreview = document.createElement('div');
    notePreview.className = `verse-note-chip ${existingBookmark?.note ? '' : 'hidden'}`;
    if (existingBookmark?.note) {
      notePreview.textContent = `📝 ${existingBookmark.note}`;
    }

    const noteEditor = document.createElement('div');
    noteEditor.className = 'verse-note-editor hidden';
    const noteInput = document.createElement('input');
    noteInput.type = 'text';
    noteInput.className = 'verse-note-input';
    noteInput.placeholder = 'Write a short reflection or note...';
    noteInput.maxLength = 240;
    noteInput.value = existingBookmark?.note || '';

    const noteSaveBtn = document.createElement('button');
    noteSaveBtn.type = 'button';
    noteSaveBtn.className = 'verse-icon-btn bookmarked';
    noteSaveBtn.textContent = 'Save';
    noteSaveBtn.addEventListener('click', async () => {
      const liveTexts = getActiveVerseTexts('reading', verseDomId, v.en, v.ml);
      const res = toggleVerseBookmarkSyncCommit(bookmarkId, displayRefEn, displayRefMl, { ...v, en: liveTexts.en, ml: liveTexts.ml }, noteInput.value.trim());
      noteEditor.classList.add('hidden');
      syncReadingVerseBookmarkUi(card, bookmarkId, { syncNoteInput: true });
      renderVaultView();
      await res.done;
    });
    noteInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') noteSaveBtn.click();
    });
    noteEditor.appendChild(noteInput);
    noteEditor.appendChild(noteSaveBtn);

    noteBtn.addEventListener('click', () => {
      const latest = getRecordSync('bookmarks', bookmarkId) || getAllRecordsMapSync('bookmarks')?.[bookmarkId] || null;
      noteInput.value = latest?.note || '';
      noteEditor.classList.toggle('hidden');
      if (!noteEditor.classList.contains('hidden')) {
        noteInput.focus();
      }
    });

    // Share with apps (WhatsApp, etc.) or save verse image card
    const shareCardBtn = createVerseActionButton({
      icon: '📤',
      title: 'Share verse to WhatsApp / apps or save image card',
      onClick: async () => {
        const periodObj = appState.scheduleByDay[appState.selectedDay]?.period;
        const liveTexts = getActiveVerseTexts('reading', verseDomId, v.en, v.ml);
        const result = await shareOrSaveVerseCard({
          dayNumber: appState.selectedDay,
          periodName: periodObj?.name || 'Salvation History',
          periodAccentHex: periodObj?.accent_hex || '#2B8CBE',
          referenceEn: displayRefEn,
          referenceMl: fullRefMl,
          verseNumber: v.verse,
          textEn: liveTexts.en,
          textMl: liveTexts.ml,
          langMode: appState.langMode || 'bilingual'
        });
        if (result.action === 'saved') {
          showCloudSyncToast(result.copied ? '📋 Copied verse & saved card' : '🎨 Saved verse card');
        } else if (result.action === 'shared') {
          showCloudSyncToast('📤 Shared verse');
        }
        pushTelemetryLog('VERSE_CARD_SHARED', `Share action (${result.action}) for ${displayRefEn}`);
      }
    });

    actions.appendChild(speakBtn);
    actions.appendChild(bmBtn);
    actions.appendChild(noteBtn);
    actions.appendChild(shareCardBtn);
    header.appendChild(numBadge);
    header.appendChild(actions);

    const grid = document.createElement('div');
    grid.className = `verse-bilingual-grid verse-body-tappable ${appState.langMode === 'bilingual' ? 'parallel-mode' : ''}`;
    grid.title = 'Tap verse to highlight & save to Saved tab';
    grid.addEventListener('click', async () => {
      if (Number(card.dataset.suppressBookmarkUntil || 0) > Date.now()) return;
      const sel = window.getSelection ? String(window.getSelection()) : '';
      if (sel.length > 0) return;
      const existing = getRecordSync('bookmarks', bookmarkId) || getAllRecordsMapSync('bookmarks')?.[bookmarkId] || null;
      if (existing && String(existing.note || '').trim().length > 0) {
        noteInput.value = existing.note || '';
        noteEditor.classList.remove('hidden');
        noteInput.focus();
        showCloudSyncToast('📝 Saved note protected — tap 🔖 or 📝 to edit/remove');
        return;
      }
      const liveTexts = getActiveVerseTexts('reading', verseDomId, v.en, v.ml);
      const res = toggleVerseBookmarkSyncCommit(bookmarkId, displayRefEn, displayRefMl, { ...v, en: liveTexts.en, ml: liveTexts.ml });
      // Update single card highlight & bookmark button in-place so continuous verse TTS & open editors are never interrupted
      syncReadingVerseBookmarkUi(card, bookmarkId);
      renderVaultView();
      if (res?.deleted) {
        showUndoToast({
          message: `Removed bookmark (${displayRefEn})`,
          onUndo: async () => {
            const undoPromise = restoreDeletedBookmark(res.deleted);
            syncReadingVerseBookmarkUi(card, bookmarkId, { syncNoteInput: true });
            renderVaultView();
            await undoPromise;
          }
        });
      }
      await res.done;
    });

    let enPara = null;
    if (appState.langMode === 'bilingual' || appState.langMode === 'en') {
      enPara = document.createElement('p');
      enPara.className = 'verse-text-en';
      enPara.lang = 'en';
      enPara.textContent = v.en;
      grid.appendChild(enPara);
    }

    let mlPara = null;
    if (appState.langMode === 'bilingual' || appState.langMode === 'ml') {
      mlPara = document.createElement('p');
      mlPara.className = 'verse-text-ml lang-ml';
      mlPara.lang = 'ml';
      mlPara.textContent = v.ml;
      grid.appendChild(mlPara);
    }

    card.appendChild(header);
    card.appendChild(grid);

    if (appState.showLatinVulgate && v.la) {
      const laPara = document.createElement('p');
      laPara.className = 'verse-text-la';
      laPara.lang = 'la';
      laPara.textContent = `Vulgata: "${v.la}"`;
      card.appendChild(laPara);
    }

    card.appendChild(notePreview);
    card.appendChild(noteEditor);

    attachVerseVersionSwitcher({
      viewId: 'reading',
      scopeKey,
      verseKey: verseDomId,
      location: verseLoc,
      refEn: displayRefEn,
      refMl: fullRefMl,
      bookMl,
      mode: appState.langMode || 'bilingual',
      preferredVersion: appState.preferredBibleVersion || 'POC',
      actualEnVer: passageData.translation_en || '',
      defaultEn: v.en,
      defaultMl: v.ml,
      cardEl: card,
      badgeEl: numBadge,
      enEl: enPara,
      mlEl: mlPara,
      onFeedback: showCloudSyncToast
    });

    cardsFrag.appendChild(card);
  });
  if (jumpBar) jumpBar.appendChild(jumpFrag);
  versesList.appendChild(cardsFrag);
  schedulePassageVersionPrefetch('reading', Array.from(prefetchChaptersMap.values()));
  renderReaderSectionFooter(passageData);
} catch (renderErr) {
  console.error('Error rendering scripture verses:', renderErr);
}
}

function syncReadingVerseBookmarkUi(cardEl, bookmarkId, { syncNoteInput = false } = {}) {
  if (!cardEl || !bookmarkId) return;
  const saved = getRecordSync('bookmarks', bookmarkId) || getAllRecordsMapSync('bookmarks')?.[bookmarkId] || null;
  const isSaved = Boolean(saved);
  const noteText = String(saved?.note || '');
  const hasNote = Boolean(noteText.trim());

  cardEl.classList.toggle('verse-highlighted', isSaved);

  const bmBtn = cardEl.querySelector('[data-reading-bm-btn="true"]');
  if (bmBtn) {
    bmBtn.classList.toggle('bookmarked', isSaved);
    bmBtn.setAttribute('aria-pressed', isSaved ? 'true' : 'false');
    const bmTitle = isSaved ? 'Saved — tap to remove bookmark' : 'Highlight & Bookmark Verse';
    bmBtn.title = bmTitle;
    bmBtn.setAttribute('aria-label', bmTitle);
  }

  const noteBtn = cardEl.querySelector('[data-reading-note-btn="true"]');
  if (noteBtn) {
    noteBtn.classList.toggle('bookmarked', hasNote);
    noteBtn.setAttribute('aria-pressed', hasNote ? 'true' : 'false');
    const noteTitle = hasNote ? 'View or edit personal note' : 'Add or edit personal note';
    noteBtn.title = noteTitle;
    noteBtn.setAttribute('aria-label', noteTitle);
  }

  const notePreview = cardEl.querySelector('.verse-note-chip');
  if (notePreview) {
    if (hasNote) {
      notePreview.textContent = `📝 ${noteText}`;
      notePreview.classList.remove('hidden');
    } else {
      notePreview.textContent = '';
      notePreview.classList.add('hidden');
    }
  }

  const noteEditor = cardEl.querySelector('.verse-note-editor');
  const noteInput = cardEl.querySelector('.verse-note-input');
  if (noteInput && (syncNoteInput || !noteEditor || noteEditor.classList.contains('hidden'))) {
    noteInput.value = noteText;
  }
}

function syncAllVisibleBookmarkCardsById(bookmarkId) {
  if (!bookmarkId || typeof document === 'undefined') return;
  document.querySelectorAll('#verses-list .verse-card').forEach(card => {
    if (card.dataset.bookmarkId === bookmarkId) {
      syncReadingVerseBookmarkUi(card, bookmarkId, { syncNoteInput: true });
    }
  });
  syncCanonicalCardBookmarkState(bookmarkId);
}

async function restoreDeletedBookmark(bookmarkSnapshot) {
  if (!bookmarkSnapshot || !bookmarkSnapshot.id) return null;
  const syncPromise = enqueueCloudSyncMutation('ADD_BOOKMARK', 'appDataFolder/bookmarks.json', bookmarkSnapshot);
  const putPromise = putRecord('bookmarks', bookmarkSnapshot);
  const [, res] = await Promise.all([syncPromise, putPromise]);
  updateIdbLatencyDisplay(res.latencyMs);
  return bookmarkSnapshot;
}

function toggleVerseBookmarkSyncCommit(bookmarkId, refEn, refMl, verseObj, noteText = null) {
  const existing = getRecordSync('bookmarks', bookmarkId) || getAllRecordsMapSync('bookmarks')?.[bookmarkId] || null;
  if (existing && noteText === null) {
    const deletedSnapshot = { ...existing };
    const syncPromise = enqueueCloudSyncMutation('REMOVE_BOOKMARK', 'appDataFolder/bookmarks.json', { id: bookmarkId });
    const delPromise = deleteRecord('bookmarks', bookmarkId);
    const done = Promise.all([syncPromise, delPromise]).then(([, res]) => {
      updateIdbLatencyDisplay(res.latencyMs);
      return { action: 'deleted', deleted: deletedSnapshot };
    });
    return { action: 'deleted', deleted: deletedSnapshot, done };
  }
  const record = {
    id: bookmarkId,
    dayNumber: appState.selectedDay,
    periodName: appState.scheduleByDay[appState.selectedDay]?.period?.name || '',
    referenceEn: refEn,
    referenceMl: refMl,
    verseNumber: verseObj.verse,
    en: verseObj.en,
    ml: verseObj.ml,
    note: noteText !== null ? noteText : (existing?.note || '')
  };
  const syncPromise = enqueueCloudSyncMutation('ADD_BOOKMARK', 'appDataFolder/bookmarks.json', record);
  const putPromise = putRecord('bookmarks', record);
  const done = Promise.all([syncPromise, putPromise]).then(([, res]) => {
    updateIdbLatencyDisplay(res.latencyMs);
    return { action: 'saved', record };
  });
  return { action: 'saved', record, done };
}

async function toggleVerseBookmark(bookmarkId, refEn, refMl, verseObj, noteText = null) {
  return toggleVerseBookmarkSyncCommit(bookmarkId, refEn, refMl, verseObj, noteText).done;
}

/* ============================================================================
 * AES-GCM 256-BIT ENCRYPTED PRAYER JOURNAL
 * ============================================================================ */
export async function migratePreLoginJournalsToUserCredential(newCredentialSeed, oldSeed = 'default-device-credential') {
  if (!newCredentialSeed || newCredentialSeed === oldSeed) return 0;
  const allJournals = getAllRecordsSync('journals_encrypted') || [];
  let migratedCount = 0;

  for (const record of allJournals) {
    if (!record || !record.id || !record.ciphertext || !record.iv) continue;

    // Idempotent check: skip if already decryptable with the target credential seed
    const alreadyNew = await tryDecryptJournalReflection(record, newCredentialSeed);
    if (alreadyNew.ok) continue;

    // Try decrypting with the legacy/pre-login credential seed
    const fromOld = await tryDecryptJournalReflection(record, oldSeed);
    if (!fromOld.ok) continue;

    const reEncrypted = await encryptJournalReflection(fromOld.text, newCredentialSeed);
    const updatedRecord = {
      ...record,
      ...reEncrypted
    };
    await putRecord('journals_encrypted', updatedRecord);
    await enqueueCloudSyncMutation('SAVE_ENCRYPTED_JOURNAL', 'appDataFolder/journals.json', {
      dayNumber: record.dayNumber,
      alg: reEncrypted.alg,
      iv: reEncrypted.iv,
      ciphertext: reEncrypted.ciphertext
    });
    migratedCount++;
  }

  if (migratedCount > 0) {
    pushTelemetryLog('JOURNAL_MIGRATED', `Migrated ${migratedCount} pre-login journal(s) to user credential`);
  }
  return migratedCount;
}

async function loadDayJournalEntry(dayNum, daySchedule) {
  setText('journal-prompt-text', daySchedule.historical_context?.reflection_prompt || '');
  const textarea = document.getElementById('journal-textarea');
  const cipherPreview = document.getElementById('journal-cipher-preview');
  if (!textarea) return;

  const storedEnvelope = getRecordSync('journals_encrypted', `journal_day_${dayNum}`);
  if (storedEnvelope && storedEnvelope.ciphertext) {
    const credentialSeed = appState.userProfile?.credentialIdHex || 'default-device-credential';
    let res = await tryDecryptJournalReflection(storedEnvelope, credentialSeed);

    if (!res.ok && credentialSeed !== 'default-device-credential') {
      const fallbackRes = await tryDecryptJournalReflection(storedEnvelope, 'default-device-credential');
      if (fallbackRes.ok) {
        const reEncrypted = await encryptJournalReflection(fallbackRes.text, credentialSeed);
        const migratedRecord = { ...storedEnvelope, ...reEncrypted };
        await putRecord('journals_encrypted', migratedRecord);
        await enqueueCloudSyncMutation('SAVE_ENCRYPTED_JOURNAL', 'appDataFolder/journals.json', {
          dayNumber: dayNum,
          alg: reEncrypted.alg,
          iv: reEncrypted.iv,
          ciphertext: reEncrypted.ciphertext
        });
        res = fallbackRes;
      }
    }

    if (res.ok) {
      delete textarea.dataset.journalLocked;
      textarea.readOnly = false;
      textarea.placeholder = 'Write your theological & prayer reflection (English or മലയാളം)...';
      textarea.value = res.text;
      if (cipherPreview) {
        cipherPreview.textContent = '🔒 Saved & Encrypted';
        cipherPreview.title = `AES-256-GCM Ciphertext: ${storedEnvelope.ciphertext.slice(0, 32)}...`;
      }
    } else {
      textarea.dataset.journalLocked = 'true';
      textarea.value = '';
      textarea.placeholder = '🔒 Encrypted on another credential — Sign in with your Passkey to unlock';
      if (cipherPreview) {
        cipherPreview.textContent = '🔒 Locked — Sign in with Passkey to Unlock';
        cipherPreview.title = 'Locked AES-256-GCM Ciphertext (protected from overwrite)';
      }
    }
  } else {
    delete textarea.dataset.journalLocked;
    textarea.readOnly = false;
    textarea.placeholder = 'Write your theological & prayer reflection (English or മലയാളം)...';
    textarea.value = '';
    if (cipherPreview) {
      cipherPreview.textContent = '🔒 Private & Encrypted';
    }
  }
}

async function saveCurrentDayJournal() {
  const textarea = document.getElementById('journal-textarea');
  const cipherPreview = document.getElementById('journal-cipher-preview');
  if (!textarea) return;

  const credentialSeed = appState.userProfile?.credentialIdHex || 'default-device-credential';
  const existingEnvelope = getRecordSync('journals_encrypted', `journal_day_${appState.selectedDay}`);
  const rawText = textarea.value.trim();

  if (textarea.dataset.journalLocked === 'true') {
    showCloudSyncToast('🔒 Locked reflection cannot be overwritten until unlocked');
    if (cipherPreview) {
      cipherPreview.textContent = '🔒 Locked — Sign in with Passkey to Unlock';
    }
    return;
  }

  if (!rawText && existingEnvelope && existingEnvelope.ciphertext) {
    const checkUnlock = await tryDecryptJournalReflection(existingEnvelope, credentialSeed);
    if (!checkUnlock.ok) {
      textarea.dataset.journalLocked = 'true';
      showCloudSyncToast('🔒 Locked reflection cannot be overwritten until unlocked');
      if (cipherPreview) {
        cipherPreview.textContent = '🔒 Locked — Sign in with Passkey to Unlock';
      }
      return;
    }
  }

  const encryptedEnvelope = await encryptJournalReflection(rawText, credentialSeed);

  const record = {
    id: `journal_day_${appState.selectedDay}`,
    dayNumber: appState.selectedDay,
    episodeTitle: appState.scheduleByDay[appState.selectedDay]?.episode_title || '',
    ...encryptedEnvelope
  };

  const writeRes = await putRecord('journals_encrypted', record);
  updateIdbLatencyDisplay(writeRes.latencyMs);

  if (cipherPreview) {
    cipherPreview.textContent = `✅ Saved (${writeRes.latencyMs}ms)`;
    cipherPreview.title = `AES-256-GCM Ciphertext: ${encryptedEnvelope.ciphertext.slice(0, 32)}...`;
  }

  await enqueueCloudSyncMutation('SAVE_ENCRYPTED_JOURNAL', 'appDataFolder/journals.json', {
    dayNumber: appState.selectedDay,
    alg: encryptedEnvelope.alg,
    iv: encryptedEnvelope.iv,
    ciphertext: encryptedEnvelope.ciphertext
  });

  renderVaultView();
}

/* ============================================================================
 * PRODUCTION FELLOWSHIP & ISOLATED COHORT SYSTEM
 * Zero Hardcoded Data • Invite-Code Access Control • Reflections & Prayer Wall
 * ============================================================================ */
function getCurrentProgressMetrics() {
  const completedMap = getAllRecordsMapSync('progress');
  const metrics = calculateGraceStreak(completedMap, appState.selectedDay);
  const completedToday = Boolean(completedMap[String(appState.selectedDay)]?.completed);
  return {
    selectedDay: appState.selectedDay,
    totalCompleted: metrics.totalCompleted,
    streakDays: metrics.streakDays,
    isPlayingAudio: audioEngine.isPlaying,
    activityStatus: audioEngine.isPlaying
      ? `Listening Now • Day ${appState.selectedDay}`
      : completedToday
        ? `Completed Day ${appState.selectedDay}`
        : `Reading Day ${appState.selectedDay}`
  };
}

function showCohortGatewayAlert(message, isError = false) {
  const alertEl = document.getElementById('cohort-gateway-alert');
  if (!alertEl) return;
  if (!message) {
    alertEl.classList.add('hidden');
    alertEl.textContent = '';
    return;
  }
  alertEl.textContent = message;
  alertEl.classList.remove('hidden');
  alertEl.classList.toggle('error', Boolean(isError));
}

function formatRelativeDateShort(isoStr) {
  if (!isoStr) return 'Just now';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function getInitialsMonogram(name = '', fallback = 'FG') {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function renderFellowshipView() {
  const gatewayPanel = document.getElementById('fellowship-gateway-panel');
  const activeWorkspace = document.getElementById('fellowship-active-workspace');
  const cancelGatewayBtn = document.getElementById('btn-cancel-cohort-gateway');
  if (!gatewayPanel || !activeWorkspace) return;

  // Populate saved member name in Gateway forms if available
  const identity = getLocalMemberIdentity();
  const joinNameInput = document.getElementById('input-join-member-name');
  const createNameInput = document.getElementById('input-create-member-name');
  if (joinNameInput && !joinNameInput.value && identity.name) joinNameInput.value = identity.name;
  if (createNameInput && !createNameInput.value && identity.name) createNameInput.value = identity.name;

  // Ensure live preview code is always generated and displayed in the Create Cohort card
  if (!appState.previewCohortCode) {
    appState.previewCohortCode = generateUniqueInviteCode(6);
  }
  const previewCodeEl = document.getElementById('preview-generated-code');
  if (previewCodeEl) {
    previewCodeEl.textContent = appState.previewCohortCode;
  }

  // Render quick-switcher for any groups previously joined on this device (Name-first!)
  const allSavedCohorts = getAllRecordsSync('fellowships').filter(c => c.schemaVersion >= 3 && c.inviteCode);
  const switcherWrap = document.getElementById('my-cohorts-switcher-wrap');
  const switcherPills = document.getElementById('my-cohorts-pills');
  if (switcherWrap && switcherPills) {
    switcherPills.textContent = '';
    if (allSavedCohorts.length > 0) {
      switcherWrap.classList.remove('hidden');
      allSavedCohorts.forEach(c => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `cohort-switcher-pill ${c.inviteCode === getActiveCohortCode() ? 'active' : ''}`;

        const nameSpan = document.createElement('span');
        nameSpan.className = 'cohort-switcher-name';
        nameSpan.textContent = decodeEntitiesForTextContent(c.cohortName || `Group ${c.inviteCode}`);

        const codeSpan = document.createElement('span');
        codeSpan.className = 'cohort-switcher-code';
        codeSpan.textContent = c.inviteCode;

        pill.appendChild(nameSpan);
        pill.appendChild(codeSpan);
        pill.addEventListener('click', () => {
          setActiveCohortCode(c.inviteCode);
          appState.forceShowCohortGateway = false;
          showCohortGatewayAlert('');
          renderFellowshipView(); // Instant 0ms switch from local cache
          fetchCohortByInviteCode(c.inviteCode).then(() => renderFellowshipView()).catch(() => {});
          if (appState.userProfile) {
            syncUserDataToGoogleSheet({ ...appState.userProfile, activeCohortCode: c.inviteCode }, getAllRecordsMapSync('progress')).catch(() => {});
          }
        });
        switcherPills.appendChild(pill);
      });
    } else {
      switcherWrap.classList.add('hidden');
    }
  }

  const activeCode = getActiveCohortCode();
  const activeCohort = activeCode ? getRecordSync('fellowships', `cohort_${activeCode}`) : null;

  if (!activeCohort || appState.forceShowCohortGateway) {
    gatewayPanel.classList.remove('hidden');
    activeWorkspace.classList.add('hidden');
    if (cancelGatewayBtn) {
      cancelGatewayBtn.classList.toggle('hidden', !activeCohort);
    }
    return;
  }

  // Show Active Social Group Workspace (Name-first hero!)
  gatewayPanel.classList.add('hidden');
  activeWorkspace.classList.remove('hidden');

  const resolvedGroupName = decodeEntitiesForTextContent(activeCohort.cohortName || `Fellowship Group`);
  setText('fellowship-cohort-title', resolvedGroupName);
  setText('fellowship-cohort-avatar', getInitialsMonogram(resolvedGroupName, 'FG'));
  setText('fellowship-invite-code', activeCohort.inviteCode);

  const syncBadgeEl = document.getElementById('cohort-sync-status-badge');
  if (syncBadgeEl) {
    syncBadgeEl.textContent = navigator.onLine ? '● Online' : '● Offline';
    syncBadgeEl.classList.toggle('is-offline', !navigator.onLine);
  }

  const daySchedule = appState.scheduleByDay[appState.selectedDay];
  const refTag = daySchedule?.readings?.narrative || `Day ${appState.selectedDay}`;
  setText('reflection-day-tag', `Sharing insight on Day ${appState.selectedDay} • ${refTag}`);

  const members = Array.isArray(activeCohort.members) ? activeCohort.members : [];
  const reflections = Array.isArray(activeCohort.reflections) ? activeCohort.reflections : [];
  const prayers = Array.isArray(activeCohort.prayers) ? activeCohort.prayers : [];

  setText('cohort-member-summary', `${members.length} ${members.length === 1 ? 'member' : 'members'}`);
  setText('count-cohort-members', String(members.length));
  setText('count-cohort-reflections', String(reflections.length));
  setText('count-cohort-prayers', String(prayers.length));

  const avgDone = members.length > 0
    ? Math.round(members.reduce((sum, m) => sum + Number(m.completedDaysCount || 0), 0) / members.length)
    : 0;
  setText('cohort-group-stats', members.length > 1
    ? `Group avg: ${avgDone}/365 days • Auto-synced`
    : `Your progress syncs automatically`);

  // 1. Render Social Member Progress Cards
  const membersGrid = document.getElementById('fellowship-members-grid');
  if (membersGrid) {
    membersGrid.textContent = '';
    if (members.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-stream-state';
      empty.textContent = 'No members yet. Tap "Invite" above to share your group link or invite code.';
      membersGrid.appendChild(empty);
    } else {
      members.forEach(member => {
        const isSelf = member.id === identity.memberId;
        const memberName = decodeEntitiesForTextContent(member.name || 'Pilgrim Member');
        const completedCount = Math.max(0, Math.min(365, Number(member.completedDaysCount || 0)));
        const pct = Math.max(0, Math.min(100, Math.round((completedCount / 365) * 100)));
        const streak = Number(member.streakDays || 0);
        const curDay = Number(member.currentDay || 1);

        const card = document.createElement('div');
        card.className = `member-card ${isSelf ? 'is-self' : ''}`;

        // Top row: Avatar + Name/Role + Day Pill
        const topRow = document.createElement('div');
        topRow.className = 'member-card-top';

        const avatar = document.createElement('div');
        avatar.className = `member-avatar ${isSelf ? 'is-self' : ''}`;
        avatar.setAttribute('aria-hidden', 'true');
        avatar.textContent = getInitialsMonogram(memberName, 'PM');

        const info = document.createElement('div');
        info.className = 'member-info';

        const nameRow = document.createElement('div');
        nameRow.className = 'member-name-row';
        const nameEl = document.createElement('h4');
        nameEl.textContent = memberName;
        nameRow.appendChild(nameEl);
        if (isSelf) {
          const youTag = document.createElement('span');
          youTag.className = 'member-you-pill';
          youTag.textContent = 'You';
          nameRow.appendChild(youTag);
        }

        const roleEl = document.createElement('div');
        roleEl.className = 'member-role-line';
        roleEl.textContent = decodeEntitiesForTextContent(member.role || 'Member');

        info.appendChild(nameRow);
        info.appendChild(roleEl);

        const dayPill = document.createElement('span');
        dayPill.className = 'member-day-pill';
        dayPill.textContent = `Day ${curDay}`;

        topRow.appendChild(avatar);
        topRow.appendChild(info);
        topRow.appendChild(dayPill);

        // Middle: Clean 365-day progress bar + crisp stats
        const progWrap = document.createElement('div');
        progWrap.className = 'member-progress-wrap';

        const progTrack = document.createElement('div');
        progTrack.className = 'member-progress-track';
        const progFill = document.createElement('div');
        progFill.className = 'member-progress-fill';
        progFill.style.width = `${Math.max(pct, completedCount > 0 ? 3 : 0)}%`;
        progTrack.appendChild(progFill);

        const progMeta = document.createElement('div');
        progMeta.className = 'member-progress-meta';
        progMeta.textContent = `${completedCount}/365 days (${pct}%) • 🔥 ${streak}d streak`;

        progWrap.appendChild(progTrack);
        progWrap.appendChild(progMeta);

        // Footer: Encourage button + status
        const bottom = document.createElement('div');
        bottom.className = 'member-card-footer';

        const encourageBtn = document.createElement('button');
        encourageBtn.type = 'button';
        encourageBtn.className = 'verse-icon-btn member-encourage-btn';
        encourageBtn.textContent = `🙏 Encourage (${member.encouragements || 0})`;
        encourageBtn.addEventListener('click', async () => {
          const res = await supportCohortItem('ENCOURAGE_MEMBER', member.id);
          if (res?.latencyMs) updateIdbLatencyDisplay(res.latencyMs);
          renderFellowshipView();
        });

        const statusTag = document.createElement('span');
        statusTag.className = 'stream-meta-tag';
        statusTag.textContent = decodeEntitiesForTextContent(member.activityStatus || 'Active');

        bottom.appendChild(encourageBtn);
        bottom.appendChild(statusTag);

        card.appendChild(topRow);
        card.appendChild(progWrap);
        card.appendChild(bottom);
        membersGrid.appendChild(card);
      });
    }
  }

  // 2. Render Spiritual Reflection Stream
  const reflectionsList = document.getElementById('cohort-reflections-list');
  if (reflectionsList) {
    reflectionsList.textContent = '';
    if (reflections.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-stream-state';
      empty.textContent = 'No reflections shared in this cohort yet. Be the first to share an insight from today’s Scripture reading!';
      reflectionsList.appendChild(empty);
    } else {
      reflections.forEach(refl => {
        const item = document.createElement('article');
        item.className = 'stream-item-card';

        const header = document.createElement('div');
        header.className = 'stream-item-header';

        const authorSpan = document.createElement('span');
        authorSpan.className = 'stream-author-name';
        authorSpan.textContent = decodeEntitiesForTextContent(refl.authorName || 'Pilgrim Member');

        const metaSpan = document.createElement('span');
        metaSpan.className = 'verse-num-badge';
        metaSpan.textContent = decodeEntitiesForTextContent(refl.passageRef || `Day ${refl.dayNumber || 1}`);

        header.appendChild(authorSpan);
        header.appendChild(metaSpan);

        const body = document.createElement('p');
        body.className = 'stream-item-body';
        body.textContent = decodeEntitiesForTextContent(refl.content);

        const footer = document.createElement('div');
        footer.className = 'stream-item-footer';

        const timeSpan = document.createElement('span');
        timeSpan.className = 'stream-meta-tag';
        timeSpan.textContent = formatRelativeDateShort(refl.createdAt);

        const amenBtn = document.createElement('button');
        amenBtn.type = 'button';
        amenBtn.className = 'verse-icon-btn';
        amenBtn.textContent = `🙏 Amen (${refl.amenCount || 0})`;
        amenBtn.addEventListener('click', async () => {
          await supportCohortItem('AMEN_REFLECTION', refl.id);
          renderFellowshipView();
        });

        footer.appendChild(timeSpan);
        footer.appendChild(amenBtn);

        item.appendChild(header);
        item.appendChild(body);
        item.appendChild(footer);
        reflectionsList.appendChild(item);
      });
    }
  }

  // 3. Render Cohort Prayer Requests Wall (Supporting Anonymous Requests)
  const prayersList = document.getElementById('cohort-prayers-list');
  if (prayersList) {
    prayersList.textContent = '';
    if (prayers.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-stream-state';
      empty.textContent = 'No prayer requests posted in this cohort yet. Share a prayer intention (publicly or anonymously) so your community can intercede with you.';
      prayersList.appendChild(empty);
    } else {
      prayers.forEach(prayer => {
        const item = document.createElement('article');
        item.className = `stream-item-card ${prayer.isAnswered ? 'answered' : ''}`;

        const header = document.createElement('div');
        header.className = 'stream-item-header';

        const authorSpan = document.createElement('span');
        authorSpan.className = 'stream-author-name';
        authorSpan.textContent = prayer.isAnonymous
          ? '🕶️ Anonymous Pilgrim'
          : decodeEntitiesForTextContent(prayer.authorName || 'Pilgrim Member');

        const badgesWrap = document.createElement('div');
        badgesWrap.style.display = 'flex';
        badgesWrap.style.gap = '6px';
        badgesWrap.style.alignItems = 'center';

        const catBadge = document.createElement('span');
        catBadge.className = 'verse-num-badge';
        catBadge.textContent = decodeEntitiesForTextContent(prayer.category || 'General Petition');
        badgesWrap.appendChild(catBadge);

        if (prayer.isAnswered) {
          const ansBadge = document.createElement('span');
          ansBadge.className = 'crypto-badge';
          ansBadge.textContent = '✓ Answered';
          badgesWrap.appendChild(ansBadge);
        }

        header.appendChild(authorSpan);
        header.appendChild(badgesWrap);

        const body = document.createElement('p');
        body.className = 'stream-item-body';
        body.textContent = decodeEntitiesForTextContent(prayer.content);

        const footer = document.createElement('div');
        footer.className = 'stream-item-footer';

        const timeSpan = document.createElement('span');
        timeSpan.className = 'stream-meta-tag';
        timeSpan.textContent = formatRelativeDateShort(prayer.createdAt);

        const actionsWrap = document.createElement('div');
        actionsWrap.style.display = 'flex';
        actionsWrap.style.gap = '6px';

        const prayBtn = document.createElement('button');
        prayBtn.type = 'button';
        prayBtn.className = 'verse-icon-btn';
        prayBtn.textContent = `🙏 Praying (${prayer.prayingCount || 0})`;
        prayBtn.addEventListener('click', async () => {
          await supportCohortItem('PRAY_FOR_REQUEST', prayer.id);
          renderFellowshipView();
        });

        const answeredBtn = document.createElement('button');
        answeredBtn.type = 'button';
        answeredBtn.className = 'verse-icon-btn';
        answeredBtn.textContent = prayer.isAnswered ? '↺ Reopen' : '✓ Answered';
        answeredBtn.title = 'Toggle Answered Praise Report';
        answeredBtn.addEventListener('click', async () => {
          await supportCohortItem('TOGGLE_PRAYER_ANSWERED', prayer.id);
          renderFellowshipView();
        });

        actionsWrap.appendChild(prayBtn);
        actionsWrap.appendChild(answeredBtn);
        footer.appendChild(timeSpan);
        footer.appendChild(actionsWrap);

        item.appendChild(header);
        item.appendChild(body);
        item.appendChild(footer);
        prayersList.appendChild(item);
      });
    }
  }
}

/* ============================================================================
 * 365-DAY CURRICULUM EXPLORER, 12-ERA MILESTONES & BOOKMARKS VAULT VIEW
 * ============================================================================ */
function markPeriodCelebrated(periodId) {
  try {
    const key = 'ephphatha_celebrated_periods_v1';
    const raw = JSON.parse(localStorage.getItem(key) || '[]');
    const set = new Set(Array.isArray(raw) ? raw.map(Number) : []);
    set.add(Number(periodId));
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch (_) {}
}

const periodRecapModalState = {
  period: null,
  langMode: 'bilingual',
  previewObjectUrl: '',
  cachedBlob: null,
  renderToken: 0,
  bound: false
};

function getPeriodRecapContext(period) {
  const progressMap = getAllRecordsMapSync('progress');
  const stats = getPeriodCompletionStats(period, progressMap);
  const graceStats = calculateGraceStreak(progressMap, appState.selectedDay);
  const userName = appState.userProfile?.displayName || getLocalMemberIdentity()?.name || '';
  return {
    period,
    stats,
    overallCompletedDays: graceStats.totalCompleted,
    streakDays: graceStats.streakDays,
    userName,
    langMode: periodRecapModalState.langMode || appState.langMode || 'bilingual'
  };
}

function revokePeriodRecapPreviewUrl() {
  if (periodRecapModalState.previewObjectUrl) {
    URL.revokeObjectURL(periodRecapModalState.previewObjectUrl);
    periodRecapModalState.previewObjectUrl = '';
  }
}

async function renderPeriodRecapModalPreview() {
  const period = periodRecapModalState.period;
  if (!period) return;

  const token = ++periodRecapModalState.renderToken;
  const imgEl = document.getElementById('period-recap-card-preview');
  const loadingEl = document.getElementById('period-recap-preview-loading');
  if (loadingEl) loadingEl.classList.remove('hidden');

  const ctx = getPeriodRecapContext(period);
  const blob = await generatePeriodRecapCardBlob(ctx);
  if (token !== periodRecapModalState.renderToken) return;

  if (loadingEl) loadingEl.classList.add('hidden');
  periodRecapModalState.cachedBlob = blob;

  if (blob && imgEl) {
    revokePeriodRecapPreviewUrl();
    const url = URL.createObjectURL(blob);
    periodRecapModalState.previewObjectUrl = url;
    imgEl.src = url;
  }
}

function closePeriodRecapModal() {
  const modal = document.getElementById('period-recap-modal');
  modal?.classList.add('hidden');
  periodRecapModalState.renderToken++;
  periodRecapModalState.cachedBlob = null;
  revokePeriodRecapPreviewUrl();
}

function initPeriodRecapModal() {
  if (periodRecapModalState.bound) return;
  periodRecapModalState.bound = true;

  const modal = document.getElementById('period-recap-modal');
  const closeBtn = document.getElementById('btn-close-period-recap-modal');
  const waBtn = document.getElementById('btn-recap-whatsapp');
  const nativeBtn = document.getElementById('btn-recap-native-share');
  const saveImgBtn = document.getElementById('btn-recap-save-image');
  const copyBtn = document.getElementById('btn-recap-copy-text');
  const nextBtn = document.getElementById('btn-recap-next-era');
  const viewDaysBtn = document.getElementById('btn-recap-view-days');

  closeBtn?.addEventListener('click', closePeriodRecapModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closePeriodRecapModal();
  });

  document.querySelectorAll('[data-recap-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLang = btn.getAttribute('data-recap-lang') || 'bilingual';
      periodRecapModalState.langMode = nextLang;
      document.querySelectorAll('[data-recap-lang]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-recap-lang') === nextLang);
      });
      renderPeriodRecapModalPreview();
    });
  });

  waBtn?.addEventListener('click', () => {
    if (!periodRecapModalState.period) return;
    const ctx = getPeriodRecapContext(periodRecapModalState.period);
    const shareText = buildPeriodRecapShareText(ctx);
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
  });

  nativeBtn?.addEventListener('click', async () => {
    if (!periodRecapModalState.period || typeof navigator.share !== 'function') return;
    const ctx = getPeriodRecapContext(periodRecapModalState.period);
    const shareText = buildPeriodRecapShareText(ctx);
    const title = `Ephphatha Era ${ctx.period.code}: ${ctx.period.name}`;
    try {
      const blob = periodRecapModalState.cachedBlob || await generatePeriodRecapCardBlob(ctx);
      if (blob && typeof File === 'function') {
        const safeName = String(ctx.period.name || 'Era').replace(/[^a-z0-9]+/gi, '_');
        const file = new File([blob], `Ephphatha_Era_${ctx.period.code}_${safeName}.png`, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title, text: shareText, files: [file] });
          return;
        }
      }
      await navigator.share({ title, text: shareText, url: window.location.href });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        showCloudSyncToast('Share cancelled or unavailable');
      }
    }
  });

  saveImgBtn?.addEventListener('click', async () => {
    if (!periodRecapModalState.period) return;
    const ctx = getPeriodRecapContext(periodRecapModalState.period);
    const ok = await downloadPeriodRecapCard(ctx);
    if (ok) showCloudSyncToast('🖼️ Milestone Card Saved');
  });

  copyBtn?.addEventListener('click', async () => {
    if (!periodRecapModalState.period) return;
    const ctx = getPeriodRecapContext(periodRecapModalState.period);
    const shareText = buildPeriodRecapShareText(ctx);
    try {
      await navigator.clipboard?.writeText(shareText);
      showCloudSyncToast('📋 Milestone Summary Copied');
    } catch (_) {
      showCloudSyncToast('Unable to copy summary');
    }
  });

  nextBtn?.addEventListener('click', () => {
    const targetDay = Number(nextBtn.dataset.nextDay) || 1;
    closePeriodRecapModal();
    switchMainTab('sanctuary');
    selectDay(targetDay, { scrollToTop: true });
  });

  viewDaysBtn?.addEventListener('click', () => {
    const periodId = periodRecapModalState.period?.id || 1;
    closePeriodRecapModal();
    switchMainTab('curriculum');
    window.requestAnimationFrame(() => {
      document.getElementById(`curriculum-period-card-${periodId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

function openPeriodRecapModal(period, { justCompleted = false } = {}) {
  const modal = document.getElementById('period-recap-modal');
  if (!modal || !period) return;

  initPeriodRecapModal();
  periodRecapModalState.period = period;
  periodRecapModalState.langMode = appState.langMode || 'bilingual';

  document.querySelectorAll('[data-recap-lang]').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-recap-lang') === periodRecapModalState.langMode);
  });

  const ctx = getPeriodRecapContext(period);
  modal.style.setProperty('--recap-accent', period.accent_hex || 'var(--period-color)');

  setText(
    'period-recap-eyebrow',
    justCompleted
      ? `✦ Era ${period.code} of 12 Completed!`
      : (ctx.stats.isCompleted ? `✦ Era ${period.code} of 12 Milestone` : `Era ${period.code} of 12 Progress Summary`)
  );
  setText('period-recap-modal-title', `${period.name} • ${period.name_ml}`);
  setText(
    'period-recap-modal-sub',
    `${period.span} • Days ${period.day_start}–${period.day_end} (${ctx.stats.completedDays}/${ctx.stats.totalDays} Days)`
  );

  const nativeBtn = document.getElementById('btn-recap-native-share');
  if (nativeBtn) {
    nativeBtn.style.display = typeof navigator.share === 'function' ? '' : 'none';
  }

  const nextBtn = document.getElementById('btn-recap-next-era');
  if (nextBtn) {
    const nextPeriod = appState.periods.find((p) => p.id === period.id + 1);
    if (ctx.stats.isCompleted && nextPeriod) {
      nextBtn.classList.remove('hidden');
      nextBtn.dataset.nextDay = String(nextPeriod.day_start);
      nextBtn.textContent = `Continue to Era ${nextPeriod.code}: ${nextPeriod.name} (Day ${nextPeriod.day_start}) →`;
    } else if (ctx.stats.isCompleted && period.id === 12) {
      nextBtn.classList.remove('hidden');
      nextBtn.dataset.nextDay = '1';
      nextBtn.textContent = '🎉 All 12 Eras Complete • Revisit Day 1';
    } else {
      nextBtn.classList.add('hidden');
    }
  }

  const viewDaysBtn = document.getElementById('btn-recap-view-days');
  if (viewDaysBtn) {
    viewDaysBtn.textContent = `📅 View Era ${period.code} Days & Ticks (Days ${period.day_start}–${period.day_end})`;
  }

  modal.classList.remove('hidden');
  renderPeriodRecapModalPreview();
}

function renderCurriculumMapView() {
  const milestonesWrap = document.getElementById('curriculum-era-milestones-wrap');
  const container = document.getElementById('curriculum-periods-container');
  if (!container) return;
  container.textContent = '';

  const todaySched = getReadingScheduleToday(appState.readingStartDate);
  const jumpTodayBtn = document.getElementById('btn-curriculum-jump-today');
  const jumpTodayLabel = document.getElementById('btn-curriculum-jump-today-label');
  if (jumpTodayBtn) {
    const isActiveToday = todaySched.status === 'active' && Boolean(todaySched.scheduledDay);
    jumpTodayBtn.classList.toggle('hidden', !isActiveToday);
    if (isActiveToday && jumpTodayLabel) {
      jumpTodayLabel.textContent = `Today: Day ${todaySched.scheduledDay}`;
    }
  }
  const startDateLbl = document.getElementById('curriculum-start-date-label');
  if (startDateLbl) {
    const parsedStart = parseValidIsoDate(todaySched.startDateIso);
    const showYear = Boolean(parsedStart && parsedStart.year !== new Date().getFullYear());
    startDateLbl.textContent = `Start: ${formatIsoDateHuman(todaySched.startDateIso, { includeYear: showYear })}`;
  }

  const progressMap = getAllRecordsMapSync('progress');
  const eraSummary = getCompletedPeriodsSummary(appState.periods, progressMap);

  if (milestonesWrap) {
    milestonesWrap.textContent = '';

    const shelfHeader = document.createElement('div');
    shelfHeader.className = 'era-milestones-header';

    const shelfTitle = document.createElement('div');
    shelfTitle.className = 'era-milestones-title';
    shelfTitle.textContent = `🏆 Salvation History Era Milestones (${eraSummary.completedCount} / ${eraSummary.totalCount} Completed)`;

    const shelfSub = document.createElement('div');
    shelfSub.className = 'era-milestones-sub';
    shelfSub.textContent = eraSummary.completedCount > 0
      ? 'Tap any completed Era to view & share its commemorative card'
      : 'Complete every day of an Era to unlock its shareable Milestone Card';

    shelfHeader.appendChild(shelfTitle);
    shelfHeader.appendChild(shelfSub);
    milestonesWrap.appendChild(shelfHeader);

    const pillGrid = document.createElement('div');
    pillGrid.className = 'era-milestone-pills';

    appState.periods.forEach((period) => {
      const pStats = eraSummary.statsByPeriodId[period.id];
      const isComplete = Boolean(pStats?.isCompleted);
      const medBtn = document.createElement('button');
      medBtn.type = 'button';
      medBtn.className = `era-medallion-btn ${isComplete ? 'is-completed' : ''}`;
      medBtn.style.setProperty('--era-accent', period.accent_hex);

      const codeRow = document.createElement('span');
      codeRow.className = 'era-medallion-code';
      codeRow.textContent = `ERA ${period.code}`;

      const badgeIcon = document.createElement('span');
      badgeIcon.textContent = isComplete ? '✦ Card' : `${pStats.completedDays}/${pStats.totalDays}`;
      codeRow.appendChild(badgeIcon);

      const nameRow = document.createElement('span');
      nameRow.className = 'era-medallion-name';
      nameRow.textContent = period.name;

      const statusRow = document.createElement('span');
      statusRow.className = 'era-medallion-status';
      statusRow.textContent = isComplete ? 'Milestone Unlocked' : `Days ${period.day_start}–${period.day_end}`;

      medBtn.appendChild(codeRow);
      medBtn.appendChild(nameRow);
      medBtn.appendChild(statusRow);

      medBtn.addEventListener('click', () => {
        if (isComplete) {
          openPeriodRecapModal(period);
        } else {
          document.getElementById(`curriculum-period-card-${period.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });

      pillGrid.appendChild(medBtn);
    });

    milestonesWrap.appendChild(pillGrid);
  }

  appState.periods.forEach(period => {
    const pStats = eraSummary.statsByPeriodId[period.id] || getPeriodCompletionStats(period, progressMap);
    const totalDaysInPeriod = pStats.totalDays;
    const completedInPeriod = pStats.completedDays;
    const isPeriodComplete = pStats.isCompleted;

    const card = document.createElement('div');
    card.id = `curriculum-period-card-${period.id}`;
    card.className = 'reader-card';
    card.style.borderLeft = `6px solid ${period.accent_hex}`;
    card.style.setProperty('--era-accent', period.accent_hex);

    const header = document.createElement('div');
    header.className = 'section-header-row';

    const title = document.createElement('h3');
    title.textContent = `Period ${period.code}: ${period.name} (${period.name_ml}) — ${period.span}`;

    const progBadge = document.createElement('span');
    progBadge.className = 'crypto-badge';
    progBadge.textContent = isPeriodComplete
      ? `✦ ${completedInPeriod} / ${totalDaysInPeriod} Days Complete`
      : `${completedInPeriod} / ${totalDaysInPeriod} Days Complete`;

    header.appendChild(title);
    header.appendChild(progBadge);

    const desc = document.createElement('p');
    desc.style.fontSize = '0.88rem';
    desc.style.color = 'var(--text-secondary)';
    desc.style.marginBottom = '0.75rem';
    desc.textContent = `${period.era_date} • Focus: ${period.theme} (${period.theme_ml})`;

    const pillWrap = document.createElement('div');
    pillWrap.style.display = 'flex';
    pillWrap.style.flexWrap = 'wrap';
    pillWrap.style.gap = '0.4rem';

    for (let d = period.day_start; d <= period.day_end; d++) {
      const isDone = Boolean(progressMap[String(d)]?.completed);
      const isPlayingDay = audioEngine.isPlaying && audioEngine.currentDay === d;
      const isTodayDay = todaySched.status === 'active' && todaySched.scheduledDay === d;
      const dayBtn = document.createElement('button');
      dayBtn.type = 'button';
      dayBtn.className = `verse-pill ${isPlayingDay ? 'curriculum-day-playing' : ''} ${isTodayDay ? 'curriculum-day-today' : ''} ${isDone ? 'curriculum-day-done' : ''}`.trim();
      dayBtn.setAttribute('data-curriculum-day', String(d));
      if (isTodayDay) {
        dayBtn.setAttribute('aria-current', 'date');
        dayBtn.setAttribute('aria-label', `Day ${d}, Today's scheduled reading${isDone ? ', completed' : ''}`);
        dayBtn.title = `Day ${d} — Today's Scheduled Reading`;
      }
      if (isDone) {
        dayBtn.style.backgroundColor = period.accent_hex;
        dayBtn.style.color = '#FFFFFF';
      }
      dayBtn.textContent = isDone ? `✓ Day ${d}` : `Day ${d}`;
      if (isTodayDay) {
        const tag = document.createElement('span');
        tag.className = 'curriculum-today-tag';
        tag.setAttribute('aria-hidden', 'true');
        tag.textContent = 'Today';
        dayBtn.appendChild(tag);
      }
      dayBtn.addEventListener('click', () => {
        switchMainTab('sanctuary');
        selectDay(d);
      });
      pillWrap.appendChild(dayBtn);
    }

    card.appendChild(header);
    card.appendChild(desc);
    card.appendChild(pillWrap);

    if (isPeriodComplete) {
      const actionsRow = document.createElement('div');
      actionsRow.className = 'curriculum-card-actions';

      const recapBtn = document.createElement('button');
      recapBtn.type = 'button';
      recapBtn.className = 'era-recap-action-btn';
      recapBtn.textContent = `🏆 View & Share Era ${period.code} Milestone Card`;
      recapBtn.addEventListener('click', () => openPeriodRecapModal(period));
      actionsRow.appendChild(recapBtn);

      card.appendChild(actionsRow);
    }

    container.appendChild(card);
  });
}

function renderVaultView() {
  const bmContainer = document.getElementById('vault-bookmarks-list');
  if (!bmContainer) return;
  bmContainer.textContent = '';

  const mode = appState.langMode || 'bilingual';
  document.querySelectorAll('#view-vault [data-lang-mode]').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-lang-mode') === mode);
  });

  const bookmarks = getAllRecordsSync('bookmarks');
  if (bookmarks.length === 0) {
    const empty = document.createElement('p');
    empty.style.color = 'var(--text-secondary)';
    empty.textContent = 'No highlighted or bookmarked verses yet. Tap any verse or "🔖" in Reading / Bible view to save it here.';
    bmContainer.appendChild(empty);
  } else {
    bookmarks.forEach(bm => {
      const item = document.createElement('div');
      item.className = 'verse-card verse-highlighted';

      const headerRow = document.createElement('div');
      headerRow.className = 'verse-card-header';

      const head = document.createElement('strong');
      const sourceLabelEn = bm.dayNumber ? `Day ${bm.dayNumber} (${bm.periodName || ''})` : (bm.periodName || 'Bible Reader');
      const refEn = bm.referenceEn?.includes(`:${bm.verseNumber}`) ? bm.referenceEn : `${bm.referenceEn}:${bm.verseNumber}`;
      const bookMl = (bm.referenceMl || '').replace(/\s+\d+(?:[–-]\d+)?(?::\d+(?:[–-]\d+)?)?$/, '').trim() || parseSavedBibleLocation(bm)?.book?.ml || '';
      const chVersePart = (refEn.match(/(\d+:\d+)$/)?.[1]) || String(bm.verseNumber || '');
      const refMl = bookMl && chVersePart ? `${bookMl} ${chVersePart}` : (bm.referenceMl || refEn);

      if (mode === 'ml') {
        const prefix = bm.dayNumber ? `ദിവസം ${bm.dayNumber} — ` : '';
        head.className = 'lang-ml';
        head.textContent = `${prefix}${refMl}`;
      } else if (mode === 'bilingual' && bookMl) {
        head.appendChild(document.createTextNode(`${sourceLabelEn} — ${refEn}`));
        const sep = document.createElement('span');
        sep.className = 'verse-ref-sep';
        sep.textContent = '•';
        const mlSpan = document.createElement('span');
        mlSpan.className = 'lang-ml';
        mlSpan.textContent = bookMl;
        head.appendChild(sep);
        head.appendChild(mlSpan);
      } else {
        head.textContent = `${sourceLabelEn} — ${refEn}`;
      }

      const headerActions = document.createElement('div');
      headerActions.className = 'verse-actions';

      const bibleLoc = parseSavedBibleLocation(bm);
      if (bm.dayNumber || bibleLoc) {
        const returnBtn = document.createElement('button');
        returnBtn.type = 'button';
        returnBtn.className = 'verse-icon-btn';
        returnBtn.textContent = '↩';
        returnBtn.title = bm.dayNumber
          ? `Return to Day ${bm.dayNumber} Reading`
          : `Return to ${bibleLoc.book.en} ${bibleLoc.chapter}`;
        returnBtn.setAttribute('aria-label', returnBtn.title);
        returnBtn.addEventListener('click', async () => {
          if (bm.dayNumber) {
            switchMainTab('sanctuary');
            await selectDay(bm.dayNumber, { scrollToTop: false });
            scrollToAndPulseVerse('#verses-list', bm.verseNumber, bm.referenceEn);
          } else if (bibleLoc) {
            switchMainTab('bible');
            await openCanonicalChapter(bibleLoc.book.pocId, bibleLoc.chapter);
            scrollToAndPulseVerse('#bible-verses-stream', bm.verseNumber);
          }
        });
        headerActions.appendChild(returnBtn);
      }

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'verse-icon-btn';
      removeBtn.textContent = '🗑️';
      removeBtn.title = 'Remove saved verse';
      removeBtn.addEventListener('click', async () => {
        const deletedSnapshot = { ...bm };
        const syncPromise = enqueueCloudSyncMutation('REMOVE_BOOKMARK', 'appDataFolder/bookmarks.json', { id: bm.id });
        const delPromise = deleteRecord('bookmarks', bm.id);
        renderVaultView();
        syncAllVisibleBookmarkCardsById(bm.id);
        showUndoToast({
          message: deletedSnapshot.note
            ? `Removed bookmark & note (${refEn})`
            : `Removed bookmark (${refEn})`,
          onUndo: async () => {
            const undoPromise = restoreDeletedBookmark(deletedSnapshot);
            syncAllVisibleBookmarkCardsById(deletedSnapshot.id);
            renderVaultView();
            await undoPromise;
          }
        });
        await Promise.all([syncPromise, delPromise]);
      });

      headerActions.appendChild(removeBtn);
      headerRow.appendChild(head);
      headerRow.appendChild(headerActions);

      const pEn = document.createElement('p');
      pEn.className = 'verse-text-en';
      pEn.style.marginTop = '0.35rem';
      pEn.textContent = bm.en;

      const pMl = document.createElement('p');
      pMl.className = 'verse-text-ml lang-ml';
      pMl.textContent = bm.ml || '';

      item.appendChild(headerRow);
      if (mode === 'bilingual' || mode === 'en') {
        item.appendChild(pEn);
      }
      if ((mode === 'bilingual' || mode === 'ml') && bm.ml) {
        item.appendChild(pMl);
      }

      if (bm.note) {
        const noteChip = document.createElement('div');
        noteChip.className = 'verse-note-chip';
        noteChip.textContent = `📝 ${bm.note}`;
        item.appendChild(noteChip);
      }

      bmContainer.appendChild(item);
    });
  }
}

function parseSavedBibleLocation(bm) {
  if (!bm) return null;
  if (bm.pocId && bm.chapter) {
    const book = getCanonicalBookByPocId(Number(bm.pocId));
    if (book) return { book, chapter: Number(bm.chapter) };
  }
  const ref = String(bm.referenceEn || '').trim();
  const match = ref.match(/^([1-3]?\s*[A-Za-z][A-Za-z\s.'-]+?)\s+(\d+)/);
  if (!match) return null;
  const book = getCanonicalBookByName(match[1].trim());
  const chapter = Number(match[2]);
  if (!book || !chapter) return null;
  return { book, chapter };
}

function scrollToAndPulseVerse(containerSelector, verseNumber, referenceEn = '') {
  const targetNum = String(verseNumber || '');
  if (!targetNum) return;

  window.requestAnimationFrame(() => {
    const container = document.querySelector(containerSelector);
    if (!container) return;

    const candidates = Array.from(container.querySelectorAll(`[data-verse-number="${targetNum}"]`));
    let targetEl = candidates[0];
    if (candidates.length > 1 && referenceEn) {
      const refPrefix = String(referenceEn).split(':')[0].trim().toLowerCase();
      targetEl = candidates.find(el => (el.dataset.verseRef || '').toLowerCase().includes(refPrefix)) || targetEl;
    }

    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetEl.classList.remove('verse-jump-highlight');
      void targetEl.offsetWidth;
      targetEl.classList.add('verse-jump-highlight');
      setTimeout(() => targetEl.classList.remove('verse-jump-highlight'), 2200);
    }
  });
}

/* ============================================================================
 * GRACE STREAK, PROGRESS & TELEMETRY STREAMING
 * ============================================================================ */
function refreshGraceStreakHeader() {
  const progressMap = getAllRecordsMapSync('progress');
  const stats = calculateGraceStreak(progressMap, appState.selectedDay);

  const el = document.getElementById('header-streak-count');
  if (el) {
    el.textContent = `🔥 ${stats.streakDays}d`;
    el.title = `🔥 ${stats.streakDays}d Streak • 🛡️ ${stats.graceShieldsAvailable} Grace Shields • ${stats.percentComplete}% Complete`;
  }
  renderHomeDashboardView();
}

/**
 * Returns crisp Play triangle or Pause bars SVG so playback status is unmistakable.
 */
function getAudioPlayStatusSvg(isPlaying, size = 17) {
  if (isPlaying) {
    return `<svg class="audio-play-status-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>`;
  }
  return `<svg class="audio-play-status-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="8,5 19,12 8,19" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
}

function renderHomeDashboardView() {
  const dayNum = appState.selectedDay || 1;
  const daySchedule = appState.scheduleByDay[dayNum];
  if (!daySchedule) return;

  const period = daySchedule.period || {};
  const periodLabel = period.name ? ` • ${period.name}` : '';
  setText('btn-home-start-reading-label', `Open Day ${dayNum} Reading${periodLabel}`);

  const isPlaying = Boolean(audioEngine.isPlaying);
  const isEn = audioEngine.activeAudioSource === 'en';
  const langCode = isEn ? 'EN' : 'ML';
  setText(
    'btn-home-play-audio-label',
    isPlaying ? `Pause Day ${dayNum} Audio (${langCode})` : `Play Day ${dayNum} Audio (${langCode})`
  );

  const homePlayBtn = document.getElementById('btn-home-play-audio');
  if (homePlayBtn) {
    homePlayBtn.classList.toggle('is-playing', isPlaying);
    homePlayBtn.classList.toggle('ml-playing', isPlaying && !isEn);
    homePlayBtn.classList.toggle('en-playing', isPlaying && isEn);
    homePlayBtn.classList.toggle('source-en', isEn);
    homePlayBtn.classList.toggle('source-ml', !isEn);
    homePlayBtn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
  }
  const homePlayIcon = document.getElementById('home-play-audio-icon');
  if (homePlayIcon) {
    homePlayIcon.innerHTML = getAudioPlayStatusSvg(isPlaying, 16);
  }
  const homeAudioCard = document.getElementById('home-card-audio-player');
  if (homeAudioCard) {
    homeAudioCard.classList.toggle('is-playing', isPlaying);
    homeAudioCard.classList.toggle('source-en', isEn);
    homeAudioCard.classList.toggle('source-ml', !isEn);
    const arrow = homeAudioCard.querySelector('.home-anchor-arrow');
    if (arrow) {
      arrow.textContent = isPlaying ? '❚❚' : '▶';
    }
  }

  // Anchor 1: Daily Reading
  const todaySched = getReadingScheduleToday(appState.readingStartDate);
  const isViewingToday = todaySched.status === 'active' && todaySched.scheduledDay === dayNum;
  setText(
    'home-anchor-day-tag',
    `${isViewingToday ? 'Today • ' : 'Active Reading • '}Day ${dayNum} (${period.name || 'Salvation History'})`
  );
  const r = daySchedule.readings || {};
  const refs = [r.narrative, r.supplemental, r.psalm_wisdom].filter(Boolean).join(' • ');
  setText('home-anchor-reading-ref', refs || daySchedule.episode_title || '');

  // Home Schedule Strip (Today's Day + Reading Plan Start Date — zero repetition when viewing Today)
  const homeTodayText = document.getElementById('home-schedule-today-text');
  const homeJumpTodayBtn = document.getElementById('btn-home-jump-today');
  const homeStartDateLbl = document.getElementById('home-start-date-label');
  const startShort = formatIsoDateHuman(todaySched.startDateIso, { includeYear: true });
  const todayShort = formatIsoDateHuman(todaySched.todayIso, { includeYear: false });
  if (homeStartDateLbl) {
    homeStartDateLbl.textContent = `Start: ${startShort}`;
  }
  if (homeTodayText) {
    if (todaySched.status === 'active' && todaySched.scheduledDay) {
      if (isViewingToday) {
        homeTodayText.textContent = `Today · ${todayShort} (ഇന്ന്)`;
      } else {
        const todayItem = appState.scheduleByDay[todaySched.scheduledDay];
        const pName = todayItem?.period?.name ? ` • ${todayItem.period.name}` : '';
        homeTodayText.textContent = `Today: Day ${todaySched.scheduledDay}${pName}`;
      }
    } else if (todaySched.status === 'upcoming') {
      homeTodayText.textContent = `Begins in ${todaySched.daysUntilStart} day${todaySched.daysUntilStart === 1 ? '' : 's'} (${startShort})`;
    } else {
      homeTodayText.textContent = `365-day cycle from ${startShort} complete`;
    }
  }
  if (homeJumpTodayBtn) {
    const showHomeJump = todaySched.status === 'active' && Boolean(todaySched.scheduledDay) && todaySched.scheduledDay !== dayNum;
    homeJumpTodayBtn.classList.toggle('hidden', !showHomeJump);
    if (showHomeJump) {
      homeJumpTodayBtn.textContent = `Jump to Today (Day ${todaySched.scheduledDay}) ➔`;
    }
  }

  // Anchor 2: Audio Reading & Reflection
  const durStr = formatSecondsAsTime(audioEngine.durationSec || daySchedule.audio_duration_sec || 1345);
  setText(
    'home-anchor-audio-status',
    isPlaying
      ? (isEn ? `🔴 Playing YouTube (${durStr})` : `🟢 Playing ML Audio (${durStr})`)
      : (isEn ? `EN • YouTube Audio (${durStr})` : `ML Audio (${durStr})`)
  );
  setText(
    'home-anchor-audio-desc',
    isEn
      ? (audioEngine.youtubeAdapter?.getDayVideoData(dayNum)?.title || `Day ${dayNum}: The Bible in a Year — Fr. Mike Schmitz`)
      : `Day ${dayNum}: ${daySchedule.episode_title} — Malayalam Scripture Audio Reading & Theological Reflection`
  );

  // Anchor 4: Progress Dashboard
  const progressMap = getAllRecordsMapSync('progress');
  const stats = calculateGraceStreak(progressMap, dayNum);
  const eraSummary = getCompletedPeriodsSummary(appState.periods, progressMap);
  const eraSuffix = eraSummary.completedCount > 0 ? ` • 🏆 ${eraSummary.completedCount}/12 Eras` : '';
  setText(
    'home-anchor-progress-stats',
    `${stats.totalCompleted} / 365 Days (${stats.percentComplete}%) • 🔥 ${stats.streakDays}d Streak${eraSuffix}`
  );
  const fillEl = document.getElementById('home-progress-bar-fill');
  if (fillEl) {
    const pct = Math.max(2, Math.min(100, Number(stats.percentComplete) || 2));
    fillEl.style.width = `${pct}%`;
  }
}

function updateIdbLatencyDisplay(ms) {
  appState.lastIdbLatencyMs = ms;
  setText('metric-idb-latency', `${ms} ms (<5ms SLA)`);
}

function pushTelemetryLog(tag, message) {
  const entry = `[${new Date().toLocaleTimeString()}] [${tag}] ${message}`;
  appState.telemetryFeed.unshift(entry);
  if (appState.telemetryFeed.length > 40) appState.telemetryFeed.pop();

  const logList = document.getElementById('telemetry-log-list');
  if (!logList) return;
  logList.textContent = '';
  appState.telemetryFeed.forEach(line => {
    const div = document.createElement('div');
    div.className = 'telemetry-entry';
    div.textContent = line;
    logList.appendChild(div);
  });
}

function wireTelemetryStreams() {
  onStorageLatency(metric => {
    updateIdbLatencyDisplay(metric.durationMs);
  });

  onFailoverEvent((evt) => {
    setText('metric-active-tier', `Tier ${evt.tierNumber} (${evt.latencyMs}ms)`);
    pushTelemetryLog(`FAILOVER_T${evt.tierNumber}`, `${evt.status}: ${evt.passageRef} (${evt.latencyMs}ms) ${evt.reason || ''}`);
  });

  onSecurityTelemetry(secEvt => {
    const rate = getRateLimiterStatus();
    setText('metric-rate-tokens', `${rate.remainingTokens} / ${rate.capacity} rpm`);
    pushTelemetryLog(secEvt.type, `[${secEvt.severity}] ${secEvt.summary}`);
  });

  onSyncStatusChange(syncSnap => {
    setText('metric-outbox-count', `${syncSnap.pendingCount} pending (${syncSnap.status})`);
    if (syncSnap.signedEnvelope) {
      setText('metric-hmac-sig', syncSnap.signedEnvelope.signature.slice(0, 24) + '...');
    }
    pushTelemetryLog('CLOUD_SYNC', `Status: ${syncSnap.status} (Pending Outbox: ${syncSnap.pendingCount})`);
  });

  audioEngine.onStateChange(audioState => {
    const isPlaying = Boolean(audioState.isPlaying);
    if (isPlaying && christmasSpeechEngine.isPlaying) {
      christmasSpeechEngine.stop();
    }
    const isEn = audioState.activeAudioSource === 'en';
    const playBtn = document.getElementById('btn-audio-play-pause');
    if (playBtn) {
      playBtn.innerHTML = getAudioPlayStatusSvg(isPlaying, 17);
      playBtn.classList.toggle('is-playing', isPlaying);
      playBtn.classList.toggle('ml-playing', isPlaying && !isEn);
      playBtn.classList.toggle('en-playing', isPlaying && isEn);
      playBtn.classList.toggle('source-en', isEn);
      playBtn.classList.toggle('source-ml', !isEn);
      playBtn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
      const langLabel = isEn ? 'English' : 'Malayalam';
      const actionLabel = isPlaying ? `Pause ${langLabel} Audio` : `Play ${langLabel} Audio`;
      playBtn.setAttribute('aria-label', `${actionLabel} Reading & Reflection`);
      playBtn.title = actionLabel;
    }

    // Synchronize Language Pill Buttons (Bottom Bar + Settings Drawer)
    ['btn-audio-lang-ml', 'btn-drawer-lang-ml'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('active', !isEn);
    });
    ['btn-audio-lang-en', 'btn-drawer-lang-en'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('active', isEn);
    });

    setText('audio-time-current', formatSecondsAsTime(audioState.currentTimeSec));
    setText('audio-time-total', formatSecondsAsTime(audioState.durationSec));
    const badgeEl = document.getElementById('audio-prefetch-badge');
    if (badgeEl) {
      if (isEn) {
        badgeEl.textContent = audioState.isPlaying
          ? '🔴 YouTube • Fr. Mike Schmitz'
          : 'EN • YouTube (Fr. Mike Schmitz)';
        badgeEl.title = audioState.youtubeTitle || 'The Bible in a Year (with Fr. Mike Schmitz)';
      } else {
        badgeEl.textContent = audioState.isPlaying
          ? '🟢 Playing ML Audio'
          : 'ML Audio';
        badgeEl.title = audioState.http206HeaderStatus || 'Malayalam Audio Stream';
      }
    }
    renderHomeDashboardView();

    const scrubber = document.getElementById('audio-scrubber');
    const duration = Math.max(1, audioState.durationSec || 1345);
    const playedPct = Math.min(100, Math.max(0, ((audioState.currentTimeSec || 0) / duration) * 100));
    const bufferedPct = Math.min(100, Math.max(playedPct, ((audioState.bufferedSec || 0) / duration) * 100));

    if (scrubber) {
      scrubber.max = String(duration);
      scrubber.value = String(Math.floor(audioState.currentTimeSec || 0));
      scrubber.classList.toggle('en-track', isEn);
    }

    const playedBar = document.getElementById('audio-track-played');
    const bufferedBar = document.getElementById('audio-track-buffered');
    if (playedBar) {
      playedBar.style.width = `${playedPct.toFixed(2)}%`;
      playedBar.classList.toggle('en-track', isEn);
    }
    if (bufferedBar) {
      bufferedBar.style.width = `${bufferedPct.toFixed(2)}%`;
    }

    // Sync Sleep Timer & Auto-Advance Controls
    const sleepMode = audioState.sleepTimerMode || 'off';
    const remSec = audioState.sleepTimerRemainingSec || 0;
    const sleepLabel = sleepMode === 'eod'
      ? 'Day End'
      : (sleepMode !== 'off' && remSec > 0 ? formatSecondsAsTime(remSec) : 'Off');

    const sleepBtn = document.getElementById('btn-audio-sleep');
    if (sleepBtn) {
      const isSleepActive = sleepMode !== 'off';
      sleepBtn.classList.toggle('active-sleep', isSleepActive);
      sleepBtn.classList.toggle('auto-adv-off', !audioState.autoAdvanceEnabled && !isSleepActive);
      sleepBtn.textContent = isSleepActive
        ? (sleepMode === 'eod' ? '🌙End' : `🌙${Math.ceil(remSec / 60)}m`)
        : '🌙';
    }
    setText('audio-sleep-countdown', sleepLabel);
    setText('drawer-sleep-status', sleepMode === 'off'
      ? (audioState.autoAdvanceEnabled ? 'Off • Continuous' : 'Off • Stops after day')
      : `Active (${sleepLabel})`);

    document.querySelectorAll('[data-sleep-timer]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-sleep-timer') === sleepMode);
    });
    ['chk-bar-auto-advance', 'chk-drawer-auto-advance'].forEach(id => {
      const chk = document.getElementById(id);
      if (chk && chk.checked !== Boolean(audioState.autoAdvanceEnabled)) {
        chk.checked = Boolean(audioState.autoAdvanceEnabled);
      }
    });

    // Update Jump to Playing Day Pill & 365 Plan Grid Playing Indicator
    updateJumpToPlayingDayPill(audioState);
    document.querySelectorAll('#curriculum-periods-container [data-curriculum-day]').forEach(btn => {
      const dNum = Number(btn.getAttribute('data-curriculum-day'));
      btn.classList.toggle('curriculum-day-playing', Boolean(audioState.isPlaying && dNum === audioState.currentDay));
    });

    // Highlight active verse during audio playback (only when viewing the playing day)
    if (audioState.isPlaying && audioState.currentDay === appState.selectedDay && appState.currentPassageData?.verses?.length) {
      const verseCount = appState.currentPassageData.verses.length;
      const activeIdx = Math.floor((audioState.currentTimeSec / 15)) % verseCount;
      document.querySelectorAll('.verse-card').forEach((el, idx) => {
        el.classList.toggle('audio-active-verse', idx === activeIdx);
      });
    }
  });
}

function updateJumpToPlayingDayPill(audioState = audioEngine.getState()) {
  const bar = document.getElementById('jump-playing-day-bar');
  const label = document.getElementById('jump-playing-day-label');
  if (!bar) return;

  const shouldShow = Boolean(audioState?.isPlaying && audioState.currentDay && audioState.currentDay !== appState.selectedDay);
  bar.classList.toggle('hidden', !shouldShow);
  if (shouldShow && label) {
    label.textContent = `Playing Day ${audioState.currentDay} • Jump ➔`;
  }
}

/* ============================================================================
 * GLOBAL CONTROLS & EVENT BINDINGS
 * ============================================================================ */
function isRunningStandaloneOrFullscreen() {
  const hasMatchMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
  return Boolean(
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    (hasMatchMedia && window.matchMedia('(display-mode: fullscreen)')?.matches) ||
    (hasMatchMedia && window.matchMedia('(display-mode: standalone)')?.matches) ||
    window.navigator?.standalone === true
  );
}

async function enterFullScreenAppMode() {
  const docEl = document.documentElement;
  try {
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (docEl.requestFullscreen) {
        await docEl.requestFullscreen({ navigationUI: 'hide' });
      } else if (docEl.webkitRequestFullscreen) {
        docEl.webkitRequestFullscreen();
      }
    }
  } catch (_) {
    // Ignore if blocked by iOS Safari (where Add to Home Screen is used)
  }
  syncFullscreenUiState();
}

async function toggleFullScreenAppMode() {
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (document.exitFullscreen) {
        await document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } else {
      await enterFullScreenAppMode();
    }
  } catch (_) { /* ignore */ }
  syncFullscreenUiState();
}

function syncFullscreenUiState() {
  const isFs = isRunningStandaloneOrFullscreen();
  const fsBtn = document.getElementById('btn-toggle-fullscreen');
  if (fsBtn) {
    fsBtn.textContent = isFs ? '🗗' : '⛶';
    fsBtn.title = isFs ? 'Exit Full Screen' : 'Enter Full Screen (Hide Address Bar)';
  }
}

function bindGlobalControls() {
  // Theme Switcher
  document.getElementById('btn-toggle-theme')?.addEventListener('click', () => {
    applyTheme(appState.theme === 'dark' ? 'light' : 'dark');
  });

  // Full-Screen App Mode (Toggle cleanly via header button)
  document.getElementById('btn-toggle-fullscreen')?.addEventListener('click', () => {
    toggleFullScreenAppMode();
  });
  document.addEventListener('fullscreenchange', syncFullscreenUiState);
  document.addEventListener('webkitfullscreenchange', syncFullscreenUiState);
  window.addEventListener('resize', syncFullscreenUiState);
  syncFullscreenUiState();

  // Direct 1-Tap App Installation & QR Code Sharing
  initQrShareModal();
  initPeriodRecapModal();

  // Completed Era Milestone Quick Button inside Reading Period Header
  document.getElementById('btn-hero-era-recap')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const pid = Number(e.currentTarget.dataset.periodId) || appState.scheduleByDay[appState.selectedDay]?.period?.id;
    const period = appState.periods.find((p) => p.id === pid);
    if (period) openPeriodRecapModal(period);
  });

  let deferredInstallPrompt = (typeof window !== 'undefined' && window.__ephphathaInstallPrompt) || null;
  const directBanner = document.getElementById('direct-install-banner');
  const bannerInstallBtn = document.getElementById('btn-direct-install-banner');
  const drawerInstallBtn = document.getElementById('btn-drawer-install-pwa');
  const installHint = document.getElementById('pwa-install-hint');
  const platform = detectInstallPlatform();
  const isStandalone = platform.isStandalone;

  const markInstalledUi = () => {
    deferredInstallPrompt = null;
    if (typeof window !== 'undefined') window.__ephphathaInstallPrompt = null;
    if (directBanner) directBanner.style.display = 'none';
    if (drawerInstallBtn) {
      drawerInstallBtn.textContent = '✅ App Installed (Standalone Mode)';
      drawerInstallBtn.disabled = true;
      drawerInstallBtn.classList.add('subtle');
    }
    if (installHint) installHint.textContent = 'Ephphatha is installed on your device.';
  };

  if (isStandalone) {
    markInstalledUi();
  } else if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ephphatha_install_banner_dismissed') === 'true') {
    if (directBanner) directBanner.style.display = 'none';
  }

  // Dismiss Install Banner button
  document.getElementById('btn-dismiss-install-banner')?.addEventListener('click', () => {
    if (directBanner) directBanner.style.display = 'none';
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('ephphatha_install_banner_dismissed', 'true');
    }
  });

  // Open Share App & QR Modal triggers (from banner, home, settings quick bar, and drawer)
  const hideSettingsDrawer = () => document.getElementById('settings-drawer-backdrop')?.classList.add('hidden');
  document.getElementById('btn-open-qr-banner')?.addEventListener('click', () => openQrShareModal());
  document.getElementById('btn-home-special-editions')?.addEventListener('click', async () => {
    try {
      const mod = await import('./specialEditionsModal.js');
      mod.openSpecialEditionsModal({ showToast: showCloudSyncToast });
    } catch (err) {
      console.error('Special Editions modal load error:', err);
    }
  });
  document.getElementById('btn-home-share-app')?.addEventListener('click', () => openQrShareModal());
  document.getElementById('btn-jump-day-157')?.addEventListener('click', () => {
    switchMainTab('sanctuary');
    selectDay(157, { scrollToTop: true });
  });

  // Reading Plan Start Date (1st Day of Reading) & Jump-to-Today Controls
  const jumpToTodayReading = async () => {
    const sched = getReadingScheduleToday(appState.readingStartDate);
    if (sched.status === 'active' && sched.scheduledDay) {
      hideSettingsDrawer();
      switchMainTab('sanctuary');
      await selectDay(sched.scheduledDay, { scrollToTop: true });
    }
  };
  document.getElementById('btn-jump-today-day')?.addEventListener('click', jumpToTodayReading);
  document.getElementById('btn-home-jump-today')?.addEventListener('click', jumpToTodayReading);
  document.getElementById('btn-curriculum-jump-today')?.addEventListener('click', jumpToTodayReading);
  document.getElementById('btn-jump-to-today-from-settings')?.addEventListener('click', jumpToTodayReading);

  document.getElementById('btn-home-edit-start-date')?.addEventListener('click', (e) => openReadingStartDateSettings(e.currentTarget));
  document.getElementById('btn-curriculum-edit-start-date')?.addEventListener('click', (e) => openReadingStartDateSettings(e.currentTarget));
  document.getElementById('hero-scheduled-date-chip')?.addEventListener('click', (e) => openReadingStartDateSettings(e.currentTarget));

  document.getElementById('input-reading-start-date')?.addEventListener('change', (e) => {
    applyReadingStartDateChange(e.target.value, { toast: true, syncCloud: true });
  });
  document.getElementById('btn-start-date-jan1')?.addEventListener('click', () => {
    applyReadingStartDateChange(getDefaultReadingStartDateIso(), { toast: true, syncCloud: true });
  });
  document.getElementById('btn-start-date-today')?.addEventListener('click', () => {
    applyReadingStartDateChange(formatLocalDateIso(), { toast: true, syncCloud: true });
  });
  document.getElementById('btn-drawer-open-qr')?.addEventListener('click', () => {
    hideSettingsDrawer();
    openQrShareModal();
  });
  document.getElementById('btn-drawer-quick-share')?.addEventListener('click', () => {
    hideSettingsDrawer();
    openQrShareModal();
  });

  // Help, How to Use & Easy Tips Modal (?) — English & Native Kerala Malayalam
  initHelpGuideModal({
    isStandalone,
    onShare: () => openQrShareModal(),
    onInstall: () => triggerDirectAppInstall()
  });

  const openHelpInPreferredLang = (tab = 'about') => {
    openHelpGuideModal({
      tab,
      lang: appState.langMode === 'ml' ? 'ml' : 'en',
      isStandalone
    });
  };

  document.getElementById('btn-open-help-modal')?.addEventListener('click', () => openHelpInPreferredLang('about'));
  document.getElementById('btn-home-open-help')?.addEventListener('click', () => openHelpInPreferredLang('howto'));
  document.getElementById('btn-drawer-quick-help')?.addEventListener('click', () => {
    hideSettingsDrawer();
    openHelpInPreferredLang('about');
  });

  // Hide top Settings Quick Install pill if already running as installed standalone app
  const quickInstallBtn = document.getElementById('btn-drawer-quick-install');
  if (quickInstallBtn && isStandalone) {
    quickInstallBtn.classList.add('hidden');
  }
  quickInstallBtn?.addEventListener('click', () => {
    hideSettingsDrawer();
    triggerDirectAppInstall();
  });

  // Smart Install Guide Modal (used only when OS/browser restricts 1-tap programmatic install, e.g. iOS Safari or in-app WebView)
  const guideModal = document.getElementById('pwa-install-guide-modal');
  const closeGuideModal = () => guideModal?.classList.add('hidden');
  document.getElementById('btn-close-pwa-install-guide')?.addEventListener('click', closeGuideModal);
  document.getElementById('btn-install-guide-done')?.addEventListener('click', closeGuideModal);
  guideModal?.addEventListener('click', (e) => {
    if (e.target === guideModal) closeGuideModal();
  });
  const guideCopyBtn = document.getElementById('btn-install-guide-copy-link');
  guideCopyBtn?.addEventListener('click', async () => {
    const ok = await copyTextWithFallback(getAppInstallUrl());
    if (ok) {
      guideCopyBtn.textContent = '✅ Link Copied — Paste in Safari / Chrome';
      setTimeout(() => {
        guideCopyBtn.textContent = '📋 Copy Link to Open in Safari / Chrome';
      }, 2400);
    }
  });

  function openPwaInstallGuideModal() {
    if (!guideModal) return;
    const p = detectInstallPlatform();
    const eyebrowEl = document.getElementById('pwa-install-guide-eyebrow');
    const titleEl = document.getElementById('pwa-install-guide-title');
    const subEl = document.getElementById('pwa-install-guide-sub');
    const bodyEl = document.getElementById('pwa-install-guide-body');

    if (p.isInAppBrowser) {
      if (eyebrowEl) eyebrowEl.textContent = '📲 Open in Your Browser First';
      if (titleEl) titleEl.textContent = p.isIos ? 'Open in Safari to Install' : 'Open in Chrome to Install';
      if (subEl) subEl.textContent = 'In-app browsers (WhatsApp / Facebook / Instagram) block direct app installs';
      if (bodyEl) {
        bodyEl.innerHTML = `
          <div class="pwa-install-step"><span class="pwa-step-num">1</span><span>Tap the <strong>⋯ / ⋮</strong> menu in the corner and choose <strong>${p.isIos ? 'Open in Safari' : 'Open in Chrome'}</strong> (or copy the link below).</span></div>
          <div class="pwa-install-step"><span class="pwa-step-num">2</span><span>Once open in ${p.isIos ? 'Safari' : 'Chrome'}, tap <strong>📲 Install App</strong> for instant home-screen setup.</span></div>
        `;
      }
      guideCopyBtn?.classList.remove('hidden');
    } else if (p.isIos) {
      const deviceLabel = p.isIpad ? 'iPad' : 'iPhone';
      if (eyebrowEl) eyebrowEl.textContent = `🍎 Apple ${deviceLabel} Quick Install`;
      if (titleEl) titleEl.textContent = `Add Ephphatha to Your ${deviceLabel}`;
      if (subEl) subEl.textContent = 'Apple requires confirming home-screen apps in Safari (2 quick taps)';
      if (bodyEl) {
        bodyEl.innerHTML = `
          <div class="pwa-install-step"><span class="pwa-step-num">1</span><span>Tap Safari’s <strong>Share</strong> icon <strong>(⬆️)</strong> ${p.isIpad ? 'in the top bar' : 'at the bottom of your screen'}.</span></div>
          <div class="pwa-install-step"><span class="pwa-step-num">2</span><span>Scroll slightly and tap <strong>Add to Home Screen (➕)</strong>, then tap <strong>Add</strong>.</span></div>
        `;
      }
      guideCopyBtn?.classList.add('hidden');
    } else {
      if (eyebrowEl) eyebrowEl.textContent = '📲 Install Ephphatha App';
      if (titleEl) titleEl.textContent = p.isAndroid ? 'Install on Android' : 'Install on This Device';
      if (subEl) subEl.textContent = '1-tap home screen launch & offline reading';
      if (bodyEl) {
        bodyEl.innerHTML = `
          <div class="pwa-install-step"><span class="pwa-step-num">1</span><span>Tap the browser menu <strong>(⋮)</strong> or the <strong>Install icon</strong> in the address bar.</span></div>
          <div class="pwa-install-step"><span class="pwa-step-num">2</span><span>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong> to install Ephphatha directly.</span></div>
        `;
      }
      guideCopyBtn?.classList.add('hidden');
    }

    guideModal.classList.remove('hidden');
  }

  // Visual Animated iPhone / iPad Safari Pointer Bar (Option 2)
  const iosPointerEl = document.getElementById('ios-install-pointer');
  const iosPointerCard = document.getElementById('ios-install-pointer-card');
  const closeIosPointer = () => iosPointerEl?.classList.add('hidden');
  document.getElementById('btn-close-ios-pointer')?.addEventListener('click', closeIosPointer);
  iosPointerEl?.addEventListener('click', (e) => {
    if (e.target === iosPointerEl) closeIosPointer();
  });

  function openIosVisualPointer(isIpad = false) {
    if (!iosPointerEl) {
      openPwaInstallGuideModal();
      return;
    }
    iosPointerEl.classList.toggle('is-ipad', Boolean(isIpad));
    iosPointerCard?.classList.toggle('is-ipad', Boolean(isIpad));
    const devEl = document.getElementById('ios-pointer-device-name');
    const whereEl = document.getElementById('ios-pointer-where');
    if (devEl) devEl.textContent = isIpad ? 'iPad' : 'iPhone';
    if (whereEl) whereEl.textContent = isIpad ? 'top-right' : 'below';
    iosPointerEl.classList.remove('hidden');
  }

  // Direct 1-Tap App Install Trigger Function
  async function triggerDirectAppInstall() {
    const activePrompt = deferredInstallPrompt || (typeof window !== 'undefined' ? window.__ephphathaInstallPrompt : null);
    if (activePrompt) {
      try {
        await activePrompt.prompt();
        const choiceResult = await activePrompt.userChoice.catch(() => null);
        if (choiceResult && choiceResult.outcome === 'accepted') {
          markInstalledUi();
          showCloudSyncToast('✅ Installing Ephphatha App...');
        }
        return;
      } catch (_) {
        // Fall through to visual guide if prompt was already consumed
      }
    }
    const p = detectInstallPlatform();
    if (p.isIos && !p.isInAppBrowser) {
      openIosVisualPointer(p.isIpad);
      return;
    }
    openPwaInstallGuideModal();
  }

  bannerInstallBtn?.addEventListener('click', triggerDirectAppInstall);
  drawerInstallBtn?.addEventListener('click', triggerDirectAppInstall);

  const onInstallPromptReady = () => {
    deferredInstallPrompt = (typeof window !== 'undefined' && window.__ephphathaInstallPrompt) || deferredInstallPrompt;
    if (drawerInstallBtn && !isStandalone) {
      drawerInstallBtn.textContent = '📲 Install Ephphatha App';
    }
    if (directBanner && !isStandalone && sessionStorage.getItem('ephphatha_install_banner_dismissed') !== 'true') {
      directBanner.style.display = 'flex';
    }
  };

  window.addEventListener('ephphatha:install-ready', onInstallPromptReady);
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (typeof window !== 'undefined') window.__ephphathaInstallPrompt = e;
    onInstallPromptReady();
  });

  const onAppInstalled = () => {
    markInstalledUi();
    if (installHint) {
      installHint.textContent = 'Ephphatha was successfully installed on your device!';
    }
    pushTelemetryLog('PWA_INSTALLED', 'Ephphatha PWA successfully installed to device home screen');
  };
  window.addEventListener('ephphatha:app-installed', onAppInstalled);
  window.addEventListener('appinstalled', onAppInstalled);

  // 1-Tap Senior-First Font Scaler (AA)
  document.getElementById('btn-font-scaler')?.addEventListener('click', () => {
    const order = ['100', '112', '125'];
    const next = order[(order.indexOf(appState.fontScale) + 1) % order.length];
    applyFontScale(next);
  });

  // Slide-Over Settings & Telemetry Drawer Toggle (with Escape key & focus restore)
  document.getElementById('btn-open-settings-drawer')?.addEventListener('click', (e) => {
    openSettingsDrawer(e.currentTarget);
  });
  document.getElementById('btn-close-settings-drawer')?.addEventListener('click', () => {
    closeSettingsDrawer({ restoreFocus: true });
  });
  document.getElementById('settings-drawer-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'settings-drawer-backdrop') {
      closeSettingsDrawer({ restoreFocus: true });
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const backdrop = document.getElementById('settings-drawer-backdrop');
      if (backdrop && !backdrop.classList.contains('hidden')) {
        closeSettingsDrawer({ restoreFocus: true });
      }
    }
  });

  // Day Selector & Smart Audio Link / Folder / Bulk JSON Mapper Controls
  document.getElementById('btn-set-day-gdrive-id')?.addEventListener('click', async () => {
    const val = (document.getElementById('input-day-gdrive-id')?.value || '').trim();
    if (!val) return;

    // Case 1: User pasted JSON array or object (e.g. `[{"day":3,"fileId":"..."},...]` or `{"1":"...", "3":"..."}`)
    const jsonCandidate = val.startsWith('[') || val.startsWith('{')
      ? val
      : (val.includes('{') && val.includes('}') ? `[${val}]` : '');

    if (jsonCandidate) {
      try {
        const parsed = JSON.parse(jsonCandidate);
        let count = 0;

        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            const dNum = Number(item.day || item.day_number || item.dayNumber);
            const fileIdVal = item.fileId || item.file_id || item.gdrive_audio_file_id || item.id;
            const cleanId = normalizeGoogleDriveAudioId(String(fileIdVal || ''));
            if (dNum >= 1 && dNum <= 365 && cleanId) {
              localStorage.setItem(`ephphatha_gdrive_id_day_${dNum}`, cleanId);
              if (appState.scheduleByDay[dNum]) {
                appState.scheduleByDay[dNum].gdrive_audio_file_id = cleanId;
              }
              count++;
            }
          }
        } else if (typeof parsed === 'object' && parsed !== null) {
          for (const [dayKey, fileIdVal] of Object.entries(parsed)) {
            const dNum = Number(dayKey);
            const cleanId = typeof fileIdVal === 'object' && fileIdVal !== null
              ? normalizeGoogleDriveAudioId(String(fileIdVal.fileId || fileIdVal.id || ''))
              : normalizeGoogleDriveAudioId(String(fileIdVal || ''));
            if (dNum >= 1 && dNum <= 365 && cleanId) {
              localStorage.setItem(`ephphatha_gdrive_id_day_${dNum}`, cleanId);
              if (appState.scheduleByDay[dNum]) {
                appState.scheduleByDay[dNum].gdrive_audio_file_id = cleanId;
              }
              count++;
            }
          }
        }

        if (count > 0) {
          await selectDay(appState.selectedDay);
          pushTelemetryLog('BULK_AUDIO_MAP_IMPORTED', `Bound ${count} audio files across curriculum!`);
          alert(`Successfully bound audio for ${count} days!`);
          return;
        }
      } catch (err) {
        console.warn('JSON audio parse error:', err);
      }
    }

    // Case 2: User pasted a Google Drive Folder URL (`https://drive.google.com/drive/folders/<FOLDER_ID>`)
    const folderMatch = val.match(/\/folders\/([a-zA-Z0-9_-]{15,})/);
    if (folderMatch) {
      const folderId = folderMatch[1];
      localStorage.setItem('ephphatha_root_folder_id', folderId);
      pushTelemetryLog('DRIVE_FOLDER_SCAN', `Scanning cloud folder ${folderId} for Day 001..365 audio...`);
      try {
        const res = await fetch(`${audioEngine.edgeProxyBaseUrl}/discover/${encodeURIComponent(folderId)}`);
        if (res.ok) {
          const data = await res.json();
          const dayMap = data.dayMap || {};
          for (const [dKey, fId] of Object.entries(dayMap)) {
            localStorage.setItem(`ephphatha_gdrive_id_day_${dKey}`, fId);
            if (appState.scheduleByDay[Number(dKey)]) {
              appState.scheduleByDay[Number(dKey)].gdrive_audio_file_id = fId;
            }
          }
          await selectDay(appState.selectedDay);
          pushTelemetryLog('DRIVE_FOLDER_SYNCED', `Auto-discovered ${data.discoveredCount || 0} audio files from Drive folder!`);
          return;
        }
      } catch (_) { /* fallback below */ }
    }

    // Case 3: Single File Share Link (`https://drive.google.com/file/d/<ID>/view`) or Raw File ID
    const cleanId = normalizeGoogleDriveAudioId(val);
    if (!cleanId) return;
    localStorage.setItem(`ephphatha_gdrive_id_day_${appState.selectedDay}`, cleanId);
    const daySchedule = appState.scheduleByDay[appState.selectedDay];
    if (daySchedule) {
      daySchedule.gdrive_audio_file_id = cleanId;
      renderDayHeroCard(daySchedule);
      audioEngine.loadDayAudio(daySchedule, 0);
      pushTelemetryLog('GDRIVE_AUDIO_ID_BOUND', `Bound Day ${appState.selectedDay} to Audio ID: ${cleanId}`);
    }
  });
  // Day Navigation: Previous/Next buttons switch audio to the newly selected day if currently playing
  document.getElementById('btn-prev-day')?.addEventListener('click', async () => {
    if (appState.selectedDay <= 1) return;
    const wasPlaying = audioEngine.isPlaying;
    await selectDay(appState.selectedDay - 1, { autoPlay: wasPlaying, forceAudioLoad: true, scrollToTop: true });
  });
  document.getElementById('btn-next-day')?.addEventListener('click', async () => {
    if (appState.selectedDay >= 365) return;
    const wasPlaying = audioEngine.isPlaying;
    await selectDay(appState.selectedDay + 1, { autoPlay: wasPlaying, forceAudioLoad: true, scrollToTop: true });
  });
  document.getElementById('day-select-dropdown')?.addEventListener('change', async (e) => {
    await selectDay(Number(e.target.value), { scrollToTop: true });
  });

  // Jump to Playing Day Pill
  document.getElementById('btn-jump-playing-day')?.addEventListener('click', async () => {
    const playingDay = audioEngine.currentDay;
    if (playingDay) {
      switchMainTab('sanctuary');
      await selectDay(playingDay, { scrollToTop: true });
    }
  });

  // Mark Day Complete (<5ms Optimistic IndexedDB write)
  document.getElementById('btn-mark-day-complete')?.addEventListener('click', async () => {
    const dayStr = String(appState.selectedDay);
    const existing = getRecordSync('progress', dayStr);
    const nextCompleted = !existing?.completed;
    await setDayCompletionStatus(appState.selectedDay, nextCompleted, {
      audioTimestampSec: Math.floor(audioEngine.currentTimeSec)
    });
  });

  // Language Mode Switcher (Parallel Bilingual / English / Malayalam POC)
  document.querySelectorAll('[data-lang-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      appState.langMode = btn.getAttribute('data-lang-mode') || 'bilingual';
      localStorage.setItem('ephphatha_lang_mode', appState.langMode);
      applyTypographyAndLanguagePreferences();
      renderScriptureVerses(appState.currentPassageData);
      renderVaultView();
      applyLanguageModeToReader();
    });
  });

  // Encrypted Journal Save
  document.getElementById('btn-save-journal')?.addEventListener('click', () => {
    saveCurrentDayJournal();
  });

  // Production Fellowship & Isolated Cohort Controls
  bindFellowshipModuleEvents();

  // Audio Player Controls
  document.getElementById('btn-audio-play-pause')?.addEventListener('click', () => {
    audioEngine.togglePlay();
  });
  document.getElementById('btn-audio-back-15')?.addEventListener('click', () => {
    audioEngine.skip(-15);
  });
  document.getElementById('btn-audio-fwd-15')?.addEventListener('click', () => {
    audioEngine.skip(15);
  });
  document.getElementById('btn-audio-speed')?.addEventListener('click', (e) => {
    const rate = audioEngine.cyclePlaybackRate();
    e.currentTarget.textContent = `${rate}x`;
  });
  document.getElementById('audio-scrubber')?.addEventListener('input', (e) => {
    audioEngine.seekTo(Number(e.target.value));
  });

  // Sleep Timer Popover & Auto-Advance Controls
  const sleepBtn = document.getElementById('btn-audio-sleep');
  const sleepPopover = document.getElementById('audio-sleep-popover');
  sleepBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!sleepPopover) return;
    const isHidden = sleepPopover.classList.toggle('hidden');
    sleepBtn.setAttribute('aria-expanded', String(!isHidden));
  });

  document.addEventListener('click', (e) => {
    if (sleepPopover && !sleepPopover.classList.contains('hidden')) {
      if (!sleepPopover.contains(e.target) && e.target !== sleepBtn) {
        sleepPopover.classList.add('hidden');
        sleepBtn?.setAttribute('aria-expanded', 'false');
      }
    }
  });

  document.querySelectorAll('[data-sleep-timer]').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-sleep-timer') || 'off';
      audioEngine.setSleepTimer(mode);
      const labelMap = { off: 'Off', '15m': '15 minutes', '30m': '30 minutes', eod: 'End of Day' };
      showCloudSyncToast(`🌙 Sleep Timer: ${labelMap[mode] || mode}`);
    });
  });

  ['chk-bar-auto-advance', 'chk-drawer-auto-advance'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      audioEngine.setAutoAdvance(e.target.checked);
      showCloudSyncToast(e.target.checked ? '▶ Auto-Advance Next Day: On' : '⏸ Auto-Advance Next Day: Off');
    });
  });

  // Audio Language Selector Buttons (ML / EN)
  document.getElementById('btn-audio-lang-ml')?.addEventListener('click', () => {
    audioEngine.setAudioSource('ml');
  });
  document.getElementById('btn-audio-lang-en')?.addEventListener('click', () => {
    audioEngine.setAudioSource('en');
  });
  document.getElementById('btn-drawer-lang-ml')?.addEventListener('click', () => {
    audioEngine.setAudioSource('ml');
  });
  document.getElementById('btn-drawer-lang-en')?.addEventListener('click', () => {
    audioEngine.setAudioSource('en');
  });

  // Bottom Navigation Tabs (tap active Reading tab while scrolled down to jump to top)
  document.querySelectorAll('[data-nav-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-nav-tab');
      const currentY = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
      if (targetTab === 'sanctuary' && appState.activeTab === 'sanctuary' && currentY > 120) {
        scrollSanctuaryTo('top');
        return;
      }
      switchMainTab(targetTab);
    });
  });

  // Brand Cluster Home Navigation
  const brandHome = document.getElementById('btn-brand-home');
  brandHome?.addEventListener('click', () => {
    switchMainTab('home');
  });
  brandHome?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      switchMainTab('home');
    }
  });

  // Home Dashboard Quick-Access Anchor Cards & Mission CTA Buttons
  document.getElementById('btn-home-start-reading')?.addEventListener('click', () => {
    switchMainTab('sanctuary');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.getElementById('home-card-daily-reading')?.addEventListener('click', () => {
    switchMainTab('sanctuary');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.getElementById('btn-home-play-audio')?.addEventListener('click', () => {
    audioEngine.togglePlay();
  });
  document.getElementById('home-card-audio-player')?.addEventListener('click', () => {
    switchMainTab('sanctuary');
    if (!audioEngine.isPlaying) {
      audioEngine.play();
    }
  });
  document.getElementById('home-card-bible-search')?.addEventListener('click', () => {
    returnToCatalog();
    switchMainTab('bible');
    setTimeout(() => {
      const searchInput = document.getElementById('bible-search-input');
      searchInput?.focus();
    }, 100);
  });
  document.getElementById('home-card-progress-dashboard')?.addEventListener('click', () => {
    switchMainTab('curriculum');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.getElementById('home-card-reflection')?.addEventListener('click', () => {
    switchMainTab('sanctuary');
    setTimeout(() => {
      const reflCard = document.getElementById('sanctuary-reflection-card');
      reflCard?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('journal-textarea')?.focus();
    }, 120);
  });
  document.getElementById('home-card-fellowship')?.addEventListener('click', () => {
    switchMainTab('fellowship');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // ==========================================================================
  // PILGRIM AUTH MODAL & SEAMLESS ACCOUNT CONTROLS
  // ==========================================================================
  const openSettingsDrawer = () => {
    document.getElementById('settings-drawer-backdrop')?.classList.remove('hidden');
    renderUserProfileBadge();
  };
  const closeSettingsDrawer = () => {
    document.getElementById('settings-drawer-backdrop')?.classList.add('hidden');
  };

  document.getElementById('btn-header-auth')?.addEventListener('click', () => {
    if (appState.userProfile?.displayName) {
      openSettingsDrawer();
    } else {
      openAuthModal('signin');
    }
  });

  document.getElementById('btn-open-auth-modal')?.addEventListener('click', () => {
    closeSettingsDrawer();
    openAuthModal('create');
  });

  document.getElementById('btn-close-auth-modal')?.addEventListener('click', closeAuthModal);
  document.getElementById('btn-auth-continue-guest')?.addEventListener('click', closeAuthModal);
  document.getElementById('btn-auth-reg-guest')?.addEventListener('click', closeAuthModal);

  document.getElementById('btn-tab-signin')?.addEventListener('click', () => switchAuthTab('signin'));
  document.getElementById('btn-tab-create')?.addEventListener('click', () => switchAuthTab('create'));

  // 1-Tap Biometric Sign In inside Modal
  document.getElementById('btn-auth-biometric-signin')?.addEventListener('click', async () => {
    const savedName = localStorage.getItem('ephphatha_member_name_v3') || 'Ephphatha Pilgrim';
    setAuthModalAlert('Authenticating with Face ID / Fingerprint / Passkey...', false);
    try {
      const profile = await executeCloudLoginAndRestore(savedName);
      setAuthModalAlert(`✓ Welcome back, ${profile.displayName}!`, false);
      setTimeout(() => closeAuthModal(), 1200);
      showCloudSyncToast('☁️ Synced');
    } catch (_) {
      setAuthModalAlert('Biometric prompt was cancelled or not yet registered. Enter your name below to sign in.', true);
    }
  });

  // Submit Sign In Form
  document.getElementById('form-auth-signin')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nameVal = (document.getElementById('input-auth-login-name')?.value || '').trim();
    const pinVal = (document.getElementById('input-auth-login-pin')?.value || '').trim();
    if (!nameVal) {
      setAuthModalAlert('Please enter your Pilgrim Name or Email.', true);
      return;
    }
    setAuthModalAlert('Signing in and retrieving your reading journey from cloud...', false);
    try {
      const email = nameVal.includes('@') ? nameVal.toLowerCase() : '';
      const pinHash = pinVal ? await hashPinSha256(pinVal) : '';
      const profile = await executeCloudLoginAndRestore(nameVal, { email, pinHash, fromSignInForm: true });
      setAuthModalAlert(`✓ Welcome back, ${profile.displayName}! All progress restored.`, false);
      setTimeout(() => closeAuthModal(), 1200);
      showCloudSyncToast('☁️ Synced');
    } catch (err) {
      setAuthModalAlert(err.message || 'Could not sign in. Please check your connection.', true);
    }
  });

  // Submit Create Account Form
  document.getElementById('form-auth-create')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nameVal = (document.getElementById('input-auth-reg-name')?.value || '').trim();
    const contactVal = (document.getElementById('input-auth-reg-contact')?.value || '').trim();
    const pinVal = (document.getElementById('input-auth-reg-pin')?.value || '').trim();
    const enableBiometrics = Boolean(document.getElementById('chk-auth-enable-biometrics')?.checked);

    if (!nameVal) {
      setAuthModalAlert('Please enter your name.', true);
      return;
    }

    setAuthModalAlert('Creating your sanctuary cloud account...', false);
    try {
      let profile = null;
      if (enableBiometrics && typeof window !== 'undefined' && window.PublicKeyCredential) {
        try {
          profile = await authenticateWithDeviceBiometrics(nameVal);
        } catch (bioErr) {
          if (bioErr?.name === 'AbortError' || bioErr?.name === 'NotAllowedError') {
            setAuthModalAlert('Biometric prompt was cancelled — uncheck biometrics or try again.', true);
            return;
          }
          throw bioErr;
        }
      }

      const pinHash = pinVal ? await hashPinSha256(pinVal) : '';
      if (!profile) {
        const identity = getLocalMemberIdentity(nameVal);
        profile = {
          displayName: nameVal,
          credentialIdHex: identity.memberId,
          email: contactVal,
          pinHash,
          authMethod: pinHash ? 'Passcode PIN' : 'Device Profile',
          authenticatedAt: new Date().toISOString()
        };
      } else {
        profile.email = contactVal;
        if (pinHash) profile.pinHash = pinHash;
        delete profile.pin;
      }
      localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(profile));

      appState.userProfile = profile;
      localStorage.setItem('ephphatha_member_name_v3', nameVal);

      // Migrate pre-login default-device-credential journals to new account credential before syncing/loading
      await migratePreLoginJournalsToUserCredential(profile.credentialIdHex);
      await loadDayJournalEntry(appState.selectedDay, appState.scheduleByDay[appState.selectedDay]);

      // Immediately sync local progress map to cloud
      const localMap = getAllRecordsMapSync('progress');
      await syncUserDataToGoogleSheet(profile, localMap);

      renderUserProfileBadge();
      setAuthModalAlert(`✓ Account created! Welcome, ${nameVal}.`, false);
      setTimeout(() => closeAuthModal(), 1200);
      showCloudSyncToast('☁️ Account Created');
    } catch (err) {
      setAuthModalAlert(err.message || 'Could not create account.', true);
    }
  });

  // Drawer Sign Out
  document.getElementById('btn-drawer-sign-out')?.addEventListener('click', () => {
    if (confirm('Sign out of your account on this device? Your reading progress remains safely backed up in the cloud.')) {
      appState.userProfile = null;
      localStorage.removeItem('ephphatha_biometric_profile_v3');
      renderUserProfileBadge();
      showCloudSyncToast('Signed Out');
    }
  });

  // Drawer Manual Sync Now
  document.getElementById('btn-drawer-sync-now')?.addEventListener('click', async () => {
    if (!appState.userProfile?.displayName) return;
    showCloudSyncToast('🔄 Syncing...');
    try {
      const localMap = getAllRecordsMapSync('progress');
      await syncUserDataToGoogleSheet(appState.userProfile, localMap);
      const activeCode = getActiveCohortCode();
      if (activeCode) await fetchCohortByInviteCode(activeCode).catch(() => {});
      renderUserProfileBadge();
      renderFellowshipView();
      showCloudSyncToast('☁️ Synced');
    } catch (_) {
      showCloudSyncToast('Offline');
    }
  });

  // Audio Playback Speed Buttons in Drawer
  document.querySelectorAll('[data-set-speed]').forEach(btn => {
    btn.addEventListener('click', () => {
      const spd = Number(btn.getAttribute('data-set-speed') || 1);
      audioEngine.setPlaybackRate(spd);
      document.querySelectorAll('[data-set-speed]').forEach(b => {
        b.classList.toggle('active', b === btn);
      });
      const speedBtn = document.getElementById('btn-audio-speed');
      if (speedBtn) speedBtn.textContent = `${spd}x`;
    });
  });

  // Drawer Settings: 1. Primary Bible Translation Tiles (Persisted to Profile & Cloud)
  document.querySelectorAll('[data-bible-version]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const ver = btn.getAttribute('data-bible-version') || DEFAULT_ENGLISH_BIBLE_VERSION;
      if (appState.preferredBibleVersion === ver) return;
      appState.preferredBibleVersion = ver;
      localStorage.setItem('ephphatha_preferred_bible_version', ver);
      localStorage.setItem(BIBLE_VERSION_EXPLICIT_KEY, '1');
      applyTypographyAndLanguagePreferences();
      if (appState.userProfile) {
        appState.userProfile.preferredBibleVersion = ver;
        localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(appState.userProfile));
        const localMap = getAllRecordsMapSync('progress');
        syncUserDataToGoogleSheet(appState.userProfile, localMap).catch(() => {});
      }
      showCloudSyncToast(`📖 Bible: ${ver}`);
      await loadActiveReadingSlot(appState.scheduleByDay[appState.selectedDay]);
      if (canonicalState.activeViewMode === 'reader' && canonicalState.selectedPocId && canonicalState.selectedChapter) {
        openCanonicalChapter(canonicalState.selectedPocId, canonicalState.selectedChapter).catch(() => {});
      }
    });
  });

  // Drawer Settings: 2. Default Scripture Reading Mode Tiles
  document.querySelectorAll('[data-reading-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-reading-mode') || 'bilingual';
      appState.langMode = mode;
      localStorage.setItem('ephphatha_lang_mode', mode);
      applyTypographyAndLanguagePreferences();
      if (appState.userProfile) {
        appState.userProfile.langPreference = mode;
        localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(appState.userProfile));
        const localMap = getAllRecordsMapSync('progress');
        syncUserDataToGoogleSheet(appState.userProfile, localMap).catch(() => {});
      }
      renderScriptureVerses(appState.currentPassageData);
      renderVaultView();
      applyLanguageModeToReader();
    });
  });

  // Drawer Settings: 3. Show Latin Nova Vulgata (Default: OFF)
  const chkLatin = document.getElementById('chk-show-latin-vulgate');
  if (chkLatin) {
    chkLatin.checked = Boolean(appState.showLatinVulgate);
    chkLatin.addEventListener('change', (e) => {
      const show = e.target.checked;
      appState.showLatinVulgate = show;
      localStorage.setItem('ephphatha_show_latin', String(show));
      applyTypographyAndLanguagePreferences();
      if (appState.userProfile) {
        appState.userProfile.showLatinVulgate = show;
        localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(appState.userProfile));
        const localMap = getAllRecordsMapSync('progress');
        syncUserDataToGoogleSheet(appState.userProfile, localMap).catch(() => {});
      }
      renderScriptureVerses(appState.currentPassageData);
      applyLanguageModeToReader();
    });
  }

  // Drawer Settings: 4. Scripture Text Contrast / Weight Tiles
  document.querySelectorAll('button[data-verse-weight]').forEach(btn => {
    btn.addEventListener('click', () => {
      const weight = btn.getAttribute('data-verse-weight') || 'strong';
      appState.verseWeight = weight;
      localStorage.setItem('ephphatha_verse_weight', weight);
      applyTypographyAndLanguagePreferences();
      if (appState.userProfile) {
        appState.userProfile.verseWeight = weight;
        localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(appState.userProfile));
        const localMap = getAllRecordsMapSync('progress');
        syncUserDataToGoogleSheet(appState.userProfile, localMap).catch(() => {});
      }
    });
  });

  // Drawer Settings: English & Malayalam Scripture Reading Font Swatches
  document.querySelectorAll('[data-en-font]').forEach(btn => {
    btn.addEventListener('click', () => {
      const font = btn.getAttribute('data-en-font') || 'crimson';
      appState.englishFont = font;
      localStorage.setItem('ephphatha_english_font', font);
      applyTypographyAndLanguagePreferences();
      if (appState.userProfile) {
        appState.userProfile.englishFont = font;
        localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(appState.userProfile));
        const localMap = getAllRecordsMapSync('progress');
        syncUserDataToGoogleSheet(appState.userProfile, localMap).catch(() => {});
      }
    });
  });

  document.querySelectorAll('[data-ml-font]').forEach(btn => {
    btn.addEventListener('click', () => {
      const font = btn.getAttribute('data-ml-font') || 'manjari';
      appState.malayalamFont = font;
      localStorage.setItem('ephphatha_ml_font', font);
      applyTypographyAndLanguagePreferences();
      if (appState.userProfile) {
        appState.userProfile.malayalamFont = font;
        localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(appState.userProfile));
        const localMap = getAllRecordsMapSync('progress');
        syncUserDataToGoogleSheet(appState.userProfile, localMap).catch(() => {});
      }
    });
  });

  // Google Sheets Master Database Connection Controls
  document.getElementById('btn-save-sheets-sync-url')?.addEventListener('click', async () => {
    const input = document.getElementById('input-sheets-sync-url');
    const val = (input?.value || '').trim();
    if (!val) {
      resetGoogleSheetsSyncUrl();
      if (input) input.value = '';
      updateSheetsSyncStatusBadge({ status: 'CONNECTED', title: 'Ephphatha_Master_DB' });
      alert('Reset to default Ephphatha Master Cloud DB.');
      return;
    }
    const saveBtn = document.getElementById('btn-save-sheets-sync-url');
    if (saveBtn) saveBtn.textContent = '⏳ Testing...';
    const test = await testGoogleSheetsConnection(val);
    if (saveBtn) saveBtn.textContent = '🔗 Save Custom Sheet';

    if (test.ok) {
      setGoogleSheetsSyncUrl(val);
      updateSheetsSyncStatusBadge({ status: 'CONNECTED', title: test.data?.spreadsheetTitle });
      showCloudSyncToast('☁️ Custom Sheet Saved');
      alert(`✅ Connected to Custom Sheet!\nTitle: ${test.data?.spreadsheetTitle || 'Custom_Master_DB'}\n\nYour reading logs and active cohort will now sync to this custom sheet.`);

      // If user profile is active, sync immediately
      if (appState.userProfile?.displayName) {
        const localMap = getAllRecordsMapSync('progress');
        await syncUserDataToGoogleSheet(appState.userProfile, localMap).catch(() => {});
        renderUserProfileBadge();
      }
    } else {
      alert(`Could not connect to Cloud Sheet:\n${test.error}\n\nPlease check:\n1. Deployed as Web App with "Who has access: Anyone"\n2. Copied the exact URL ending in /exec`);
    }
  });

  document.getElementById('btn-reset-sheets-sync-url')?.addEventListener('click', async () => {
    resetGoogleSheetsSyncUrl();
    const input = document.getElementById('input-sheets-sync-url');
    if (input) input.value = '';
    updateSheetsSyncStatusBadge({ status: 'CONNECTED', title: 'Ephphatha_Master_DB' });
    showCloudSyncToast('☁️ Restored Master Cloud');
    alert('✅ Reset to central Ephphatha Master Cloud DB.\nAll your reading progress continues to sync automatically.');
  });

  document.getElementById('btn-test-sheets-connection')?.addEventListener('click', async () => {
    const testBtn = document.getElementById('btn-test-sheets-connection');
    if (testBtn) testBtn.textContent = '⏳ Checking...';
    const test = await testGoogleSheetsConnection();
    if (testBtn) testBtn.textContent = '⚡ Check Cloud Status';

    if (test.ok) {
      updateSheetsSyncStatusBadge({ status: 'CONNECTED', title: test.data?.spreadsheetTitle });
      const isDefault = isDefaultGoogleSheetsUrl();
      alert(`✅ Cloud Database Online!\n\nDatabase: ${test.data?.spreadsheetTitle || 'Ephphatha_Master_DB'}\nType: ${isDefault ? 'Default Master Cloud (Built-in)' : 'Custom Parish Sheet'}\nTimestamp: ${test.data?.timestamp || new Date().toISOString()}`);
    } else {
      alert(`Connection failed: ${test.error}\n\nPlease check your internet connection or verify Web App deployment.`);
    }
  });

  // Failover Simulator Controls inside Telemetry Inspector
  document.getElementById('chk-fail-t1')?.addEventListener('change', (e) => {
    circuitBreakerState.forceTier1Fail = e.target.checked;
    loadActiveReadingSlot(appState.scheduleByDay[appState.selectedDay]);
  });
  document.getElementById('chk-fail-t2')?.addEventListener('change', (e) => {
    circuitBreakerState.forceTier2Fail = e.target.checked;
    loadActiveReadingSlot(appState.scheduleByDay[appState.selectedDay]);
  });
  document.getElementById('chk-fail-t3')?.addEventListener('change', (e) => {
    circuitBreakerState.forceTier3Fail = e.target.checked;
    loadActiveReadingSlot(appState.scheduleByDay[appState.selectedDay]);
  });
  document.getElementById('btn-flush-outbox-now')?.addEventListener('click', () => {
    flushSyncOutboxNow('MANUAL_INSPECTOR_FLUSH');
  });
  document.getElementById('btn-test-xss-shield')?.addEventListener('click', () => {
    sanitizeUserString('<script>alert("XSS")</script><img src=x onerror=evil()>', 'security_self_test');
  });

  // Export User Sharded AppData JSON backup
  document.getElementById('btn-export-appdata')?.addEventListener('click', () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      progress_log: getAllRecordsSync('progress'),
      bookmarks: getAllRecordsSync('bookmarks'),
      journals_encrypted: getAllRecordsSync('journals_encrypted'),
      fellowships: getAllRecordsSync('fellowships')
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ephphatha_appdata_backup_day${appState.selectedDay}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Initialize Guided 4-Step Lectio Divina Contemplative Timer
  initLectioDivinaWidget();

  // Bind Edge Proxy Saver & Tester (`https://ephphatha-edge-proxy.jimmymj.workers.dev`)
  const edgeInput = document.getElementById('input-edge-proxy-url');
  if (edgeInput && audioEngine.edgeProxyBaseUrl) {
    edgeInput.value = audioEngine.edgeProxyBaseUrl;
  }
  document.getElementById('btn-save-edge-proxy')?.addEventListener('click', async () => {
    const urlVal = (document.getElementById('input-edge-proxy-url')?.value || '').trim().replace(/\/+$/, '');
    if (!urlVal) return;
    audioEngine.setEdgeProxyUrl(urlVal);
    setText('edge-proxy-status-badge', 'Testing Edge Worker...');
    try {
      const res = await fetch(`${urlVal}/health`);
      if (res.ok) {
        const data = await res.json();
        setText('edge-proxy-status-badge', `✅ Edge Active (Auth: ${data.authConfigured ? 'Ready' : 'Pending Secret'})`);
        pushTelemetryLog('EDGE_PROXY_VERIFIED', `Connected to ${urlVal} (HTTP 206 Ready)`);
      } else {
        setText('edge-proxy-status-badge', `⚠️ HTTP ${res.status} (URL Saved)`);
      }
    } catch (_) {
      setText('edge-proxy-status-badge', '💾 Saved URL (Offline/CORS)');
    }
  });

  // Zero-Knowledge Recovery Key Card Export
  document.getElementById('btn-export-recovery-card')?.addEventListener('click', () => {
    const recoveryKit = {
      title: 'EPHPHATHA ZERO-KNOWLEDGE ENCRYPTION RECOVERY KIT',
      generatedAt: new Date().toISOString(),
      pilgrimProfile: appState.userProfile || { displayName: 'Ephphatha Pilgrim', note: 'Default Device Vault Key' },
      algorithm: 'AES-256-GCM / PBKDF2-SHA256 (100,000 Iterations)',
      salt: 'Ephphatha_Salvation_History_Salt_v3',
      recoverySeedMaterial: appState.userProfile?.credentialIdHex || 'default-device-credential',
      instructions: 'Keep this recovery file in a safe place. It allows you to decrypt your journals.json shard on a new device.'
    };
    const blob = new Blob([JSON.stringify(recoveryKit, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ephphatha_zero_knowledge_recovery_key.json';
    a.click();
    URL.revokeObjectURL(url);
    pushTelemetryLog('RECOVERY_KEY_EXPORTED', 'Downloaded Zero-Knowledge AES-256-GCM Recovery Key Card');
  });

  // CRDT Multi-Device Merge Verification
  document.getElementById('btn-simulate-crdt-merge')?.addEventListener('click', async () => {
    const localProgress = getAllRecordsMapSync('progress');
    const simulatedMobileShard = {
      '1': { id: '1', dayNumber: 1, completed: true, hlc: nextHlcTimestamp('mobile_iphone'), updatedAt: new Date().toISOString() },
      '298': { id: '298', dayNumber: 298, completed: true, hlc: nextHlcTimestamp('mobile_iphone'), updatedAt: new Date().toISOString() }
    };
    const mergeResult = mergeCrdtShardMaps(localProgress, simulatedMobileShard);
    for (const rec of Object.values(mergeResult.merged)) {
      await putRecord('progress', rec);
    }
    refreshGraceStreakHeader();
    renderCurriculumMapView();
    renderDayHeroCard(appState.scheduleByDay[appState.selectedDay]);
    pushTelemetryLog(
      'CRDT_HLC_MERGED',
      `Merged remote mobile shard via LWW-Element-Set CRDT (${mergeResult.totalRecords} total days, ${mergeResult.conflictsResolved} HLC conflicts resolved)`
    );
  });
}

function initLectioDivinaWidget() {
  const pillsWrap = document.getElementById('lectio-steps-pills');
  const toggleBtn = document.getElementById('btn-lectio-timer-toggle');
  if (!pillsWrap || !toggleBtn) return;

  let activeStepIdx = 0;
  let remainingSec = LECTIO_DIVINA_STEPS[0].durationSec;
  let timerId = null;

  function renderLectioState() {
    const current = LECTIO_DIVINA_STEPS[activeStepIdx];
    pillsWrap.textContent = '';
    LECTIO_DIVINA_STEPS.forEach((s, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `verse-pill ${idx === activeStepIdx ? 'active' : ''}`;
      btn.textContent = s.latin;
      btn.addEventListener('click', () => {
        activeStepIdx = idx;
        remainingSec = LECTIO_DIVINA_STEPS[idx].durationSec;
        renderLectioState();
      });
      pillsWrap.appendChild(btn);
    });

    setText('lectio-step-instruction', `${current.latin} • ${current.malayalam}: ${current.instruction}`);
    setText('lectio-timer-display', formatSecondsAsTime(remainingSec));
    toggleBtn.textContent = timerId ? '⏸ Pause' : '▶ Start Contemplation';
  }

  toggleBtn.addEventListener('click', () => {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
      renderLectioState();
    } else {
      timerId = setInterval(() => {
        remainingSec = Math.max(0, remainingSec - 1);
        setText('lectio-timer-display', formatSecondsAsTime(remainingSec));
        if (remainingSec === 0) {
          activeStepIdx = (activeStepIdx + 1) % LECTIO_DIVINA_STEPS.length;
          remainingSec = LECTIO_DIVINA_STEPS[activeStepIdx].durationSec;
          renderLectioState();
        }
      }, 1000);
      renderLectioState();
    }
  });

  renderLectioState();
}

function switchMainTab(tabName) {
  christmasSpeechEngine.stop();
  appState.activeTab = tabName;
  const views = ['home', 'sanctuary', 'bible', 'curriculum', 'fellowship', 'vault'];
  views.forEach(v => {
    const el = document.getElementById(`view-${v}`);
    if (el) el.classList.toggle('hidden', v !== tabName);
  });
  document.querySelectorAll('[data-nav-tab]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-nav-tab') === tabName);
  });

  if (tabName === 'home') {
    renderHomeDashboardView();
  } else if (tabName === 'sanctuary') {
    document.getElementById('sanctuary-nav-toolbar')?.classList.remove('toolbar-hidden');
  } else if (tabName === 'bible') {
    renderBibleView();
  } else if (tabName === 'fellowship') {
    const activeCode = getActiveCohortCode();
    if (activeCode && navigator.onLine) {
      fetchCohortByInviteCode(activeCode).then(() => renderFellowshipView()).catch(() => {});
    }
  }
}

function restoreUserSettingsFromCloudProfile(user) {
  if (!user) return;
  if (user.preferredBibleVersion && (user.preferredBibleVersion === DEFAULT_ENGLISH_BIBLE_VERSION || localStorage.getItem(BIBLE_VERSION_EXPLICIT_KEY) === '1')) {
    appState.preferredBibleVersion = user.preferredBibleVersion;
    localStorage.setItem('ephphatha_preferred_bible_version', appState.preferredBibleVersion);
  }
  if (user.langPreference) {
    appState.langMode = user.langPreference;
    localStorage.setItem('ephphatha_lang_mode', appState.langMode);
  }
  if (user.showLatinVulgate !== undefined) {
    appState.showLatinVulgate = Boolean(user.showLatinVulgate);
    localStorage.setItem('ephphatha_show_latin', String(appState.showLatinVulgate));
    const chk = document.getElementById('chk-show-latin-vulgate');
    if (chk) chk.checked = appState.showLatinVulgate;
  }
  if (user.verseWeight) {
    appState.verseWeight = user.verseWeight;
    localStorage.setItem('ephphatha_verse_weight', appState.verseWeight);
  }
  if (user.englishFont) {
    appState.englishFont = user.englishFont;
    localStorage.setItem('ephphatha_english_font', appState.englishFont);
  }
  if (user.malayalamFont) {
    appState.malayalamFont = user.malayalamFont;
    localStorage.setItem('ephphatha_ml_font', appState.malayalamFont);
  }
  if (user.readingStartDate !== undefined) {
    if (isReadingStartDateDirty()) {
      // Preserve offline/local start-date edit and push it to cloud instead of clobbering
      scheduleReadingStartDateCloudSync();
    } else {
      const rawCloudDate = String(user.readingStartDate || '').trim();
      if (!rawCloudDate) {
        // Explicit reset-to-default propagated from another device
        appState.readingStartDate = saveStoredReadingStartDate('', { markDirty: false });
        refreshAllReadingScheduleViews();
      } else {
        const parsedCloudDate = parseValidIsoDate(rawCloudDate);
        if (parsedCloudDate) {
          const defaultIso = getDefaultReadingStartDateIso();
          appState.readingStartDate = saveStoredReadingStartDate(
            parsedCloudDate.iso === defaultIso ? '' : parsedCloudDate.iso,
            { markDirty: false }
          );
          refreshAllReadingScheduleViews();
        }
      }
    }
  }
  applyTypographyAndLanguagePreferences();
}

async function executeCloudLoginAndRestore(displayNameOrId, options = {}) {
  const rawInput = String(displayNameOrId || '').trim();
  const email = String(options.email || (rawInput.includes('@') ? rawInput : '')).trim().toLowerCase();
  const pinHash = String(options.pinHash || '').trim();
  const prevBiometricProfileRaw = localStorage.getItem('ephphatha_biometric_profile_v3');

  const restorePrevBiometricProfile = () => {
    if (prevBiometricProfileRaw === null) {
      localStorage.removeItem('ephphatha_biometric_profile_v3');
    } else {
      localStorage.setItem('ephphatha_biometric_profile_v3', prevBiometricProfileRaw);
    }
  };

  let profile = null;
  let deferredPersistOnCloudMatch = false;
  try {
    profile = await authenticateWithDeviceBiometrics(rawInput);
  } catch (bioErr) {
    if (options.fromSignInForm && (bioErr?.name === 'AbortError' || bioErr?.name === 'NotAllowedError')) {
      let existingStored = null;
      try {
        existingStored = JSON.parse(prevBiometricProfileRaw || 'null');
      } catch (_) {
        existingStored = null;
      }
      const fallbackIdentity = getLocalMemberIdentity(rawInput || 'Ephphatha Pilgrim');
      profile = {
        displayName: rawInput || existingStored?.displayName || 'Ephphatha Pilgrim',
        credentialIdHex: existingStored?.credentialIdHex || fallbackIdentity.memberId,
        email,
        pinHash,
        authMethod: pinHash ? 'Passcode PIN' : 'Cloud Account',
        authenticatedAt: new Date().toISOString()
      };
      deferredPersistOnCloudMatch = true;
    } else {
      throw bioErr;
    }
  }

  if (email && !profile.email) profile.email = email;
  if (pinHash) profile.pinHash = pinHash;
  delete profile.pin;

  // Try retrieving user progress & active cohort from Master Cloud DB before mutating appState/journals
  const queryKey = email || profile.displayName || rawInput;
  setText('user-profile-status-note', `🔄 Querying Cloud Sync for "${queryKey}"...`);

  try {
    const cloudRes = await loginAndRetrieveUserData(queryKey, profile.credentialIdHex, { email, pinHash });

    if (cloudRes?.authError) {
      if (!deferredPersistOnCloudMatch) {
        restorePrevBiometricProfile();
      }
      const authErr = new Error(cloudRes.authError);
      authErr.isAuthError = true;
      throw authErr;
    }

    if (cloudRes.found && cloudRes.progressMap) {
      const prevCredentialId = profile.credentialIdHex;
      const canonicalUserId = cloudRes.user?.userId || prevCredentialId;
      if (canonicalUserId && canonicalUserId !== prevCredentialId) {
        profile.credentialIdHex = canonicalUserId;
      }
      if (cloudRes.user?.displayName) {
        profile.displayName = cloudRes.user.displayName;
      }
      if (cloudRes.user?.email) {
        profile.email = cloudRes.user.email;
      }
      if (canonicalUserId && canonicalUserId !== prevCredentialId) {
        await migratePreLoginJournalsToUserCredential(canonicalUserId, prevCredentialId);
        await migratePreLoginJournalsToUserCredential(canonicalUserId);
      } else {
        await migratePreLoginJournalsToUserCredential(profile.credentialIdHex);
      }

      appState.userProfile = profile;
      localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(profile));
      if (profile.displayName) {
        localStorage.setItem('ephphatha_member_name_v3', profile.displayName);
      }
      renderUserProfileBadge();

      const localProgress = getAllRecordsMapSync('progress');
      const mergeResult = mergeCrdtShardMaps(localProgress, cloudRes.progressMap);

      for (const rec of Object.values(mergeResult.merged)) {
        await putRecord('progress', rec);
      }

      if (cloudRes.user?.activeCohortCode) {
        setActiveCohortCode(cloudRes.user.activeCohortCode);
        if (cloudRes.cohort && cloudRes.cohort.inviteCode === cloudRes.user.activeCohortCode) {
          await putRecord('fellowships', {
            id: `cohort_${cloudRes.cohort.inviteCode}`,
            schemaVersion: 3,
            ...cloudRes.cohort
          });
        }
        await fetchCohortByInviteCode(cloudRes.user.activeCohortCode).catch(() => {});
      }

      restoreUserSettingsFromCloudProfile(cloudRes.user);
      refreshGraceStreakHeader();
      renderCurriculumMapView();
      renderDayHeroCard(appState.scheduleByDay[appState.selectedDay]);
      renderFellowshipView();
      pushTelemetryLog('CLOUD_LOGIN_RESTORED', `Restored ${cloudRes.completedCount} completed days & active cohort for ${cloudRes.user.displayName}`);

      const note = document.getElementById('user-profile-status-note');
      if (note) {
        note.textContent = `✓ Cloud Sync Active: ${cloudRes.user.displayName} (${cloudRes.completedCount} days synced)`;
        note.style.color = 'var(--text-accent)';
      }
      alert(`✓ Welcome back, ${cloudRes.user.displayName}!\nRestored ${cloudRes.completedCount} completed reading days and active fellowship cohort from Cloud Database.`);
    } else if (deferredPersistOnCloudMatch) {
      if (cloudRes?.ok) {
        const notFoundErr = new Error('Account not found and biometric prompt was cancelled.');
        notFoundErr.isAuthError = true;
        throw notFoundErr;
      }
      pushTelemetryLog('CLOUD_LOGIN_OFFLINE', 'Offline sign-in without overwriting existing biometric profile');
    } else {
      // New user or no records found yet in cloud -> migrate local journals, persist profile, and push progress to cloud
      await migratePreLoginJournalsToUserCredential(profile.credentialIdHex);
      appState.userProfile = profile;
      localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(profile));
      if (profile.displayName) {
        localStorage.setItem('ephphatha_member_name_v3', profile.displayName);
      }
      renderUserProfileBadge();

      const localMap = getAllRecordsMapSync('progress');
      await syncUserDataToGoogleSheet(profile, localMap);
      const note = document.getElementById('user-profile-status-note');
      if (note) {
        note.textContent = `✓ Connected: ${profile.displayName} (Profile registered in Cloud Database)`;
        note.style.color = 'var(--text-accent)';
      }
      pushTelemetryLog('CLOUD_USER_REGISTERED', `Registered profile ${profile.displayName} in Cloud Database`);
    }
  } catch (err) {
    if (err?.isAuthError) {
      throw err;
    }
    if (deferredPersistOnCloudMatch) {
      pushTelemetryLog('CLOUD_LOGIN_OFFLINE', `Offline sign-in without overwriting existing biometric profile: ${err.message}`);
    } else {
      await migratePreLoginJournalsToUserCredential(profile.credentialIdHex);
      appState.userProfile = profile;
      localStorage.setItem('ephphatha_biometric_profile_v3', JSON.stringify(profile));
      if (profile.displayName) {
        localStorage.setItem('ephphatha_member_name_v3', profile.displayName);
      }
      renderUserProfileBadge();
      pushTelemetryLog('CLOUD_LOGIN_OFFLINE', `Local login completed: ${err.message}`);
    }
  }

  // Re-load journal with hardware/canonical credential key
  await loadDayJournalEntry(appState.selectedDay, appState.scheduleByDay[appState.selectedDay]);
  renderFellowshipView();
  return profile;
}

export function showCloudSyncToast(message = '☁️ Synced') {
  const pill = document.getElementById('header-cloud-sync-pill');
  if (!pill) return;
  pill.textContent = message;
  pill.classList.remove('hidden');
  clearTimeout(pill._timer);
  pill._timer = setTimeout(() => {
    pill.classList.add('hidden');
  }, 2600);
}

export function showUndoToast({ message = 'Removed', durationMs = 5500, onUndo = null } = {}) {
  if (typeof document === 'undefined' || !document.body) return null;
  let toast = document.getElementById('ephphatha-undo-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'ephphatha-undo-toast';
    toast.className = 'eph-undo-toast hidden';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');

    const msgSpan = document.createElement('span');
    msgSpan.className = 'eph-undo-toast-msg';

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'eph-undo-toast-btn';
    undoBtn.textContent = 'Undo';
    undoBtn.addEventListener('click', async () => {
      const fn = toast._onUndoAction;
      toast._onUndoAction = null;
      clearTimeout(toast._timer);
      toast.classList.add('hidden');
      if (typeof fn === 'function') {
        await fn();
        showCloudSyncToast('↩️ Restored bookmark');
      }
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'eph-undo-toast-close';
    closeBtn.setAttribute('aria-label', 'Dismiss');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => {
      toast._onUndoAction = null;
      clearTimeout(toast._timer);
      toast.classList.add('hidden');
    });

    toast.appendChild(msgSpan);
    toast.appendChild(undoBtn);
    toast.appendChild(closeBtn);
    document.body.appendChild(toast);
  }

  const msgSpan = toast.querySelector('.eph-undo-toast-msg');
  const undoBtn = toast.querySelector('.eph-undo-toast-btn');

  if (msgSpan) msgSpan.textContent = message;
  clearTimeout(toast._timer);

  toast._onUndoAction = typeof onUndo === 'function' ? onUndo : null;
  if (undoBtn) {
    undoBtn.classList.toggle('hidden', typeof onUndo !== 'function');
  }

  toast.classList.remove('hidden');
  toast._timer = setTimeout(() => {
    toast._onUndoAction = null;
    toast.classList.add('hidden');
  }, Math.max(1500, Number(durationMs) || 5500));
  return toast;
}

function openAuthModal(defaultTab = 'signin') {
  const backdrop = document.getElementById('auth-modal-backdrop');
  if (!backdrop) return;
  backdrop.classList.remove('hidden');
  setAuthModalAlert('');
  switchAuthTab(defaultTab);
  const signinInput = document.getElementById('input-auth-login-name');
  if (defaultTab === 'signin' && signinInput) {
    setTimeout(() => signinInput.focus(), 150);
  }
}

function closeAuthModal() {
  const backdrop = document.getElementById('auth-modal-backdrop');
  if (backdrop) backdrop.classList.add('hidden');
}

function switchAuthTab(tab) {
  const isSignIn = tab === 'signin';
  document.getElementById('btn-tab-signin')?.classList.toggle('active', isSignIn);
  document.getElementById('btn-tab-create')?.classList.toggle('active', !isSignIn);
  document.getElementById('form-auth-signin')?.classList.toggle('hidden', !isSignIn);
  document.getElementById('form-auth-create')?.classList.toggle('hidden', isSignIn);
  setAuthModalAlert('');
}

function setAuthModalAlert(msg, isError = false) {
  const alertEl = document.getElementById('auth-modal-alert');
  if (!alertEl) return;
  if (!msg) {
    alertEl.classList.add('hidden');
    alertEl.textContent = '';
    return;
  }
  alertEl.textContent = msg;
  alertEl.className = `auth-alert-box ${isError ? 'error' : ''}`;
  alertEl.classList.remove('hidden');
}

function renderUserProfileBadge() {
  const headerBtn = document.getElementById('btn-header-auth');
  const signedInCard = document.getElementById('drawer-account-signed-in');
  const guestCard = document.getElementById('drawer-account-guest');

  if (appState.userProfile && appState.userProfile.displayName) {
    const name = appState.userProfile.displayName;
    const firstChar = name.trim().charAt(0).toUpperCase() || 'P';
    const shortName = name.split(' ')[0];

    if (headerBtn) {
      headerBtn.innerHTML = `👤 <span class="user-name-text">${shortName}</span>`;
      headerBtn.title = `Signed in as ${name} (Click to manage account)`;
    }

    if (signedInCard) signedInCard.classList.remove('hidden');
    if (guestCard) guestCard.classList.add('hidden');

    setText('drawer-user-avatar', firstChar);
    setText('drawer-user-name', name);
    setText('drawer-user-contact', appState.userProfile.email || 'Cloud Account Active');

    const progressMap = getAllRecordsMapSync('progress');
    const completedCount = Object.values(progressMap).filter(p => p.completed).length;
    const streak = calculateGraceStreak(progressMap, appState.selectedDay);
    setText('drawer-user-progress', `${completedCount} / 365`);
    setText('drawer-user-streak', `${streak.streakDays} Days`);
  } else {
    if (headerBtn) {
      headerBtn.innerHTML = `👤 <span class="user-name-text">Sign In</span>`;
      headerBtn.title = 'Sign In or Create Account';
    }
    if (signedInCard) signedInCard.classList.add('hidden');
    if (guestCard) guestCard.classList.remove('hidden');
  }
}

function bindFellowshipModuleEvents() {
  // Auto-uppercase Invitation Code input
  const joinCodeInput = document.getElementById('input-join-cohort-code');
  joinCodeInput?.addEventListener('input', (e) => {
    e.target.value = String(e.target.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  });

  // 1. Join Existing Cohort by Code
  document.getElementById('form-join-cohort')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn?.disabled) return;
    const codeVal = document.getElementById('input-join-cohort-code')?.value || '';
    const nameVal = document.getElementById('input-join-member-name')?.value || '';
    const roleVal = document.getElementById('input-join-member-role')?.value || '';

    if (submitBtn) submitBtn.disabled = true;
    try {
      showCohortGatewayAlert('Finding your group and syncing...', false);
      const res = await joinExistingCohortByCode({
        inviteCode: codeVal,
        memberName: nameVal,
        memberRole: roleVal,
        progressMetrics: getCurrentProgressMetrics(),
        allowCreateIfMissing: Boolean(appState.pendingInviteCohortName),
        fallbackCohortName: appState.pendingInviteCohortName || ''
      });
      appState.forceShowCohortGateway = false;
      appState.pendingInviteCohortName = '';
      showCohortGatewayAlert('');
      if (res?.latencyMs) updateIdbLatencyDisplay(res.latencyMs);
      renderFellowshipView();
      if (appState.userProfile) {
        syncUserDataToGoogleSheet({ ...appState.userProfile, activeCohortCode: res.cohort.inviteCode }, getAllRecordsMapSync('progress')).catch(() => {});
      }
      pushTelemetryLog('COHORT_JOINED', `Joined isolated cohort ${res.cohort.inviteCode} (${res.cohort.cohortName})`);
    } catch (err) {
      showCohortGatewayAlert(err.message || 'Could not join group.', true);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  // 1b. Roll / Generate New Preview Code inside Gateway
  document.getElementById('btn-roll-preview-code')?.addEventListener('click', () => {
    appState.previewCohortCode = generateUniqueInviteCode(6);
    const previewCodeEl = document.getElementById('preview-generated-code');
    if (previewCodeEl) {
      previewCodeEl.textContent = appState.previewCohortCode;
    }
    showCohortGatewayAlert(`New invite code ready: ${appState.previewCohortCode}. Enter a Group Name and tap "Create Group".`, false);
  });

  // 2. Create Brand-New Named Group
  document.getElementById('form-create-cohort')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn?.disabled) return;
    const cohortNameVal = document.getElementById('input-create-cohort-name')?.value || '';
    const nameVal = document.getElementById('input-create-member-name')?.value || '';
    const roleVal = document.getElementById('input-create-member-role')?.value || '';

    if (submitBtn) submitBtn.disabled = true;
    try {
      showCohortGatewayAlert('Creating and saving your group...', false);
      const res = await createNewCohortInstance({
        cohortName: cohortNameVal,
        memberName: nameVal,
        memberRole: roleVal,
        preferredInviteCode: appState.previewCohortCode,
        progressMetrics: getCurrentProgressMetrics()
      });
      appState.forceShowCohortGateway = false;
      appState.previewCohortCode = generateUniqueInviteCode(6);
      showCohortGatewayAlert('');
      const nameField = document.getElementById('input-create-cohort-name');
      if (nameField) nameField.value = '';
      if (res?.latencyMs) updateIdbLatencyDisplay(res.latencyMs);
      renderFellowshipView();
      if (appState.userProfile) {
        syncUserDataToGoogleSheet({ ...appState.userProfile, activeCohortCode: res.cohort.inviteCode }, getAllRecordsMapSync('progress')).catch(() => {});
      }
      pushTelemetryLog('COHORT_CREATED', `Created new isolated cohort ${res.cohort.inviteCode} (${res.cohort.cohortName})`);
    } catch (err) {
      showCohortGatewayAlert(err.message || 'Could not create group.', true);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  // 2b. Inline Group Rename Flow inside Active Workspace Header
  const renameForm = document.getElementById('form-rename-cohort');
  const renameInput = document.getElementById('input-rename-cohort');
  document.getElementById('btn-edit-cohort-name')?.addEventListener('click', () => {
    const code = getActiveCohortCode();
    const cohort = code ? getRecordSync('fellowships', `cohort_${code}`) : null;
    if (renameInput) {
      const currentName = decodeEntitiesForTextContent(cohort?.cohortName || '');
      renameInput.value = /^Fellowship Cohort [A-Z0-9]{6,10}$/i.test(currentName) ? '' : currentName;
    }
    renameForm?.classList.remove('hidden');
    renameInput?.focus();
  });
  document.getElementById('btn-cancel-rename-cohort')?.addEventListener('click', () => {
    renameForm?.classList.add('hidden');
  });
  renameInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') renameForm?.classList.add('hidden');
  });
  renameForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!renameInput) return;
    const submitBtn = renameForm.querySelector('button[type="submit"]');
    if (submitBtn?.disabled) return;
    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await renameActiveCohort(renameInput.value);
      renameForm.classList.add('hidden');
      if (res?.latencyMs) updateIdbLatencyDisplay(res.latencyMs);
      renderFellowshipView();
      pushTelemetryLog('COHORT_RENAMED', `Renamed group ${res.cohort.inviteCode} to "${res.cohort.cohortName}"`);
    } catch (err) {
      alert(err.message || 'Could not rename group.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  // 3. Switch / Open Cohort Gateway & Cancel Gateway
  document.getElementById('btn-switch-cohort')?.addEventListener('click', () => {
    renameForm?.classList.add('hidden');
    appState.forceShowCohortGateway = true;
    showCohortGatewayAlert('');
    renderFellowshipView();
  });
  document.getElementById('btn-cancel-cohort-gateway')?.addEventListener('click', () => {
    appState.forceShowCohortGateway = false;
    showCohortGatewayAlert('');
    renderFellowshipView();
  });

  // 4. Copy Invitation Code & Share Invite Link
  document.getElementById('btn-copy-cohort-code')?.addEventListener('click', async () => {
    const code = getActiveCohortCode();
    if (!code) return;
    const fb = document.getElementById('cohort-copy-feedback');
    try {
      await navigator.clipboard.writeText(code);
      if (fb) {
        fb.textContent = '✓ Copied';
        setTimeout(() => { fb.textContent = '📋'; }, 1800);
      }
    } catch (_) {
      if (fb) fb.textContent = code;
    }
  });

  document.getElementById('btn-share-cohort-invite')?.addEventListener('click', async () => {
    const code = getActiveCohortCode();
    if (!code) return;
    const cohort = getRecordSync('fellowships', `cohort_${code}`);
    const cName = cohort?.cohortName || `Fellowship Group`;
    const shareUrl = `${window.location.origin}${window.location.pathname}?cohort=${encodeURIComponent(code)}&cohortName=${encodeURIComponent(cName)}`;
    const shareText = `Join our "${cName}" Bible in a Year group on Ephphatha using Invite Code: ${code}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: cName, text: shareText, url: shareUrl });
        return;
      } catch (_) { /* fallback to clipboard */ }
    }
    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      const btn = document.getElementById('btn-share-cohort-invite');
      if (btn) {
        btn.textContent = '✓ Copied';
        setTimeout(() => { btn.textContent = '📤 Invite'; }, 2000);
      }
    } catch (_) { /* ignore */ }
  });

  // 5. Manual Sync & Push Progress Now
  const handleManualSync = async () => {
    const code = getActiveCohortCode();
    if (!code) return;
    setText('cohort-sync-status-badge', '🔄 Syncing...');
    await fetchCohortByInviteCode(code);
    await syncMemberProgressToActiveCohort(getCurrentProgressMetrics());
    renderFellowshipView();
    pushTelemetryLog('COHORT_SYNCED', `Synchronized cohort ${code} state & reading progress`);
  };
  document.getElementById('btn-sync-cohort-now')?.addEventListener('click', handleManualSync);
  document.getElementById('btn-push-my-progress')?.addEventListener('click', handleManualSync);

  // 6. Segmented Sub-Navigation Tabs (`members` | `reflections` | `prayers`)
  document.querySelectorAll('[data-cohort-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-cohort-tab') || 'members';
      document.querySelectorAll('[data-cohort-tab]').forEach(b => {
        const isActive = b.getAttribute('data-cohort-tab') === targetTab;
        b.classList.toggle('active', isActive);
        b.setAttribute('aria-selected', String(isActive));
      });
      ['members', 'reflections', 'prayers'].forEach(panelKey => {
        const panelEl = document.getElementById(`cohort-panel-${panelKey}`);
        if (panelEl) panelEl.classList.toggle('hidden', panelKey !== targetTab);
      });
    });
  });

  // 7. Publish Spiritual Reflection
  document.getElementById('form-post-reflection')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const textarea = document.getElementById('input-cohort-reflection');
    if (!textarea) return;
    const daySchedule = appState.scheduleByDay[appState.selectedDay];
    const passageRef = daySchedule?.readings?.narrative || `Day ${appState.selectedDay}`;
    try {
      const res = await publishCohortReflection({
        dayNumber: appState.selectedDay,
        passageRef: `Day ${appState.selectedDay} • ${passageRef}`,
        reflectionText: textarea.value
      });
      textarea.value = '';
      if (res?.latencyMs) updateIdbLatencyDisplay(res.latencyMs);
      renderFellowshipView();
      pushTelemetryLog('COHORT_REFLECTION_POSTED', `Published reflection on Day ${appState.selectedDay}`);
    } catch (err) {
      alert(err.message || 'Unable to post reflection.');
    }
  });

  // 8. Publish Prayer Request (with Anonymous Option)
  document.getElementById('form-post-prayer')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const catSelect = document.getElementById('select-prayer-category');
    const anonChk = document.getElementById('chk-prayer-anonymous');
    const textarea = document.getElementById('input-cohort-prayer');
    if (!textarea) return;

    try {
      const res = await publishCohortPrayerRequest({
        category: catSelect?.value || 'General Petition',
        requestText: textarea.value,
        isAnonymous: Boolean(anonChk?.checked)
      });
      textarea.value = '';
      if (anonChk) anonChk.checked = false;
      if (res?.latencyMs) updateIdbLatencyDisplay(res.latencyMs);
      renderFellowshipView();
      pushTelemetryLog('COHORT_PRAYER_POSTED', `Published prayer request (Anonymous: ${Boolean(anonChk?.checked)})`);
    } catch (err) {
      alert(err.message || 'Unable to publish prayer request.');
    }
  });
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

/**
 * Auto-hiding sticky day navigation bar on scroll down in Sanctuary Reading view,
 * reappearing on scroll up or reaching page bottom for effortless day completion/advancement.
 */
function initSanctuaryToolbarAutoHideOnScroll() {
  let lastScrollY = window.scrollY || 0;
  let ticking = false;
  const SCROLL_THRESHOLD = 8; // Small delta to prevent micro-jitter

  window.addEventListener('scroll', () => {
    if (!ticking) {
      window.requestAnimationFrame(() => {
        handleScroll();
        ticking = false;
      });
      ticking = true;
    }
  }, { passive: true });

  function handleScroll() {
    const sanctuaryView = document.getElementById('view-sanctuary');
    if (!sanctuaryView || sanctuaryView.classList.contains('hidden')) return;

    const toolbar = document.getElementById('sanctuary-nav-toolbar');
    if (!toolbar) return;

    const currentScrollY = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
    const delta = currentScrollY - lastScrollY;

    // Always show toolbar when close to the top
    if (currentScrollY <= 40) {
      toolbar.classList.remove('toolbar-hidden');
      lastScrollY = currentScrollY;
      return;
    }

    // Always reveal toolbar when near the bottom of reading page (within 80px)
    const isAtBottom = (window.innerHeight + currentScrollY) >= (document.documentElement.scrollHeight - 80);
    if (isAtBottom) {
      toolbar.classList.remove('toolbar-hidden');
      lastScrollY = currentScrollY;
      return;
    }

    // Ignore tiny scroll changes
    if (Math.abs(delta) < SCROLL_THRESHOLD) {
      return;
    }

    if (delta > 0) {
      // User is scrolling DOWN to read verses -> hide toolbar to maximize vertical reading area
      toolbar.classList.add('toolbar-hidden');
    } else {
      // User is scrolling UP -> reveal navigation toolbar
      toolbar.classList.remove('toolbar-hidden');
    }

    lastScrollY = currentScrollY;
  }
}

