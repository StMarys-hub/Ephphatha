/**
 * EPHPHATHA APP SHARE, MESSAGING INVITE & QR CODE MODAL CONTROLLER
 * Enables 1-tap sharing through messaging apps (WhatsApp, SMS/Messages, Native Share Sheet),
 * copying a warm bilingual invitation message to clipboard, and offline QR code generation.
 */

import qrcode from '../utils/qrCode.js';

let activeShareUrl = '';
let activeInviteLang = 'bilingual'; // 'bilingual' | 'en' | 'ml'

export function getAppInstallUrl() {
  if (typeof window !== 'undefined' && window.location) {
    const origin = window.location.origin || '';
    const pathname = window.location.pathname || '/';
    if (origin.startsWith('http') && !origin.includes('localhost') && !origin.includes('127.0.0.1')) {
      return `${origin}${pathname}`;
    }
  }
  return 'https://stmarys-hub.github.io/Ephphatha/';
}

export function detectInstallPlatform() {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return { isStandalone: false, isIos: false, isIpad: false, isAndroid: false, isInAppBrowser: false };
  }
  const ua = navigator.userAgent || '';
  const isStandalone = Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true
  );
  const isIpad = /ipad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isIos = /iphone|ipod/i.test(ua) || isIpad;
  const isAndroid = /android/i.test(ua);
  const isInAppBrowser = /FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger|wv\)/i.test(ua);
  return { isStandalone, isIos, isIpad, isAndroid, isInAppBrowser };
}

/**
 * Builds a warm, encouraging invitation message explaining Ephphatha and inviting friends/family to use it.
 */
export function buildAppInviteMessage(url = '', langMode = 'bilingual') {
  const shareUrl = url || getAppInstallUrl();
  if (langMode === 'ml') {
    return [
      '📖 എഫ്ഫാത്താ (Ephphatha — “തുറക്കപ്പെടുക” • മർക്കോസ് 7:34)',
      '',
      'ഒരു വർഷം കൊണ്ട് 73 പുസ്തകങ്ങളുള്ള സമ്പൂർണ്ണ ബൈബിൾ വായിക്കാനും കേൾക്കാനും സഹായിക്കുന്ന മനോഹരമായ ഒരു സൗജന്യ ആപ്പ് ആണിത്.',
      '',
      '✨ പ്രധാന സവിശേഷതകൾ:',
      '• 365 ദിവസത്തെ ബൈബിൾ വായനാ പദ്ധതി (രക്ഷാചരിത്രത്തിലെ 12 ഘട്ടങ്ങൾ)',
      '• മലയാളം (POC) & ഇംഗ്ലീഷ് (RSV-2CE) ബൈബിൾ ഒരേ സ്ക്രീനിൽ',
      '• ദിവസേനയുള്ള മലയാളം & ഇംഗ്ലീഷ് ഓഡിയോ വായനയും ധ്യാനവും',
      '• സ്വകാര്യ കുറിപ്പുകൾ, ബുക്ക്‌മാർക്കുകൾ & ഓഫ്‌ലൈൻ വായന',
      '',
      'കുട്ടികൾക്കും മുതിർന്നവർക്കും ഒരുപോലെ എളുപ്പത്തിൽ ഉപയോഗിക്കാം. നമുക്ക് ഒരുമിച്ച് ദൈവവചനം വായിച്ചു തുടങ്ങാം! 🙏',
      '',
      `📲 തുറക്കാനും ഫോണിൽ ഇൻസ്റ്റാൾ ചെയ്യാനും:`,
      shareUrl
    ].join('\n');
  }

  if (langMode === 'en') {
    return [
      '📖 Ephphatha (“Be Opened” — Mark 7:34)',
      '',
      'I wanted to share a wonderful free app that helps you read and listen to the entire 73-book Catholic Bible in 365 days!',
      '',
      '✨ What makes it special:',
      '• Daily 365-Day Bible in a Year plan across the 12 Periods of Salvation History',
      '• Side-by-side English (RSV-2CE) & Malayalam (POC) Bible',
      '• Daily English & Malayalam Audio Readings & Reflections',
      '• Personal notes, bookmarks & offline reading — simple for kids, families & seniors',
      '',
      'Give it a try today and let’s walk through God’s Word together! 🙏',
      '',
      `📲 Open & Install on your phone:`,
      shareUrl
    ].join('\n');
  }

  return [
    '📖 Ephphatha (എഫ്ഫാത്താ — “Be Opened” • Mark 7:34)',
    '',
    'A free, peaceful Bible in a Year app to read & listen to the complete 73-book Catholic Bible in 365 days — side-by-side in English (RSV-2CE) & Malayalam (POC)!',
    '',
    '✨ Includes:',
    '• 365-Day Bible in a Year plan (12 Periods of Salvation History)',
    '• Daily English & Malayalam Audio Readings & Reflections',
    '• Private notes, bookmarks & offline reading for all ages',
    '',
    'ദൈവവചനം ദിവസവും വായിക്കാനും കേൾക്കാനും കുടുംബത്തോടൊപ്പം പങ്കുവയ്ക്കാനും ഈ ആപ്പ് ഉപയോഗിച്ചു നോക്കൂ! Let’s walk through God’s Word together 🙏',
    '',
    `📲 Open & Install App:`,
    shareUrl
  ].join('\n');
}

export function getSmsShareHref(messageText = '') {
  const { isIos } = detectInstallPlatform();
  const sep = isIos ? '&' : '?';
  return `sms:${sep}body=${encodeURIComponent(messageText)}`;
}

export async function copyTextWithFallback(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {
    // Fall through to execCommand fallback
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch (_) {
    return false;
  }
}

/**
 * Generates an SVG string of the QR Code with an embedded central Ephphatha emblem.
 */
export function generateQrSvg(url, options = {}) {
  const ecLevel = options.ecLevel || 'Q'; // Level Q = 25% error correction
  const qr = qrcode(0, ecLevel);
  qr.addData(url);
  qr.make();

  const count = qr.getModuleCount();
  const cellSize = options.cellSize || 9;
  const margin = options.margin !== undefined ? options.margin : 4;
  const totalSize = (count + margin * 2) * cellSize;
  const centerSize = Math.floor(count * 0.24); // center 24% for emblem
  const centerStart = Math.floor((count - centerSize) / 2);
  const centerEnd = centerStart + centerSize;

  let rects = '';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        if (r >= centerStart && r < centerEnd && c >= centerStart && c < centerEnd) {
          continue;
        }
        const x = (c + margin) * cellSize;
        const y = (r + margin) * cellSize;
        rects += `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" fill="#0F172A" rx="1.5" />`;
      }
    }
  }

  const emblemX = (centerStart + margin) * cellSize;
  const emblemY = (centerStart + margin) * cellSize;
  const emblemDim = centerSize * cellSize;
  const emblemCenter = emblemX + emblemDim / 2;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalSize} ${totalSize}" width="100%" height="100%" shape-rendering="geometricPrecision">
      <rect width="${totalSize}" height="${totalSize}" fill="#FFFFFF" rx="12" />
      ${rects}
      <g>
        <circle cx="${emblemCenter}" cy="${emblemCenter}" r="${emblemDim * 0.46}" fill="#0F172A" stroke="#F59E0B" stroke-width="2.5" />
        <circle cx="${emblemCenter}" cy="${emblemCenter}" r="${emblemDim * 0.40}" fill="none" stroke="#F59E0B" stroke-width="1.5" />
        <text x="${emblemCenter}" y="${emblemCenter + emblemDim * 0.18}" font-family="'Crimson Pro', Georgia, serif" font-size="${emblemDim * 0.52}" font-weight="800" fill="#F59E0B" text-anchor="middle">Ω</text>
        <text x="${emblemCenter}" y="${emblemCenter + emblemDim * 0.14}" font-family="'Crimson Pro', Georgia, serif" font-size="${emblemDim * 0.30}" font-weight="900" fill="#FFFFFF" text-anchor="middle">Α</text>
      </g>
    </svg>
  `;

  return { svg, count, totalSize };
}

function renderInvitePreview() {
  const url = activeShareUrl || getAppInstallUrl();
  const previewEl = document.getElementById('app-share-invite-preview');
  if (previewEl) {
    previewEl.textContent = buildAppInviteMessage(url, activeInviteLang);
    previewEl.classList.toggle('lang-ml', activeInviteLang === 'ml');
  }
  document.querySelectorAll('[data-app-share-lang]').forEach((btn) => {
    const isMatch = btn.getAttribute('data-app-share-lang') === activeInviteLang;
    btn.classList.toggle('active', isMatch);
    btn.setAttribute('aria-pressed', String(isMatch));
  });
}

/**
 * Opens the Share App & QR Code modal sheet.
 */
export function openQrShareModal(targetUrl = '') {
  activeShareUrl = targetUrl || getAppInstallUrl();

  const modal = document.getElementById('qr-share-modal-backdrop');
  const svgWrap = document.getElementById('qr-code-svg-container');
  const inputEl = document.getElementById('input-qr-share-url');
  const nativeBtn = document.getElementById('btn-native-share-app');

  if (inputEl) {
    inputEl.value = activeShareUrl;
  }

  if (svgWrap) {
    const { svg } = generateQrSvg(activeShareUrl, { cellSize: 9, margin: 4 });
    svgWrap.innerHTML = svg;
  }

  if (nativeBtn) {
    nativeBtn.style.display = typeof navigator.share === 'function' ? '' : 'none';
  }

  renderInvitePreview();

  if (modal) {
    modal.classList.remove('hidden');
  }
}

/**
 * Closes the Share App & QR Code modal sheet.
 */
export function closeQrShareModal() {
  const modal = document.getElementById('qr-share-modal-backdrop');
  if (modal) {
    modal.classList.add('hidden');
  }
}

/**
 * Generates and triggers download of a high-resolution 640x760 printable QR Card PNG.
 */
export async function downloadQrCardPng() {
  const url = activeShareUrl || getAppInstallUrl();
  const width = 640;
  const height = 760;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#0F172A');
  grad.addColorStop(0.5, '#1E293B');
  grad.addColorStop(1, '#0B1120');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, width - 32, height - 32);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 32px -apple-system, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Ephphatha — എഫ്ഫാത്താ', width / 2, 68);

  ctx.fillStyle = '#38BDF8';
  ctx.font = '600 18px -apple-system, system-ui, sans-serif';
  ctx.fillText('Bible in a Year • English & Malayalam Bible', width / 2, 98);

  const qrCardSize = 420;
  const qrCardX = (width - qrCardSize) / 2;
  const qrCardY = 125;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(qrCardX, qrCardY, qrCardSize, qrCardSize, 20);
  ctx.fill();

  const { svg } = generateQrSvg(url, { cellSize: 10, margin: 4 });
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const imgUrl = URL.createObjectURL(blob);
  const img = new Image();

  await new Promise((resolve) => {
    img.onload = () => {
      ctx.drawImage(img, qrCardX + 15, qrCardY + 15, qrCardSize - 30, qrCardSize - 30);
      URL.revokeObjectURL(imgUrl);
      resolve();
    };
    img.onerror = () => {
      URL.revokeObjectURL(imgUrl);
      resolve();
    };
    img.src = imgUrl;
  });

  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 22px -apple-system, system-ui, sans-serif';
  ctx.fillText('📲 Scan with Camera to Install App', width / 2, 580);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '15px -apple-system, system-ui, sans-serif';
  ctx.fillText('1-Tap Home Screen Launch • Full-Screen Reading • Offline Ready', width / 2, 610);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '14px monospace';
  ctx.fillText(url, width / 2, 642);

  ctx.fillStyle = '#64748B';
  ctx.font = 'italic 13px -apple-system, system-ui, sans-serif';
  ctx.fillText('“Ephphatha — Be Opened” (Mark 7:34)', width / 2, 695);

  const link = document.createElement('a');
  link.download = 'Ephphatha-Bible-Install-QR.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}

/**
 * Initializes all Share App & QR Modal event listeners.
 */
export function initQrShareModal() {
  document.getElementById('btn-close-qr-modal')?.addEventListener('click', closeQrShareModal);

  document.getElementById('qr-share-modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'qr-share-modal-backdrop') {
      closeQrShareModal();
    }
  });

  // Language switcher for the invitation message
  document.querySelectorAll('[data-app-share-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeInviteLang = btn.getAttribute('data-app-share-lang') || 'bilingual';
      renderInvitePreview();
    });
  });

  // 1-Tap WhatsApp Share with full encouraging invitation message
  document.getElementById('btn-share-app-whatsapp')?.addEventListener('click', () => {
    const msg = buildAppInviteMessage(activeShareUrl || getAppInstallUrl(), activeInviteLang);
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  });

  // 1-Tap SMS / Messages App Share
  document.getElementById('btn-share-app-sms')?.addEventListener('click', () => {
    const msg = buildAppInviteMessage(activeShareUrl || getAppInstallUrl(), activeInviteLang);
    window.location.href = getSmsShareHref(msg);
  });

  // 1-Tap Copy Full Warm Invitation Message + Link
  const copyMsgBtn = document.getElementById('btn-copy-app-invite');
  copyMsgBtn?.addEventListener('click', async () => {
    const msg = buildAppInviteMessage(activeShareUrl || getAppInstallUrl(), activeInviteLang);
    const ok = await copyTextWithFallback(msg);
    const labelSpan = copyMsgBtn.querySelector('.share-btn-label');
    if (ok) {
      if (labelSpan) labelSpan.textContent = 'Copied!';
      else copyMsgBtn.textContent = '✅ Copied!';
      copyMsgBtn.classList.add('copied-flash');
      setTimeout(() => {
        if (labelSpan) labelSpan.textContent = 'Copy Message';
        else copyMsgBtn.textContent = '📋 Copy Message';
        copyMsgBtn.classList.remove('copied-flash');
      }, 2200);
    }
  });

  // Native Web Share Sheet (synchronous call inside click gesture for iOS & Android)
  document.getElementById('btn-native-share-app')?.addEventListener('click', () => {
    const url = activeShareUrl || getAppInstallUrl();
    const msg = buildAppInviteMessage(url, activeInviteLang);
    if (typeof navigator.share === 'function') {
      navigator.share({
        title: 'Ephphatha — Bible in a Year',
        text: msg
      }).catch(() => {});
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    }
  });

  // 1-Tap Copy Direct Link Button
  const copyBtn = document.getElementById('btn-copy-share-url');
  copyBtn?.addEventListener('click', async () => {
    const url = activeShareUrl || getAppInstallUrl();
    const ok = await copyTextWithFallback(url);
    if (ok) {
      copyBtn.textContent = '✅ Copied!';
      setTimeout(() => {
        copyBtn.textContent = '📋 Copy Link';
      }, 2000);
    }
  });

  // Download QR Code Card as PNG Image
  document.getElementById('btn-download-qr-image')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-download-qr-image');
    if (btn) btn.textContent = '⏳ Generating PNG...';
    await downloadQrCardPng();
    if (btn) {
      btn.textContent = '✅ QR Card Saved!';
      setTimeout(() => {
        btn.textContent = '⬇️ Download QR Card';
      }, 2200);
    }
  });
}
