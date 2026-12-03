/**
 * EPHPHATHA CHRISTMAS SPECIAL: CONTINUOUS VERSE-BY-VERSE SPEECH ENGINE
 *
 * Features:
 *  1. Continuous auto-advance: tapping Listen on any verse reads that verse
 *     and automatically proceeds one by one through the rest of the passage.
 *  2. iPad / iPhone / Cross-Device Natural Malayalam Voice:
 *     - Reuses a single unlocked HTMLAudioElement inside the tap gesture so
 *       iOS/iPadOS Safari allows seamless multi-verse playback without autoplay blocks.
 *     - For Malayalam (`ml`), routes through the Cloudflare Edge `/tts` endpoint
 *       (Azure Neural `ml-IN-SobhanaNeural` / Google WaveNet / Translate TTS fallback)
 *       so iPads and iPhones—which lack a native Malayalam OS voice—play warm,
 *       natural Malayalam audio!
 *     - Automatically falls back to native `speechSynthesis` if a real `ml-IN`
 *       OS voice is installed and Edge `/tts` is unavailable.
 *  3. Natural English voice selection (prefers Enhanced/Natural/Google/Samantha voices).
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
 * Splits long Malayalam verses into <= 180-character natural sentence/clause chunks
 * so TTS audio streams start fast and never exceed provider length limits.
 */
function splitTextIntoChunks(text, maxLen = 180) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const chunks = [];
  const sentences = clean.split(/(?<=[.?!;।])\s+/);
  let current = '';

  for (const part of sentences) {
    if (!part) continue;
    if ((current + ' ' + part).trim().length <= maxLen) {
      current = (current ? current + ' ' : '') + part;
    } else {
      if (current) {
        chunks.push(current);
        current = '';
      }
      if (part.length <= maxLen) {
        current = part;
      } else {
        // Split long clause by commas or spaces
        const words = part.split(/\s+/);
        for (const w of words) {
          if ((current + ' ' + w).trim().length <= maxLen) {
            current = (current ? current + ' ' : '') + w;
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
  if (!('speechSynthesis' in window)) return null;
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

  // English: prefer natural / enhanced / neural voices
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
    this.verses = [];
    this.onStateChange = null;
    this.onWarning = null;
    this.edgeTtsAvailable = null; // null = unknown, true/false cached per session
  }

  ensureAudioElement() {
    if (!this.audioEl && typeof Audio !== 'undefined') {
      this.audioEl = new Audio();
      this.audioEl.preload = 'auto';
      this.audioEl.setAttribute('playsinline', '');
    }
    return this.audioEl;
  }

  /**
   * Unlocks audio playback inside a direct user tap gesture on iPad/iPhone Safari.
   */
  unlockForMobileTap() {
    const audio = this.ensureAudioElement();
    if (!audio) return;
    try {
      // Silent tiny WAV data URI to prime Safari's media element on user tap
      if (!audio.src || audio.paused) {
        audio.muted = true;
        audio.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
        const p = audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            audio.pause();
            audio.muted = false;
          }).catch(() => {
            audio.muted = false;
          });
        } else {
          audio.muted = false;
        }
      }
    } catch (_) {
      audio.muted = false;
    }
  }

  notifyState() {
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

      const cleanup = () => {
        audio.onended = null;
        audio.onerror = null;
      };

      audio.onended = () => {
        cleanup();
        resolve('ended');
      };
      audio.onerror = () => {
        cleanup();
        reject(new Error('Edge TTS audio load error'));
      };

      audio.muted = false;
      audio.src = url;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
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
      // On iPad/iPhone, Safari has no Malayalam OS voice — reject cleanly so caller can warn/fallback
      if (langCode === 'ml' && !voice) {
        reject(new Error('NO_NATIVE_ML_VOICE'));
        return;
      }

      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = langCode === 'ml' ? 'ml-IN' : 'en-US';
        utter.rate = langCode === 'ml' ? 0.92 : 0.94;
        if (voice) utter.voice = voice;

        utter.onend = () => resolve('ended');
        utter.onerror = (evt) => {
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

    // 1. Prefer Natural Cloud Neural Audio via Cloudflare Edge `/tts` for BOTH English & Malayalam
    if (this.edgeTtsAvailable !== false) {
      const chunks = splitTextIntoChunks(clean, 180);
      const base = getEdgeProxyBaseUrl();
      const ttsLang = langCode === 'ml' ? 'ml' : 'en';
      try {
        for (const chunk of chunks) {
          if (myRunId !== this.runId) return;
          const ttsUrl = `${base}/tts?lang=${ttsLang}&text=${encodeURIComponent(chunk)}`;
          await this.playAudioUrl(ttsUrl, myRunId);
        }
        this.edgeTtsAvailable = true;
        return;
      } catch (_) {
        // Edge /tts not deployed yet or offline — fall back to native OS voice below
        this.edgeTtsAvailable = false;
      }
    }

    // 2. Native OS voice fallback (offline or before Edge /tts is deployed)
    try {
      await this.speakNativeUtterance(clean, langCode === 'ml' ? 'ml' : 'en', myRunId);
    } catch (err) {
      if (err && err.message === 'NO_NATIVE_ML_VOICE') {
        if (typeof this.onWarning === 'function') {
          this.onWarning('Malayalam voice is not installed on this device yet. Deploy the updated Cloudflare Edge /tts route for natural Malayalam & English audio.');
        }
      }
      throw err;
    }
  }

  prefetchNextVerseAudio(verses, nextIndex, langCode) {
    if (this.edgeTtsAvailable === false) return;
    if (!Array.isArray(verses) || nextIndex < 0 || nextIndex >= verses.length) return;
    const nextVerse = verses[nextIndex];
    const nextTxt = langCode === 'ml' ? (nextVerse?.ml || '') : (nextVerse?.en || nextVerse?.ml || '');
    const chunks = splitTextIntoChunks(nextTxt, 180);
    if (!chunks.length) return;
    const base = getEdgeProxyBaseUrl();
    const ttsLang = langCode === 'ml' ? 'ml' : 'en';
    const nextUrl = `${base}/tts?lang=${ttsLang}&text=${encodeURIComponent(chunks[0])}`;
    // Warm Cloudflare Edge + browser cache silently while current verse plays
    fetch(nextUrl, { mode: 'cors' }).catch(() => {});
  }

  /**
   * Starts reading from `startIndex` and automatically continues verse-by-verse
   * to the end of `verses`. Tapping the currently-playing verse stops playback.
   */
  async startFromVerse(verses, startIndex, langCode, { onStateChange = null, onWarning = null } = {}) {
    if (onStateChange) this.onStateChange = onStateChange;
    if (onWarning) this.onWarning = onWarning;

    // Toggle off if tapping the exact verse & language already playing
    if (this.isPlaying && this.currentIndex === startIndex && this.currentLang === langCode) {
      this.stop();
      return;
    }

    this.stop();
    if (!Array.isArray(verses) || startIndex < 0 || startIndex >= verses.length) return;

    // Unlock HTMLAudioElement synchronously inside user gesture for iPad/iPhone Safari (EN & ML)
    this.unlockForMobileTap();

    const myRunId = ++this.runId;
    this.verses = verses;
    this.currentLang = langCode;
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
        // Stop cleanly on unrecoverable error (e.g. missing iPad Malayalam voice before Edge /tts deploy)
        if (myRunId === this.runId) {
          this.stop();
        }
        return;
      }

      if (myRunId !== this.runId) break;

      // Gentle 350ms breath pause before advancing to the next verse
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
