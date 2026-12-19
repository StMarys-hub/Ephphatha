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
      '📖 *എഫ്ഫാത്താ (Ephphatha — “തുറക്കപ്പെടുക” • മർക്കോസ് 7:34)*',
      'ഒരു വർഷം കൊണ്ട് 73 പുസ്തകങ്ങളുള്ള വിശുദ്ധ ബൈബിൾ മലയാളത്തിലും (POC) ഇംഗ്ലീഷിലും (NABRE / RSV-2CE) വായിക്കാനും കേൾക്കാനും സഹായിക്കുന്ന പ്രാർത്ഥനാ കൂട്ടാളി.',
      '',
      '🕊️ *പ്രത്യേകതകൾ:*',
      '• 365 ദിവസത്തെ ബൈബിൾ വായനാ പദ്ധതി (12 കാലഘട്ടങ്ങൾ)',
      '• മലയാളം & ഇംഗ്ലീഷ് ഓഡിയോ വായനയും ധ്യാനവും',
      '• പ്രാർത്ഥനാ കുറിപ്പുകൾ, ബുക്ക്‌മാർക്കുകൾ & ഓഫ്‌ലൈൻ വായന',
      '',
      'നമുക്ക് ഒരുമിച്ച് ദൈവവചനത്തോടൊപ്പം നടക്കാം! 🙏',
      '',
      '📲 തുറക്കാനും ഇൻസ്റ്റാൾ ചെയ്യാനും:',
      shareUrl
    ].join('\n');
  }

  if (langMode === 'en') {
    return [
      '✝️ Praise be to Jesus Christ!',
      '',
      '📖 *Ephphatha (“Be Opened” — Mark 7:34)*',
      'I wanted to share a peaceful Bible-in-a-Year companion that helps families and parishes read and listen through all 73 books of the Holy Bible in 365 days.',
      '',
      '🕊️ *Inside the Sanctuary:*',
      '• Daily 365-Day Bible plan across the 12 Periods of Salvation History',
      '• Side-by-side English (NABRE & RSV-2CE) and Malayalam (POC) Bible',
      '• Daily English & Malayalam audio readings and reflections',
      '• Private prayer notes, bookmarks & offline reading for all ages',
      '',
      'Let’s walk through God’s Word together each day. 🙏',
      '',
      `📲 Open & save to your Home Screen:`,
      shareUrl
    ].join('\n');
  }

  return [
    '✝️ Praise be to Jesus Christ! • ഈശോ മിശിഹായ്ക്ക് സ്തുതിയായിരിക്കട്ടെ!',
    '',
    '📖 *Ephphatha (എഫ്ഫാത്താ — “Be Opened” • Mark 7:34)*',
    'A peaceful Bible-in-a-Year companion to read and listen through all 73 books of the Holy Bible in 365 days — side-by-side in English (NABRE / RSV-2CE) & Malayalam (POC).',
    '',
    '🕊️ *Inside:*',
    '• 365-Day Salvation History plan (12 Periods)',
    '• Daily English & Malayalam audio readings and reflections',
    '• Private prayer notes, bookmarks & offline reading for kids, parents & seniors',
    '',
    'ദിവസവും ദൈവവചനം വായിക്കാനും കേൾക്കാനും കുടുംബത്തോടൊപ്പം പങ്കുവയ്ക്കാനും ഈ ആപ്പ് തുറന്നു നോക്കൂ.',
    'Let’s walk through God’s Word together. 🙏',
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
 * Renders a visually dignified, print-ready A4 Poster (1654x2339 @ 200 DPI) with ornate borders,
 * large scannable QR code, and an encouraging English & Malayalam note for church/family sharing.
 */
export async function downloadQrA4Pdf() {
  const url = activeShareUrl || getAppInstallUrl();
  const W = 1654; // ISO A4 @ 200 DPI
  const H = 2339;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // 1. Warm Ivory Parchment Print-Friendly Background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#FDFBF6');
  bg.addColorStop(0.5, '#FAF6EC');
  bg.addColorStop(1, '#F5EFE1');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Top & Bottom Royal Slate Accent Ribbons
  ctx.fillStyle = '#2F5770';
  ctx.fillRect(0, 0, W, 24);
  ctx.fillRect(0, H - 24, W, 24);

  // 2. Ornate Double Border Frame (Royal Slate Outer + Warm Gold Inner + Corner Flourishes)
  ctx.strokeStyle = '#2F5770';
  ctx.lineWidth = 6;
  ctx.strokeRect(66, 74, W - 132, H - 148);

  ctx.strokeStyle = '#C99A3B';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(86, 94, W - 172, H - 188);

  const cornerCoords = [
    [66, 74, 1, 1],
    [W - 66, 74, -1, 1],
    [66, H - 74, 1, -1],
    [W - 66, H - 74, -1, -1]
  ];
  ctx.strokeStyle = '#C99A3B';
  ctx.lineWidth = 8;
  for (const [cx, cy, dx, dy] of cornerCoords) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * 72);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * 72, cy);
    ctx.stroke();

    // Inner corner diamond accent
    const ix = cx + dx * 28;
    const iy = cy + dy * 28;
    ctx.fillStyle = '#C99A3B';
    ctx.beginPath();
    ctx.moveTo(ix, iy - 9);
    ctx.lineTo(ix + 9, iy);
    ctx.lineTo(ix, iy + 9);
    ctx.lineTo(ix - 9, iy);
    ctx.closePath();
    ctx.fill();
  }

  // 3. Top Emblem (Alpha & Omega Seal)
  const cx = W / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, 206, 62, 0, Math.PI * 2);
  ctx.fillStyle = '#192434';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#C99A3B';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, 206, 52, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(201, 154, 59, 0.7)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F5B942';
  ctx.font = '800 72px Georgia, serif';
  ctx.fillText('Ω', cx, 208);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 38px Georgia, serif';
  ctx.fillText('Α', cx, 204);
  ctx.restore();

  // 4. Title & Subtitle Block
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#2F5770';
  ctx.font = '800 28px Inter, -apple-system, sans-serif';
  ctx.fillText('THE 365-DAY BIBLE IN A YEAR SANCTUARY', cx, 326);

  ctx.fillStyle = '#1C1917';
  ctx.font = '800 84px Georgia, serif';
  ctx.fillText('Ephphatha', cx, 424);

  ctx.fillStyle = '#2F5770';
  ctx.font = '700 48px "SMC Manjari", "Manjari", "SMC Meera", sans-serif';
  ctx.fillText('എഫ്ഫാത്താ  •  “Be Opened” (Mark 7:34)', cx, 496);

  // Decorative Gold Cross Rule
  ctx.strokeStyle = '#C99A3B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(280, 542);
  ctx.lineTo(cx - 46, 542);
  ctx.moveTo(cx + 46, 542);
  ctx.lineTo(W - 280, 542);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, 524);
  ctx.lineTo(cx, 560);
  ctx.moveTo(cx - 16, 542);
  ctx.lineTo(cx + 16, 542);
  ctx.stroke();

  // 5. Large Framed Scannable QR Code Card
  const qrOuterSize = 680;
  const qrOuterX = cx - qrOuterSize / 2;
  const qrOuterY = 594;

  // Soft drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(28, 25, 23, 0.14)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(qrOuterX, qrOuterY, qrOuterSize, qrOuterSize, 32);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#C99A3B';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(qrOuterX, qrOuterY, qrOuterSize, qrOuterSize, 32);
  ctx.stroke();

  const { svg } = generateQrSvg(url, { cellSize: 12, margin: 4 });
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const imgUrl = URL.createObjectURL(svgBlob);
  const qrImg = new Image();
  await new Promise((resolve) => {
    qrImg.onload = () => {
      ctx.drawImage(qrImg, qrOuterX + 34, qrOuterY + 34, qrOuterSize - 68, qrOuterSize - 68);
      URL.revokeObjectURL(imgUrl);
      resolve();
    };
    qrImg.onerror = () => {
      URL.revokeObjectURL(imgUrl);
      resolve();
    };
    qrImg.src = imgUrl;
  });

  // Scan Callout Pill
  const pillW = 920;
  const pillH = 74;
  ctx.fillStyle = '#2F5770';
  ctx.beginPath();
  ctx.roundRect(cx - pillW / 2, 1312, pillW, pillH, 37);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 32px Inter, -apple-system, sans-serif';
  ctx.fillText('SCAN WITH YOUR PHONE CAMERA TO OPEN & INSTALL', cx, 1360);

  // 6. Warm Encouraging Note (English + Malayalam)
  ctx.fillStyle = '#1C1917';
  ctx.font = '700 38px Georgia, serif';
  ctx.fillText('Walk Through God’s Word Every Day — Read & Listen Together', cx, 1456);

  ctx.fillStyle = '#3F3A36';
  ctx.font = '400 30px Georgia, serif';
  const enNote = 'Journey through all 73 books of the Holy Bible in 365 days across the 12 Periods of Salvation History. Read side-by-side in English (NABRE / RSV-2CE) and Malayalam (POC), listen to daily audio readings & reflections, and keep private notes — welcoming for kids, families, and seniors.';
  let textY = 1514;
  for (const line of wrapPosterTextLines(ctx, enNote, W - 290)) {
    ctx.fillText(line, cx, textY);
    textY += 44;
  }

  ctx.fillStyle = '#2F5770';
  ctx.font = '600 30px "SMC Manjari", "Manjari", "SMC Meera", sans-serif';
  const mlNote = 'ദൈവവചനം ദിവസവും മലയാളത്തിലും ഇംഗ്ലീഷിലും വായിക്കാനും കേൾക്കാനും കുടുംബത്തോടൊപ്പം ധ്യാനിക്കാനും ക്യു.ആർ. കോഡ് സ്കാൻ ചെയ്ത് ഇന്നുതന്നെ തുടങ്ങൂ!';
  textY += 18;
  for (const line of wrapPosterTextLines(ctx, mlNote, W - 290)) {
    ctx.fillText(line, cx, textY);
    textY += 46;
  }

  // 7. Four Highlight Feature Cards (2x2 Grid)
  const cardTopY = Math.max(1785, textY + 24);
  const cardW = 670;
  const cardH = 122;
  const gapX = 46;
  const gapY = 28;
  const startX = cx - cardW - gapX / 2;

  const features = [
    { title: '365-Day Salvation History Plan', sub: 'All 73 Holy Bible Books • 12 Biblical Periods' },
    { title: 'English & Malayalam Side-by-Side', sub: 'NABRE, RSV-2CE, BSB, WEB  •  Official POC Malayalam' },
    { title: 'Daily Audio Reading & Reflection', sub: 'Listen in Malayalam or English (Fr. Mike Schmitz)' },
    { title: 'Private & Offline Ready', sub: 'Works on Android, iPhone, iPad & Desktop' }
  ];

  features.forEach((f, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = startX + col * (cardW + gapX);
    const y = cardTopY + row * (cardH + gapY);

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 18);
    ctx.fill();
    ctx.strokeStyle = '#DFD5C0';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Left accent bar
    ctx.fillStyle = col === 0 ? '#2F5770' : '#C99A3B';
    ctx.beginPath();
    ctx.roundRect(x, y, 12, cardH, [18, 0, 0, 18]);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1C1917';
    ctx.font = '800 28px Inter, -apple-system, sans-serif';
    ctx.fillText(f.title, x + 32, y + 52);

    ctx.fillStyle = '#57534E';
    ctx.font = '500 23px Inter, -apple-system, sans-serif';
    ctx.fillText(f.sub, x + 32, y + 92);
  });

  // 8. Footer URL & Encouragement
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2F5770';
  ctx.font = '700 28px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(url, cx, H - 150);

  ctx.fillStyle = '#78716C';
  ctx.font = '600 23px Inter, -apple-system, sans-serif';
  ctx.fillText('For Personal, Family & Parish Use  •  Ephphatha (“Be Opened” — Mark 7:34)', cx, H - 108);

  // Convert A4 canvas to JPEG bytes and wrap in a true ISO A4 PDF
  const jpegBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!jpegBlob) return false;
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pdfBytes = buildSinglePageA4PdfFromJpegBytes(jpegBytes, W, H);
  const pdfBlob = new Blob([pdfBytes], { type: 'application/pdf' });

  const pdfUrl = URL.createObjectURL(pdfBlob);
  const a = document.createElement('a');
  a.href = pdfUrl;
  a.download = 'Ephphatha-Bible-in-a-Year-A4-Poster.pdf';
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
