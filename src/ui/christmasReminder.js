/**
 * EPHPHATHA CHRISTMAS SPECIAL: DAILY 5:00 AM MORNING REMINDER SYSTEM
 * Works across all devices (iPhone, iPad, Android, Windows, Mac):
 *  1. Automatic In-App Morning Popup (triggers at/after 5:00 AM local time once per day
 *     when today's reading is still unread, or live if the app is open at 5:00 AM).
 *  2. Browser / PWA Notification Scheduler (fires a native 5:00 AM notification when permitted).
 *  3. 1-Tap 25-Day 5:00 AM Phone Calendar Alarm (.ics) — works reliably even when the phone
 *     is locked or the browser is closed on iOS Apple Calendar, Android Google Calendar & Outlook.
 */

import {
  CHRISTMAS_25_DAYS,
  getChristmasDayByNumber,
  getChristmasDayCardVisual,
  getChristmasTodayInfo,
  isChristmasDayComplete
} from '../domain/christmasSpecial.js?v=3.7.7';
import { getChristmasReaderName } from '../adapters/christmasBeaconAdapter.js?v=3.7.7';

const KEY_REMINDER_ENABLED = 'ephphatha_xmas_5am_enabled';
const KEY_REMINDER_DISMISSED_DATE = 'ephphatha_xmas_5am_dismissed_date';
const KEY_REMINDER_NOTIFIED_DATE = 'ephphatha_xmas_5am_notified_date';

let next5AmTimer = null;

function safeGet(key, fallback = '') {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch (_) {
    return fallback;
  }
}

function safeSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch (_) { /* ignore */ }
}

function getTodayDateStamp(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function is5AmReminderEnabled() {
  return safeGet(KEY_REMINDER_ENABLED, 'true') !== 'false';
}

export function set5AmReminderEnabled(enabled) {
  safeSet(KEY_REMINDER_ENABLED, enabled ? 'true' : 'false');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeIcsText(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/**
 * Generates a universal RFC 5545 .ics calendar file containing all 25 daily
 * 5:00 AM local-time reminders (Dec 1 – Dec 25) with each day's exact Bible passage
 * and a native 5:00 AM device popup alarm. Works on iOS, Android, macOS, Windows.
 */
export function download25Day5AmCalendarAlarm(showToast = null) {
  const year = new Date().getFullYear();
  const appUrl = window.location.origin + window.location.pathname;
  const nowUtc = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ephphatha//Journey to Bethlehem 25-Day Plan//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Journey to Bethlehem (5:00 AM Christmas Reading)'
  ];

  for (const item of CHRISTMAS_25_DAYS) {
    const dd = String(item.day).padStart(2, '0');
    const dtStart = `${year}12${dd}T050000`;
    const dtEnd = `${year}12${dd}T051500`;
    const summary = `⭐ Dec ${item.day} Bible Reading: ${item.ref} (${item.title})`;
    const desc = [
      `Journey to Bethlehem — Day ${item.day} of 25`,
      `Scripture: ${item.ref} — ${item.title}`,
      `${item.refMl} • ${item.titleMl}`,
      '',
      `Reflection: ${item.reflectionEn}`,
      '',
      `Open Ephphatha: ${appUrl}#christmas-day-${item.day}`
    ].join('\n');

    lines.push(
      'BEGIN:VEVENT',
      `UID:ephphatha-xmas-${year}-dec-${dd}@ephphatha.app`,
      `DTSTAMP:${nowUtc}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      `URL:${appUrl}#christmas-day-${item.day}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`Praise be to Jesus Christ! Time for ${item.ref} — ${item.title}`)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');

  try {
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Journey-to-Bethlehem-5AM-Reminders-${year}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    if (showToast) {
      showToast('📅 25-day 5:00 AM alarm file downloaded — tap to add to your phone calendar!');
    }
  } catch (_) {
    if (showToast) {
      showToast('Could not download calendar alarm on this browser.');
    }
  }
}

async function fireNativeBrowserNotification(day) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  const title = `⭐ Journey to Bethlehem — ${day.dateLabel}`;
  const body = `Praise be to Jesus Christ! Today’s 5:00 AM reading: ${day.ref} (${day.title})`;
  const options = {
    body,
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: `ephphatha-xmas-5am-day-${day.day}`,
    renotify: false,
    data: { url: `./#christmas-day-${day.day}` }
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch (_) {
    return false;
  }
}

export async function request5AmBrowserNotifications(showToast = null) {
  if (!('Notification' in window)) {
    if (showToast) {
      showToast('Browser notifications are unavailable here — use the 5:00 AM Phone Calendar Alarm instead!');
    }
    return 'unsupported';
  }

  if (Notification.permission === 'granted') {
    set5AmReminderEnabled(true);
    if (showToast) showToast('🔔 5:00 AM morning reminders are active on this device!');
    return 'granted';
  }

  if (Notification.permission === 'denied') {
    if (showToast) {
      showToast('Notifications are blocked in browser settings. Use the 5:00 AM Calendar Alarm button below!');
    }
    return 'denied';
  }

  try {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      set5AmReminderEnabled(true);
      const todayInfo = getChristmasTodayInfo();
      const day = getChristmasDayByNumber(todayInfo.featuredDay);
      await fireNativeBrowserNotification(day);
      if (showToast) showToast('🔔 5:00 AM morning notification enabled!');
    } else if (showToast) {
      showToast('No problem — you can still use the 1-tap 5:00 AM Phone Calendar Alarm!');
    }
    return perm;
  } catch (_) {
    return 'default';
  }
}

export function closeMorningReminderModal() {
  const el = document.getElementById('xmas-reminder-modal-backdrop');
  if (el) el.remove();
}

export function openMorningReminderModal({
  onOpenDay = null,
  showToast = null,
  manualTrigger = false
} = {}) {
  closeMorningReminderModal();

  const todayInfo = getChristmasTodayInfo();
  const day = getChristmasDayByNumber(todayInfo.featuredDay);
  const dayVisual = getChristmasDayCardVisual(day.day);
  const done = isChristmasDayComplete(day.day);
  const enabled = is5AmReminderEnabled();
  const readerName = getChristmasReaderName();
  const nameSuffix = readerName ? `, ${escapeHtml(readerName)}` : '';
  const notifPerm = ('Notification' in window) ? Notification.permission : 'unsupported';

  const backdrop = document.createElement('div');
  backdrop.id = 'xmas-reminder-modal-backdrop';
  backdrop.className = 'xmas-modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'xmas-reminder-title');

  backdrop.innerHTML = `
    <div class="xmas-reminder-modal">
      <div class="xmas-reminder-header">
        <div class="xmas-reminder-dawn-icon" aria-hidden="true">🌅</div>
        <button type="button" class="xmas-modal-close-btn" id="btn-xmas-close-reminder" aria-label="Close morning reminder">✕</button>
      </div>

      <div class="xmas-reminder-kicker">✦ DAILY 5:00 AM CHRISTMAS REMINDER</div>
      <h3 id="xmas-reminder-title" class="xmas-reminder-title">
        ${done ? `Praise be to Jesus Christ${nameSuffix}! — ${escapeHtml(day.dateLabel)} Complete` : `Praise be to Jesus Christ${nameSuffix}! — ${escapeHtml(day.dateLabel)} Reading`}
      </h3>
      <p class="xmas-reminder-sub-ml lang-ml" lang="ml">
        ${done
          ? 'ഈശോ മിശിഹായ്ക്ക് സ്തുതിയായിരിക്കട്ടെ! ഇന്നത്തെ വായന പൂർത്തിയായി.'
          : 'ഈശോ മിശിഹായ്ക്ക് സ്തുതിയായിരിക്കട്ടെ! ഇന്നത്തെ തിരുവചന വായനയ്ക്കായി നമുക്കൊരുങ്ങാം.'}
      </p>

      <div
        class="xmas-reminder-day-card"
        data-day-palette="${dayVisual.palette}"
        data-day-pattern="${dayVisual.pattern}"
      >
        <span class="xmas-day-watermark" aria-hidden="true">${dayVisual.dayNumPadded}</span>
        <div class="xmas-reminder-day-top">
          <span class="xmas-day-medallion" aria-hidden="true">${dayVisual.icon}</span>
          <span class="xmas-date-pill today-pill">${escapeHtml(day.dateLabel)}</span>
          <span class="xmas-reminder-theme">✦ ${escapeHtml(day.themeWord)}</span>
        </div>
        <div class="xmas-reminder-ref">${escapeHtml(day.ref)} — <em>${escapeHtml(day.title)}</em></div>
        <div class="xmas-reminder-ref-ml lang-ml" lang="ml">${escapeHtml(day.refMl)} • ${escapeHtml(day.titleMl)}</div>
        <p class="xmas-reminder-action-preview">🕯️ ${escapeHtml(day.spiritActionEn)}</p>
      </div>

      <div class="xmas-reminder-primary-actions">
        <button type="button" class="xmas-primary-btn" id="btn-xmas-reminder-read-now" style="flex:1;">
          <span>📖 Read ${escapeHtml(day.dateLabel)} Now</span>
        </button>
        <button type="button" class="xmas-secondary-btn" id="btn-xmas-reminder-later">
          <span>Later</span>
        </button>
      </div>

      <!-- 5:00 AM Device Alert Controls -->
      <div class="xmas-reminder-setup-box">
        <div class="xmas-reminder-setup-title">⏰ Never Miss 5:00 AM on Any Device</div>
        <p class="xmas-reminder-setup-desc">
          Get a reliable <strong>5:00 AM popup alarm</strong> every morning (Dec 1 – Dec 25) even when your phone is locked or the browser is closed:
        </p>

        <div class="xmas-reminder-setup-btns">
          <button type="button" class="xmas-reminder-ics-btn" id="btn-xmas-download-5am-ics">
            <span>📅 Add 5:00 AM Daily Alarm (iPhone &amp; Android Calendar)</span>
          </button>

          <button type="button" class="xmas-reminder-notif-btn" id="btn-xmas-enable-5am-notif">
            <span>${notifPerm === 'granted' ? '🔔 5:00 AM Browser Alerts Active' : '🔔 Enable 5:00 AM Browser Notification'}</span>
          </button>
        </div>

        <label class="xmas-reminder-toggle-row">
          <input type="checkbox" id="chk-xmas-5am-popup" ${enabled ? 'checked' : ''} />
          <span>Show automatic 5:00 AM morning greeting popup when I open Ephphatha</span>
        </label>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  const dismissToday = () => {
    if (!manualTrigger) {
      safeSet(KEY_REMINDER_DISMISSED_DATE, getTodayDateStamp());
    }
    closeMorningReminderModal();
  };

  backdrop.querySelector('#btn-xmas-close-reminder')?.addEventListener('click', dismissToday);
  backdrop.querySelector('#btn-xmas-reminder-later')?.addEventListener('click', dismissToday);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) dismissToday();
  });

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      dismissToday();
      document.removeEventListener('keydown', onKeyDown);
    }
  };
  document.addEventListener('keydown', onKeyDown);

  backdrop.querySelector('#btn-xmas-reminder-read-now')?.addEventListener('click', () => {
    safeSet(KEY_REMINDER_DISMISSED_DATE, getTodayDateStamp());
    closeMorningReminderModal();
    if (typeof onOpenDay === 'function') {
      onOpenDay(day.day);
    }
  });

  backdrop.querySelector('#btn-xmas-download-5am-ics')?.addEventListener('click', () => {
    download25Day5AmCalendarAlarm(showToast);
  });

  backdrop.querySelector('#btn-xmas-enable-5am-notif')?.addEventListener('click', async () => {
    const perm = await request5AmBrowserNotifications(showToast);
    const btn = backdrop.querySelector('#btn-xmas-enable-5am-notif');
    if (btn && perm === 'granted') {
      btn.innerHTML = '<span>🔔 5:00 AM Browser Alerts Active</span>';
    }
  });

  backdrop.querySelector('#chk-xmas-5am-popup')?.addEventListener('change', (e) => {
    const checked = Boolean(e.target.checked);
    set5AmReminderEnabled(checked);
    if (showToast) {
      showToast(checked ? '🌅 Daily 5:00 AM morning popup enabled' : 'Daily 5:00 AM morning popup paused');
    }
  });
}

function scheduleNext5AmTick({ onOpenDay = null, showToast = null } = {}) {
  if (next5AmTimer) {
    clearTimeout(next5AmTimer);
    next5AmTimer = null;
  }
  const now = new Date();
  const next5Am = new Date(now);
  next5Am.setHours(5, 0, 0, 0);
  if (next5Am <= now) {
    next5Am.setDate(next5Am.getDate() + 1);
  }
  const msUntil5Am = Math.min(next5Am.getTime() - now.getTime(), 2147483000);

  next5AmTimer = setTimeout(async () => {
    if (is5AmReminderEnabled()) {
      const todayStamp = getTodayDateStamp();
      const todayInfo = getChristmasTodayInfo();
      const day = getChristmasDayByNumber(todayInfo.featuredDay);
      if (!isChristmasDayComplete(day.day) && safeGet(KEY_REMINDER_NOTIFIED_DATE) !== todayStamp) {
        safeSet(KEY_REMINDER_NOTIFIED_DATE, todayStamp);
        await fireNativeBrowserNotification(day);
        openMorningReminderModal({ onOpenDay, showToast, manualTrigger: false });
      }
    }
    scheduleNext5AmTick({ onOpenDay, showToast });
  }, msUntil5Am);
}

/**
 * Initializes the daily 5:00 AM reminder engine on app startup:
 * - If it is currently >= 5:00 AM local time, today's reading is not yet complete,
 *   and today's morning popup hasn't been dismissed yet, shows the morning popup
 *   after a short graceful delay (900ms).
 * - Schedules a live timer for the next 5:00 AM tick if the app remains open.
 */
export function initChristmas5AmReminder({ onOpenDay = null, showToast = null } = {}) {
  scheduleNext5AmTick({ onOpenDay, showToast });

  if (!is5AmReminderEnabled()) return;

  const now = new Date();
  const todayStamp = getTodayDateStamp(now);
  const alreadyDismissedToday = safeGet(KEY_REMINDER_DISMISSED_DATE) === todayStamp;
  const isAtOrAfter5Am = now.getHours() >= 5;

  const todayInfo = getChristmasTodayInfo();
  const todayDone = isChristmasDayComplete(todayInfo.featuredDay);

  if (isAtOrAfter5Am && !alreadyDismissedToday && !todayDone) {
    setTimeout(() => {
      // Do not interrupt if another modal (like install guide) is already open
      if (document.getElementById('xmas-install-modal-backdrop')) return;
      openMorningReminderModal({ onOpenDay, showToast, manualTrigger: false });
    }, 900);
  }
}
