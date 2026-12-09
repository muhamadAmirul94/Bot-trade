'use strict';
// QR berjenama JustScan: modul segi empat bucu lembut, mata QR bucu bulat warna baldu, logo popcorn di tengah.
// Guna tahap pembetulan ralat H (30%) supaya logo di tengah tidak menjejaskan imbasan.
const QRCode = require('qrcode');

const INK = '#1C0B10';
const VELVET = '#7d0d22';

// Logo popcorn (sama seperti logo aplikasi), viewBox 24x24.
const LOGO = '<path d="M5 9h14l-1.6 12H6.6z" fill="#fff"/><path d="M5 9h3l1 12H6.6zM10.5 9h3v12h-3zM16 9h3l-1.6 12H15z" fill="#e2405c"/><g fill="#ffe7a0"><circle cx="7.5" cy="7.5" r="2.4"/><circle cx="11" cy="6" r="2.6"/><circle cx="14.5" cy="6.4" r="2.6"/><circle cx="17" cy="8" r="2.2"/></g>';

function brandedQrSvg(text, { margin = 2 } = {}) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'H' });
  const n = qr.modules.size;
  const on = (r, c) => qr.modules.get(r, c);
  const full = n + margin * 2;
  const finder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

  // Ruang logo di tengah: segi empat ganjil ~22% lebar, dibulatkan ke modul penuh.
  let hole = Math.round(n * 0.22);
  if (hole % 2 === 0) hole += 1;
  const h0 = (n - hole) / 2;
  const inHole = (r, c) => r >= h0 && r < h0 + hole && c >= h0 && c < h0 + hole;

  const dots = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!on(r, c) || finder(r, c) || inHole(r, c)) continue;
      // Segi empat bucu lembut (bukan titik bulat): diuji boleh diimbas pada semua saiz.
      dots.push(`<rect x="${c + margin + 0.04}" y="${r + margin + 0.04}" width="0.92" height="0.92" rx="0.3"/>`);
    }
  }

  const eye = (r, c) => {
    const x = c + margin;
    const y = r + margin;
    return `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.1" fill="none" stroke="${VELVET}" stroke-width="1"/>` +
      `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.5" fill="${INK}"/>`;
  };

  const lx = h0 + margin;
  const pad = 0.35;
  const logo = `<rect x="${lx + pad}" y="${lx + pad}" width="${hole - pad * 2}" height="${hole - pad * 2}" rx="${hole * 0.24}" fill="${VELVET}"/>` +
    `<g transform="translate(${lx + hole * 0.17} ${lx + hole * 0.15}) scale(${(hole * 0.66) / 24})">${LOGO}</g>`;

  return `<?xml version="1.0" encoding="utf-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="geometricPrecision">` +
    `<rect width="${full}" height="${full}" fill="#fff"/>` +
    `<g fill="${INK}">${dots.join('')}</g>${eye(0, 0)}${eye(0, n - 7)}${eye(n - 7, 0)}${logo}</svg>`;
}

module.exports = { brandedQrSvg };
