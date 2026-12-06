// Draws the link-preview image and app icons from the site's own pixel sprites.
// Run with: node client/scripts/make-images.mjs   (writes into client/public)
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { getSprite } from '../src/pixel/sprites.js';

const OUT = new URL('../public/', import.meta.url);
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
const INK = hex('#3b2a2a');
const PAPER = hex('#fff8ec');
const BG = hex('#fff3dc');
const DOT = hex('#f6e4c4');
const RED = hex('#e8574d');
const BUTTER = hex('#ffd35c');
const SHADOW = hex('#e6cfa8');

function canvas(w, h, fill) {
  const px = Buffer.alloc(w * h * 4);
  const c = {
    w, h, px,
    rect(x, y, rw, rh, col) {
      for (let j = Math.max(0, y); j < Math.min(h, y + rh); j++) {
        for (let i = Math.max(0, x); i < Math.min(w, x + rw); i++) px.set(col, (j * w + i) * 4);
      }
    },
    sprite(name, x, y, scale) {
      const { grid, colours } = getSprite(name);
      grid.forEach((row, j) => [...row].forEach((ch, i) => {
        if (ch !== '.' && colours[ch]) c.rect(x + i * scale, y + j * scale, scale, scale, hex(colours[ch]));
      }));
    },
    /** A cozy pixel panel: ink border and a hard drop shadow, like the site's cards. */
    panel(x, y, pw, ph, col, b) {
      c.rect(x + b * 2, y + b * 2, pw, ph, SHADOW);
      c.rect(x, y, pw, ph, INK);
      c.rect(x + b, y + b, pw - 2 * b, ph - 2 * b, col);
    },
  };
  c.rect(0, 0, w, h, fill);
  return c;
}

// 5x7 letters for the wordmark.
const FONT = {
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
};
function text(c, str, x, y, s, col) {
  for (const ch of str) {
    FONT[ch].forEach((row, j) => [...row].forEach((p, i) => { if (p === '#') c.rect(x + i * s, y + j * s, s, s, col); }));
    x += 6 * s;
  }
  return x;
}

function png(c) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let v = n;
    for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
    return v >>> 0;
  });
  const crc = (buf) => { let v = 0xffffffff; for (const b of buf) v = crcTable[(v ^ b) & 0xff] ^ (v >>> 8); return (v ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, sum]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(c.w, 0); ihdr.writeUInt32BE(c.h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((c.w * 4 + 1) * c.h);
  for (let y = 0; y < c.h; y++) c.px.copy(raw, y * (c.w * 4 + 1) + 1, y * c.w * 4, (y + 1) * c.w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// --- Link preview, 1200x630 ---
const og = canvas(1200, 630, BG);
for (let y = 12; y < 630; y += 24) for (let x = 12; x < 1200; x += 24) og.rect(x, y, 3, 3, DOT);
og.panel(60, 60, 1068, 498, PAPER, 6);
og.panel(110, 135, 340, 340, BUTTER, 6);
og.sprite('logo', 136, 158, 18);
// Wordmark: "GI" in a red box, then "KITCHEN".
const s = 9;
og.panel(510, 200, 6 * s * 2 + 3 * s, 7 * s + 4 * s, RED, 5);
text(og, 'GI', 510 + 2 * s, 200 + 2 * s, s, PAPER);
text(og, 'KITCHEN', 510 + 6 * s * 2 + 6 * s, 200 + 2 * s, s, INK);
['kettle', 'ricecooker', 'egg', 'noodles', 'cup', 'chefhat'].forEach((n, i) => og.sprite(n, 510 + i * 92, 335, 5));
writeFileSync(new URL('og.png', OUT), png(og));

// --- App icons: the logo on butter, with a small margin so round masks don't clip it ---
for (const size of [180, 192, 512]) {
  const scale = Math.floor((size * 0.72) / 16);
  const ic = canvas(size, size, BUTTER);
  const off = Math.round((size - 16 * scale) / 2);
  ic.sprite('logo', off, off, scale);
  writeFileSync(new URL(size === 180 ? 'apple-touch-icon.png' : `icon-${size}.png`, OUT), png(ic));
}
console.log('Wrote og.png, apple-touch-icon.png, icon-192.png, icon-512.png');
