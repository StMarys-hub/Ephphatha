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
    return { isStandalone: false, isIos: false, isIpad: false, isIosChrome: false, isAndroid: false, isInAppBrowser: false };
  }
  const ua = navigator.userAgent || '';
  const isStandalone = Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true
  );
  const isIpad = /ipad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isIos = /iphone|ipod/i.test(ua) || isIpad;
  const isIosChrome = isIos && /CriOS/i.test(ua);
  const isAndroid = /android/i.test(ua);
  const isInAppBrowser = /FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger|wv\)/i.test(ua);
  return { isStandalone, isIos, isIpad, isIosChrome, isAndroid, isInAppBrowser };
}

/**
 * Builds a warm, encouraging invitation message explaining Ephphatha and inviting friends/family to use it.
 */
export function buildAppInviteMessage(url = '', langMode = 'bilingual') {
  const shareUrl = url || getAppInstallUrl();
  if (langMode === 'ml') {
    return [
      '✝️ ഈശോ മിശിഹായ്ക്ക് സ്തുതിയായിരിക്കട്ടെ!',
      '',
      '📖 *എഫ്ഫാത്താ 2027 (Ephphatha — “തുറക്കപ്പെടുക” • മർക്കോസ് 7:34)*',
      '2027-ൽ ക്രിസ്തുവിനായി ഹൃദയം തുറക്കാം! ദിവസവും 15–20 മിനിറ്റ് മാറ്റിവച്ച് ഒരു വർഷം കൊണ്ട് 73 പുസ്തകങ്ങളുള്ള വിശുദ്ധ ബൈബിൾ വായിക്കാനും കേൾക്കാനും സഹായിക്കുന്ന പ്രാർത്ഥനാ കൂട്ടാളി.',
      '',
      '🕊️ *പ്രത്യേകതകൾ:*',
      '• 365 ദിവസത്തെ ബൈബിൾ വായനാ പദ്ധതി (12 കാലഘട്ടങ്ങൾ)',
      '• മലയാളം (POC, MOV) & ഇംഗ്ലീഷ് (NABRE, RSV-2CE, BSB, WEB) — 6 ബൈബിൾ വിവർത്തനങ്ങൾ',
      '• ദിവസേനയുള്ള മലയാളം & ഇംഗ്ലീഷ് ഓഡിയോ വായനയും ധ്യാനവും',
      '• പ്രാർത്ഥനാ കുറിപ്പുകൾ, ബുക്ക്‌മാർക്കുകൾ & ഓഫ്‌ലൈൻ വായന (100% സൗജന്യം)',
      '',
      'നമുക്ക് ഒരുമിച്ച് ദൈവവചനത്തോടൊപ്പം 2027 തുടങ്ങാം! 🙏',
      '',
      '📲 തുറക്കാനും ഇൻസ്റ്റാൾ ചെയ്യാനും:',
      shareUrl
    ].join('\n');
  }

  if (langMode === 'en') {
    return [
      '✝️ Praise be to Jesus Christ!',
      '',
      '📖 *Ephphatha 2027 — Be Opened to Christ (Mark 7:34)*',
      'Make 2027 the year God’s Word becomes your daily home. In just 15–20 minutes a day, read or listen through all 73 books of the Holy Bible in 365 days.',
      '',
      '🕊️ *Inside Ephphatha:*',
      '• 365-Day Salvation History plan across 12 Biblical Periods',
      '• Bilingual & Multi-Translation: 6 translations side-by-side — English (NABRE, RSV-2CE, BSB, WEB) & Malayalam (POC, MOV)',
      '• Daily English & Malayalam audio readings and priest reflections',
      '• Grace-first Fellowship groups, private notes & offline reading — 100% free, no ads',
      '',
      'Let’s walk through God’s Word together in 2027! 🙏',
      '',
      '📲 Open & save to your Home Screen:',
      shareUrl
    ].join('\n');
  }

  return [
    '✝️ Praise be to Jesus Christ! • ഈശോ മിശിഹായ്ക്ക് സ്തുതിയായിരിക്കട്ടെ!',
    '',
    '📖 *Ephphatha 2027 — Be Opened to Christ (എഫ്ഫാത്താ • Mark 7:34)*',
    'Make 2027 the year God’s Word becomes your daily home. In just 15–20 minutes a day, read or listen through all 73 books of the Holy Bible in 365 days.',
    '',
    '🕊️ *Inside:*',
    '• 365-Day Salvation History plan (12 Biblical Periods)',
    '• Bilingual & Multi-Translation: English (NABRE, RSV-2CE, BSB, WEB) & Malayalam (POC, MOV)',
    '• Daily English & Malayalam audio readings & reflections',
    '• Fellowship groups, private notes & offline reading — 100% free',
    '',
    '2027-ൽ ക്രിസ്തുവിനായി ഹൃദയം തുറക്കാം — ദിവസവും ദൈവവചനം വായിക്കാനും കേൾക്കാനും കുടുംബത്തോടൊപ്പം തുടങ്ങൂ.',
    'Let’s walk with Christ through His Word in 2027! 🙏',
    '',
    '📲 Open & Install App:',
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
  const sealR = emblemDim * 0.47;
  const scale = sealR / 50;

  const emblemMarkup = options.hideEmblem ? '' : `
      <g transform="translate(${emblemCenter}, ${emblemCenter}) scale(${scale})">
        <circle cx="0" cy="0" r="53" fill="#FFFFFF" />
        <circle cx="0" cy="0" r="50" fill="#192434" stroke="#C99A3B" stroke-width="4" />
        <circle cx="0" cy="0" r="43" fill="none" stroke="#F6D68B" stroke-opacity="0.72" stroke-width="1.3" />
        <!-- 7 Golden Rays of the Holy Spirit -->
        <g stroke="#F5C65C" stroke-opacity="0.42" stroke-width="1.2" stroke-linecap="round">
          <line x1="0" y1="12" x2="-31" y2="-13" />
          <line x1="0" y1="12" x2="-24" y2="-25" />
          <line x1="0" y1="12" x2="-13" y2="-33" />
          <line x1="0" y1="12" x2="0" y2="-36" />
          <line x1="0" y1="12" x2="13" y2="-33" />
          <line x1="0" y1="12" x2="24" y2="-25" />
          <line x1="0" y1="12" x2="31" y2="-13" />
        </g>
        <!-- Descending White Dove of the Holy Spirit -->
        <g transform="translate(0, -28) scale(0.54)" fill="#FFFDF8" stroke="#F5C65C" stroke-width="0.9" stroke-linejoin="round">
          <path d="M -1,1 C -7,-3 -16,-12 -23,-10 C -19,-4 -14,1 -6,4 Z" />
          <path d="M 1,1 C 7,-3 16,-12 23,-10 C 19,-4 14,1 6,4 Z" />
          <path d="M -4.5,-6.5 Q 0,-10.5 4.5,-6.5 L 2.5,0 C 4.2,4.5 3.2,9.2 0,12.2 C -3.2,9.2 -4.2,4.5 -2.5,0 Z" />
        </g>
        <!-- Christ: Alpha & Omega -->
        <text x="0" y="11" font-family="'Crimson Pro', Georgia, serif" font-size="38" font-weight="800" fill="#F5B942" text-anchor="middle">Ω</text>
        <text x="0" y="6" font-family="'Crimson Pro', Georgia, serif" font-size="20.5" font-weight="900" fill="#FFFFFF" text-anchor="middle">Α</text>
        <!-- Open Holy Bible -->
        <path d="M 0,29.5 Q -14,27 -28,28.5 L -26,25 Q -13,23 0,26.5 Q 13,23 26,25 L 28,28.5 Q 14,27 0,29.5 Z" fill="#C99A3B" />
        <path d="M -0.8,27.2 Q -12,23.5 -25.4,26 L -23.2,18.5 Q -11.5,16 -0.8,21.2 Z" fill="#FFFDF7" />
        <path d="M 0.8,27.2 Q 12,23.5 25.4,26 L 23.2,18.5 Q 11.5,16 0.8,21.2 Z" fill="#FFFDF7" />
        <line x1="0" y1="21" x2="0" y2="27.8" stroke="#C99A3B" stroke-width="1.2" />
      </g>
  `;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalSize} ${totalSize}" width="100%" height="100%" shape-rendering="geometricPrecision">
      <rect width="${totalSize}" height="${totalSize}" fill="#FFFFFF" rx="12" />
      ${rects}
      ${emblemMarkup}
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
  if (document.fonts && document.fonts.ready) {
    try { await document.fonts.ready; } catch (_) {}
  }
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

  ctx.strokeStyle = '#C99A3B';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, width - 32, height - 32);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 32px -apple-system, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Ephphatha — എഫ്ഫാത്താ', width / 2, 68);

  ctx.fillStyle = '#F6D68B';
  ctx.font = '600 17px -apple-system, system-ui, sans-serif';
  ctx.fillText('2027 Bible in a Year • Bilingual & Multi-Translation', width / 2, 98);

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

function wrapPosterTextLines(ctx, text, maxWidth) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Wraps a JPEG byte array in a standards-compliant single-page ISO A4 PDF (595.28 x 841.89 pt).
 * Zero external libraries — works 100% offline with crisp English & Malayalam typography.
 */
export function buildSinglePageA4PdfFromJpegBytes(jpegBytes, imgWidth, imgHeight) {
  const enc = new TextEncoder();
  const chunks = [];
  let byteOffset = 0;

  const pushBytes = (arr) => {
    chunks.push(arr);
    byteOffset += arr.length;
  };
  const pushStr = (str) => pushBytes(enc.encode(str));

  // PDF 1.4 Header + binary marker
  pushStr('%PDF-1.4\n');
  pushBytes(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));

  const offsets = [0]; // index 0 unused (free object)

  // Object 1: Catalog
  offsets.push(byteOffset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Object 2: Pages
  offsets.push(byteOffset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // Object 3: A4 Page (210mm x 297mm = 595.28 x 841.89 pt)
  offsets.push(byteOffset);
  pushStr('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n');

  // Object 4: Embedded JPEG Image XObject
  offsets.push(byteOffset);
  pushStr(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // Object 5: Page Content Stream drawing image edge-to-edge on A4
  const contentStream = 'q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';
  const contentBytes = enc.encode(contentStream);
  offsets.push(byteOffset);
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

  // Cross-reference table
  const xrefOffset = byteOffset;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/**
 * Draws the graceful descending White Dove of the Holy Spirit in pure vector Canvas paths.
 */
function drawHolySpiritDove(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, 26);
  halo.addColorStop(0, 'rgba(255, 248, 220, 0.72)');
  halo.addColorStop(0.55, 'rgba(248, 210, 115, 0.25)');
  halo.addColorStop(1, 'rgba(248, 210, 115, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFDF8';
  ctx.strokeStyle = 'rgba(245, 198, 92, 0.65)';
  ctx.lineWidth = 0.9;
  ctx.lineJoin = 'round';

  // Left uplifted wing
  ctx.beginPath();
  ctx.moveTo(-1, 1);
  ctx.bezierCurveTo(-7, -3, -16, -12, -23, -10);
  ctx.bezierCurveTo(-19, -4, -14, 1, -6, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Right uplifted wing
  ctx.beginPath();
  ctx.moveTo(1, 1);
  ctx.bezierCurveTo(7, -3, 16, -12, 23, -10);
  ctx.bezierCurveTo(19, -4, 14, 1, 6, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Descending body, head & fanned tail
  ctx.beginPath();
  ctx.moveTo(-4.5, -6.5);
  ctx.quadraticCurveTo(0, -10.5, 4.5, -6.5);
  ctx.lineTo(2.5, 0);
  ctx.bezierCurveTo(4.2, 4.5, 3.2, 9.2, 0, 12.2);
  ctx.bezierCurveTo(-3.2, 9.2, -4.2, 4.5, -2.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws the upgraded Ephphatha Seal:
 * Holy Spirit Dove + 7 Rays of Illumination + Christ (Alpha & Omega) + Open Holy Bible.
 */
function drawUpgradedEphphathaSeal(ctx, cx, cy, R) {
  ctx.save();
  ctx.translate(cx, cy);

  const navGrad = ctx.createRadialGradient(0, -R * 0.25, R * 0.06, 0, 0, R);
  navGrad.addColorStop(0, '#274260');
  navGrad.addColorStop(0.65, '#192434');
  navGrad.addColorStop(1, '#101824');
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fillStyle = navGrad;
  ctx.fill();

  ctx.lineWidth = Math.max(2, R * 0.08);
  ctx.strokeStyle = '#C99A3B';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, R * 0.86, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1, R * 0.024);
  ctx.strokeStyle = 'rgba(246, 214, 139, 0.72)';
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.835, 0, Math.PI * 2);
  ctx.clip();

  const glow = ctx.createRadialGradient(0, -R * 0.12, R * 0.06, 0, R * 0.02, R * 0.84);
  glow.addColorStop(0, 'rgba(252, 224, 145, 0.44)');
  glow.addColorStop(0.55, 'rgba(245, 185, 66, 0.14)');
  glow.addColorStop(1, 'rgba(245, 185, 66, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-R, -R, R * 2, R * 2);

  // 7 Sacred Rays (Seven Gifts of the Holy Spirit)
  const rayAngles = [-66, -44, -22, 0, 22, 44, 66];
  for (const deg of rayAngles) {
    const rad = (deg - 90) * Math.PI / 180;
    const isCenter = deg === 0;
    const rStart = R * 0.24;
    const rEnd = isCenter ? R * 0.78 : R * 0.74;
    const ox = 0;
    const oy = R * 0.26;
    ctx.strokeStyle = isCenter ? 'rgba(255, 236, 178, 0.50)' : 'rgba(245, 198, 92, 0.32)';
    ctx.lineWidth = Math.max(1.1, R * (isCenter ? 0.024 : 0.017));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ox + Math.cos(rad) * rStart, oy + Math.sin(rad) * rStart);
    ctx.lineTo(ox + Math.cos(rad) * rEnd, oy + Math.sin(rad) * rEnd);
    ctx.stroke();
  }
  ctx.restore();

  // 1. Descending Dove of the Holy Spirit at the Crown
  drawHolySpiritDove(ctx, 0, -R * 0.56, R / 96);

  // 2. Alpha & Omega (Christ, the Living Word)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F5B942';
  ctx.font = `800 ${Math.round(R * 0.76)}px Georgia, serif`;
  ctx.fillText('Ω', 0, -R * 0.02);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 ${Math.round(R * 0.41)}px Georgia, serif`;
  ctx.fillText('Α', 0, -R * 0.04);

  // 3. Open Holy Bible at the Base
  const by = R * 0.49;
  const bw = R * 0.54;
  const bh = R * 0.22;

  ctx.fillStyle = '#C99A3B';
  ctx.beginPath();
  ctx.moveTo(0, by + bh * 0.48);
  ctx.quadraticCurveTo(-bw * 0.52, by + bh * 0.24, -bw * 1.04, by + bh * 0.38);
  ctx.lineTo(-bw * 0.96, by + bh * 0.05);
  ctx.quadraticCurveTo(-bw * 0.48, by - bh * 0.12, 0, by + bh * 0.18);
  ctx.quadraticCurveTo(bw * 0.48, by - bh * 0.12, bw * 0.96, by + bh * 0.05);
  ctx.lineTo(bw * 1.04, by + bh * 0.38);
  ctx.quadraticCurveTo(bw * 0.52, by + bh * 0.24, 0, by + bh * 0.48);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFFDF7';
  ctx.beginPath();
  ctx.moveTo(-R * 0.014, by + bh * 0.26);
  ctx.quadraticCurveTo(-bw * 0.45, by - bh * 0.08, -bw * 0.94, by + bh * 0.14);
  ctx.lineTo(-bw * 0.86, by - bh * 0.54);
  ctx.quadraticCurveTo(-bw * 0.42, by - bh * 0.76, -R * 0.014, by - bh * 0.30);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(R * 0.014, by + bh * 0.26);
  ctx.quadraticCurveTo(bw * 0.45, by - bh * 0.08, bw * 0.94, by + bh * 0.14);
  ctx.lineTo(bw * 0.86, by - bh * 0.54);
  ctx.quadraticCurveTo(bw * 0.42, by - bh * 0.76, R * 0.014, by - bh * 0.30);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#C99A3B';
  ctx.lineWidth = Math.max(1.2, R * 0.022);
  ctx.beginPath();
  ctx.moveTo(0, by - bh * 0.32);
  ctx.lineTo(0, by + bh * 0.30);
  ctx.stroke();

  if (R >= 44) {
    ctx.strokeStyle = 'rgba(27, 54, 77, 0.28)';
    ctx.lineWidth = Math.max(1, R * 0.015);
    for (let i = 0; i < 2; i++) {
      const ly = by - bh * (0.26 - i * 0.22);
      ctx.beginPath();
      ctx.moveTo(-bw * 0.72, ly + bh * 0.10);
      ctx.quadraticCurveTo(-bw * 0.42, ly - bh * 0.06, -bw * 0.16, ly + bh * 0.08);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(bw * 0.16, ly + bh * 0.08);
      ctx.quadraticCurveTo(bw * 0.42, ly - bh * 0.06, bw * 0.72, ly + bh * 0.10);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Renders a visually dignified, print-ready New Year 2027 A4 Poster (1654x2339 @ 200 DPI)
 * featuring the Holy Spirit + Open Bible + Alpha & Omega seal, English-first bilingual hierarchy,
 * large scannable QR code, 3-step Daily Rhythm, and Multi-Translation callout.
 */
export async function downloadQrA4Pdf() {
  if (document.fonts && document.fonts.ready) {
    try { await document.fonts.ready; } catch (_) {}
  }

  const url = activeShareUrl || getAppInstallUrl();
  const W = 1654; // ISO A4 @ 200 DPI
  const H = 2339;
  const cx = W / 2;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // 1. Warm Ivory Parchment Print-Friendly Background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#FDFBF6');
  bg.addColorStop(0.45, '#FAF6EC');
  bg.addColorStop(1, '#F4EDE0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle Dawn-of-2027 Radiating Rays behind top emblem
  ctx.save();
  ctx.translate(cx, 250);
  const halo = ctx.createRadialGradient(0, 0, 40, 0, 0, 560);
  halo.addColorStop(0, 'rgba(201, 154, 59, 0.14)');
  halo.addColorStop(0.55, 'rgba(201, 154, 59, 0.04)');
  halo.addColorStop(1, 'rgba(201, 154, 59, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 560, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(197, 146, 51, 0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 92, Math.sin(ang) * 92);
    ctx.lineTo(Math.cos(ang) * 440, Math.sin(ang) * 440);
    ctx.stroke();
  }
  ctx.restore();

  // Top & Bottom Deep Sanctuary Navy Accent Bands
  ctx.fillStyle = '#1B364D';
  ctx.fillRect(0, 0, W, 22);
  ctx.fillRect(0, H - 22, W, 22);

  // 2. Refined Double Architectural Border + Gold Corner Flourishes
  ctx.strokeStyle = '#1B364D';
  ctx.lineWidth = 5;
  ctx.strokeRect(58, 62, W - 116, H - 124);

  ctx.strokeStyle = '#C59233';
  ctx.lineWidth = 2;
  ctx.strokeRect(74, 78, W - 148, H - 156);

  const cornerCoords = [
    [58, 62, 1, 1],
    [W - 58, 62, -1, 1],
    [58, H - 62, 1, -1],
    [W - 58, H - 62, -1, -1]
  ];
  ctx.strokeStyle = '#C59233';
  ctx.lineWidth = 7;
  for (const [x0, y0, dx, dy] of cornerCoords) {
    ctx.beginPath();
    ctx.moveTo(x0, y0 + dy * 64);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + dx * 64, y0);
    ctx.stroke();

    const ix = x0 + dx * 26;
    const iy = y0 + dy * 26;
    ctx.fillStyle = '#C59233';
    ctx.beginPath();
    ctx.moveTo(ix, iy - 8);
    ctx.lineTo(ix + 8, iy);
    ctx.lineTo(ix, iy + 8);
    ctx.lineTo(ix - 8, iy);
    ctx.closePath();
    ctx.fill();
  }

  // 3. New Year 2027 Pill Crest + Upgraded Holy Spirit & Open Bible Seal
  const pillTopW = 720;
  const pillTopH = 54;
  ctx.fillStyle = '#1B364D';
  ctx.beginPath();
  ctx.roundRect(cx - pillTopW / 2, 108, pillTopW, pillTopH, 27);
  ctx.fill();
  ctx.strokeStyle = '#C59233';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F6D68B';
  ctx.font = '800 23px Inter, -apple-system, sans-serif';
  ctx.fillText('✦  NEW YEAR 2027  •  365-DAY BIBLE JOURNEY  ✦', cx, 136);

  drawUpgradedEphphathaSeal(ctx, cx, 246, 62);

  // 4. Sacred Headline Block (English Primary, Malayalam Subtle Companion)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#1B364D';
  ctx.font = '700 84px "Crimson Pro", Georgia, serif';
  ctx.fillText('Be Opened to Christ', cx, 392);

  // Dynamically centered bilingual lockup: Ephphatha  •  എഫ്ഫാത്താ
  ctx.textAlign = 'left';
  const enBrand = 'Ephphatha';
  const sepBrand = '   •   ';
  const mlBrand = 'എഫ്ഫാത്താ';
  ctx.font = '700 54px "Crimson Pro", Georgia, serif';
  const wEn = ctx.measureText(enBrand).width;
  ctx.font = '700 32px Inter, -apple-system, sans-serif';
  const wSep = ctx.measureText(sepBrand).width;
  ctx.font = '600 38px "SMC Manjari", "Manjari", "SMC Meera", sans-serif';
  const wMl = ctx.measureText(mlBrand).width;
  let bx = cx - (wEn + wSep + wMl) / 2;

  ctx.fillStyle = '#B07D20';
  ctx.font = '700 54px "Crimson Pro", Georgia, serif';
  ctx.fillText(enBrand, bx, 456);
  bx += wEn;

  ctx.fillStyle = '#C59233';
  ctx.font = '700 32px Inter, -apple-system, sans-serif';
  ctx.fillText(sepBrand, bx, 450);
  bx += wSep;

  ctx.fillStyle = '#2F5770';
  ctx.font = '600 38px "SMC Manjari", "Manjari", "SMC Meera", sans-serif';
  ctx.fillText(mlBrand, bx, 455);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#4A687D';
  ctx.font = '600 21px "SMC Manjari", "Manjari", "SMC Meera", sans-serif';
  ctx.fillText('2027-ൽ ക്രിസ്തുവിനായി ഹൃദയം തുറക്കാം  •  365 ദിവസം ദൈവവചനത്തോടൊപ്പം', cx, 504, 1340);

  // 5. Scripture Pull-Quote Banner (Mark 7:34)
  const quoteBoxW = 1380;
  const quoteBoxH = 128;
  const quoteX = cx - quoteBoxW / 2;
  const quoteY = 538;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
  ctx.beginPath();
  ctx.roundRect(quoteX, quoteY, quoteBoxW, quoteBoxH, 20);
  ctx.fill();
  ctx.strokeStyle = '#DFCFAF';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Small gold cross at top-center of quote box
  ctx.fillStyle = '#FDFBF6';
  ctx.fillRect(cx - 26, quoteY - 12, 52, 24);
  ctx.strokeStyle = '#C59233';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx, quoteY - 14);
  ctx.lineTo(cx, quoteY + 14);
  ctx.moveTo(cx - 11, quoteY - 3);
  ctx.lineTo(cx + 11, quoteY - 3);
  ctx.stroke();

  ctx.fillStyle = '#1F1B18';
  ctx.font = 'italic 600 30px "Crimson Pro", Georgia, serif';
  ctx.fillText('“He looked up to heaven, sighed, and said to him, ‘Ephphatha!’ — that is, ‘Be opened!’”', cx, quoteY + 56, quoteBoxW - 72);
  ctx.fillStyle = '#8A631A';
  ctx.font = '700 21px Inter, -apple-system, sans-serif';
  ctx.fillText('— GOSPEL OF MARK 7:34   •   “തുറക്കപ്പെടുക” (മർക്കോസ് 7:34)', cx, quoteY + 98, quoteBoxW - 72);

  // 6. Pastoral Invitation Copy (English Primary, Malayalam Subtle Companion)
  ctx.fillStyle = '#1B364D';
  ctx.font = '700 36px "Crimson Pro", Georgia, serif';
  ctx.fillText('Make 2027 the year God’s Word becomes your daily home.', cx, 734, 1340);

  ctx.fillStyle = '#292524';
  ctx.font = '500 28px Inter, -apple-system, sans-serif';
  const enInvite = 'In just 15–20 minutes a day, read or listen through all 73 books of the Holy Bible in 365 days — at home, on your commute, or praying together as a family.';
  let y = 784;
  for (const line of wrapPosterTextLines(ctx, enInvite, 1310)) {
    ctx.fillText(line, cx, y);
    y += 40;
  }

  ctx.fillStyle = '#4A687D';
  ctx.font = '600 20px "SMC Manjari", "Manjari", "SMC Meera", sans-serif';
  const mlInvite = 'ദിവസവും 15–20 മിനിറ്റ് മാറ്റിവച്ച് വിശുദ്ധ ബൈബിൾ (73 പുസ്തകങ്ങൾ) മലയാളത്തിലും ഇംഗ്ലീഷിലും വായിക്കാനും കേൾക്കാനും കുടുംബത്തോടൊപ്പം ഇന്നുതന്നെ തുടങ്ങൂ.';
  y += 14;
  for (const line of wrapPosterTextLines(ctx, mlInvite, 1300)) {
    ctx.fillText(line, cx, y);
    y += 32;
  }

  // 7. Focal Action Stage: Split Editorial Card (Left: Big Scannable QR | Right: 3-Step Daily Rhythm)
  const stageY = Math.max(960, y + 20);
  const stageW = 1420;
  const stageH = 690;
  const stageX = cx - stageW / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(27, 54, 77, 0.10)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(stageX, stageY, stageW, stageH, 28);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#C59233';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(stageX, stageY, stageW, stageH, 28);
  ctx.stroke();

  // Left Column: QR Zone
  const leftColW = 630;
  ctx.fillStyle = '#FAF6EC';
  ctx.beginPath();
  ctx.roundRect(stageX + 4, stageY + 4, leftColW - 4, stageH - 8, [25, 0, 0, 25]);
  ctx.fill();

  ctx.strokeStyle = '#E7DAC0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(stageX + leftColW, stageY + 28);
  ctx.lineTo(stageX + leftColW, stageY + stageH - 28);
  ctx.stroke();

  const qrBoxSize = 480;
  const qrX = stageX + (leftColW - qrBoxSize) / 2;
  const qrY = stageY + 42;

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(qrX - 14, qrY - 14, qrBoxSize + 28, qrBoxSize + 28, 22);
  ctx.fill();
  ctx.strokeStyle = '#D6C29B';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Render crisp real QR matrix (with center cleared for our high-res Canvas Holy Spirit seal)
  const { svg } = generateQrSvg(url, { cellSize: 12, margin: 3, hideEmblem: true });
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const imgUrl = URL.createObjectURL(svgBlob);
  const qrImg = new Image();
  await new Promise((resolve) => {
    qrImg.onload = () => {
      ctx.drawImage(qrImg, qrX, qrY, qrBoxSize, qrBoxSize);
      URL.revokeObjectURL(imgUrl);
      resolve();
    };
    qrImg.onerror = () => {
      URL.revokeObjectURL(imgUrl);
      resolve();
    };
    qrImg.src = imgUrl;
  });

  // Draw crisp upgraded Holy Spirit + Open Bible seal at the exact center of the QR
  const qrCenterX = stageX + leftColW / 2;
  const qrCenterY = qrY + qrBoxSize / 2;
  const qrSealR = qrBoxSize * 0.135;
  ctx.beginPath();
  ctx.arc(qrCenterX, qrCenterY, qrSealR + 7, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  drawUpgradedEphphathaSeal(ctx, qrCenterX, qrCenterY, qrSealR);

  // Scan CTA Pill under QR
  ctx.fillStyle = '#1B364D';
  ctx.beginPath();
  ctx.roundRect(qrCenterX - 260, qrY + qrBoxSize + 36, 520, 58, 29);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 23px Inter, -apple-system, sans-serif';
  ctx.fillText('SCAN WITH CAMERA • START DAY 1', qrCenterX, qrY + qrBoxSize + 66);

  ctx.fillStyle = '#6B5A3E';
  ctx.font = '700 21px Inter, -apple-system, sans-serif';
  ctx.fillText('100% Free  •  No Ads  •  No App Store Needed', qrCenterX, qrY + qrBoxSize + 122);

  // Right Column: 3-Step Daily Rhythm
  const rightX = stageX + leftColW + 52;
  const rightW = stageW - leftColW - 96;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#B07D20';
  ctx.font = '800 21px Inter, -apple-system, sans-serif';
  ctx.fillText('YOUR SIMPLE 2027 DAILY RHYTHM', rightX, stageY + 72);

  ctx.fillStyle = '#1B364D';
  ctx.font = '700 42px "Crimson Pro", Georgia, serif';
  ctx.fillText('How to Begin Today', rightX, stageY + 124);

  const steps = [
    {
      num: '1',
      title: 'Start on Day 1 — Any Day',
      desc: 'Follow the 12 Periods of Salvation History so the entire Bible tells one clear story from Genesis to Revelation.'
    },
    {
      num: '2',
      title: 'Bilingual, Multi-Translation & Audio',
      desc: 'Compare 6 Bible translations side-by-side — English (NABRE, RSV-2CE, BSB, WEB) & Malayalam (POC, MOV) — or listen daily.'
    },
    {
      num: '3',
      title: 'Grace-First — Walk Together',
      desc: 'Missed a day? Simply pick up where you left off. Invite family or parish friends into a Fellowship Group.'
    }
  ];

  let stepY = stageY + 178;
  for (const s of steps) {
    ctx.fillStyle = '#1B364D';
    ctx.beginPath();
    ctx.arc(rightX + 26, stepY + 14, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#C59233';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F6D68B';
    ctx.font = '800 25px Inter, -apple-system, sans-serif';
    ctx.fillText(s.num, rightX + 26, stepY + 15);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#1C1917';
    ctx.font = '800 27px Inter, -apple-system, sans-serif';
    ctx.fillText(s.title, rightX + 70, stepY + 18, rightW - 70);

    ctx.fillStyle = '#57534E';
    ctx.font = '500 22px Inter, -apple-system, sans-serif';
    let descY = stepY + 52;
    for (const ln of wrapPosterTextLines(ctx, s.desc, rightW - 70)) {
      ctx.fillText(ln, rightX + 70, descY);
      descY += 31;
    }
    stepY += 156;
  }

  // 8. Three Compact Feature Pillars
  const trioY = Math.max(1712, stageY + stageH + 46);
  const trioGap = 32;
  const trioW = (1420 - trioGap * 2) / 3;
  const trioH = 148;
  const trioStartX = cx - 1420 / 2;

  const pillars = [
    { label: '73 BOOKS • 365 DAYS', title: 'Complete Catholic Bible', sub: '12 Salvation History Periods' },
    { label: 'BILINGUAL • MULTI-TRANSLATION', title: 'English & Malayalam', sub: '6 Translations • Daily Audio & Reflections' },
    { label: 'BUILT FOR ALL AGES', title: 'Kids, Parents & Seniors', sub: 'Large Text • Private • Offline Ready' }
  ];

  pillars.forEach((p, idx) => {
    const px = trioStartX + idx * (trioW + trioGap);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(px, trioY, trioW, trioH, 18);
    ctx.fill();
    ctx.strokeStyle = '#DFD5C0';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = idx === 1 ? '#C59233' : '#1B364D';
    ctx.beginPath();
    ctx.roundRect(px, trioY, trioW, 9, [18, 18, 0, 0]);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const pcx = px + trioW / 2;
    ctx.fillStyle = idx === 1 ? '#9E6E16' : '#2F5770';
    ctx.font = '800 18px Inter, -apple-system, sans-serif';
    ctx.fillText(p.label, pcx, trioY + 46, trioW - 24);

    ctx.fillStyle = '#1C1917';
    ctx.font = '800 27px Inter, -apple-system, sans-serif';
    ctx.fillText(p.title, pcx, trioY + 86, trioW - 24);

    ctx.fillStyle = '#57534E';
    ctx.font = '500 21px Inter, -apple-system, sans-serif';
    ctx.fillText(p.sub, pcx, trioY + 122, trioW - 24);
  });

  // 9. Pastoral Closing Blessing Strip (English Primary, Malayalam Subtle Companion)
  const blessY = Math.min(1940, trioY + trioH + 64);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1B364D';
  ctx.font = 'italic 600 33px "Crimson Pro", Georgia, serif';
  ctx.fillText('“Your word is a lamp for my feet, a light for my path.”  — Psalm 119:105', cx, blessY, 1360);

  ctx.fillStyle = '#4A687D';
  ctx.font = '600 19px "SMC Manjari", "Manjari", "SMC Meera", sans-serif';
  ctx.fillText('“അങ്ങയുടെ വചനം എന്റെ പാദത്തിനു വിളക്കും പാതയിൽ പ്രകാശവുമാണ്.”  (സങ്കീർത്തനങ്ങൾ 119:105)', cx, blessY + 38, 1360);

  // Divider above footer
  ctx.strokeStyle = '#DFCFAF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, 2024);
  ctx.lineTo(W - 220, 2024);
  ctx.stroke();

  // 10. Footer URL Pill & Parish Attribution
  const urlPillW = 760;
  const urlPillH = 60;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(cx - urlPillW / 2, 2054, urlPillW, urlPillH, 30);
  ctx.fill();
  ctx.strokeStyle = '#C59233';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1B364D';
  ctx.font = '700 26px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(url, cx, 2085, urlPillW - 48);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#57534E';
  ctx.font = '700 23px Inter, -apple-system, sans-serif';
  ctx.fillText('St. Mary’s Syro-Malabar Church, Charlotte, NC  •  Marian Women’s Ministry', cx, 2166, 1360);

  ctx.fillStyle = '#78716C';
  ctx.font = '500 21px Inter, -apple-system, sans-serif';
  ctx.fillText('A Gift for Personal, Family & Parish Prayer  •  Works on iPhone, Android, iPad & Desktop', cx, 2206, 1360);

  // Convert A4 canvas to JPEG bytes and wrap in a true ISO A4 PDF
  const jpegBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!jpegBlob) return false;
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pdfBytes = buildSinglePageA4PdfFromJpegBytes(jpegBytes, W, H);
  const pdfBlob = new Blob([pdfBytes], { type: 'application/pdf' });

  const pdfUrl = URL.createObjectURL(pdfBlob);
  const a = document.createElement('a');
  a.href = pdfUrl;
  a.download = 'Ephphatha-2027-Bible-in-a-Year-A4-Poster.pdf';
  a.click();
  setTimeout(() => URL.revokeObjectURL(pdfUrl), 3000);
  return true;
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

  // Auto-scroll QR Code section into full view when expanded
  const qrDetails = document.querySelector('#qr-share-modal-backdrop .app-share-qr-details');
  qrDetails?.addEventListener('toggle', () => {
    if (qrDetails.open) {
      window.requestAnimationFrame(() => {
        qrDetails.scrollIntoView({ behavior: 'smooth', block: 'end' });
      });
    }
  });

  // Download A4 Printable PDF Poster with QR Code & Encouraging Note
  document.getElementById('btn-download-qr-pdf')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-download-qr-pdf');
    if (btn) btn.textContent = '⏳ Creating A4 PDF...';
    const ok = await downloadQrA4Pdf();
    if (btn) {
      btn.textContent = ok ? '✅ A4 PDF Saved!' : '⚠️ Retry A4 PDF';
      setTimeout(() => {
        btn.textContent = '📄 Download A4 PDF Poster';
      }, 2400);
    }
  });

  // Download QR Code Card as PNG Image
  document.getElementById('btn-download-qr-image')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-download-qr-image');
    if (btn) btn.textContent = '⏳ Generating PNG...';
    await downloadQrCardPng();
    if (btn) {
      btn.textContent = '✅ PNG Saved!';
      setTimeout(() => {
        btn.textContent = '🖼️ Save QR PNG';
      }, 2200);
    }
  });
}
