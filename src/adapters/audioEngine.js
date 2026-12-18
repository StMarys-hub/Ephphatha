/**
 * EPHPHATHA ADAPTER LAYER: HTTP 206 BYTE-RANGE EDGE AUDIO ENGINE & YOUTUBE BIBLE AUDIO
 * Streams real MP3/M4A audio from Cloudflare Edge Proxy (`https://ephphatha-edge-proxy.jimmymj.workers.dev/audio/<FILE_ID>`)
 * for Malayalam (Google Drive) and official Ascension 'The Bible in a Year' audio for English (YouTube series with Fr. Mike Schmitz)
 * with unified native playback, scrubber progress bar, lockscreen media controls, and speed controls across all 365 days.
 */

import { YouTubeAudioAdapter } from './youtubeAudioAdapter.js';

export function normalizeGoogleDriveAudioId(raw = '') {
  const str = String(raw || '').trim();
  if (!str) return '';

  // 1. If it was corrupted in localStorage as `httpsephphatha-edge-proxy...audio<ID>`
  const corruptedMatch = str.match(/workersdevaudio([a-zA-Z0-9_-]{20,})$/i);
  if (corruptedMatch) return corruptedMatch[1];

  // 2. If it's a full Cloudflare Worker URL: `https://.../audio/<ID>`
  const workerMatch = str.match(/\/audio\/([a-zA-Z0-9_-]{15,})/i);
  if (workerMatch) return workerMatch[1];

  // 3. If it's a Google Drive Share URL: `https://drive.google.com/file/d/<ID>/view`
  const driveMatch = str.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
  if (driveMatch) return driveMatch[1];

  // 4. If it's a Google Drive `?id=<ID>` link
  const idParamMatch = str.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
  if (idParamMatch) return idParamMatch[1];

  // 5. Raw File ID
  return str.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function formatSecondsAsTime(sec = 0) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const remS = s % 60;
  return `${String(m).padStart(2, '0')}:${String(remS).padStart(2, '0')}`;
}

export class EphphathaAudioEngine {
  constructor() {
    this.isPlaying = false;
    this.currentDay = 1;
    this.currentTimeSec = 0;
    this.durationSec = 1345;
    this.playbackRate = 1.0;
    this.ambientPadEnabled = false;
    this.prefetchedNextDay = null;
    this.prefetchedAudioKeys = new Set();
    this.scheduleByDayMap = {};
    this.currentFileId = '';
    this.usingEdgeStream = false;
    this.triedLocalProxyFallback = false;
    this.pendingSavedSeekSec = 0;
    this.edgeProxyBaseUrl = (typeof localStorage !== 'undefined' && localStorage.getItem('ephphatha_edge_proxy_url')) || 'https://ephphatha-edge-proxy.jimmymj.workers.dev';
    this.lastLoadedSchedule = null;

    // Active Audio Language: 'ml' (Google Drive) | 'en' (YouTube Fr. Mike Schmitz)
    this.activeAudioSource = (typeof localStorage !== 'undefined' && localStorage.getItem('ephphatha_audio_lang')) || 'ml';

    // Continuous Auto-Advance & Sleep Timer State
    this.autoAdvanceEnabled = typeof localStorage !== 'undefined'
      ? localStorage.getItem('ephphatha_audio_auto_advance') !== 'false'
      : true;
    this.sleepTimerMode = 'off'; // 'off' | '15m' | '30m' | 'eod'
    this.sleepTimerEndsAt = null;
    this.sleepTimerTimeoutId = null;
    this.sleepTimerTickId = null;
    this.bufferedSec = 0;

    // YouTube Audio Adapter for English dataset and metadata
    this.youtubeAdapter = new YouTubeAudioAdapter();

    // Unified HTML5 Audio element for seamless HTTP 206 byte-range streaming for BOTH ML and EN
    this.htmlAudio = typeof Audio !== 'undefined' ? new Audio() : { addEventListener: () => {} };
    if (this.htmlAudio.preload) this.htmlAudio.preload = 'metadata';

    if (typeof this.htmlAudio.addEventListener === 'function') {
      this.htmlAudio.addEventListener('loadedmetadata', () => {
      if (this.htmlAudio.duration && isFinite(this.htmlAudio.duration)) {
        this.durationSec = Math.floor(this.htmlAudio.duration);
      }
      if (this.pendingSavedSeekSec > 0 && this.pendingSavedSeekSec < this.durationSec - 5) {
        try {
          this.htmlAudio.currentTime = this.pendingSavedSeekSec;
          this.currentTimeSec = this.pendingSavedSeekSec;
        } catch (_) { /* ignore */ }
        this.pendingSavedSeekSec = 0;
      }
      this.updateMediaSessionPosition();
      this.emit();
    });

    this.htmlAudio.addEventListener('play', () => {
      this.updateMediaSessionPlaybackState('playing');
      this.updateMediaSessionPosition();
    });

    this.htmlAudio.addEventListener('pause', () => {
      this.updateMediaSessionPlaybackState('paused');
      this.updateMediaSessionPosition();
    });

    this.htmlAudio.addEventListener('ratechange', () => {
      this.updateMediaSessionPosition();
    });

    this.htmlAudio.addEventListener('durationchange', () => {
      if (this.htmlAudio.duration && isFinite(this.htmlAudio.duration)) {
        const nextDur = Math.floor(this.htmlAudio.duration);
        if (nextDur > 0 && nextDur !== this.durationSec) {
          this.durationSec = nextDur;
          this.emit();
        }
      }
    });

    this.htmlAudio.addEventListener('timeupdate', () => {
      if (this.usingEdgeStream) {
        this.currentTimeSec = this.htmlAudio.currentTime;
        this.updateBufferedSec();
        this.emit();
      }
    });

    this.htmlAudio.addEventListener('progress', () => {
      if (this.usingEdgeStream) {
        this.updateBufferedSec();
        this.emit();
      }
    });

    this.htmlAudio.addEventListener('ended', () => {
      this.triggerTrackEnded();
    });

    this.htmlAudio.addEventListener('error', (e) => {
      console.warn('[Ephphatha Audio Stream Error]', e);
      // If direct Edge Worker URL encountered an issue for ML, try local `/audio/<ID>` proxy before falling back
      if (this.activeAudioSource === 'ml' && this.usingEdgeStream && !this.triedLocalProxyFallback && this.currentFileId) {
        this.triedLocalProxyFallback = true;
        this.htmlAudio.src = `/audio/${encodeURIComponent(this.currentFileId)}`;
        if (this.isPlaying) {
          this.htmlAudio.play().catch(() => {
            this.usingEdgeStream = false;
          });
        }
        return;
      }
      this.usingEdgeStream = false;
      this.emit();
    });
    }

    this.audioCtx = null;
    this.gainNode = null;
    this.oscillators = [];
    this.tickInterval = null;
    this.listeners = new Set();
    this.endedListeners = new Set();
    this.sleepExpiredListeners = new Set();
  }

  updateBufferedSec() {
    try {
      const b = this.htmlAudio?.buffered;
      if (!b || b.length === 0) {
        this.bufferedSec = 0;
        return;
      }
      let maxEnd = 0;
      for (let i = 0; i < b.length; i++) {
        const end = b.end(i);
        if (end > maxEnd) maxEnd = end;
      }
      this.bufferedSec = Math.min(this.durationSec, Math.max(this.currentTimeSec, maxEnd));
    } catch (_) {
      this.bufferedSec = 0;
    }
  }

  setAutoAdvance(enabled) {
    this.autoAdvanceEnabled = Boolean(enabled);
    try {
      localStorage.setItem('ephphatha_audio_auto_advance', this.autoAdvanceEnabled ? 'true' : 'false');
    } catch (_) { /* ignore */ }
    this.emit();
  }

  onSleepExpired(fn) {
    this.sleepExpiredListeners.add(fn);
    return () => this.sleepExpiredListeners.delete(fn);
  }

  setSleepTimer(mode = 'off') {
    if (this.sleepTimerTimeoutId) {
      clearTimeout(this.sleepTimerTimeoutId);
      this.sleepTimerTimeoutId = null;
    }
    if (this.sleepTimerTickId) {
      clearInterval(this.sleepTimerTickId);
      this.sleepTimerTickId = null;
    }

    const validMode = ['off', '15m', '30m', 'eod'].includes(mode) ? mode : 'off';
    this.sleepTimerMode = validMode;
    this.sleepTimerEndsAt = null;

    if (validMode === '15m' || validMode === '30m') {
      const mins = validMode === '15m' ? 15 : 30;
      const ms = mins * 60 * 1000;
      this.sleepTimerEndsAt = Date.now() + ms;

      this.sleepTimerTimeoutId = setTimeout(() => {
        this.pause();
        this.setSleepTimer('off');
        this.sleepExpiredListeners.forEach(fn => {
          try { fn(validMode); } catch (_) { /* ignore */ }
        });
      }, ms);

      this.sleepTimerTickId = setInterval(() => {
        if (!this.sleepTimerEndsAt) {
          clearInterval(this.sleepTimerTickId);
          this.sleepTimerTickId = null;
          return;
        }
        this.emit();
      }, 1000);
    }

    this.emit();
  }

  getSleepTimerRemainingSec() {
    if (!this.sleepTimerEndsAt) return 0;
    return Math.max(0, Math.ceil((this.sleepTimerEndsAt - Date.now()) / 1000));
  }

  setAudioSource(lang = 'ml') {
    const nextLang = lang === 'en' ? 'en' : 'ml';
    if (this.activeAudioSource === nextLang) return;

    const wasPlaying = this.isPlaying;
    this.pause();
    this.activeAudioSource = nextLang;
    try {
      localStorage.setItem('ephphatha_audio_lang', nextLang);
    } catch (_) { /* ignore */ }

    if (this.lastLoadedSchedule) {
      const nextSched = this.scheduleByDayMap?.[this.lastLoadedSchedule.day_number + 1] || null;
      this.loadDayAudio(this.lastLoadedSchedule, this.currentTimeSec, wasPlaying, nextSched);
    } else {
      this.emit();
    }
  }

  setScheduleMap(scheduleByDay) {
    if (scheduleByDay && typeof scheduleByDay === 'object') {
      this.scheduleByDayMap = scheduleByDay;
    }
  }

  hasPrefetchedDay(dayNum) {
    if (!dayNum) return false;
    const prefix = `${this.activeAudioSource}:${dayNum}:`;
    for (const k of this.prefetchedAudioKeys) {
      if (k.startsWith(prefix)) return true;
    }
    return false;
  }

  async prefetchNextDayAudio(nextDay, nextDaySchedule = null) {
    const day = Number(nextDay);
    if (!day || day < 1 || day > 365) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    if (typeof navigator !== 'undefined' && navigator.connection?.saveData === true) return false;
    if (typeof fetch !== 'function') return false;

    let url = '';
    if (this.activeAudioSource === 'en') {
      const enData = this.youtubeAdapter ? this.youtubeAdapter.getDayVideoData(day) : null;
      url = enData?.audio_url || '';
    } else {
      const sched = nextDaySchedule || this.scheduleByDayMap?.[day] || null;
      const nextFileId = normalizeGoogleDriveAudioId(sched?.gdrive_audio_file_id || '');
      const isRealDriveId = Boolean(nextFileId && !nextFileId.startsWith('1Ephphatha_Day_'));
      if (!isRealDriveId || !this.edgeProxyBaseUrl) return false;
      const versionTag = sched?.gdrive_audio_version ? `?v=${encodeURIComponent(sched.gdrive_audio_version)}` : '';
      url = `${this.edgeProxyBaseUrl}/audio/${encodeURIComponent(nextFileId)}${versionTag}`;
    }

    if (!url) return false;
    const cacheKey = `${this.activeAudioSource}:${day}:${url}`;
    if (this.prefetchedAudioKeys.has(cacheKey)) return true;

    try {
      const res = await fetch(url, {
        headers: { Range: 'bytes=0-65535' }
      });
      if (res && (res.ok || res.status === 206)) {
        try {
          await res.body?.cancel?.();
        } catch (_) { /* ignore */ }
        this.prefetchedAudioKeys.add(cacheKey);
        this.emit();
        return true;
      }
      return false;
    } catch (_) {
      // CORS or network error — ignore cleanly; NEVER fall back to mode: 'no-cors'
      return false;
    }
  }

  onEnded(fn) {
    this.endedListeners.add(fn);
    return () => this.endedListeners.delete(fn);
  }

  triggerTrackEnded() {
    const finishedDay = this.currentDay;
    const stopForSleepEod = this.sleepTimerMode === 'eod';
    if (stopForSleepEod) {
      this.setSleepTimer('off');
    }
    this.pause();
    const meta = {
      autoAdvance: this.autoAdvanceEnabled && !stopForSleepEod,
      sleepStopped: stopForSleepEod
    };
    this.endedListeners.forEach(fn => {
      try { fn(finishedDay, meta); } catch (_) { /* ignore */ }
    });
  }

  onStateChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const state = this.getState();
    this.listeners.forEach(fn => {
      try { fn(state); } catch (_) { /* ignore */ }
    });
  }

  setEdgeProxyUrl(url) {
    this.edgeProxyBaseUrl = String(url || '').replace(/\/+$/, '');
    try {
      localStorage.setItem('ephphatha_edge_proxy_url', this.edgeProxyBaseUrl);
    } catch (_) { /* ignore */ }
    this.emit();
  }

  getState() {
    const isEn = this.activeAudioSource === 'en';
    const ytData = this.youtubeAdapter ? this.youtubeAdapter.getDayVideoData(this.currentDay) : null;

    return {
      isPlaying: this.isPlaying,
      currentDay: this.currentDay,
      currentTimeSec: this.currentTimeSec,
      durationSec: this.durationSec,
      bufferedSec: this.usingEdgeStream ? this.bufferedSec : this.durationSec,
      playbackRate: this.playbackRate,
      autoAdvanceEnabled: this.autoAdvanceEnabled,
      sleepTimerMode: this.sleepTimerMode,
      sleepTimerRemainingSec: this.getSleepTimerRemainingSec(),
      ambientPadEnabled: this.ambientPadEnabled,
      prefetchedNextDay: this.prefetchedNextDay,
      usingEdgeStream: this.usingEdgeStream,
      edgeProxyBaseUrl: this.edgeProxyBaseUrl,
      currentFileId: this.currentFileId,
      activeAudioSource: this.activeAudioSource,
      youtubeVideoId: ytData?.video_id || '',
      youtubeTitle: ytData?.title || '',
      youtubeUrl: ytData?.youtube_url || '',
      http206HeaderStatus: isEn
        ? `🔴 EN • Fr. Mike Schmitz (The Bible in a Year)`
        : (this.usingEdgeStream
          ? `🟢 ML Audio Stream (${this.currentFileId.slice(0, 8)}...)`
          : (this.currentDay >= 365
            ? `HTTP 206 • Final Day (365)`
            : (!this.prefetchedNextDay
              ? `HTTP 206 • Ready`
              : (this.hasPrefetchedDay(this.prefetchedNextDay)
                ? `HTTP 206 • Day ${this.prefetchedNextDay} Pre-Cached`
                : `HTTP 206 • Day ${this.currentDay} Ready`))))
    };
  }

  loadDayAudio(daySchedule, savedTimestampSec = 0, autoPlay = false, nextDaySchedule = null) {
    const wasPlaying = this.isPlaying || Boolean(autoPlay);
    // Always stop and cleanly reset state before loading a new day's audio
    this.pause();

    this.lastLoadedSchedule = daySchedule;
    this.currentDay = daySchedule.day_number;
    this.prefetchedNextDay = this.currentDay < 365 ? this.currentDay + 1 : null;
    this.bufferedSec = 0;

    if (this.activeAudioSource === 'en') {
      const enData = this.youtubeAdapter.getDayVideoData(this.currentDay);
      this.durationSec = daySchedule.audio_duration_sec || 1345;
      this.currentTimeSec = Math.min(savedTimestampSec || 0, this.durationSec - 5);
      this.pendingSavedSeekSec = this.currentTimeSec;
      this.usingEdgeStream = true;

      const audioUrl = enData.audio_url;
      if (this.htmlAudio.src !== audioUrl) {
        this.htmlAudio.src = audioUrl;
      }
      this.htmlAudio.playbackRate = this.playbackRate;

      this.setupMediaSession(daySchedule);
      if (this.prefetchedNextDay) {
        this.prefetchNextDayAudio(this.prefetchedNextDay, nextDaySchedule).catch(() => {});
      }
      if (wasPlaying) {
        this.play(true);
      }
      this.emit();
      return;
    }

    // Malayalam Google Drive Loading
    this.durationSec = daySchedule.audio_duration_sec || 1345;
    this.currentTimeSec = Math.min(savedTimestampSec || 0, this.durationSec - 5);
    this.pendingSavedSeekSec = this.currentTimeSec;
    this.currentFileId = normalizeGoogleDriveAudioId(daySchedule.gdrive_audio_file_id || '');
    this.triedLocalProxyFallback = false;

    const isRealDriveId = Boolean(this.currentFileId && !this.currentFileId.startsWith('1Ephphatha_Day_'));
    if (isRealDriveId && this.edgeProxyBaseUrl) {
      this.usingEdgeStream = true;
      const versionTag = daySchedule.gdrive_audio_version ? `?v=${encodeURIComponent(daySchedule.gdrive_audio_version)}` : '';
      const streamUrl = `${this.edgeProxyBaseUrl}/audio/${encodeURIComponent(this.currentFileId)}${versionTag}`;
      if (this.htmlAudio.src !== streamUrl) {
        this.htmlAudio.src = streamUrl;
      }
      this.htmlAudio.playbackRate = this.playbackRate;
    } else {
      this.usingEdgeStream = false;
    }

    this.setupMediaSession(daySchedule);
    if (this.prefetchedNextDay) {
      this.prefetchNextDayAudio(this.prefetchedNextDay, nextDaySchedule).catch(() => {});
    }
    if (wasPlaying) {
      this.play(true);
    }
    this.emit();
  }

  setupMediaSession(daySchedule) {
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
      try {
        const isEn = this.activeAudioSource === 'en';
        const ytData = isEn && this.youtubeAdapter ? this.youtubeAdapter.getDayVideoData(this.currentDay) : null;

        navigator.mediaSession.metadata = new MediaMetadata({
          title: isEn
            ? (ytData?.title || `Day ${daySchedule.day_number}: The Bible in a Year`)
            : `Day ${daySchedule.day_number}: ${daySchedule.episode_title}`,
          artist: isEn
            ? 'Fr. Mike Schmitz & Jeff Cavins • Ascension'
            : `Ephphatha • Period ${daySchedule.period?.code || ''} (${daySchedule.period?.name || ''})`,
          album: isEn
            ? 'The Bible in a Year (Ascension)'
            : 'Ephphatha: Bible in a Year (Salvation History)',
          artwork: [
            { src: './icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: './icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
        navigator.mediaSession.setActionHandler('play', () => this.play());
        navigator.mediaSession.setActionHandler('pause', () => this.pause());
        navigator.mediaSession.setActionHandler('seekbackward', () => this.skip(-15));
        navigator.mediaSession.setActionHandler('seekforward', () => this.skip(15));
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (details && typeof details.seekTime === 'number' && this.htmlAudio && Number.isFinite(this.htmlAudio.duration)) {
            this.htmlAudio.currentTime = Math.max(0, Math.min(this.htmlAudio.duration, details.seekTime));
            this.updateMediaSessionPosition();
          }
        });
        navigator.mediaSession.setActionHandler('previoustrack', () => {
          if (typeof window !== 'undefined' && typeof window.selectJumpDay === 'function' && this.currentDay > 1) {
            window.selectJumpDay(this.currentDay - 1);
          }
        });
        navigator.mediaSession.setActionHandler('nexttrack', () => {
          if (typeof window !== 'undefined' && typeof window.selectJumpDay === 'function' && this.currentDay < 365) {
            window.selectJumpDay(this.currentDay + 1);
          }
        });
        this.updateMediaSessionPosition();
      } catch (_) { /* ignore */ }
    }
  }

  updateMediaSessionPlaybackState(state) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch (_) { /* ignore */ }
  }

  updateMediaSessionPosition() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') return;
    try {
      if (this.htmlAudio && Number.isFinite(this.htmlAudio.duration) && this.htmlAudio.duration > 0) {
        navigator.mediaSession.setPositionState({
          duration: this.htmlAudio.duration,
          playbackRate: this.htmlAudio.playbackRate || 1,
          position: Math.min(this.htmlAudio.currentTime || 0, this.htmlAudio.duration)
        });
      }
    } catch (_) { /* ignore */ }
  }

  startAmbientSanctuaryPad() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!this.audioCtx) {
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      this.stopAmbientSanctuaryPad();

      const masterGain = this.audioCtx.createGain();
      masterGain.gain.setValueAtTime(0.001, this.audioCtx.currentTime);
      masterGain.gain.exponentialRampToValueAtTime(0.035, this.audioCtx.currentTime + 1.2);
      masterGain.connect(this.audioCtx.destination);
      this.gainNode = masterGain;

      const freqs = [146.83, 220.0, 293.66, 369.99];
      this.oscillators = freqs.map((freq, idx) => {
        const osc = this.audioCtx.createOscillator();
        const oscGain = this.audioCtx.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
        oscGain.gain.setValueAtTime(idx === 0 ? 0.45 : 0.2, this.audioCtx.currentTime);
        osc.connect(oscGain);
        oscGain.connect(masterGain);
        osc.start();
        return osc;
      });
    } catch (_) { /* ignore */ }
  }

  stopAmbientSanctuaryPad() {
    try {
      if (this.gainNode && this.audioCtx) {
        this.gainNode.gain.setValueAtTime(0.0001, this.audioCtx.currentTime);
      }
      this.oscillators.forEach(osc => {
        try { osc.stop(); osc.disconnect(); } catch (_) { /* ignore */ }
      });
      this.oscillators = [];
    } catch (_) { /* ignore */ }
  }

  async play(force = false) {
    if (this.isPlaying && !force && this.htmlAudio && !this.htmlAudio.paused) return;
    this.isPlaying = true;
    this.stopAmbientSanctuaryPad();

    if (this.usingEdgeStream && this.htmlAudio && this.htmlAudio.src) {
      try {
        await this.htmlAudio.play();
        this.updateMediaSessionPlaybackState('playing');
        this.updateMediaSessionPosition();
        this.emit();
        return;
      } catch (err) {
        if (err.name === 'AbortError') {
          // Play request was superseded by a newer track selection; safe to ignore
          return;
        }
        console.warn('[Ephphatha Audio] Play error:', err);
        // Try local `/audio/<ID>` proxy fallback for ML before falling back to synth
        if (this.activeAudioSource === 'ml' && !this.triedLocalProxyFallback && this.currentFileId) {
          this.triedLocalProxyFallback = true;
          try {
            this.htmlAudio.src = `/audio/${encodeURIComponent(this.currentFileId)}`;
            await this.htmlAudio.play();
            this.updateMediaSessionPlaybackState('playing');
            this.updateMediaSessionPosition();
            this.emit();
            return;
          } catch (_) { /* fallback below */ }
        }
        this.usingEdgeStream = false;
      }
    }

    this.startAmbientSanctuaryPad();
    this.updateMediaSessionPlaybackState('playing');
    if (this.tickInterval) clearInterval(this.tickInterval);
    this.tickInterval = setInterval(() => {
      this.currentTimeSec = Math.min(this.durationSec, this.currentTimeSec + (0.5 * this.playbackRate));
      if (this.currentTimeSec >= this.durationSec) {
        this.triggerTrackEnded();
      }
      this.emit();
    }, 500);

    this.emit();
  }

  pause() {
    this.isPlaying = false;
    try { this.htmlAudio.pause(); } catch (_) { /* ignore */ }
    this.updateMediaSessionPlaybackState('paused');
    this.updateMediaSessionPosition();
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    this.stopAmbientSanctuaryPad();
    if (typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
    }
    this.emit();
  }

  togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  skip(deltaSec) {
    this.seekTo(this.currentTimeSec + deltaSec);
  }

  seekTo(targetSec) {
    this.currentTimeSec = Math.max(0, Math.min(this.durationSec, Number(targetSec) || 0));
    try {
      this.htmlAudio.currentTime = this.currentTimeSec;
    } catch (_) { /* ignore */ }
    this.updateMediaSessionPosition();
    this.emit();
  }

  cyclePlaybackRate() {
    const rates = [0.85, 1.0, 1.15, 1.25, 1.5];
    const idx = rates.indexOf(this.playbackRate);
    this.playbackRate = rates[(idx + 1) % rates.length];
    try {
      this.htmlAudio.playbackRate = this.playbackRate;
    } catch (_) { /* ignore */ }
    this.updateMediaSessionPosition();
    this.emit();
    return this.playbackRate;
  }

  setPlaybackRate(rate) {
    this.playbackRate = Number(rate) || 1.0;
    try {
      this.htmlAudio.playbackRate = this.playbackRate;
    } catch (_) { /* ignore */ }
    this.updateMediaSessionPosition();
    this.emit();
  }

  speakVerseAloud(text, lang = 'en-US') {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = this.playbackRate || 1.0;
    window.speechSynthesis.speak(utterance);
  }
}
