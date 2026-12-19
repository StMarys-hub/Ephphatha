/**
 * EPHPHATHA MASTER DATABASE & REAL-TIME MULTI-USER CLOUD SYNC ENGINE
 * Google Apps Script Web App for Google Sheets (Ephphatha_Master_DB)
 *
 * Capabilities:
 *  1. User Profile & Passwordless Login: Persists user profiles and retrieves all completed reading/audio progress when logging back in.
 *  2. Multi-User Fellowship Cohort Sync: Persists cohorts, member rosters, reflection streams, and prayer requests.
 *  3. Auto-Provisioning & Self-Healing Migration: Automatically initializes all 6 relational sheets with canonical headers
 *     and automatically self-heals / fixes any legacy shifted column headers (e.g. log_id header mismatch).
 *  4. Dynamic Column Mapping: Uses header-name-based column resolution so operations never fail even if column ordering varies.
 *  5. Concurrency Protection: Uses LockService to prevent race conditions during simultaneous multi-user writes.
 *  6. Cross-Origin Support: Seamlessly handles web clients, Cloudflare Edge Worker, and local development servers.
 *
 * HOW TO DEPLOY:
 *  1. Open your Google Sheet (e.g., Ephphatha_Master_DB) or https://script.google.com
 *  2. Paste this script into Extensions > Apps Script (replace any existing code)
 *  3. Click "Deploy" > "New Deployment"
 *  4. Select type: "Web app"
 *  5. Execute as: "Me" | Who has access: "Anyone"
 *  6. Copy the Web App URL and paste it into Ephphatha Settings!
 */

const SHEET_NAMES = {
  USERS: 'Users',
  PROGRESS: 'Progress_Logs',
  COHORTS: 'Fellowship_Cohorts',
  MEMBERS: 'Cohort_Members',
  REFLECTIONS: 'Cohort_Reflections',
  PRAYERS: 'Cohort_Prayers',
  CHRISTMAS_STATS: 'Christmas_25_Stats'
};

const SHEET_HEADERS = {
  [SHEET_NAMES.USERS]: [
    'user_id',
    'display_name',
    'email_or_contact',
    'auth_method',
    'streak_days',
    'grace_shields',
    'active_cohort_code',
    'last_active_day',
    'preferred_bible_version',
    'lang_preference',
    'verse_weight',
    'show_latin_vulgate',
    'updated_at',
    'reading_start_date',
    'pin_hash'
  ],
  [SHEET_NAMES.PROGRESS]: [
    'user_id',
    'day_number',
    'completed',
    'audio_timestamp_sec',
    'updated_at'
  ],
  [SHEET_NAMES.COHORTS]: [
    'cohort_id',
    'invite_code',
    'cohort_name',
    'created_by_user_id',
    'created_at',
    'updated_at'
  ],
  [SHEET_NAMES.MEMBERS]: [
    'invite_code',
    'member_id',
    'name',
    'role',
    'current_day',
    'completed_count',
    'streak_days',
    'activity_status',
    'encouragements',
    'updated_at'
  ],
  [SHEET_NAMES.REFLECTIONS]: [
    'invite_code',
    'reflection_id',
    'author_id',
    'author_name',
    'day_number',
    'passage_ref',
    'content',
    'amen_count',
    'created_at'
  ],
  [SHEET_NAMES.PRAYERS]: [
    'invite_code',
    'prayer_id',
    'author_id',
    'author_name',
    'is_anonymous',
    'category',
    'content',
    'praying_count',
    'is_answered',
    'created_at'
  ],
  [SHEET_NAMES.CHRISTMAS_STATS]: [
    'Device ID',
    'Reader Name',
    'Device',
    'City',
    'State / Region',
    'Country',
    'Postal Code',
    'Days Done',
    'Progress (%)',
    'Completed Days',
    'Last Day Read',
    'App Mode',
    'Language',
    'Timezone',
    'Visits',
    'First Visit',
    'Last Active',
    'Focus Checks',
    'Quiz Attended',
    'Christmas Quiz Score'
  ]
};

function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  var body = null;
  if (params && params.payload) {
    if (typeof params.payload === 'string') {
      try {
        body = { action: params.action, payload: JSON.parse(params.payload) };
      } catch (_) {
        body = { action: params.action, payload: params };
      }
    } else {
      body = { action: params.action, payload: params.payload };
    }
  } else {
    body = { action: params.action, payload: params };
  }
  return handleRequest_(params, body);
}

function doPost(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  var body = null;
  if (e && e.postData && e.postData.contents) {
    try {
      body = JSON.parse(e.postData.contents);
    } catch (_) {
      try {
        body = JSON.parse(decodeURIComponent(e.postData.contents));
      } catch (err) {
        body = params;
      }
    }
  } else {
    body = params;
  }
  return handleRequest_(params, body);
}

function handleRequest_(params, body) {
  params = params || {};
  var action = String(params.action || (body && body.action) || 'ping').toLowerCase();
  var payload = body && body.payload ? body.payload : (body || params);

  try {
    var ss = getSpreadsheet_();
    ensureAllSheetsExist_(ss);

    var result = { ok: true, action: action, timestamp: new Date().toISOString() };

    switch (action) {
      case 'ping':
        result.message = 'Ephphatha Google Sheets Master DB Active (Self-Healing Schema Enabled)';
        result.spreadsheetTitle = ss.getName();
        result.spreadsheetId = ss.getId();
        break;

      case 'login':
      case 'getuser':
        result.data = handleGetUser_(ss, payload);
        break;

      case 'syncuser':
      case 'saveuser':
        result.data = handleSaveUser_(ss, payload);
        break;

      case 'syncprogress':
        result.data = handleSyncProgress_(ss, payload);
        break;

      case 'syncoutbox':
        result.data = handleSyncOutbox_(ss, payload);
        break;

      case 'getcohort':
        result.data = handleGetCohort_(ss, payload);
        break;

      case 'savecohort':
        result.data = handleSaveCohort_(ss, payload);
        break;

      case 'deletecohort':
        result.data = handleDeleteCohort_(ss, payload);
        break;

      case 'syncchristmasbeacon':
        result.data = handleSyncChristmasBeacon_(ss, payload);
        break;

      case 'getchristmasstats':
        if (!requireAdminToken_(params, body, payload)) {
          result.ok = false;
          result.error = 'Unauthorized: Admin token required';
          break;
        }
        result.data = handleGetChristmasStats_(ss);
        break;

      case 'cleanupchristmasstats':
        if (!requireAdminToken_(params, body, payload)) {
          result.ok = false;
          result.error = 'Unauthorized: Admin token required';
          break;
        }
        result.data = handleCleanupChristmasStats_(ss);
        break;

      default:
        result.ok = false;
        result.error = 'Unknown action: ' + action;
        break;
    }

    return respondJson_(result);
  } catch (error) {
    return respondJson_({
      ok: false,
      action: action,
      error: error.message || String(error),
      timestamp: new Date().toISOString()
    });
  }
}

function respondJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getSpreadsheet_() {
  try {
    return SpreadsheetApp.getActiveSpreadsheet();
  } catch (_) {
    var props = PropertiesService.getScriptProperties();
    var sheetId = props.getProperty('EPHPHATHA_SHEET_ID');
    if (sheetId) {
      return SpreadsheetApp.openById(sheetId);
    }
    throw new Error('Spreadsheet not bound. Open Google Sheet > Extensions > Apps Script.');
  }
}

/**
 * Ensures all 6 relational sheets exist and performs self-healing schema normalization
 * if obsolete or shifted headers are detected.
 */
function ensureAllSheetsExist_(ss) {
  for (var name in SHEET_HEADERS) {
    var sheet = ss.getSheetByName(name);
    var canonicalHeaders = SHEET_HEADERS[name];
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.appendRow(canonicalHeaders);
      sheet.setFrozenRows(1);
      formatHeaderRow_(sheet, canonicalHeaders.length);
    } else {
      normalizeSheetHeadersIfNeeded_(sheet, name, canonicalHeaders);
    }
  }
}

/**
 * Inspects existing headers and corrects legacy misalignment (e.g. log_id shift in Progress_Logs)
 */
function normalizeSheetHeadersIfNeeded_(sheet, sheetName, canonicalHeaders) {
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.appendRow(canonicalHeaders);
    sheet.setFrozenRows(1);
    formatHeaderRow_(sheet, canonicalHeaders.length);
    return;
  }

  var currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var firstH = String(currentHeaders[0] || '').toLowerCase().trim();

  // SELF-HEALING FIX 1: Progress_Logs has obsolete 'log_id' as column 1
  if (sheetName === SHEET_NAMES.PROGRESS) {
    if (firstH === 'log_id') {
      // Rewrite row 1 to canonical headers (user_id, day_number, completed, audio_timestamp_sec, updated_at)
      sheet.getRange(1, 1, 1, canonicalHeaders.length).setValues([canonicalHeaders]);
      // Clear legacy unused columns (6 and 7: hmac_signature, synced_at) if empty
      if (lastCol > canonicalHeaders.length) {
        var extraCols = lastCol - canonicalHeaders.length;
        sheet.getRange(1, canonicalHeaders.length + 1, 1, extraCols).clearContent();
      }
      sheet.setFrozenRows(1);
      formatHeaderRow_(sheet, canonicalHeaders.length);
      return;
    }
  }

  // SELF-HEALING FIX 2: Users sheet has older 6-column, 9-column, 13-column, or 14-column headers
  if (sheetName === SHEET_NAMES.USERS) {
    if (sheet.getMaxColumns() < canonicalHeaders.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), canonicalHeaders.length - sheet.getMaxColumns());
    }
    if (!headerExists_(currentHeaders, 'preferred_bible_version')) {
      sheet.getRange(1, 1, 1, canonicalHeaders.length).setValues([canonicalHeaders]);
      sheet.setFrozenRows(1);
      formatHeaderRow_(sheet, canonicalHeaders.length);
      sheet.getRange(2, 14, Math.max(1, sheet.getMaxRows() - 1), 2).setNumberFormat('@');
      return;
    }
    var updatedUsersHeaders = false;
    if (!headerExists_(currentHeaders, 'reading_start_date')) {
      var startDateCol = Math.max(lastCol + 1, 14);
      if (sheet.getMaxColumns() < startDateCol) {
        sheet.insertColumnsAfter(sheet.getMaxColumns(), startDateCol - sheet.getMaxColumns());
      }
      sheet.getRange(1, startDateCol).setValue('reading_start_date');
      sheet.getRange(2, startDateCol, Math.max(1, sheet.getMaxRows() - 1), 1).setNumberFormat('@');
      lastCol = startDateCol;
      updatedUsersHeaders = true;
    }
    if (!headerExists_(currentHeaders, 'pin_hash')) {
      var pinHashCol = Math.max(lastCol + 1, 15);
      if (sheet.getMaxColumns() < pinHashCol) {
        sheet.insertColumnsAfter(sheet.getMaxColumns(), pinHashCol - sheet.getMaxColumns());
      }
      sheet.getRange(1, pinHashCol).setValue('pin_hash');
      sheet.getRange(2, pinHashCol, Math.max(1, sheet.getMaxRows() - 1), 1).setNumberFormat('@');
      lastCol = pinHashCol;
      updatedUsersHeaders = true;
    }
    if (updatedUsersHeaders) {
      sheet.setFrozenRows(1);
      formatHeaderRow_(sheet, lastCol);
      return;
    }
  }

  // SELF-HEALING FIX 3: Fellowship_Cohorts has old column order (cohort_name before invite_code)
  if (sheetName === SHEET_NAMES.COHORTS) {
    var secondH = String(currentHeaders[1] || '').toLowerCase().trim();
    if (secondH === 'cohort_name') {
      sheet.getRange(1, 1, 1, canonicalHeaders.length).setValues([canonicalHeaders]);
      sheet.setFrozenRows(1);
      formatHeaderRow_(sheet, canonicalHeaders.length);
      return;
    }
  }

  // SELF-HEALING FIX 3: Christmas_25_Stats has legacy headers (13, 14, or 16 cols)
  if (sheetName === SHEET_NAMES.CHRISTMAS_STATS) {
    var needsMigration = lastCol !== canonicalHeaders.length ||
      String(currentHeaders[0] || '').trim() !== canonicalHeaders[0] ||
      String(currentHeaders[3] || '').trim() !== canonicalHeaders[3];
    if (needsMigration) {
      migrateChristmasStatsSheet_(sheet, canonicalHeaders);
      return;
    }
  }

  sheet.setFrozenRows(1);
}

/**
 * Cleanly migrates any legacy Christmas_25_Stats schema (13/14/16 cols)
 * to the clean 17-column schema with City, State / Region, Country, Postal Code.
 */
function migrateChristmasStatsSheet_(sheet, canonicalHeaders) {
  var allValues = sheet.getDataRange().getValues();
  var headerMap = {};
  if (allValues.length > 0) {
    for (var c = 0; c < allValues[0].length; c++) {
      var key = String(allValues[0][c] || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (key) headerMap[key] = c;
    }
  }

  var pick = function (row, keys, fallback) {
    for (var k = 0; k < keys.length; k++) {
      var idx = headerMap[keys[k]];
      if (idx !== undefined && row[idx] !== '' && row[idx] !== undefined && row[idx] !== null) {
        return row[idx];
      }
    }
    return fallback;
  };

  var migratedRows = [canonicalHeaders];
  for (var r = 1; r < allValues.length; r++) {
    var row = allValues[r];
    var devId = String(pick(row, ['deviceid'], '')).trim();
    if (!devId) continue;
    var daysDone = Math.max(0, Math.min(25, Number(pick(row, ['daysdone', 'completedcount'], 0)) || 0));
    var pct = Math.max(0, Math.min(100, Number(pick(row, ['progress', 'percent'], Math.round((daysDone / 25) * 100))) || 0));
    var device = String(pick(row, ['device', 'devicelabel', 'platform'], 'Unknown')).trim();
    var tz = String(pick(row, ['timezone'], 'Unknown')).trim();
    var city = String(pick(row, ['city'], '')).trim();
    var region = String(pick(row, ['stateregion', 'region', 'state'], '')).trim();
    var country = String(pick(row, ['country'], '')).trim();
    var postal = String(pick(row, ['postalcode', 'zip'], '')).trim();

    if (!city && !region && !country) {
      var legacyLoc = String(pick(row, ['location'], '')).trim();
      if (legacyLoc && legacyLoc.indexOf(',') !== -1) {
        var lp = legacyLoc.split(',').map(function (s) { return s.trim(); });
        city = lp[0] || '';
        region = lp[1] || '';
        country = lp[2] || '';
      }
    }

    migratedRows.push([
      devId,
      String(pick(row, ['readername'], 'Anonymous')).trim() || 'Anonymous',
      device,
      city,
      region,
      country,
      postal,
      daysDone,
      pct,
      String(pick(row, ['completeddays'], '')).trim(),
      Number(pick(row, ['lastdayread', 'lastopenedday'], 0)) || 0,
      String(pick(row, ['appmode', 'installmode'], 'Browser')).trim(),
      String(pick(row, ['language', 'langmode'], 'bilingual')).trim(),
      tz,
      Math.max(1, Number(pick(row, ['visits', 'visitscount'], 1)) || 1),
      String(pick(row, ['firstvisit', 'firstseenat'], new Date().toISOString())),
      String(pick(row, ['lastactive', 'lastseenat'], new Date().toISOString())),
      Math.max(0, Math.min(25, Number(pick(row, ['focuschecks', 'focuscheckscount'], 0)) || 0)),
      String(pick(row, ['quizattended'], 'No')).trim() || 'No',
      String(pick(row, ['christmasquizscore', 'yaldaquizscore', 'quizscore'], '')).trim()
    ]);
  }

  sheet.clearContents();
  sheet.getRange(1, 1, migratedRows.length, canonicalHeaders.length).setValues(migratedRows);
  sheet.setFrozenRows(1);
  formatHeaderRow_(sheet, canonicalHeaders.length);
  try {
    sheet.autoResizeColumns(1, canonicalHeaders.length);
  } catch (_) {}
}

function headerExists_(headers, name) {
  var target = name.toLowerCase().replace(/[\s_-]+/g, '');
  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i] || '').toLowerCase().replace(/[\s_-]+/g, '');
    if (h === target) return true;
  }
  return false;
}

function formatHeaderRow_(sheet, colCount) {
  try {
    var range = sheet.getRange(1, 1, 1, colCount);
    range.setFontWeight('bold');
    range.setBackground('#1e293b');
    range.setFontColor('#f8fafc');
  } catch (_) {}
}

/**
 * Builds a 0-based column index map for any sheet's row 1 headers.
 */
function getColumnMap_(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var clean = String(headers[i] || '').toLowerCase().trim().replace(/[\s_-]+/g, '_');
    if (clean) map[clean] = i;
  }
  return map;
}

function getColVal_(row, map, candidates, fallback) {
  for (var i = 0; i < candidates.length; i++) {
    var idx = map[candidates[i]];
    if (idx !== undefined && row[idx] !== undefined && row[idx] !== '') {
      return row[idx];
    }
  }
  return fallback;
}

function setColVal_(rowArr, map, candidates, value) {
  for (var i = 0; i < candidates.length; i++) {
    var idx = map[candidates[i]];
    if (idx !== undefined) {
      while (rowArr.length <= idx) {
        rowArr.push('');
      }
      rowArr[idx] = value;
      return idx;
    }
  }
  return -1;
}

function constantTimeEquals_(a, b) {
  var sa = String(a === undefined || a === null ? '' : a);
  var sb = String(b === undefined || b === null ? '' : b);
  var maxLen = Math.max(sa.length, sb.length);
  var diff = sa.length ^ sb.length;
  for (var i = 0; i < maxLen; i++) {
    var ca = i < sa.length ? sa.charCodeAt(i) : 0;
    var cb = i < sb.length ? sb.charCodeAt(i) : 0;
    diff |= (ca ^ cb);
  }
  return diff === 0;
}

function requireAdminToken_(params, body, payload) {
  var props = PropertiesService.getScriptProperties();
  var expected = String(props.getProperty('EPHPHATHA_ADMIN_TOKEN') || '').trim();
  if (!expected) {
    return false;
  }
  var provided = '';
  if (params && (params.adminToken || params.token)) {
    provided = params.adminToken || params.token;
  } else if (payload && (payload.adminToken || payload.token)) {
    provided = payload.adminToken || payload.token;
  } else if (body && (body.adminToken || body.token)) {
    provided = body.adminToken || body.token;
  }
  provided = String(provided || '').trim();
  if (!provided) {
    return false;
  }
  return constantTimeEquals_(provided, expected);
}

/**
 * 1. RETRIEVE USER PROFILE, COMPLETE PROGRESS MAP & ACTIVE COHORT
 */
function handleGetUser_(ss, payload) {
  var queryId = String(payload.userId || payload.user_id || payload.id || '').trim();
  var queryEmail = String(payload.email || payload.email_or_contact || payload.contact || '').trim().toLowerCase();
  var queryPinHash = String(payload.pinHash || payload.pin_hash || '').trim().toLowerCase();
  var queryName = String(payload.displayName || payload.name || '').trim().toLowerCase();

  if (!queryId && !queryEmail && !queryName) {
    throw new Error('Missing userId, email, or displayName for user lookup');
  }

  var usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
  var usersData = usersSheet.getDataRange().getValues();
  var uMap = getColumnMap_(usersSheet);
  var matchedRow = null;

  // 1. Primary lookup: exact userId match
  if (queryId) {
    for (var i = 1; i < usersData.length; i++) {
      var rId = String(getColVal_(usersData[i], uMap, ['user_id', 'userid', 'id'], '')).trim();
      if (rId && rId === queryId) {
        matchedRow = usersData[i];
        break;
      }
    }
  }

  // 2. Cross-device fallback on queryId miss: email (+ pinHash verification if row has pin_hash)
  if (!matchedRow && queryEmail) {
    for (var e = 1; e < usersData.length; e++) {
      var eRow = usersData[e];
      var rEmail = String(getColVal_(eRow, uMap, ['email_or_contact', 'email', 'contact'], '')).trim().toLowerCase();
      if (rEmail && rEmail === queryEmail) {
        var ePinHash = String(getColVal_(eRow, uMap, ['pin_hash', 'pinhash'], '')).trim().toLowerCase();
        if (ePinHash) {
          if (!queryPinHash || !constantTimeEquals_(queryPinHash, ePinHash)) {
            return { found: false, user: null, progressMap: {}, completedCount: 0, authError: 'Invalid PIN' };
          }
        }
        matchedRow = eRow;
        break;
      }
    }
  }

  // 3. Cross-device fallback: displayName + pinHash (only when row has matching pin_hash and match is unique)
  if (!matchedRow && queryName && queryPinHash) {
    var pinMatches = [];
    for (var pIdx = 1; pIdx < usersData.length; pIdx++) {
      var pRowCandidate = usersData[pIdx];
      var pName = String(getColVal_(pRowCandidate, uMap, ['display_name', 'name', 'user_name'], '')).trim().toLowerCase();
      var pHash = String(getColVal_(pRowCandidate, uMap, ['pin_hash', 'pinhash'], '')).trim().toLowerCase();
      if (pName === queryName && pHash && constantTimeEquals_(queryPinHash, pHash)) {
        pinMatches.push(pRowCandidate);
      }
    }
    if (pinMatches.length === 1) {
      matchedRow = pinMatches[0];
    } else if (pinMatches.length > 1) {
      return { found: false, user: null, progressMap: {}, completedCount: 0, ambiguous: true };
    }
  }

  // 4. Legacy displayName-only orphan fallback: ONLY when !queryEmail && !queryPinHash
  //    AND queryName is not a default/placeholder name
  //    AND row has NO user_id, NO email_or_contact, NO pin_hash AND match is strictly unique.
  if (!matchedRow && !queryEmail && !queryPinHash && queryName && queryName !== 'ephphatha pilgrim' && queryName !== 'pilgrim') {
    var legacyMatches = [];
    for (var l = 1; l < usersData.length; l++) {
      var lRow = usersData[l];
      var lId = String(getColVal_(lRow, uMap, ['user_id', 'userid', 'id'], '')).trim();
      var lEmail = String(getColVal_(lRow, uMap, ['email_or_contact', 'email', 'contact'], '')).trim().toLowerCase();
      var lPinHash = String(getColVal_(lRow, uMap, ['pin_hash', 'pinhash'], '')).trim().toLowerCase();
      var lName = String(getColVal_(lRow, uMap, ['display_name', 'name', 'user_name'], '')).trim().toLowerCase();
      if (!lId && !lEmail && !lPinHash && lName === queryName) {
        legacyMatches.push(lRow);
      }
    }
    if (legacyMatches.length === 1) {
      matchedRow = legacyMatches[0];
    } else if (legacyMatches.length > 1) {
      return { found: false, user: null, progressMap: {}, completedCount: 0, ambiguous: true };
    }
  }

  if (!matchedRow) {
    return { found: false, user: null, progressMap: {}, completedCount: 0 };
  }

  var matchedUserId = String(getColVal_(matchedRow, uMap, ['user_id', 'userid', 'id'], '')).trim();
  var userRow = {
    userId: matchedUserId,
    displayName: String(getColVal_(matchedRow, uMap, ['display_name', 'name'], 'Pilgrim')),
    email: String(getColVal_(matchedRow, uMap, ['email_or_contact', 'email', 'contact'], '')),
    authMethod: String(getColVal_(matchedRow, uMap, ['auth_method', 'auth'], 'WebAuthn / Passkey')),
    streakDays: Number(getColVal_(matchedRow, uMap, ['streak_days', 'streak'], 0)),
    graceShields: Number(getColVal_(matchedRow, uMap, ['grace_shields', 'shields'], 2)),
    activeCohortCode: String(getColVal_(matchedRow, uMap, ['active_cohort_code', 'cohort_code'], '')),
    lastActiveDay: Number(getColVal_(matchedRow, uMap, ['last_active_day', 'last_day'], 1)),
    preferredBibleVersion: String(getColVal_(matchedRow, uMap, ['preferred_bible_version', 'bible_version'], 'POC')),
    langPreference: String(getColVal_(matchedRow, uMap, ['lang_preference', 'language'], 'bilingual')),
    verseWeight: String(getColVal_(matchedRow, uMap, ['verse_weight', 'font_weight'], 'strong')),
    showLatinVulgate: Boolean(getColVal_(matchedRow, uMap, ['show_latin_vulgate', 'latin'], false)),
    updatedAt: String(getColVal_(matchedRow, uMap, ['updated_at', 'timestamp'], '')),
    readingStartDate: sanitizeIsoDateCell_(getColVal_(matchedRow, uMap, ['reading_start_date', 'start_date'], ''), ss.getSpreadsheetTimeZone())
  };

  // Retrieve user progress logs using named column resolver
  var progressSheet = ss.getSheetByName(SHEET_NAMES.PROGRESS);
  var progData = progressSheet.getDataRange().getValues();
  var pMap = getColumnMap_(progressSheet);
  var progressMap = {};
  var completedCount = 0;

  for (var j = 1; j < progData.length; j++) {
    var pRow = progData[j];
    var pUserId = String(getColVal_(pRow, pMap, ['user_id', 'userid'], '')).trim();

    if (userRow.userId && pUserId === userRow.userId) {
      var dayNum = Number(getColVal_(pRow, pMap, ['day_number', 'day', 'day_no'], 0));
      var isCompleted = Boolean(getColVal_(pRow, pMap, ['completed', 'is_completed', 'done'], false));

      if (dayNum >= 1 && dayNum <= 365) {
        progressMap[String(dayNum)] = {
          id: String(dayNum),
          dayNumber: dayNum,
          completed: isCompleted,
          audioTimestampSec: Number(getColVal_(pRow, pMap, ['audio_timestamp_sec', 'audio_timestamp', 'audio_sec'], 0)),
          updatedAt: String(getColVal_(pRow, pMap, ['updated_at', 'synced_at', 'timestamp'], ''))
        };
        if (isCompleted) completedCount++;
      }
    }
  }

  // Retrieve active cohort if assigned
  var cohort = null;
  if (userRow.activeCohortCode) {
    try {
      cohort = handleGetCohort_(ss, { inviteCode: userRow.activeCohortCode }).cohort;
    } catch (_) { /* ignore */ }
  }

  return {
    found: true,
    user: userRow,
    progressMap: progressMap,
    completedCount: completedCount,
    cohort: cohort
  };
}

/**
 * 2. SAVE / UPDATE USER PROFILE & PROGRESS LOGS (Lock-free inner helper + locked public entrypoint)
 */
function saveUserUnlocked_(ss, payload) {
  var user = payload.user || payload;
  var providedUserId = String(user.userId || user.user_id || user.id || '').trim();
  var rawProvidedName = String(user.displayName || user.name || '').trim();
  var rawNameLower = rawProvidedName.toLowerCase();
  var hasExplicitName = Boolean(rawProvidedName) && rawNameLower !== 'ephphatha pilgrim' && rawNameLower !== 'pilgrim';
  var displayName = rawProvidedName || 'Ephphatha Pilgrim';
  var cleanEmail = String(
    user.email !== undefined
      ? user.email
      : (user.email_or_contact !== undefined ? user.email_or_contact : (user.contact || ''))
  ).trim().toLowerCase();
  var incomingPinHash = String(
    user.pinHash !== undefined ? user.pinHash : (user.pin_hash || '')
  ).trim().toLowerCase();
  var userId = providedUserId || ('pilgrim_' + Math.random().toString(36).slice(2, 10));

  var usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
  var usersData = usersSheet.getDataRange().getValues();
  var uMap = getColumnMap_(usersSheet);
  var foundIndex = -1;

  // 1. Primary match by userId
  if (providedUserId) {
    for (var i = 1; i < usersData.length; i++) {
      var rId = String(getColVal_(usersData[i], uMap, ['user_id', 'userid', 'id'], '')).trim();
      if (rId && rId === providedUserId) {
        foundIndex = i + 1;
        userId = rId;
        break;
      }
    }
  }

  // 2. If !providedUserId, match verified email (+ pinHash if row has pin_hash)
  if (foundIndex < 0 && !providedUserId && cleanEmail) {
    for (var e = 1; e < usersData.length; e++) {
      var eRow = usersData[e];
      var rEmail = String(getColVal_(eRow, uMap, ['email_or_contact', 'email', 'contact'], '')).trim().toLowerCase();
      if (rEmail && rEmail === cleanEmail) {
        var ePinHash = String(getColVal_(eRow, uMap, ['pin_hash', 'pinhash'], '')).trim().toLowerCase();
        if (ePinHash && (!incomingPinHash || !constantTimeEquals_(incomingPinHash, ePinHash))) {
          throw new Error('Unauthorized: Invalid PIN for existing email account');
        }
        var existingId = String(getColVal_(eRow, uMap, ['user_id', 'userid', 'id'], '')).trim();
        foundIndex = e + 1;
        if (existingId) userId = existingId;
        break;
      }
    }
  }

  // 3. Legacy displayName-only orphan claim: ONLY if explicit non-default name, NO email/pinHash, AND row has no id/email/pin_hash AND unique
  if (foundIndex < 0 && hasExplicitName && !cleanEmail && !incomingPinHash) {
    var legacyIndices = [];
    var targetNameLower = rawProvidedName.toLowerCase();
    for (var l = 1; l < usersData.length; l++) {
      var lRow = usersData[l];
      var lId = String(getColVal_(lRow, uMap, ['user_id', 'userid', 'id'], '')).trim();
      var lEmail = String(getColVal_(lRow, uMap, ['email_or_contact', 'email', 'contact'], '')).trim().toLowerCase();
      var lPinHash = String(getColVal_(lRow, uMap, ['pin_hash', 'pinhash'], '')).trim().toLowerCase();
      var lName = String(getColVal_(lRow, uMap, ['display_name', 'name', 'user_name'], '')).trim().toLowerCase();
      if (!lId && !lEmail && !lPinHash && lName === targetNameLower) {
        legacyIndices.push(l + 1);
      }
    }
    if (legacyIndices.length === 1) {
      foundIndex = legacyIndices[0];
    }
  }

  var nowIso = new Date().toISOString();
  var sheetTz = ss.getSpreadsheetTimeZone();
  var sheetWidth = Math.max(usersSheet.getLastColumn(), SHEET_HEADERS[SHEET_NAMES.USERS].length);
  var startDateColIdx = uMap['reading_start_date'] !== undefined ? uMap['reading_start_date'] : uMap['start_date'];
  var pinHashColIdx = uMap['pin_hash'] !== undefined ? uMap['pin_hash'] : uMap['pinhash'];

  if (foundIndex > 0) {
    var existingRow = usersData[foundIndex - 1];
    var updatedRow = existingRow.slice();
    while (updatedRow.length < sheetWidth) updatedRow.push('');

    var finalName = String(rawProvidedName || getColVal_(existingRow, uMap, ['display_name', 'name'], displayName)).trim();
    var finalEmail = user.email !== undefined
      ? String(user.email).trim()
      : String(getColVal_(existingRow, uMap, ['email_or_contact', 'email', 'contact'], ''));
    var finalAuth = user.authMethod || getColVal_(existingRow, uMap, ['auth_method', 'auth'], 'WebAuthn / Passkey');
    var finalStreak = user.streakDays !== undefined ? Number(user.streakDays) : Number(getColVal_(existingRow, uMap, ['streak_days', 'streak'], 0));
    var finalShields = user.graceShields !== undefined ? Number(user.graceShields) : Number(getColVal_(existingRow, uMap, ['grace_shields'], 2));
    var finalCohort = user.activeCohortCode !== undefined ? String(user.activeCohortCode).toUpperCase().trim() : String(getColVal_(existingRow, uMap, ['active_cohort_code', 'cohort_code'], ''));
    var finalDay = user.lastActiveDay !== undefined ? Number(user.lastActiveDay) : Number(getColVal_(existingRow, uMap, ['last_active_day', 'last_day'], 1));
    var finalVersion = user.preferredBibleVersion || getColVal_(existingRow, uMap, ['preferred_bible_version', 'bible_version'], 'POC');
    var finalLang = user.langPreference || getColVal_(existingRow, uMap, ['lang_preference', 'language'], 'bilingual');
    var finalWeight = user.verseWeight || getColVal_(existingRow, uMap, ['verse_weight', 'font_weight'], 'strong');
    var finalLatin = user.showLatinVulgate !== undefined ? Boolean(user.showLatinVulgate) : Boolean(getColVal_(existingRow, uMap, ['show_latin_vulgate', 'latin'], false));
    var finalStartDate = user.readingStartDate !== undefined
      ? sanitizeIsoDateCell_(user.readingStartDate, sheetTz)
      : sanitizeIsoDateCell_(getColVal_(existingRow, uMap, ['reading_start_date', 'start_date'], ''), sheetTz);
    var existingPinHash = String(getColVal_(existingRow, uMap, ['pin_hash', 'pinhash'], '')).trim().toLowerCase();
    var finalPinHash = incomingPinHash || existingPinHash;

    displayName = finalName;
    setColVal_(updatedRow, uMap, ['user_id', 'userid', 'id'], userId);
    setColVal_(updatedRow, uMap, ['display_name', 'name', 'user_name'], finalName);
    setColVal_(updatedRow, uMap, ['email_or_contact', 'email', 'contact'], finalEmail);
    setColVal_(updatedRow, uMap, ['auth_method', 'auth'], finalAuth);
    setColVal_(updatedRow, uMap, ['streak_days', 'streak'], finalStreak);
    setColVal_(updatedRow, uMap, ['grace_shields', 'shields'], finalShields);
    setColVal_(updatedRow, uMap, ['active_cohort_code', 'cohort_code'], finalCohort);
    setColVal_(updatedRow, uMap, ['last_active_day', 'last_day'], finalDay);
    setColVal_(updatedRow, uMap, ['preferred_bible_version', 'bible_version'], finalVersion);
    setColVal_(updatedRow, uMap, ['lang_preference', 'language'], finalLang);
    setColVal_(updatedRow, uMap, ['verse_weight', 'font_weight'], finalWeight);
    setColVal_(updatedRow, uMap, ['show_latin_vulgate', 'latin'], finalLatin);
    setColVal_(updatedRow, uMap, ['updated_at', 'timestamp'], nowIso);
    setColVal_(updatedRow, uMap, ['reading_start_date', 'start_date'], finalStartDate);
    setColVal_(updatedRow, uMap, ['pin_hash', 'pinhash'], finalPinHash);

    if (startDateColIdx !== undefined) usersSheet.getRange(foundIndex, startDateColIdx + 1).setNumberFormat('@');
    if (pinHashColIdx !== undefined) usersSheet.getRange(foundIndex, pinHashColIdx + 1).setNumberFormat('@');
    usersSheet.getRange(foundIndex, 1, 1, updatedRow.length).setValues([updatedRow]);
  } else {
    var newRow = [];
    for (var w = 0; w < sheetWidth; w++) newRow.push('');
    setColVal_(newRow, uMap, ['user_id', 'userid', 'id'], userId);
    setColVal_(newRow, uMap, ['display_name', 'name', 'user_name'], displayName);
    setColVal_(newRow, uMap, ['email_or_contact', 'email', 'contact'], String(user.email || '').trim());
    setColVal_(newRow, uMap, ['auth_method', 'auth'], String(user.authMethod || 'WebAuthn / Passkey'));
    setColVal_(newRow, uMap, ['streak_days', 'streak'], Number(user.streakDays || 0));
    setColVal_(newRow, uMap, ['grace_shields', 'shields'], Number(user.graceShields !== undefined ? user.graceShields : 2));
    setColVal_(newRow, uMap, ['active_cohort_code', 'cohort_code'], String(user.activeCohortCode || '').toUpperCase().trim());
    setColVal_(newRow, uMap, ['last_active_day', 'last_day'], Number(user.lastActiveDay || 1));
    setColVal_(newRow, uMap, ['preferred_bible_version', 'bible_version'], String(user.preferredBibleVersion || 'POC'));
    setColVal_(newRow, uMap, ['lang_preference', 'language'], String(user.langPreference || 'bilingual'));
    setColVal_(newRow, uMap, ['verse_weight', 'font_weight'], String(user.verseWeight || 'strong'));
    setColVal_(newRow, uMap, ['show_latin_vulgate', 'latin'], Boolean(user.showLatinVulgate));
    setColVal_(newRow, uMap, ['updated_at', 'timestamp'], nowIso);
    setColVal_(newRow, uMap, ['reading_start_date', 'start_date'], sanitizeIsoDateCell_(user.readingStartDate, sheetTz));
    setColVal_(newRow, uMap, ['pin_hash', 'pinhash'], incomingPinHash);

    var nextRowIdx = usersSheet.getLastRow() + 1;
    if (startDateColIdx !== undefined) usersSheet.getRange(nextRowIdx, startDateColIdx + 1).setNumberFormat('@');
    if (pinHashColIdx !== undefined) usersSheet.getRange(nextRowIdx, pinHashColIdx + 1).setNumberFormat('@');
    usersSheet.getRange(nextRowIdx, 1, 1, newRow.length).setValues([newRow]);
  }

  // Save progress records if provided
  var progressRecords = payload.progress || payload.progressMap || payload.progressList;
  var savedProgressCount = 0;

  if (progressRecords) {
    var list = Array.isArray(progressRecords) ? progressRecords : Object.values(progressRecords);
    var progressSheet = ss.getSheetByName(SHEET_NAMES.PROGRESS);
    var pData = progressSheet.getDataRange().getValues();
    var pMap = getColumnMap_(progressSheet);
    var pWidth = Math.max(progressSheet.getLastColumn(), SHEET_HEADERS[SHEET_NAMES.PROGRESS].length);
    var pIndexMap = {};

    for (var p = 1; p < pData.length; p++) {
      var rUser = String(getColVal_(pData[p], pMap, ['user_id', 'userid'], '')).trim();
      if (rUser === userId) {
        var dNumStr = String(getColVal_(pData[p], pMap, ['day_number', 'day', 'day_no'], ''));
        pIndexMap[dNumStr] = p + 1; // 1-based row index
      }
    }

    list.forEach(function(item) {
      var dNum = Number(item.dayNumber || item.day || item.id);
      if (dNum >= 1 && dNum <= 365) {
        var isDone = Boolean(item.completed);
        var audioSec = Number(item.audioTimestampSec || 0);
        var existingPIdx = pIndexMap[String(dNum)];
        var pRow = existingPIdx && pData[existingPIdx - 1] ? pData[existingPIdx - 1].slice() : [];
        while (pRow.length < pWidth) pRow.push('');
        setColVal_(pRow, pMap, ['user_id', 'userid'], userId);
        setColVal_(pRow, pMap, ['day_number', 'day', 'day_no'], dNum);
        setColVal_(pRow, pMap, ['completed', 'is_completed', 'done'], isDone);
        setColVal_(pRow, pMap, ['audio_timestamp_sec', 'audio_timestamp', 'audio_sec'], audioSec);
        setColVal_(pRow, pMap, ['updated_at', 'synced_at', 'timestamp'], item.updatedAt || nowIso);

        if (existingPIdx) {
          progressSheet.getRange(existingPIdx, 1, 1, pRow.length).setValues([pRow]);
        } else {
          progressSheet.appendRow(pRow);
          pIndexMap[String(dNum)] = progressSheet.getLastRow();
        }
        savedProgressCount++;
      }
    });
  }

  return {
    userId: userId,
    displayName: displayName,
    activeCohortCode: user.activeCohortCode || '',
    savedProgressCount: savedProgressCount,
    updatedAt: nowIso
  };
}

function handleSaveUser_(ss, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return saveUserUnlocked_(ss, payload);
  } finally {
    lock.releaseLock();
  }
}

/**
 * 3. QUICK PROGRESS SYNC: User + Active Cohort Member Row (Lock-free helper + locked entrypoint)
 */
function syncProgressUnlocked_(ss, payload) {
  var userId = String(payload.userId || payload.user_id || '').trim();
  var dayNum = Number(payload.dayNumber || payload.day_number || payload.day || 1);
  var completed = Boolean(payload.completed);
  var audioSec = Number(payload.audioTimestampSec || payload.audio_timestamp_sec || 0);
  var inviteCode = String(payload.inviteCode || payload.activeCohortCode || '').toUpperCase().trim();

  if (userId) {
    saveUserUnlocked_(ss, {
      userId: userId,
      progress: [{ dayNumber: dayNum, completed: completed, audioTimestampSec: audioSec }]
    });
  }

  if (inviteCode && payload.memberMetrics) {
    try {
      var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
      var memData = membersSheet.getDataRange().getValues();
      var mMap = getColumnMap_(membersSheet);
      var mWidth = Math.max(membersSheet.getLastColumn(), SHEET_HEADERS[SHEET_NAMES.MEMBERS].length);

      for (var m = 1; m < memData.length; m++) {
        var rInvite = String(getColVal_(memData[m], mMap, ['invite_code', 'code'], '')).toUpperCase().trim();
        var rMemberId = String(getColVal_(memData[m], mMap, ['member_id', 'id'], '')).trim();

        if (rInvite === inviteCode && rMemberId === userId) {
          var updatedRow = memData[m].slice();
          while (updatedRow.length < mWidth) updatedRow.push('');
          var existingName = String(getColVal_(memData[m], mMap, ['name', 'display_name'], 'Pilgrim'));
          var existingRole = String(getColVal_(memData[m], mMap, ['role'], 'Pilgrim Member'));
          var existingEncouragements = Number(getColVal_(memData[m], mMap, ['encouragements'], 0));

          setColVal_(updatedRow, mMap, ['invite_code', 'code'], inviteCode);
          setColVal_(updatedRow, mMap, ['member_id', 'id'], userId);
          setColVal_(updatedRow, mMap, ['name', 'display_name'], String(payload.memberMetrics.name || existingName));
          setColVal_(updatedRow, mMap, ['role'], String(payload.memberMetrics.role || existingRole));
          setColVal_(updatedRow, mMap, ['current_day', 'day'], Number(payload.memberMetrics.currentDay || dayNum));
          setColVal_(updatedRow, mMap, ['completed_count', 'completed'], Number(payload.memberMetrics.completedDaysCount || 0));
          setColVal_(updatedRow, mMap, ['streak_days', 'streak'], Number(payload.memberMetrics.streakDays || 0));
          setColVal_(updatedRow, mMap, ['activity_status', 'status'], String(payload.memberMetrics.activityStatus || 'Active Pilgrim'));
          setColVal_(updatedRow, mMap, ['encouragements'], existingEncouragements);
          setColVal_(updatedRow, mMap, ['updated_at'], new Date().toISOString());

          membersSheet.getRange(m + 1, 1, 1, updatedRow.length).setValues([updatedRow]);
          break;
        }
      }
    } catch (_) { /* ignore member metrics sync failure */ }
  }

  return { ok: true, dayNumber: dayNum, completed: completed, audioTimestampSec: audioSec };
}

function handleSyncProgress_(ss, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return syncProgressUnlocked_(ss, payload);
  } finally {
    lock.releaseLock();
  }
}

/**
 * 4. GET COHORT WITH ALL MEMBERS, REFLECTIONS, AND PRAYERS
 */
function handleGetCohort_(ss, payload) {
  var inviteCode = String(payload.inviteCode || payload.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
  if (!inviteCode) {
    throw new Error('Missing cohort inviteCode');
  }

  var cohortsSheet = ss.getSheetByName(SHEET_NAMES.COHORTS);
  var cohortsData = cohortsSheet.getDataRange().getValues();
  var cMap = getColumnMap_(cohortsSheet);
  var cohortRow = null;

  for (var i = 1; i < cohortsData.length; i++) {
    var rCode = String(getColVal_(cohortsData[i], cMap, ['invite_code', 'code'], '')).toUpperCase().trim();
    if (rCode === inviteCode) {
      cohortRow = {
        id: String(getColVal_(cohortsData[i], cMap, ['cohort_id', 'id'], 'cohort_' + inviteCode)),
        inviteCode: inviteCode,
        cohortName: String(getColVal_(cohortsData[i], cMap, ['cohort_name', 'name'], 'Fellowship Cohort ' + inviteCode)),
        createdByMemberId: String(getColVal_(cohortsData[i], cMap, ['created_by_user_id', 'created_by'], '')),
        createdAt: String(getColVal_(cohortsData[i], cMap, ['created_at', 'created'], '')),
        updatedAt: String(getColVal_(cohortsData[i], cMap, ['updated_at', 'updated'], ''))
      };
      break;
    }
  }

  if (!cohortRow) {
    return { found: false, cohort: null };
  }

  // Load Members
  var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
  var memData = membersSheet.getDataRange().getValues();
  var mMap = getColumnMap_(membersSheet);
  var members = [];

  for (var m = 1; m < memData.length; m++) {
    var mCode = String(getColVal_(memData[m], mMap, ['invite_code', 'code'], '')).toUpperCase().trim();
    if (mCode === inviteCode) {
      members.push({
        id: String(getColVal_(memData[m], mMap, ['member_id', 'id'], '')),
        name: String(getColVal_(memData[m], mMap, ['name', 'display_name'], 'Pilgrim')),
        role: String(getColVal_(memData[m], mMap, ['role'], 'Pilgrim Member')),
        currentDay: Number(getColVal_(memData[m], mMap, ['current_day', 'day'], 1)),
        completedDaysCount: Number(getColVal_(memData[m], mMap, ['completed_count', 'completed'], 0)),
        streakDays: Number(getColVal_(memData[m], mMap, ['streak_days', 'streak'], 0)),
        activityStatus: String(getColVal_(memData[m], mMap, ['activity_status', 'status'], 'Active Pilgrim')),
        encouragements: Number(getColVal_(memData[m], mMap, ['encouragements'], 0)),
        updatedAt: String(getColVal_(memData[m], mMap, ['updated_at'], ''))
      });
    }
  }

  // Load Reflections
  var reflectionsSheet = ss.getSheetByName(SHEET_NAMES.REFLECTIONS);
  var refData = reflectionsSheet.getDataRange().getValues();
  var rMap = getColumnMap_(reflectionsSheet);
  var reflections = [];

  for (var r = 1; r < refData.length; r++) {
    var rInvite = String(getColVal_(refData[r], rMap, ['invite_code', 'code'], '')).toUpperCase().trim();
    if (rInvite === inviteCode) {
      reflections.push({
        id: String(getColVal_(refData[r], rMap, ['reflection_id', 'id'], '')),
        authorId: String(getColVal_(refData[r], rMap, ['author_id'], '')),
        authorName: String(getColVal_(refData[r], rMap, ['author_name', 'name'], 'Pilgrim')),
        dayNumber: Number(getColVal_(refData[r], rMap, ['day_number', 'day'], 1)),
        passageRef: String(getColVal_(refData[r], rMap, ['passage_ref', 'ref'], '')),
        content: String(getColVal_(refData[r], rMap, ['content', 'text'], '')),
        amenCount: Number(getColVal_(refData[r], rMap, ['amen_count', 'amens'], 0)),
        createdAt: String(getColVal_(refData[r], rMap, ['created_at'], ''))
      });
    }
  }
  reflections.sort(function(a, b) { return (b.createdAt || '').localeCompare(a.createdAt || ''); });

  // Load Prayers
  var prayersSheet = ss.getSheetByName(SHEET_NAMES.PRAYERS);
  var prayData = prayersSheet.getDataRange().getValues();
  var prMap = getColumnMap_(prayersSheet);
  var prayers = [];

  for (var p = 1; p < prayData.length; p++) {
    var pInvite = String(getColVal_(prayData[p], prMap, ['invite_code', 'code'], '')).toUpperCase().trim();
    if (pInvite === inviteCode) {
      prayers.push({
        id: String(getColVal_(prayData[p], prMap, ['prayer_id', 'id'], '')),
        authorId: String(getColVal_(prayData[p], prMap, ['author_id'], '')),
        authorName: String(getColVal_(prayData[p], prMap, ['author_name', 'name'], 'Pilgrim')),
        isAnonymous: Boolean(getColVal_(prayData[p], prMap, ['is_anonymous', 'anonymous'], false)),
        category: String(getColVal_(prayData[p], prMap, ['category'], 'General Petition')),
        content: String(getColVal_(prayData[p], prMap, ['content', 'text'], '')),
        prayingCount: Number(getColVal_(prayData[p], prMap, ['praying_count', 'prayers'], 0)),
        isAnswered: Boolean(getColVal_(prayData[p], prMap, ['is_answered', 'answered'], false)),
        createdAt: String(getColVal_(prayData[p], prMap, ['created_at'], ''))
      });
    }
  }
  prayers.sort(function(a, b) { return (b.createdAt || '').localeCompare(a.createdAt || ''); });

  cohortRow.schemaVersion = 3;
  cohortRow.members = members;
  cohortRow.reflections = reflections;
  cohortRow.prayers = prayers;

  return { found: true, cohort: cohortRow };
}

/**
 * 5. SAVE / UPSERT COHORT & MULTI-USER UPDATES (Lock-free helper + locked entrypoint)
 */
function saveCohortUnlocked_(ss, payload) {
  var cohort = payload.cohort || payload;
  var inviteCode = String(cohort.inviteCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
  if (!inviteCode) {
    throw new Error('Missing cohort inviteCode');
  }

  var nowIso = new Date().toISOString();
  var cohortsSheet = ss.getSheetByName(SHEET_NAMES.COHORTS);
  var cohortsData = cohortsSheet.getDataRange().getValues();
  var cMap = getColumnMap_(cohortsSheet);
  var cohortIndex = -1;

  for (var i = 1; i < cohortsData.length; i++) {
    var rCode = String(getColVal_(cohortsData[i], cMap, ['invite_code', 'code'], '')).toUpperCase().trim();
    if (rCode === inviteCode) {
      cohortIndex = i + 1;
      break;
    }
  }

  var cohortRow = [
    cohort.id || ('cohort_' + inviteCode),
    inviteCode,
    cohort.cohortName || ('Fellowship Cohort ' + inviteCode),
    cohort.createdByMemberId || '',
    cohort.createdAt || nowIso,
    nowIso
  ];

  if (cohortIndex > 0) {
    cohortsSheet.getRange(cohortIndex, 1, 1, cohortRow.length).setValues([cohortRow]);
  } else {
    cohortsSheet.appendRow(cohortRow);
  }

  // Upsert Members (header-mapped via mMap so reordered columns are never corrupted)
  if (Array.isArray(cohort.members)) {
    var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
    var memData = membersSheet.getDataRange().getValues();
    var mMap = getColumnMap_(membersSheet);
    var mWidth = Math.max(membersSheet.getLastColumn(), SHEET_HEADERS[SHEET_NAMES.MEMBERS].length);
    var memIndexMap = {};

    for (var m = 1; m < memData.length; m++) {
      var mInvite = String(getColVal_(memData[m], mMap, ['invite_code', 'code'], '')).toUpperCase().trim();
      if (mInvite === inviteCode) {
        var mId = String(getColVal_(memData[m], mMap, ['member_id', 'id'], ''));
        memIndexMap[mId] = m + 1;
      }
    }

    cohort.members.forEach(function(member) {
      var mId = String(member.id);
      var existingIdx = memIndexMap[mId];
      var existingMRow = existingIdx && memData[existingIdx - 1] ? memData[existingIdx - 1] : null;
      var mRow = existingMRow ? existingMRow.slice() : [];
      while (mRow.length < mWidth) mRow.push('');

      var existingEnc = existingMRow ? Number(getColVal_(existingMRow, mMap, ['encouragements'], 0)) : 0;
      var finalEnc = member.encouragements !== undefined ? Number(member.encouragements || 0) : existingEnc;

      setColVal_(mRow, mMap, ['invite_code', 'code'], inviteCode);
      setColVal_(mRow, mMap, ['member_id', 'id'], mId);
      setColVal_(mRow, mMap, ['name', 'display_name'], String(member.name || 'Pilgrim'));
      setColVal_(mRow, mMap, ['role'], String(member.role || 'Pilgrim Member'));
      setColVal_(mRow, mMap, ['current_day', 'day'], Number(member.currentDay || 1));
      setColVal_(mRow, mMap, ['completed_count', 'completed'], Number(member.completedDaysCount || 0));
      setColVal_(mRow, mMap, ['streak_days', 'streak'], Number(member.streakDays || 0));
      setColVal_(mRow, mMap, ['activity_status', 'status'], String(member.activityStatus || 'Active Pilgrim'));
      setColVal_(mRow, mMap, ['encouragements'], finalEnc);
      setColVal_(mRow, mMap, ['updated_at'], member.updatedAt || nowIso);

      if (existingIdx) {
        membersSheet.getRange(existingIdx, 1, 1, mRow.length).setValues([mRow]);
      } else {
        membersSheet.appendRow(mRow);
        memIndexMap[mId] = membersSheet.getLastRow();
      }
    });

    // Remove departed members recorded in removedMemberIds (bottom-up deletion)
    if (cohort.removedMemberIds && typeof cohort.removedMemberIds === 'object') {
      var activeIdSet = {};
      cohort.members.forEach(function(member) { activeIdSet[String(member.id)] = true; });
      var freshMemData = membersSheet.getDataRange().getValues();
      for (var rm = freshMemData.length - 1; rm >= 1; rm--) {
        var rmInvite = String(getColVal_(freshMemData[rm], mMap, ['invite_code', 'code'], '')).toUpperCase().trim();
        var rmId = String(getColVal_(freshMemData[rm], mMap, ['member_id', 'id'], ''));
        if (rmInvite === inviteCode && cohort.removedMemberIds[rmId] && !activeIdSet[rmId]) {
          membersSheet.deleteRow(rm + 1);
        }
      }
    }
  }

  // Upsert Reflections
  if (Array.isArray(cohort.reflections)) {
    var refSheet = ss.getSheetByName(SHEET_NAMES.REFLECTIONS);
    var refData = refSheet.getDataRange().getValues();
    var rMap = getColumnMap_(refSheet);
    var refIndexMap = {};

    for (var r = 1; r < refData.length; r++) {
      var rInvite = String(getColVal_(refData[r], rMap, ['invite_code', 'code'], '')).toUpperCase().trim();
      if (rInvite === inviteCode) {
        var rId = String(getColVal_(refData[r], rMap, ['reflection_id', 'id'], ''));
        refIndexMap[rId] = r + 1;
      }
    }

    cohort.reflections.forEach(function(item) {
      var rId = String(item.id);
      var rRow = [
        inviteCode,
        rId,
        String(item.authorId || ''),
        String(item.authorName || 'Pilgrim'),
        Number(item.dayNumber || 1),
        String(item.passageRef || ''),
        String(item.content || ''),
        Number(item.amenCount || 0),
        item.createdAt || nowIso
      ];

      if (refIndexMap[rId]) {
        refSheet.getRange(refIndexMap[rId], 1, 1, rRow.length).setValues([rRow]);
      } else {
        refSheet.appendRow(rRow);
        refIndexMap[rId] = refSheet.getLastRow();
      }
    });
  }

  // Upsert Prayers
  if (Array.isArray(cohort.prayers)) {
    var praySheet = ss.getSheetByName(SHEET_NAMES.PRAYERS);
    var prayData = praySheet.getDataRange().getValues();
    var prMap = getColumnMap_(praySheet);
    var prayIndexMap = {};

    for (var p = 1; p < prayData.length; p++) {
      var pInvite = String(getColVal_(prayData[p], prMap, ['invite_code', 'code'], '')).toUpperCase().trim();
      if (pInvite === inviteCode) {
        var pId = String(getColVal_(prayData[p], prMap, ['prayer_id', 'id'], ''));
        prayIndexMap[pId] = p + 1;
      }
    }

    cohort.prayers.forEach(function(item) {
      var pId = String(item.id);
      var pRow = [
        inviteCode,
        pId,
        item.isAnonymous ? 'anon' : String(item.authorId || ''),
        item.isAnonymous ? 'Anonymous Pilgrim' : String(item.authorName || 'Pilgrim'),
        Boolean(item.isAnonymous),
        String(item.category || 'General Petition'),
        String(item.content || ''),
        Number(item.prayingCount || 0),
        Boolean(item.isAnswered),
        item.createdAt || nowIso
      ];

      if (prayIndexMap[pId]) {
        praySheet.getRange(prayIndexMap[pId], 1, 1, pRow.length).setValues([pRow]);
      } else {
        praySheet.appendRow(pRow);
        prayIndexMap[pId] = praySheet.getLastRow();
      }
    });
  }

  return handleGetCohort_(ss, { inviteCode: inviteCode });
}

function handleSaveCohort_(ss, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return saveCohortUnlocked_(ss, payload);
  } finally {
    lock.releaseLock();
  }
}

/**
 * 5a. DELETE AN EMPTY COHORT (Strict Empty-Cohort Guard under ScriptLock)
 * Refuses deletion if any member other than requesterMemberId still exists.
 */
function handleDeleteCohort_(ss, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var inviteCode = String(payload.inviteCode || payload.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
    var requesterId = String(payload.requesterMemberId || '').trim();
    if (!inviteCode) {
      throw new Error('Missing cohort inviteCode');
    }

    var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
    var mData = membersSheet.getDataRange().getValues();
    var mMap = getColumnMap_(membersSheet);
    var otherMemberCount = 0;

    for (var m = 1; m < mData.length; m++) {
      var mInvite = String(getColVal_(mData[m], mMap, ['invite_code', 'code'], '')).toUpperCase().trim();
      if (mInvite === inviteCode) {
        var mId = String(getColVal_(mData[m], mMap, ['member_id', 'id'], '')).trim();
        if (mId && mId !== requesterId) {
          otherMemberCount++;
        }
      }
    }

    if (otherMemberCount > 0) {
      return {
        deleted: false,
        reason: 'not_empty',
        remainingMembersCount: otherMemberCount
      };
    }

    var deleteRowsByCode_ = function(sheetName) {
      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) return;
      var data = sheet.getDataRange().getValues();
      var map = getColumnMap_(sheet);
      for (var i = data.length - 1; i >= 1; i--) {
        var code = String(getColVal_(data[i], map, ['invite_code', 'code'], '')).toUpperCase().trim();
        if (code === inviteCode) {
          sheet.deleteRow(i + 1);
        }
      }
    };

    deleteRowsByCode_(SHEET_NAMES.MEMBERS);
    deleteRowsByCode_(SHEET_NAMES.REFLECTIONS);
    deleteRowsByCode_(SHEET_NAMES.PRAYERS);
    deleteRowsByCode_(SHEET_NAMES.COHORTS);

    return { deleted: true, inviteCode: inviteCode };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 5b. BATCH SYNC OUTBOX PROCESSOR (?action=syncOutbox)
 * Processes MARK_DAY_COMPLETE, Fellowship_Cohorts, ADD_BOOKMARK, REMOVE_BOOKMARK,
 * and SAVE_ENCRYPTED_JOURNAL mutations under a single outer ScriptLock.
 */
function handleSyncOutbox_(ss, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var items = Array.isArray(payload.items) ? payload.items : [];
    var defaultUserId = String(payload.userId || payload.user_id || '').trim();
    var processedIds = [];

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (!item || typeof item !== 'object') continue;
      var itemId = String(item.id || '').trim();
      var actionType = String(item.actionType || '').toUpperCase().trim();
      var targetShard = String(item.targetShard || '').trim();
      var itemPayload = item.payload && typeof item.payload === 'object' ? item.payload : {};
      var itemUserId = String(itemPayload.userId || itemPayload.user_id || defaultUserId || '').trim();

      if (actionType === 'MARK_DAY_COMPLETE' || actionType === 'SYNC_PROGRESS') {
        syncProgressUnlocked_(ss, {
          userId: itemUserId,
          dayNumber: itemPayload.dayNumber || itemPayload.day_number || itemPayload.day || 1,
          completed: Boolean(itemPayload.completed),
          audioTimestampSec: Number(itemPayload.audioTimestampSec || itemPayload.audio_timestamp_sec || 0),
          inviteCode: itemPayload.inviteCode || itemPayload.activeCohortCode || '',
          memberMetrics: itemPayload.memberMetrics || null
        });
        if (itemId) processedIds.push(itemId);
        continue;
      }

      if (
        targetShard.indexOf('Fellowship_Cohorts') !== -1 ||
        actionType.indexOf('COHORT') !== -1 ||
        itemPayload.cohort
      ) {
        if (itemPayload.cohort && itemPayload.cohort.inviteCode) {
          saveCohortUnlocked_(ss, { cohort: itemPayload.cohort });
        } else if (itemPayload.inviteCode) {
          var cleanCode = String(itemPayload.inviteCode).toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
          if (cleanCode) {
            var cohortsSheet = ss.getSheetByName(SHEET_NAMES.COHORTS);
            var cohortsData = cohortsSheet.getDataRange().getValues();
            var cMap = getColumnMap_(cohortsSheet);
            for (var c = 1; c < cohortsData.length; c++) {
              var cCode = String(getColVal_(cohortsData[c], cMap, ['invite_code', 'code'], '')).toUpperCase().trim();
              if (cCode === cleanCode) {
                var cRow = cohortsData[c].slice();
                setColVal_(cRow, cMap, ['updated_at', 'updated'], itemPayload.updatedAt || new Date().toISOString());
                cohortsSheet.getRange(c + 1, 1, 1, cRow.length).setValues([cRow]);
                break;
              }
            }
          }
        }
        if (itemId) processedIds.push(itemId);
        continue;
      }

      if (
        actionType === 'ADD_BOOKMARK' ||
        actionType === 'REMOVE_BOOKMARK' ||
        actionType === 'SAVE_ENCRYPTED_JOURNAL'
      ) {
        // Bookmarks and E2EE journals are acknowledged cleanly in the outbox batch
        if (itemId) processedIds.push(itemId);
        continue;
      }

      if (actionType === 'SYNC_USER' || actionType === 'SAVE_USER') {
        saveUserUnlocked_(ss, itemPayload);
        if (itemId) processedIds.push(itemId);
        continue;
      }

      if (itemId) processedIds.push(itemId);
    }

    return {
      ok: true,
      processedCount: processedIds.length,
      processedIds: processedIds
    };
  } finally {
    lock.releaseLock();
  }
}


/**
 * 6. CHRISTMAS SPECIAL (25-DAY PLAN): PROGRESS BEACON UPSERT
 * Upserts one clean row per Device ID into `Christmas_25_Stats` (14 readable columns).
 */
function handleSyncChristmasBeacon_(ss, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = ss.getSheetByName(SHEET_NAMES.CHRISTMAS_STATS);
    if (!sheet) {
      ensureAllSheetsExist_(ss);
      sheet = ss.getSheetByName(SHEET_NAMES.CHRISTMAS_STATS);
    } else if (sheet.getLastColumn() !== SHEET_HEADERS[SHEET_NAMES.CHRISTMAS_STATS].length) {
      migrateChristmasStatsSheet_(sheet, SHEET_HEADERS[SHEET_NAMES.CHRISTMAS_STATS]);
    }

    var deviceId = String(payload.deviceId || payload.device_id || '').trim().slice(0, 64);
    if (!deviceId) {
      return { ok: false, error: 'Missing deviceId' };
    }

    var readerName = String(payload.readerName || payload.reader_name || '').trim().slice(0, 48);
    var deviceLabel = String(payload.deviceLabel || payload.device_label || payload.platform || 'Unknown').trim().slice(0, 64);
    var city = String(payload.city || '').trim().slice(0, 60);
    var region = String(payload.region || '').trim().slice(0, 60);
    var country = String(payload.country || '').trim().slice(0, 32);
    var postalCode = String(payload.postalCode || payload.postal_code || '').trim().slice(0, 24);
    var completedCount = Math.max(0, Math.min(25, Number(payload.completedCount || 0) || 0));
    var percent = Math.max(0, Math.min(100, Number(payload.percent || Math.round((completedCount / 25) * 100)) || 0));
    var completedDays = String(payload.completedDays || '').replace(/[^0-9,]/g, '').slice(0, 100);
    var lastOpenedDay = Math.max(0, Math.min(25, Number(payload.lastOpenedDay || 0) || 0));
    var installMode = String(payload.installMode || 'Browser').trim().slice(0, 32);
    var langMode = String(payload.langMode || 'bilingual').trim().slice(0, 32);
    var timezone = String(payload.timezone || 'Unknown').trim().slice(0, 64);
    var focusChecksCount = Math.max(0, Math.min(25, Number(payload.focusChecksCount || payload.focus_checks_count || 0) || 0));
    var yaldaQuizScore = String(payload.yaldaQuizScore || payload.yalda_quiz_score || '').replace(/[^0-9/]/g, '').slice(0, 12);
    var eventType = String(payload.eventType || 'app_open').trim().toLowerCase();
    var incomingQuizAttended = Boolean(
      payload.quizAttended === true ||
      String(payload.quizAttended || '').toLowerCase() === 'yes' ||
      eventType === 'focus_check' ||
      eventType === 'yalda_quiz' ||
      focusChecksCount > 0 ||
      Boolean(yaldaQuizScore)
    );
    var nowIso = new Date().toISOString();

    var data = sheet.getDataRange().getValues();
    var existingRowIndex = -1;
    var existingVisits = 0;
    var existingFirstSeen = nowIso;
    var existingLastDay = lastOpenedDay;
    var existingReaderName = '';
    var existingDeviceLabel = '';
    var existingCity = '';
    var existingRegion = '';
    var existingCountry = '';
    var existingPostal = '';
    var existingFocusChecks = 0;
    var existingQuizAttended = 'No';
    var existingYaldaQuizScore = '';

    for (var i = 1; i < data.length; i++) {
      if (String(data[i][0] || '').trim() === deviceId) {
        existingRowIndex = i + 1;
        existingReaderName = String(data[i][1] || '').trim();
        existingDeviceLabel = String(data[i][2] || '').trim();
        existingCity = String(data[i][3] || '').trim();
        existingRegion = String(data[i][4] || '').trim();
        existingCountry = String(data[i][5] || '').trim();
        existingPostal = String(data[i][6] || '').trim();
        existingVisits = Number(data[i][14] || 0) || 0;
        existingFirstSeen = String(data[i][15] || nowIso);
        existingFocusChecks = Math.max(0, Math.min(25, Number(data[i][17] || 0) || 0));
        existingQuizAttended = String(data[i][18] || 'No').trim() || 'No';
        existingYaldaQuizScore = String(data[i][19] || '').trim();
        if (!lastOpenedDay) {
          existingLastDay = Number(data[i][10] || 0) || 0;
        }
        break;
      }
    }

    var finalName = (readerName && readerName !== 'Anonymous') ? readerName : (existingReaderName || 'Anonymous');
    var finalDeviceLabel = deviceLabel || existingDeviceLabel || 'Unknown';
    var finalCity = city || existingCity;
    var finalRegion = region || existingRegion;
    var finalCountry = country || existingCountry;
    var finalPostal = postalCode || existingPostal;
    var finalFocusChecks = Math.max(existingFocusChecks, focusChecksCount);
    var finalYaldaQuizScore = yaldaQuizScore || existingYaldaQuizScore;
    var finalQuizAttended = (incomingQuizAttended || existingQuizAttended === 'Yes' || finalFocusChecks > 0 || Boolean(finalYaldaQuizScore)) ? 'Yes' : 'No';

    var nextVisits = existingRowIndex > 0
      ? (eventType === 'app_open' ? existingVisits + 1 : Math.max(1, existingVisits))
      : 1;

    var rowValues = [
      deviceId,
      finalName,
      finalDeviceLabel,
      finalCity,
      finalRegion,
      finalCountry,
      finalPostal,
      completedCount,
      percent,
      completedDays,
      lastOpenedDay || existingLastDay,
      installMode,
      langMode,
      timezone,
      nextVisits,
      existingFirstSeen,
      nowIso,
      finalFocusChecks,
      finalQuizAttended,
      finalYaldaQuizScore
    ];

    if (existingRowIndex > 0) {
      sheet.getRange(existingRowIndex, 1, 1, rowValues.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
    }

    return {
      ok: true,
      deviceId: deviceId,
      readerName: finalName,
      completedCount: completedCount,
      visitsCount: nextVisits,
      updatedAt: nowIso
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 7. CHRISTMAS SPECIAL SUMMARY ANALYTICS (GET ?action=getchristmasstats)
 * Returns aggregate reader counts, active today, per-day completions, and location/device breakdown.
 */
function handleGetChristmasStats_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.CHRISTMAS_STATS);
  if (!sheet) {
    return {
      totalReaders: 0,
      activeToday: 0,
      totalReadingsCompleted: 0,
      finishedAll25Count: 0,
      averageCompletedDays: 0,
      deviceBreakdown: {},
      installModeBreakdown: {},
      locationBreakdown: {},
      perDayCompletions: {}
    };
  }

  var data = sheet.getDataRange().getValues();
  var todayPrefix = new Date().toISOString().slice(0, 10);
  var totalReaders = 0;
  var activeToday = 0;
  var totalReadingsCompleted = 0;
  var finishedAll25Count = 0;
  var deviceBreakdown = {};
  var installModeBreakdown = {};
  var locationBreakdown = {};
  var perDayCompletions = {};
  for (var d = 1; d <= 25; d++) {
    perDayCompletions['day_' + d] = 0;
  }

  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (!String(row[0] || '').trim()) continue;
    totalReaders++;

    var cCount = Number(row[7] || 0) || 0;
    totalReadingsCompleted += cCount;
    if (cCount >= 25) finishedAll25Count++;

    var lastSeen = String(row[16] || '');
    if (lastSeen.indexOf(todayPrefix) === 0) activeToday++;

    var dev = String(row[2] || 'Unknown');
    deviceBreakdown[dev] = (deviceBreakdown[dev] || 0) + 1;

    var mode = String(row[11] || 'Browser');
    installModeBreakdown[mode] = (installModeBreakdown[mode] || 0) + 1;

    var locLabel = [row[3], row[4], row[5]].filter(Boolean).join(', ') || String(row[13] || 'Unknown');
    locationBreakdown[locLabel] = (locationBreakdown[locLabel] || 0) + 1;

    var daysStr = String(row[9] || '');
    if (daysStr) {
      var parts = daysStr.split(',');
      for (var p = 0; p < parts.length; p++) {
        var dn = Number(parts[p]);
        if (dn >= 1 && dn <= 25) {
          perDayCompletions['day_' + dn] = (perDayCompletions['day_' + dn] || 0) + 1;
        }
      }
    }
  }

  return {
    totalReaders: totalReaders,
    activeToday: activeToday,
    totalReadingsCompleted: totalReadingsCompleted,
    finishedAll25Count: finishedAll25Count,
    averageCompletedDays: totalReaders ? Number((totalReadingsCompleted / totalReaders).toFixed(1)) : 0,
    deviceBreakdown: deviceBreakdown,
    installModeBreakdown: installModeBreakdown,
    locationBreakdown: locationBreakdown,
    perDayCompletions: perDayCompletions
  };
}

/**
 * 8. ONE-CLICK CLEANUP & HEADER FORMATTER (?action=cleanupchristmasstats or Run in Apps Script)
 */
function handleCleanupChristmasStats_(ss) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = ss.getSheetByName(SHEET_NAMES.CHRISTMAS_STATS);
    if (!sheet) {
      ensureAllSheetsExist_(ss);
      sheet = ss.getSheetByName(SHEET_NAMES.CHRISTMAS_STATS);
    }
    migrateChristmasStatsSheet_(sheet, SHEET_HEADERS[SHEET_NAMES.CHRISTMAS_STATS]);
    return {
      ok: true,
      sheetName: SHEET_NAMES.CHRISTMAS_STATS,
      headers: SHEET_HEADERS[SHEET_NAMES.CHRISTMAS_STATS],
      rowCount: Math.max(0, sheet.getLastRow() - 1)
    };
  } finally {
    lock.releaseLock();
  }
}

function cleanupChristmasStatsSheet() {
  var ss = getSpreadsheet_();
  return handleCleanupChristmasStats_(ss);
}

/**
 * Validates and normalizes a reading_start_date value (strict YYYY-MM-DD, 2000..2100).
 * Uses spreadsheet timezone (never UTC) for Date cells to prevent positive-UTC off-by-1 shift;
 * rejects formulas or invalid calendar dates.
 */
function sanitizeIsoDateCell_(raw, timeZone) {
  if (!raw) return '';
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    var tz = timeZone || Session.getScriptTimeZone() || 'UTC';
    var formatted = Utilities.formatDate(raw, tz, 'yyyy-MM-dd');
    return sanitizeIsoDateCell_(formatted, tz);
  }
  var s = String(raw).trim();
  var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!match) return '';
  var yr = Number(match[1]);
  var mo = Number(match[2]);
  var da = Number(match[3]);
  if (yr < 2000 || yr > 2100 || mo < 1 || mo > 12 || da < 1 || da > 31) return '';
  var probe = new Date(Date.UTC(yr, mo - 1, da));
  if (probe.getUTCFullYear() !== yr || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== da) {
    return '';
  }
  return s;
}
