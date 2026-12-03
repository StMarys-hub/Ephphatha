/**
 * EPHPHATHA CONTINUOUS VERSE-BY-VERSE SPEECH ENGINE
 * Shared across Christmas 25-Day Plan, 365-Day Daily Reading, and 73-Book Canonical Bible.
 *
 * Features:
 *  1. Continuous auto-advance: tapping Listen on any verse reads that verse
 *     and automatically proceeds one by one through the rest of the passage/chapter.
 *  2. iPad / iPhone / Cross-Device Natural English & Malayalam Voice:
 *     - Reuses a single `HTMLAudioElement` (`playsinline`, `crossOrigin="anonymous"`)
 *       with zero unlock race conditions on iOS/iPadOS Safari.
 *     - Streams cached MP3 audio via Cloudflare Edge `/tts` (Azure Neural / WaveNet /
 *       Translate TTS fallback) + silent next-verse prefetching for zero stutter.
 *     - Falls back to native `speechSynthesis` when offline or if Edge `/tts` fails twice.
 *  3. Compatible with older iPads (iOS/iPadOS < 16.4 — no regex lookbehind).
 */

const DEFAULT_EDGE_TTS_BASE = 'https://ephphatha-edge-proxy.jimmymj.workers.dev';

function getEdgeProxyBaseUrl() {
  try {
    const custom = localStorage.getItem('ephphatha_edge_proxy_url');
    return (custom || DEFAULT_EDGE_TTS_BASE).replace(/\/+$/, '');
  } catch (_) {
    return DEFAULT_EDGE_TTS_BASE;
  }
}

/**
 * Lookbehind-free sentence/clause splitter (safe on older iOS/iPadOS < 16.4 Safari).
 */
function splitTextIntoChunks(text, maxLen = 180) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const chunks = [];
  const sentences = clean.match(/[^.?!;।]+[.?!;।]*\s*/g) || [clean];
  let current = '';

  for (const rawPart of sentences) {
    const part = rawPart.trim();
    if (!part) continue;
    if ((current ? `${current} ${part}` : part).length <= maxLen) {
      current = current ? `${current} ${part}` : part;
    } else {
      if (current) {
        chunks.push(current);
        current = '';
      }
      if (part.length <= maxLen) {
        current = part;
      } else {
        const words = part.split(/\s+/);
        for (const w of words) {
          if ((current ? `${current} ${w}` : w).length <= maxLen) {
            current = current ? `${current} ${w}` : w;
          } else {
            if (current) chunks.push(current);
            current = w;
          }
        }
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function pickBestNativeVoice(langCode) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  if (langCode === 'ml') {
    return (
      voices.find(v => /^ml(-|_|$)/i.test(v.lang) && /natural|neural|google|wavenet|sobhana/i.test(v.name)) ||
      voices.find(v => /^ml(-|_|$)/i.test(v.lang)) ||
      voices.find(v => /malayalam/i.test(v.name)) ||
      null
    );
  }

  const enVoices = voices.filter(v => /^en(-|_|$)/i.test(v.lang));
  return (
    enVoices.find(v => /natural|neural|enhanced|premium/i.test(v.name)) ||
    enVoices.find(v => /google us english|samantha|ava|allison|aria|jenny/i.test(v.name)) ||
    enVoices.find(v => /^en-US$/i.test(v.lang)) ||
    enVoices[0] ||
    null
  );
}

export class ChristmasSpeechEngine {
  constructor() {
    this.audioEl = null;
    this.isPlaying = false;
    this.runId = 0;
    this.currentIndex = -1;
    this.currentLang = 'en';
    this.currentScopeId = '';
    this.playbackRate = 1;
    this.verses = [];
    this.onStateChange = null;
    this.onWarning = null;
    this.consecutiveEdgeFailures = 0;
  }

  ensureAudioElement() {
    if (!this.audioEl && typeof Audio !== 'undefined') {
      this.audioEl = new Audio();
      this.audioEl.preload = 'auto';
      this.audioEl.crossOrigin = 'anonymous';
      this.audioEl.setAttribute('playsinline', '');
    }
    return this.audioEl;
  }

  syncMediaSession() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      if (!this.isPlaying) {
        navigator.mediaSession.playbackState = 'none';
        return;
      }
      if (window.MediaMetadata) {
        const total = this.verses.length || 1;
        const idx = Math.max(0, this.currentIndex) + 1;
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `Verse ${idx} of ${total} (${this.currentLang === 'ml' ? 'മലയാളം' : 'English'})`,
          artist: 'Ephphatha Scripture Reading',
          album: 'Ephphatha Sanctuary',
          artwork: [
            { src: './icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: './icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
      }
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('pause', () => this.stop());
      navigator.mediaSession.setActionHandler('stop', () => this.stop());
      navigator.mediaSession.setActionHandler('previoustrack', () => this.jumpRelative(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => this.jumpRelative(1));
    } catch (_) { /* ignore */ }
  }

  syncFloatingMiniBar() {
    if (typeof document === 'undefined') return;
    let bar = document.getElementById('ephphatha-tts-minibar');
    if (!this.isPlaying || this.currentIndex < 0) {
      if (bar) bar.remove();
      return;
    }

    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ephphatha-tts-minibar';
      bar.className = 'eph-tts-minibar';
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', 'Verse reading audio controls');
      bar.innerHTML = `
        <button type="button" class="eph-tts-btn" data-tts-act="prev" aria-label="Previous verse" title="Previous verse">⏮</button>
        <span class="eph-tts-label" id="eph-tts-label"></span>
        <button type="button" class="eph-tts-btn eph-tts-speed" data-tts-act="speed" aria-label="Change reading speed" title="Reading speed">1x</button>
        <button type="button" class="eph-tts-btn" data-tts-act="next" aria-label="Next verse" title="Next verse">⏭</button>
        <button type="button" class="eph-tts-btn eph-tts-stop" data-tts-act="stop" aria-label="Stop reading aloud" title="Stop">⏹</button>
      `;
      bar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-tts-act]');
        if (!btn) return;
        const act = btn.getAttribute('data-tts-act');
        if (act === 'stop') this.stop();
        else if (act === 'prev') this.jumpRelative(-1);
        else if (act === 'next') this.jumpRelative(1);
        else if (act === 'speed') this.cyclePlaybackRate();
      });
      document.body.appendChild(bar);
    }

    const total = this.verses.length || 1;
    const labelEl = bar.querySelector('#eph-tts-label');
    if (labelEl) {
      const langTag = this.currentLang === 'ml' ? 'മല' : 'EN';
      labelEl.textContent = `🔊 ${langTag} • ${this.currentIndex + 1}/${total}`;
    }
    const speedBtn = bar.querySelector('[data-tts-act="speed"]');
    if (speedBtn) {
      speedBtn.textContent = `${this.playbackRate}x`;
    }
    const prevBtn = bar.querySelector('[data-tts-act="prev"]');
    if (prevBtn) prevBtn.disabled = this.currentIndex <= 0;
    const nextBtn = bar.querySelector('[data-tts-act="next"]');
    if (nextBtn) nextBtn.disabled = this.currentIndex >= total - 1;
  }

  cyclePlaybackRate() {
    const speeds = [0.85, 1, 1.15];
    const nextIdx = (speeds.indexOf(this.playbackRate) + 1) % speeds.length;
    this.playbackRate = speeds[nextIdx];
    if (this.audioEl) {
      try { this.audioEl.playbackRate = this.playbackRate; } catch (_) { /* ignore */ }
    }
    this.syncFloatingMiniBar();
  }

  jumpRelative(delta) {
    if (!this.isPlaying || !Array.isArray(this.verses) || !this.verses.length) return;
    const nextIdx = Math.max(0, Math.min(this.verses.length - 1, this.currentIndex + delta));
    if (nextIdx === this.currentIndex) return;
    const savedScope = this.currentScopeId;
    this.startFromVerse(this.verses, nextIdx, this.currentLang, {
      onStateChange: this.onStateChange,
      onWarning: this.onWarning,
      scopeId: savedScope
    });
  }

  notifyState() {
    this.syncFloatingMiniBar();
    this.syncMediaSession();
    if (typeof this.onStateChange === 'function') {
      try {
        this.onStateChange({
          isPlaying: this.isPlaying,
          currentIndex: this.currentIndex,
          lang: this.currentLang
        });
      } catch (_) { /* ignore */ }
    }
  }

  stop() {
    this.runId++;
    this.isPlaying = false;
    this.currentIndex = -1;

    try {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } catch (_) { /* ignore */ }

    if (this.audioEl) {
      try {
        this.audioEl.onended = null;
        this.audioEl.onerror = null;
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
      } catch (_) { /* ignore */ }
    }

    this.notifyState();
  }

  playAudioUrl(url, myRunId) {
    return new Promise((resolve, reject) => {
      if (myRunId !== this.runId) {
        resolve('cancelled');
        return;
      }
      const audio = this.ensureAudioElement();
      if (!audio) {
        reject(new Error('Audio element unavailable'));
        return;
      }

      let settled = false;
      const watchdog = setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          reject(new Error('Audio playback timeout'));
        }
      }, 28000);

      const cleanup = () => {
        clearTimeout(watchdog);
        audio.onended = null;
        audio.onerror = null;
      };

      audio.onended = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve('ended');
      };
      audio.onerror = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Edge TTS audio load error'));
      };

      audio.muted = false;
      audio.src = url;
      audio.playbackRate = this.playbackRate || 1;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(err);
        });
      }
    });
  }

  speakNativeUtterance(text, langCode, myRunId) {
    return new Promise((resolve, reject) => {
      if (myRunId !== this.runId) {
        resolve('cancelled');
        return;
      }
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        reject(new Error('SpeechSynthesis unsupported'));
        return;
      }

      const voice = pickBestNativeVoice(langCode);
      if (langCode === 'ml' && !voice) {
        reject(new Error('NO_NATIVE_ML_VOICE'));
        return;
      }

      try {
        if (window.speechSynthesis.speaking) {
          window.speechSynthesis.cancel();
        }
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = langCode === 'ml' ? 'ml-IN' : 'en-US';
        utter.rate = Number(((langCode === 'ml' ? 0.92 : 0.94) * (this.playbackRate || 1)).toFixed(2));
        if (voice) utter.voice = voice;

        let settled = false;
        const watchdog = setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve('timeout');
          }
        }, 30000);

        utter.onend = () => {
          if (settled) return;
          settled = true;
          clearTimeout(watchdog);
          resolve('ended');
        };
        utter.onerror = (evt) => {
          if (settled) return;
          settled = true;
          clearTimeout(watchdog);
          if (evt && (evt.error === 'canceled' || evt.error === 'interrupted')) {
            resolve('cancelled');
          } else {
            reject(new Error(evt?.error || 'speech_error'));
          }
        };
        window.speechSynthesis.speak(utter);
      } catch (err) {
        reject(err);
      }
    });
  }

  async speakSingleVerseText(text, langCode, myRunId) {
    const clean = String(text || '').trim();
    if (!clean || myRunId !== this.runId) return;

    // 1. Prefer Natural Cloud Audio via Cloudflare Edge `/tts` for BOTH English & Malayalam
    if (this.consecutiveEdgeFailures < 2 && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const chunks = splitTextIntoChunks(clean, 180);
      const base = getEdgeProxyBaseUrl();
      const ttsLang = langCode === 'ml' ? 'ml' : 'en';
      try {
        for (const chunk of chunks) {
          if (myRunId !== this.runId) return;
          const ttsUrl = `${base}/tts?lang=${ttsLang}&text=${encodeURIComponent(chunk)}`;
          await this.playAudioUrl(ttsUrl, myRunId);
        }
        this.consecutiveEdgeFailures = 0;
        return;
      } catch (_) {
        this.consecutiveEdgeFailures++;
      }
    }

    // 2. Native OS voice fallback (offline or if Edge `/tts` is temporarily unreachable)
    try {
      await this.speakNativeUtterance(clean, langCode === 'ml' ? 'ml' : 'en', myRunId);
    } catch (err) {
      if (err && err.message === 'NO_NATIVE_ML_VOICE') {
        if (typeof this.onWarning === 'function') {
          this.onWarning('Malayalam audio requires an internet connection on iPad/iPhone.');
        }
      }
      throw err;
    }
  }

  prefetchNextVerseAudio(verses, nextIndex, langCode) {
    if (this.consecutiveEdgeFailures >= 2) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (!Array.isArray(verses) || nextIndex < 0 || nextIndex >= verses.length) return;
    const nextVerse = verses[nextIndex];
    const nextTxt = langCode === 'ml' ? (nextVerse?.ml || '') : (nextVerse?.en || nextVerse?.ml || '');
    const chunks = splitTextIntoChunks(nextTxt, 180);
    if (!chunks.length) return;
    const base = getEdgeProxyBaseUrl();
    const ttsLang = langCode === 'ml' ? 'ml' : 'en';
    const nextUrl = `${base}/tts?lang=${ttsLang}&text=${encodeURIComponent(chunks[0])}`;
    fetch(nextUrl, { mode: 'cors' }).catch(() => {});
  }

  /**
   * Starts reading from `startIndex` and automatically continues verse-by-verse
   * to the end of `verses`. Tapping the currently-playing verse stops playback.
   */
  async startFromVerse(verses, startIndex, langCode, { onStateChange = null, onWarning = null, scopeId = '' } = {}) {
    if (onStateChange) this.onStateChange = onStateChange;
    if (onWarning) this.onWarning = onWarning;

    // Toggle off if tapping the exact verse, language, and passage already playing
    if (
      this.isPlaying &&
      this.currentIndex === startIndex &&
      this.currentLang === langCode &&
      this.currentScopeId === scopeId
    ) {
      this.stop();
      return;
    }

    this.stop();
    if (!Array.isArray(verses) || startIndex < 0 || startIndex >= verses.length) return;

    // Fresh user tap resets transient Edge TTS failure counter so audio recovers automatically
    this.consecutiveEdgeFailures = 0;

    const myRunId = ++this.runId;
    this.verses = verses;
    this.currentLang = langCode;
    this.currentScopeId = scopeId;
    this.isPlaying = true;

    for (let i = startIndex; i < verses.length; i++) {
      if (myRunId !== this.runId) break;

      const v = verses[i];
      const txt = langCode === 'ml' ? (v?.ml || '') : (v?.en || v?.ml || '');
      if (!txt.trim()) continue;

      this.currentIndex = i;
      this.notifyState();

      // Prefetch the next verse's audio in the background so transitions have zero stutter
      if (i + 1 < verses.length) {
        this.prefetchNextVerseAudio(verses, i + 1, langCode);
      }

      try {
        await this.speakSingleVerseText(txt, langCode, myRunId);
      } catch (_) {
        if (myRunId === this.runId) {
          this.stop();
        }
        return;
      }

      if (myRunId !== this.runId) break;

      if (i < verses.length - 1) {
        await new Promise(r => setTimeout(r, 350));
      }
    }

    if (myRunId === this.runId) {
      this.isPlaying = false;
      this.currentIndex = -1;
      this.notifyState();
    }
  }
}

export const christmasSpeechEngine = new ChristmasSpeechEngine();
