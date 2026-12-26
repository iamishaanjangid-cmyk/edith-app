// Build-time generator for PWA icons. Run: node scripts/generate-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';

const SIZES = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-192.png', size: 192, maskable: true },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
];

function drawIcon(size, maskable) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');

  // Background: peacock green radial glow on deep black.
  const bg = ctx.createRadialGradient(
    size * 0.5,
    size * 0.2,
    size * 0.05,
    size * 0.5,
    size * 0.5,
    size * 0.75
  );
  bg.addColorStop(0, '#0e241c');
  bg.addColorStop(1, '#050807');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Safe zone: maskable icons need content within the central 80%.
  const pad = maskable ? size * 0.14 : size * 0.1;
  const inner = size - pad * 2;

  // Glowing diamond (E.D.I.T.H smart-glasses motif).
  const cx = size / 2;
  const cy = size / 2;
  const r = inner * 0.34;

  ctx.shadowColor = 'rgba(16, 185, 129, 0.9)';
  ctx.shadowBlur = size * 0.06;

  const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  grad.addColorStop(0, '#6ee7b7');
  grad.addColorStop(1, '#0d9488');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fill();

  ctx.shadowBlur = 0;

  // Inner black core.
  ctx.fillStyle = '#050807';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.45);
  ctx.lineTo(cx + r * 0.45, cy);
  ctx.lineTo(cx, cy + r * 0.45);
  ctx.lineTo(cx - r * 0.45, cy);
  ctx.closePath();
  ctx.fill();

  // Glowing bridge line on top (glasses bridge).
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = size * 0.015;
  ctx.beginPath();
  ctx.moveTo(cx - inner * 0.42, cy - inner * 0.3);
  ctx.lineTo(cx, cy - inner * 0.3 - r * 0.1);
  ctx.lineTo(cx + inner * 0.42, cy - inner * 0.3);
  ctx.stroke();

  return canvas;
}

mkdirSync('public/icons', { recursive: true });
for (const { file, size, maskable } of SIZES) {
  const png = drawIcon(size, maskable).toBuffer('image/png');
  writeFileSync(`public/icons/${file}`, png);
  console.log(`public/icons/${file} (${size}x${size}${maskable ? ', maskable' : ''})`);
}
