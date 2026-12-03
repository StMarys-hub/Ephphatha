/**
 * EPHPHATHA EDGE API GATEWAY & HTTP 206 AUDIO PROXY WORKER (Cloudflare Worker)
 * File: scripts/cloudflare-edge-worker.js
 *
 * Implements:
 *  1. Zero Client-Side Secret Exposure (secrets live only in Cloudflare encrypted env variables)
 *  2. HTTP 206 Byte-Range Audio Streaming (`/audio/:fileId`) + 7-Day Edge CDN Caching
 *  3. Automatic Google Drive Folder Audio Discovery (`/discover/:rootFolderId`) — automatically
 *     finds all uploaded Day 001..365 audio files across your Drive folder & 12 Period subfolders!
 *  4. Token-Bucket Rate Limiting (30 req/min per IP)
 */

const ipBuckets = new Map();
const edgeCohortMemoryStore = new Map();
const edgeUserMemoryStore = new Map();
const edgeProgressMemoryStore = new Map();
let cachedOAuthToken = null;
let cachedOAuthExpiry = 0;

function sanitizeEdgeString(str, maxLen = 800) {
  return String(str || '')
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .trim()
    .slice(0, maxLen);
}

async function computeEdgeCohortToken(inviteCode) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode('ephphatha-cohort-isolation-v3.3'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`COHORT:${inviteCode}`));
  return Array.from(new Uint8Array(sig))
    .slice(0, 16)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function enforceRateLimit(ip, limitRpm = 30) {
  const now = Date.now();
  if (ipBuckets.size > 2000) {
    ipBuckets.clear();
  }
  const key = `${ip}:${limitRpm}`;
  const entry = ipBuckets.get(key) || { tokens: limitRpm, lastRefill: now };
  const elapsedSec = (now - entry.lastRefill) / 1000;
  entry.tokens = Math.min(limitRpm, entry.tokens + elapsedSec * (limitRpm / 60));
  entry.lastRefill = now;

  if (entry.tokens < 1) {
    ipBuckets.set(key, entry);
    return false;
  }
  entry.tokens -= 1;
  ipBuckets.set(key, entry);
  return true;
}

async function getGoogleDriveAuthHeader(env) {
  if (env.GDRIVE_REFRESH_TOKEN && env.GDRIVE_CLIENT_ID && env.GDRIVE_CLIENT_SECRET) {
    if (cachedOAuthToken && Date.now() < cachedOAuthExpiry) {
      return `Bearer ${cachedOAuthToken}`;
    }
    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.GDRIVE_CLIENT_ID,
        client_secret: env.GDRIVE_CLIENT_SECRET,
        refresh_token: env.GDRIVE_REFRESH_TOKEN,
        grant_type: 'refresh_token'
      })
    });
    if (resp.ok) {
      const data = await resp.json();
      cachedOAuthToken = data.access_token;
      cachedOAuthExpiry = Date.now() + ((data.expires_in || 3500) - 60) * 1000;
      return `Bearer ${cachedOAuthToken}`;
    }
  }

  if (env.GDRIVE_ACCESS_TOKEN) {
    return `Bearer ${env.GDRIVE_ACCESS_TOKEN}`;
  }
  return null;
}

/**
 * Extracts Day Number (1..365) from filenames like:
 *  "Day 003.mp3", "Day_003_Genesis.m4a", "Day 3.mp3", "003 - Creation.mp3", "Ephphatha_Day003.m4a"
 */
function extractDayNumberFromFilename(name = '') {
  const dayExplicit = name.match(/day[\s_.-]*0*(\d{1,3})(?!\d)/i);
  if (dayExplicit) {
    const n = Number(dayExplicit[1]);
    if (n >= 1 && n <= 365) return n;
  }
  const leadingNum = name.match(/^0*(\d{1,3})(?:[\s_.-]|\b)/);
  if (leadingNum) {
    const n = Number(leadingNum[1]);
    if (n >= 1 && n <= 365) return n;
  }
  const threeDigit = name.match(/(?:^|[\s_.-])0*(\d{3})(?:[\s_.-]|\.|$)/);
  if (threeDigit) {
    const n = Number(threeDigit[1]);
    if (n >= 1 && n <= 365) return n;
  }
  return null;
}

async function listDriveChildren(folderId, env, authHeader) {
  const apiKeyParam = env.GDRIVE_API_KEY ? `&key=${encodeURIComponent(env.GDRIVE_API_KEY)}` : '';
  const query = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&pageSize=1000&fields=files(id,name,mimeType,size,modifiedTime)${apiKeyParam}`;
  const headers = {};
  if (authHeader) headers.Authorization = authHeader;

  const res = await fetch(listUrl, { headers });
  if (!res.ok) return [];
  const data = await res.json();
  return data.files || [];
}

function isAllowedGoogleSheetsUrl(candidate) {
  if (!candidate || typeof candidate !== 'string') return false;
  return /^https:\/\/script\.google(?:usercontent)?\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec(?:\?.*)?$/i.test(candidate.trim());
}

const TRUSTED_ORIGINS = [
  'https://stmarys-hub.github.io',
  'http://localhost:3080',
  'http://127.0.0.1:3080'
];

function resolveAllowedCorsOrigin(request, env) {
  const reqOrigin = (request.headers.get('Origin') || '').trim();
  const configured = (env.ALLOWED_ORIGIN || '').trim();
  const allowList = configured && configured !== '*'
    ? [...TRUSTED_ORIGINS, ...configured.split(',').map(s => s.trim()).filter(Boolean)]
    : TRUSTED_ORIGINS;

  if (!reqOrigin) return allowList[0];
  if (allowList.includes(reqOrigin)) return reqOrigin;
  return '';
}

export default {
  async fetch(request, env, ctx) {
    const allowedOrigin = resolveAllowedCorsOrigin(request, env);
    const corsHeaders = {
      'Access-Control-Allow-Origin': allowedOrigin || TRUSTED_ORIGINS[0],
      'Vary': 'Origin',
      'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Range, X-Cohort-Token, X-Google-Sheet-Url, X-Ephphatha-Signature, X-Ephphatha-Timestamp',
      'Access-Control-Max-Age': '86400'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: allowedOrigin ? 204 : 403,
        headers: allowedOrigin ? corsHeaders : { 'Vary': 'Origin' }
      });
    }

    const reqOrigin = (request.headers.get('Origin') || '').trim();
    if (reqOrigin && !allowedOrigin) {
      return new Response(JSON.stringify({ error: 'Origin not allowed' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', 'Vary': 'Origin' }
      });
    }

    const url = new URL(request.url);
    const clientIp = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
    const rateLimitRpm = url.pathname === '/tts' ? 120 : 30;
    if (!enforceRateLimit(clientIp, rateLimitRpm)) {
      return new Response(JSON.stringify({ error: `Rate limit exceeded (max ${rateLimitRpm} req/min)` }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': '60' }
      });
    }

    // ========================================================================
    // ROUTE 1: Automatic Folder Audio Discovery (`/discover/:folderId`)
    // Recursively scans a shared Google Drive folder (up to 3 levels deep across
    // all 15 Period + Messianic Checkpoint subfolders) to map Day 001..365 to File IDs!
    // ========================================================================
    if (url.pathname.startsWith('/discover/')) {
      const rootFolderId = url.pathname.replace('/discover/', '').replace(/[^a-zA-Z0-9_-]/g, '');
      if (!rootFolderId) {
        return new Response(JSON.stringify({ error: 'Missing Google Drive Folder ID' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const authHeader = await getGoogleDriveAuthHeader(env);
      const allFiles = [];
      let foldersScanned = 0;

      async function walkDriveFolder(folderId, depth = 0) {
        if (depth > 3) return;
        foldersScanned += 1;
        const items = await listDriveChildren(folderId, env, authHeader);
        const subFolders = items.filter(f => f.mimeType === 'application/vnd.google-apps.folder');
        const directFiles = items.filter(f => f.mimeType !== 'application/vnd.google-apps.folder');
        allFiles.push(...directFiles);
        if (subFolders.length > 0 && depth < 3) {
          await Promise.all(subFolders.map(sf => walkDriveFolder(sf.id, depth + 1)));
        }
      }

      await walkDriveFolder(rootFolderId, 0);

      const dayMap = {};
      const dayVersionMap = {};
      const dayBestSize = {};
      const matchedFiles = [];

      for (const file of allFiles) {
        if (!/\.(mp3|m4a|wav|ogg|aac)$/i.test(file.name || '') && !(file.mimeType || '').startsWith('audio/')) {
          continue;
        }
        const dayNum = extractDayNumberFromFilename(file.name);
        if (dayNum) {
          const key = String(dayNum);
          const fileSize = Number(file.size || 0);
          const ver = file.modifiedTime ? String(Date.parse(file.modifiedTime) || '') : '';
          // Prefer larger/full audio file if a duplicate or short -RF clip exists for the same day
          if (!dayMap[key] || fileSize > (dayBestSize[key] || 0)) {
            dayMap[key] = file.id;
            dayBestSize[key] = fileSize;
            if (ver) dayVersionMap[key] = ver;
          }
          matchedFiles.push({ day: dayNum, name: file.name, id: file.id, size: fileSize, modifiedTime: file.modifiedTime || '' });
        }
      }

      const missingDays = [];
      for (let d = 1; d <= 365; d++) {
        if (!dayMap[String(d)]) missingDays.push(d);
      }

      return new Response(
        JSON.stringify({
          folderId: rootFolderId,
          foldersScanned,
          discoveredCount: Object.keys(dayMap).length,
          missingCount: missingDays.length,
          missingDays,
          dayMap,
          dayVersionMap,
          matchedFiles
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60, s-maxage=300' }
        }
      );
    }

    // ========================================================================
    // ROUTE 2: HTTP 206 Byte-Range Google Drive Audio Streamer (`/audio/:fileId`)
    // ========================================================================
    if (url.pathname.startsWith('/audio/')) {
      const fileId = url.pathname.replace('/audio/', '').replace(/[^a-zA-Z0-9_-]/g, '');
      if (!fileId) {
        return new Response(JSON.stringify({ error: 'Missing Google Drive File ID' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const rangeHeader = request.headers.get('Range') || 'bytes=0-';
      const authHeader = await getGoogleDriveAuthHeader(env);

      const apiKeyParam = env.GDRIVE_API_KEY ? `&key=${encodeURIComponent(env.GDRIVE_API_KEY)}` : '';
      const driveUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media${apiKeyParam}`;

      const upstreamHeaders = { Range: rangeHeader };
      if (authHeader) {
        upstreamHeaders.Authorization = authHeader;
      }

      const upstreamRes = await fetch(driveUrl, { headers: upstreamHeaders });

      const responseHeaders = new Headers(upstreamRes.headers);
      responseHeaders.delete('access-control-allow-credentials');
      responseHeaders.set('Content-Disposition', 'inline');
      Object.entries(corsHeaders).forEach(([k, v]) => responseHeaders.set(k, v));
      responseHeaders.set('Accept-Ranges', 'bytes');
      responseHeaders.set('Cache-Control', 'public, max-age=86400, s-maxage=604800');

      return new Response(upstreamRes.body, {
        status: upstreamRes.status === 206 ? 206 : upstreamRes.status,
        headers: responseHeaders
      });
    }

    // ========================================================================
    // ROUTE 3: Isolated Fellowship Cohort Sync API (`/fellowship/:inviteCode`)
    // Enforces strict invite-code regex validation, HMAC Cohort Token verification,
    // and input sanitization for cohort members, reflections, and prayer requests.
    // ========================================================================
    if (url.pathname.startsWith('/fellowship/')) {
      const rawCode = url.pathname.replace('/fellowship/', '').toUpperCase().trim();
      if (!/^[A-Z2-9]{6,10}$/.test(rawCode)) {
        return new Response(JSON.stringify({ error: 'Invalid invitation code format' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const postBody = request.method === 'POST' ? await request.json().catch(() => null) : null;
      const providedToken = request.headers.get('X-Cohort-Token') || postBody?.cohortToken || '';
      const expectedToken = await computeEdgeCohortToken(rawCode);
      if (!providedToken || providedToken !== expectedToken) {
        return new Response(JSON.stringify({ error: 'Cohort access denied: invalid isolation token' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      if (request.method === 'GET') {
        let stored = edgeCohortMemoryStore.get(rawCode) || null;

        // Attempt fetch from persistent Google Sheets Master DB if configured (SSRF-validated)
        const rawSheetsUrl = env.GOOGLE_SHEETS_WEBAPP_URL || request.headers.get('X-Google-Sheet-Url');
        const sheetsUrl = isAllowedGoogleSheetsUrl(rawSheetsUrl) ? rawSheetsUrl.trim() : '';
        if (sheetsUrl) {
          try {
            const sheetRes = await fetch(sheetsUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({ action: 'getCohort', payload: { inviteCode: rawCode } })
            });
            if (sheetRes.ok) {
              const sheetData = await sheetRes.json();
              if (sheetData?.data?.cohort) {
                stored = sheetData.data.cohort;
                edgeCohortMemoryStore.set(rawCode, stored);
              }
            }
          } catch (_) { /* fallback to memory store */ }
        }

        if (!stored) {
          return new Response(JSON.stringify({ error: 'Cohort not found', inviteCode: rawCode }), {
            status: 404,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        return new Response(JSON.stringify({ cohort: stored }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      if (request.method === 'POST') {
        const body = postBody;
        const incoming = body?.cohort;
        if (!incoming || incoming.inviteCode !== rawCode) {
          return new Response(JSON.stringify({ error: 'Cohort payload mismatch' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        const sanitizedCohort = {
          id: `cohort_${rawCode}`,
          schemaVersion: 3,
          inviteCode: rawCode,
          cohortName: sanitizeEdgeString(incoming.cohortName, 64) || `Cohort ${rawCode}`,
          createdAt: sanitizeEdgeString(incoming.createdAt, 40) || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          members: Array.isArray(incoming.members)
            ? incoming.members.slice(0, 100).map(m => ({
                id: sanitizeEdgeString(m.id, 40),
                name: sanitizeEdgeString(m.name, 48),
                role: sanitizeEdgeString(m.role, 60),
                currentDay: Math.max(1, Math.min(365, Number(m.currentDay) || 1)),
                completedDaysCount: Math.max(0, Math.min(365, Number(m.completedDaysCount) || 0)),
                streakDays: Math.max(0, Math.min(365, Number(m.streakDays) || 0)),
                activityStatus: sanitizeEdgeString(m.activityStatus, 40),
                encouragements: Math.max(0, Number(m.encouragements) || 0),
                joinedAt: sanitizeEdgeString(m.joinedAt, 40),
                updatedAt: sanitizeEdgeString(m.updatedAt, 40)
              }))
            : [],
          reflections: Array.isArray(incoming.reflections)
            ? incoming.reflections.slice(0, 150).map(r => ({
                id: sanitizeEdgeString(r.id, 48),
                authorId: sanitizeEdgeString(r.authorId, 40),
                authorName: sanitizeEdgeString(r.authorName, 48),
                dayNumber: Math.max(1, Math.min(365, Number(r.dayNumber) || 1)),
                passageRef: sanitizeEdgeString(r.passageRef, 60),
                content: sanitizeEdgeString(r.content, 1000),
                amenCount: Math.max(0, Number(r.amenCount) || 0),
                createdAt: sanitizeEdgeString(r.createdAt, 40)
              }))
            : [],
          prayers: Array.isArray(incoming.prayers)
            ? incoming.prayers.slice(0, 150).map(p => ({
                id: sanitizeEdgeString(p.id, 48),
                authorId: p.isAnonymous ? 'anon' : sanitizeEdgeString(p.authorId, 40),
                authorName: p.isAnonymous ? 'Anonymous Pilgrim' : sanitizeEdgeString(p.authorName, 48),
                isAnonymous: Boolean(p.isAnonymous),
                category: sanitizeEdgeString(p.category, 36),
                content: sanitizeEdgeString(p.content, 800),
                prayingCount: Math.max(0, Number(p.prayingCount) || 0),
                isAnswered: Boolean(p.isAnswered),
                createdAt: sanitizeEdgeString(p.createdAt, 40)
              }))
            : []
        };

        edgeCohortMemoryStore.set(rawCode, sanitizedCohort);

        // Asynchronously persist to Google Sheets Master DB if configured (SSRF-validated)
        const rawSheetsUrl = env.GOOGLE_SHEETS_WEBAPP_URL || request.headers.get('X-Google-Sheet-Url');
        const sheetsUrl = isAllowedGoogleSheetsUrl(rawSheetsUrl) ? rawSheetsUrl.trim() : '';
        if (sheetsUrl) {
          try {
            fetch(sheetsUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({ action: 'saveCohort', payload: { cohort: sanitizedCohort } })
            }).catch(() => {});
          } catch (_) { /* ignore background persist errors */ }
        }

        return new Response(JSON.stringify({ cohort: sanitizedCohort }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    // ========================================================================
    // ROUTE 4: Google Sheets Master Database Proxy (`/api/sheet-proxy`)
    // Connects client requests directly to Google Apps Script Web App without CORS
    // ========================================================================
    if (url.pathname === '/api/sheet-proxy') {
      const body = await request.json().catch(() => ({}));
      const rawCandidate = body.sheetUrl || request.headers.get('X-Google-Sheet-Url') || env.GOOGLE_SHEETS_WEBAPP_URL || 'https://script.google.com/macros/s/AKfycbyNDknOG3kaKl0Fuv94QbM_vd2Z6rh3C4m1ZUYtBURDX6_6ZFwc-BPHUXjyKmI4fsk/exec';
      const sheetsUrl = isAllowedGoogleSheetsUrl(rawCandidate) ? rawCandidate.trim() : '';

      if (sheetsUrl) {
        try {
          const upstream = await fetch(sheetsUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(body)
          });
          const upstreamData = await upstream.json().catch(() => null);
          if (upstreamData) {
            return new Response(JSON.stringify(upstreamData), {
              status: upstream.status || 200,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
          }
        } catch (_) {
          // Fall through to resilient built-in Edge Cloud Store below
        }
      }

      // Resilient Built-in Edge Cloud Store (Auto-active without manual configuration!)
      const action = (body.action || '').toLowerCase();
      const payload = body.payload || {};

      if (action === 'ping') {
        return new Response(JSON.stringify({ ok: true, spreadsheetTitle: 'Ephphatha Edge Cloud Store' }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      if (action === 'login' || action === 'getuser') {
        const uKey = (payload.displayName || payload.userId || '').toLowerCase().trim();
        const user = edgeUserMemoryStore.get(uKey) || null;
        const progressMap = {};
        let count = 0;
        for (const [k, v] of edgeProgressMemoryStore.entries()) {
          if (k.startsWith(`${uKey}_`)) {
            progressMap[String(v.dayNumber || v.id)] = v;
            if (v.completed) count++;
          }
        }
        return new Response(JSON.stringify({
          ok: true,
          data: {
            found: Boolean(user),
            user: user || null,
            progressMap,
            completedCount: count,
            cohort: user?.activeCohortCode ? (edgeCohortMemoryStore.get(user.activeCohortCode) || null) : null
          }
        }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      if (action === 'syncuser' || action === 'saveuser') {
        const user = payload.user || {};
        const uKey = (user.displayName || user.userId || 'pilgrim').toLowerCase().trim();
        edgeUserMemoryStore.set(uKey, user);

        const list = Array.isArray(payload.progress) ? payload.progress : Object.values(payload.progress || {});
        list.forEach(p => {
          const dNum = p.dayNumber || p.id;
          edgeProgressMemoryStore.set(`${uKey}_${dNum}`, p);
        });

        return new Response(JSON.stringify({
          ok: true,
          data: {
            userId: user.userId || uKey,
            displayName: user.displayName,
            savedProgressCount: list.length,
            updatedAt: new Date().toISOString()
          }
        }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      if (action === 'syncprogress') {
        const uKey = (payload.displayName || payload.userId || 'pilgrim').toLowerCase().trim();
        const dNum = Number(payload.dayNumber || payload.day_number || payload.day || 1);
        const pRecord = {
          id: String(dNum),
          dayNumber: dNum,
          completed: Boolean(payload.completed),
          audioTimestampSec: Number(payload.audioTimestampSec || payload.audio_timestamp_sec || 0),
          updatedAt: new Date().toISOString()
        };
        edgeProgressMemoryStore.set(`${uKey}_${dNum}`, pRecord);

        // If Google Sheets upstream is configured and passes allowlist validation, forward asynchronously
        const headerSheetsUrl = (request.headers.get('X-Google-Sheet-Url') || '').trim();
        const sheetsUrl = env.GOOGLE_SHEETS_WEBAPP_URL || (isAllowedGoogleSheetsUrl(headerSheetsUrl) ? headerSheetsUrl : '');
        if (sheetsUrl) {
          const syncPromise = fetch(sheetsUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'syncProgress', payload })
          }).catch(() => {});
          if (ctx && typeof ctx.waitUntil === 'function') {
            ctx.waitUntil(syncPromise);
          }
        }

        return new Response(JSON.stringify({
          ok: true,
          data: { dayNumber: dNum, completed: payload.completed }
        }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      if (action === 'getcohort') {
        const code = (payload.inviteCode || '').toUpperCase().trim();
        const cohort = edgeCohortMemoryStore.get(code) || null;
        return new Response(JSON.stringify({
          ok: true,
          data: { found: Boolean(cohort), cohort }
        }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      if (action === 'savecohort') {
        const cohort = payload.cohort || {};
        const code = (cohort.inviteCode || '').toUpperCase().trim();
        if (code) edgeCohortMemoryStore.set(code, cohort);
        return new Response(JSON.stringify({
          ok: true,
          data: { found: true, cohort }
        }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // ========================================================================
    // ROUTE 3b: Natural Malayalam / English Neural TTS Audio (`/tts`)
    // Fixes silent Malayalam TTS on iPad / iPhone Safari with cached MP3 audio:
    //  1. Azure Neural (`ml-IN-SobhanaNeural`) if AZURE_TTS_KEY + AZURE_TTS_REGION set
    //  2. Google Cloud WaveNet (`ml-IN-Wavenet-A`) if GOOGLE_TTS_API_KEY set
    //  3. Zero-key Translate TTS MP3 fallback (works immediately on iPad/iPhone)
    // ========================================================================
    if (url.pathname === '/tts' && request.method === 'GET') {
      const lang = (url.searchParams.get('lang') || 'ml').toLowerCase().slice(0, 5);
      const rawText = sanitizeEdgeString(url.searchParams.get('text') || '', 260);
      if (!rawText) {
        return new Response(JSON.stringify({ error: 'Missing text parameter' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const cache = caches.default;
      const cacheKey = new Request(url.toString(), { method: 'GET' });
      const cachedResp = await cache.match(cacheKey);
      if (cachedResp) {
        const headers = new Headers(cachedResp.headers);
        Object.entries(corsHeaders).forEach(([k, v]) => headers.set(k, v));
        return new Response(cachedResp.body, { status: cachedResp.status, headers });
      }

      let audioBuffer = null;
      let providerUsed = 'none';

      // 1. Azure Neural TTS (Studio-grade warm Kerala Malayalam: ml-IN-SobhanaNeural)
      if (!audioBuffer && env.AZURE_TTS_KEY && env.AZURE_TTS_REGION) {
        try {
          const voiceName = lang === 'ml' ? 'ml-IN-SobhanaNeural' : 'en-US-AvaMultilingualNeural';
          const xmlLang = lang === 'ml' ? 'ml-IN' : 'en-US';
          const escapedXml = rawText
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
          const ssml = `<speak version='1.0' xml:lang='${xmlLang}'><voice name='${voiceName}'><prosody rate='-4%'>${escapedXml}</prosody></voice></speak>`;
          const azResp = await fetch(
            `https://${env.AZURE_TTS_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`,
            {
              method: 'POST',
              headers: {
                'Ocp-Apim-Subscription-Key': env.AZURE_TTS_KEY,
                'Content-Type': 'application/ssml+xml',
                'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
                'User-Agent': 'EphphathaSanctuary/3.6'
              },
              body: ssml
            }
          );
          if (azResp.ok) {
            audioBuffer = await azResp.arrayBuffer();
            providerUsed = 'azure-neural';
          }
        } catch (_) { /* fall through */ }
      }

      // 2. Google Cloud WaveNet TTS (ml-IN-Wavenet-A)
      if (!audioBuffer && env.GOOGLE_TTS_API_KEY) {
        try {
          const gResp = await fetch(
            `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(env.GOOGLE_TTS_API_KEY)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                input: { text: rawText },
                voice: {
                  languageCode: lang === 'ml' ? 'ml-IN' : 'en-US',
                  name: lang === 'ml' ? 'ml-IN-Wavenet-A' : 'en-US-Neural2-F'
                },
                audioConfig: { audioEncoding: 'MP3', speakingRate: 0.94 }
              })
            }
          );
          if (gResp.ok) {
            const gJson = await gResp.json();
            if (gJson && gJson.audioContent) {
              const binStr = atob(gJson.audioContent);
              const bytes = new Uint8Array(binStr.length);
              for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
              audioBuffer = bytes.buffer;
              providerUsed = 'google-wavenet';
            }
          }
        } catch (_) { /* fall through */ }
      }

      // 3. Zero-key Translate TTS MP3 fallback (instant iPad/iPhone Malayalam support)
      if (!audioBuffer) {
        try {
          const tl = lang === 'ml' ? 'ml' : 'en';
          const fallbackUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encodeURIComponent(rawText)}`;
          const tResp = await fetch(fallbackUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; EphphathaSanctuary/3.6)',
              'Referer': 'https://translate.google.com/'
            }
          });
          if (tResp.ok) {
            audioBuffer = await tResp.arrayBuffer();
            providerUsed = 'translate-tts';
          }
        } catch (_) { /* fall through */ }
      }

      if (!audioBuffer || audioBuffer.byteLength === 0) {
        return new Response(JSON.stringify({ error: 'TTS audio unavailable' }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const audioResp = new Response(audioBuffer, {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'audio/mpeg',
          'Cache-Control': 'public, max-age=2592000',
          'X-Ephphatha-TTS-Provider': providerUsed
        }
      });
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(cache.put(cacheKey, audioResp.clone()));
      }
      return audioResp;
    }

    // ========================================================================
    // ROUTE 3c: Christmas Special Beacon Proxy with Cloudflare Geo (`request.cf`)
    // Attaches coarse City, Region, Country silently (zero browser location prompt)
    // and forwards to Google Sheets (`Christmas_25_Stats`).
    // ========================================================================
    if (url.pathname === '/api/christmas-beacon' && request.method === 'POST') {
      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const cf = request.cf || {};
      const cfCity = String(cf.city || '').trim();
      const cfRegion = String(cf.region || cf.regionCode || '').trim();
      const cfCountry = String(cf.country || '').trim();
      const cfPostal = String(cf.postalCode || '').trim();
      const locParts = [cfCity, cfRegion, cfCountry].filter(Boolean);
      const cfLocation = locParts.length ? locParts.join(', ') : '';

      const enrichedPayload = {
        ...(body.payload || body || {}),
        city: cfCity || (body.payload && body.payload.city) || '',
        region: cfRegion || (body.payload && body.payload.region) || '',
        country: cfCountry || (body.payload && body.payload.country) || '',
        postalCode: cfPostal || (body.payload && body.payload.postalCode) || '',
        location: cfLocation || (body.payload && body.payload.location) || ''
      };

      const defaultSheetsUrl = 'https://script.google.com/macros/s/AKfycbyNDknOG3kaKl0Fuv94QbM_vd2Z6rh3C4m1ZUYtBURDX6_6ZFwc-BPHUXjyKmI4fsk/exec';
      const headerSheetUrl = request.headers.get('X-Google-Sheet-Url');
      const sheetsUrl = env.GOOGLE_SHEETS_WEBAPP_URL || (isAllowedGoogleSheetsUrl(headerSheetUrl) ? headerSheetUrl : defaultSheetsUrl);

      const forwardPromise = fetch(sheetsUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'syncchristmasbeacon', payload: enrichedPayload })
      }).catch(() => {});

      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(forwardPromise);
      } else {
        await forwardPromise;
      }

      return new Response(JSON.stringify({ ok: true, location: cfLocation }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // ========================================================================
    // ROUTE 4: Health & Security Posture Verification (`/health` or `/`)
    // ========================================================================
    return new Response(
      JSON.stringify({
        status: 'Ephphatha Edge Gateway Active',
        version: '3.0.0-ENTERPRISE',
        http206ByteRange: true,
        autoFolderDiscovery: true,
        rateLimitRpm: 30,
        authConfigured: Boolean(env.GDRIVE_API_KEY || env.GDRIVE_REFRESH_TOKEN || env.GDRIVE_ACCESS_TOKEN)
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
};
