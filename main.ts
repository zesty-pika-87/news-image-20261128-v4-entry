// THE WORLD IN ONE DAY — Saturday 28 November 2026, drawn from scratch.
// A single-page newspaper front page: 39 stories, 13 drawn scenes, a numbered
// world map, a UTC timeline, a one-line index and a date check with left-outs.
// Every letter is drawn with the vector stroke font defined below (no bitmap
// text, no fonts from disk), every scene is flat vector shapes (no grain, no
// noise, no dither anywhere), and the program uses only the Node standard
// library. It writes /output/entry.png (or MAKEFUN_OUTPUT_DIR/entry.png).
// Run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Glyph sheet (proof the font reads clean): GLYPH_TEST=1 node main.ts
// Small render (300px legibility check): OUT_W=300 node main.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const W = 1024;
const H = 1024;
const SCALE = Number(process.env.OUT_W ?? 1024) / 1024;
const OUT_W = Math.round(W * SCALE);
const OUT_H = Math.round(H * SCALE);
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---------- colour ----------
type RGB = [number, number, number];
const CREAM: RGB = [247, 241, 227];
const PAPER: RGB = [250, 246, 235];
const INK: RGB = [26, 24, 22];
const RED: RGB = [178, 35, 27];
const RED_DK: RGB = [140, 24, 18];
const NAVY: RGB = [28, 42, 68];
const GREY: RGB = [110, 104, 92];
const LINE: RGB = [26, 24, 22];
const GOLD: RGB = [198, 142, 38];
const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];

// ---------- tiny raster canvas (RGB, no dependencies) ----------
class Canvas {
  w: number;
  h: number;
  buf: Uint8Array;
  constructor(w: number, h: number, bg: RGB) {
    this.w = w;
    this.h = h;
    this.buf = new Uint8Array(w * h * 3);
    for (let i = 0; i < w * h; i++) {
      this.buf[i * 3] = bg[0];
      this.buf[i * 3 + 1] = bg[1];
      this.buf[i * 3 + 2] = bg[2];
    }
  }
  px(x: number, y: number, c: RGB): void {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= this.w || yi >= this.h) return;
    const o = (yi * this.w + xi) * 3;
    this.buf[o] = c[0];
    this.buf[o + 1] = c[1];
    this.buf[o + 2] = c[2];
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w));
    const y1 = Math.min(this.h, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const o = (yy * this.w + xx) * 3;
        this.buf[o] = c[0];
        this.buf[o + 1] = c[1];
        this.buf[o + 2] = c[2];
      }
    }
  }
  // Vertical gradient as stacked 1px bands (flat, deterministic, no noise).
  vgrad(x: number, y: number, w: number, h: number, top: RGB, bot: RGB): void {
    const bands = Math.max(1, Math.round(h));
    for (let i = 0; i < bands; i++) {
      const t = bands <= 1 ? 0 : i / (bands - 1);
      const c: RGB = [
        Math.round(top[0] + (bot[0] - top[0]) * t),
        Math.round(top[1] + (bot[1] - top[1]) * t),
        Math.round(top[2] + (bot[2] - top[2]) * t),
      ];
      this.rect(x, y + i, w, 1.2, c);
    }
  }
  circle(cx: number, cy: number, r: number, c: RGB): void {
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r));
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const dx = xx + 0.5 - cx;
        const dy = yy + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) this.px(xx, yy, c);
      }
    }
  }
  ring(cx: number, cy: number, r: number, t: number, c: RGB): void {
    const x0 = Math.max(0, Math.floor(cx - r - t));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r + t));
    const y0 = Math.max(0, Math.floor(cy - r - t));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r + t));
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const d = Math.hypot(xx + 0.5 - cx, yy + 0.5 - cy);
        if (d <= r + t / 2 && d >= r - t / 2) this.px(xx, yy, c);
      }
    }
  }
  // Filled polygon, scanline fill (points as [x, y] pairs).
  poly(pts: [number, number][], c: RGB): void {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      minY = Math.min(minY, p[1]);
      maxY = Math.max(maxY, p[1]);
    }
    for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(this.h - 1, Math.ceil(maxY)); y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]!;
        const b = pts[(i + 1) % pts.length]!;
        if ((a[1] <= y + 0.5 && b[1] > y + 0.5) || (b[1] <= y + 0.5 && a[1] > y + 0.5)) {
          const t = (y + 0.5 - a[1]) / (b[1] - a[1]);
          xs.push(a[0] + (b[0] - a[0]) * t);
        }
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const x0 = Math.max(0, Math.floor(xs[k]!));
        const x1 = Math.min(this.w - 1, Math.ceil(xs[k + 1]!));
        for (let xx = x0; xx <= x1; xx++) this.px(xx, y, c);
      }
    }
  }
  // Thick segment drawn as a rotated rectangle plus round caps.
  seg(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) {
      this.circle(x0, y0, t / 2, c);
      return;
    }
    const nx = (-dy / len) * (t / 2);
    const ny = (dx / len) * (t / 2);
    this.poly(
      [
        [x0 + nx, y0 + ny],
        [x1 + nx, y1 + ny],
        [x1 - nx, y1 - ny],
        [x0 - nx, y0 - ny],
      ],
      c,
    );
    this.circle(x0, y0, t / 2, c);
    this.circle(x1, y1, t / 2, c);
  }
  // Quadratic bezier flattened into short segments.
  quad(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, t: number, c: RGB): void {
    let px = x0;
    let py = y0;
    const steps = 14;
    for (let i = 1; i <= steps; i++) {
      const s = i / steps;
      const qx = (1 - s) * (1 - s) * x0 + 2 * (1 - s) * s * cx + s * s * x1;
      const qy = (1 - s) * (1 - s) * y0 + 2 * (1 - s) * s * cy + s * s * y1;
      this.seg(px, py, qx, qy, t, c);
      px = qx;
      py = qy;
    }
  }
  // Ellipse outline approximated by flattened quadratics.
  ellipse(cx: number, cy: number, rx: number, ry: number, t: number, c: RGB): void {
    const k = 0.5523;
    const pts: [number, number, number, number, number, number][] = [
      [cx + rx, cy, cx + rx, cy - k * ry, cx + k * rx, cy - ry, cx, cy - ry],
      [cx, cy - ry, cx - k * rx, cy - ry, cx - rx, cy - k * ry, cx - rx, cy],
      [cx - rx, cy, cx - rx, cy + k * ry, cx - k * rx, cy + ry, cx, cy + ry],
      [cx, cy + ry, cx + k * rx, cy + ry, cx + rx, cy + k * ry, cx + rx, cy],
    ];
    for (const q of pts) this.quad(q[0], q[1], q[2], q[3], q[4], q[5], t, c);
  }
  // Filled ellipse via scanlines.
  fellipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(this.h - 1, Math.ceil(cy + ry)); y++) {
      const dy = (y + 0.5 - cy) / ry;
      if (Math.abs(dy) > 1) continue;
      const dx = rx * Math.sqrt(1 - dy * dy);
      const x0 = Math.max(0, Math.floor(cx - dx));
      const x1 = Math.min(this.w - 1, Math.ceil(cx + dx));
      for (let xx = x0; xx <= x1; xx++) this.px(xx, y, c);
    }
  }
}

// ---------- PNG encode (filter Sub, zlib level 9, fixed) ----------
function crc32(buf: Buffer): number {
  let table = (crc32 as unknown as { t?: Int32Array }).t;
  if (!table) {
    table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
    (crc32 as unknown as { t?: Int32Array }).t = table;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function encodePNG(cv: Canvas): Buffer {
  const w = cv.w;
  const h = cv.h;
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    const row = y * (1 + w * 3);
    raw[row] = 1; // Sub filter
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 3;
      for (let ch = 0; ch < 3; ch++) {
        const cur = cv.buf[si + ch]!;
        const left = x === 0 ? 0 : cv.buf[si - 3 + ch]!;
        raw[row + 1 + x * 3 + ch] = (cur - left) & 0xff;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- vector stroke font, drawn from scratch ----------
// One glyph = list of subpaths; each subpath is a space-separated token list:
//   M x,y  move   L x,y  line   Q cx,cy x,y  quadratic
// Grid is 5 wide, 7 tall (y down). Stroke width is a fraction of the font size.
const GLYPHS: Record<string, string[]> = {
  A: ['M0.6,7 L2.5,0 L4.4,7', 'M1.5,4.6 L3.5,4.6'],
  B: ['M0.6,0 L0.6,7 L3.1,7 Q4.7,7 4.7,5.5 Q4.7,3.9 3.1,3.5 L0.6,3.5', 'M3.1,3.5 Q4.7,3.5 4.7,1.8 Q4.7,0 3.1,0 L0.6,0'],
  C: ['M4.7,1.6 Q3.6,0 2.2,0 Q0.4,0 0.4,3.5 Q0.4,7 2.2,7 Q3.8,7 4.7,5.4'],
  D: ['M0.6,0 L0.6,7 L2.7,7 Q4.9,7 4.9,3.5 Q4.9,0 2.7,0 L0.6,0'],
  E: ['M4.4,0 L0.6,0 L0.6,7 L4.4,7', 'M0.6,3.5 L3.4,3.5'],
  F: ['M4.4,0 L0.6,0 L0.6,7', 'M0.6,3.5 L3.4,3.5'],
  G: ['M4.8,1.6 Q3.6,0 2.2,0 Q0.4,0 0.4,3.5 Q0.4,7 2.4,7 L4.8,7 L4.8,4.2 L2.9,4.2'],
  H: ['M0.6,0 L0.6,7', 'M4.4,0 L4.4,7', 'M0.6,3.5 L4.4,3.5'],
  I: ['M2.5,0 L2.5,7', 'M1.1,0 L3.9,0', 'M1.1,7 L3.9,7'],
  J: ['M4.4,0 L4.4,5.4 Q4.4,7 2.7,7 Q1.1,7 0.9,5.4', 'M2.9,0 L4.6,0'],
  K: ['M0.6,0 L0.6,7', 'M4.4,0 L0.6,3.4 L4.4,7'],
  L: ['M0.6,0 L0.6,7 L4.4,7'],
  M: ['M0.6,7 L0.6,0 L2.5,4.2 L4.4,0 L4.4,7'],
  N: ['M0.6,7 L0.6,0 L4.4,7 L4.4,0'],
  O: ['M2.5,0 Q4.9,0 4.9,3.5 Q4.9,7 2.5,7 Q0.1,7 0.1,3.5 Q0.1,0 2.5,0'],
  P: ['M0.6,7 L0.6,0 L3,0 Q4.8,0 4.8,1.8 Q4.8,3.5 3,3.5 L0.6,3.5'],
  Q: ['M2.5,0 Q4.9,0 4.9,3.5 Q4.9,7 2.5,7 Q0.1,7 0.1,3.5 Q0.1,0 2.5,0', 'M3.3,5 L4.9,7'],
  R: ['M0.6,7 L0.6,0 L3,0 Q4.8,0 4.8,1.8 Q4.8,3.5 3,3.5 L0.6,3.5', 'M3,3.5 L4.8,7'],
  S: ['M4.7,1.7 Q4.7,0 2.5,0 Q0.4,0 0.4,1.7 Q0.4,3.5 2.5,3.5 Q4.6,3.5 4.6,5.3 Q4.6,7 2.5,7 Q0.4,7 0.3,5.3'],
  T: ['M0.6,0 L4.4,0', 'M2.5,0 L2.5,7'],
  U: ['M0.6,0 L0.6,5.2 Q0.6,7 2.5,7 Q4.4,7 4.4,5.2 L4.4,0'],
  V: ['M0.6,0 L2.5,7 L4.4,0'],
  W: ['M0.6,0 L1.3,7 L2.5,2.6 L3.7,7 L4.4,0'],
  X: ['M0.6,0 L4.4,7', 'M4.4,0 L0.6,7'],
  Y: ['M0.6,0 L2.5,3.4 L4.4,0', 'M2.5,3.4 L2.5,7'],
  Z: ['M0.6,0 L4.4,0 L0.6,7 L4.4,7'],
  '0': ['M2.5,0 Q4.8,0 4.8,3.5 Q4.8,7 2.5,7 Q0.2,7 0.2,3.5 Q0.2,0 2.5,0'],
  '1': ['M2.9,0 L2.9,7', 'M1.3,1.3 L2.9,0', 'M1.3,7 L4.3,7'],
  '2': ['M0.6,1.6 Q0.6,0 2.5,0 Q4.4,0 4.4,1.8 Q4.4,3.4 2.5,4.9 L0.6,7 L4.4,7'],
  '3': ['M0.7,0.9 Q2,0 3,0 Q4.7,0 4.7,1.7 Q4.7,3.2 3.1,3.5 Q4.7,3.8 4.7,5.3 Q4.7,7 3,7 Q1.6,7 0.7,6.1'],
  '4': ['M3.3,0 L0.9,5.4 L4.3,5.4', 'M3.3,0 L3.3,7'],
  '5': ['M4.4,0 L0.6,0 L0.6,3.1 L3,3.1 Q4.7,3.1 4.7,5.1 Q4.7,7 3,7 Q1.3,7 0.6,5.9'],
  '6': ['M4.6,1.2 Q3.6,0 2.2,0 Q0.4,0 0.4,3.6 Q0.4,7 2.4,7 Q4.8,7 4.8,4.9 Q4.8,3.1 2.4,3.1 Q1.2,3.1 0.8,4.2'],
  '7': ['M0.6,0 L4.4,0 L2.1,7'],
  '8': ['M2.5,0 Q4.8,0 4.8,1.8 Q4.8,3.5 2.5,3.5 Q0.2,3.5 0.2,1.8 Q0.2,0 2.5,0', 'M2.5,3.5 Q4.8,3.5 4.8,5.2 Q4.8,7 2.5,7 Q0.2,7 0.2,5.2 Q0.2,3.5 2.5,3.5'],
  '9': ['M0.4,5.8 Q1.4,7 2.8,7 Q4.6,7 4.6,3.4 Q4.6,0 2.6,0 Q0.2,0 0.2,2.1 Q0.2,3.9 2.6,3.9 Q3.8,3.9 4.2,2.8'],
  '.': ['M2.5,6.4 L2.5,6.9'],
  ',': ['M2.5,6.1 L2.5,6.8 L1.9,7.5'],
  ':': ['M2.5,2.1 L2.5,2.6', 'M2.5,5.7 L2.5,6.2'],
  ';': ['M2.5,2.1 L2.5,2.6', 'M2.5,5.7 L2.5,6.5 L1.9,7.4'],
  "'": ['M2.9,0 L2.3,1.7'],
  '"': ['M1.8,0 L1.4,1.6', 'M3.4,0 L3,1.6'],
  '(': ['M3.9,0 Q1.6,3.5 3.9,7'],
  ')': ['M1.1,0 Q3.4,3.5 1.1,7'],
  '-': ['M1,3.8 L4,3.8'],
  '—': ['M0.2,3.8 L4.8,3.8'],
  '·': ['M2.5,3.3 L2.5,3.8'],
  '/': ['M4,0 L1,7'],
  '%': ['M4.3,0.6 L0.7,6.4', 'M1.3,0.7 Q2.1,0.7 2.1,1.5 Q2.1,2.3 1.3,2.3 Q0.5,2.3 0.5,1.5 Q0.5,0.7 1.3,0.7', 'M3.7,4.7 Q4.5,4.7 4.5,5.5 Q4.5,6.3 3.7,6.3 Q2.9,6.3 2.9,5.5 Q2.9,4.7 3.7,4.7'],
  '+': ['M2.5,1 L2.5,6', 'M0.6,3.5 L4.4,3.5'],
  '?': ['M1,1.1 Q1,0 2.5,0 Q4.3,0 4.3,1.6 Q4.3,3 2.5,3.6 L2.5,4.7', 'M2.5,6.3 L2.5,6.8'],
  '!': ['M2.5,0 L2.5,5', 'M2.5,6.3 L2.5,6.8'],
  '=': ['M0.8,2.6 L4.2,2.6', 'M0.8,4.6 L4.2,4.6'],
  ' ': [],
};
// Advance width per glyph, in grid units (default 5.9).
const ADV: Record<string, number> = {
  I: 4.0, J: 4.8, L: 5.0, '1': 4.8, '.': 2.8, ',': 2.8, ':': 2.8, ';': 2.8, "'": 2.8,
  '"': 3.8, '(': 3.6, ')': 3.6, '-': 4.4, '—': 6.4, '·': 3.6, '/': 4.6, '%': 6.4,
  '+': 5.9, '?': 5.4, '!': 2.8, '=': 5.9, ' ': 3.4, M: 6.2, W: 6.4,
};
function advOf(ch: string): number {
  return ADV[ch] ?? 5.9;
}
function textWidth(text: string, size: number, track = 0): number {
  const u = size / 7;
  let w = 0;
  for (const ch of text) w += (advOf(ch) + track) * u;
  return w;
}
function drawGlyph(cv: Canvas, ch: string, x: number, yTop: number, size: number, t: number, c: RGB): void {
  const paths = GLYPHS[ch];
  if (!paths) throw new Error('missing glyph: ' + JSON.stringify(ch));
  const u = size / 7;
  for (const path of paths) {
    const toks = path.split(' ');
    let cx = 0;
    let cy = 0;
    let i = 0;
    while (i < toks.length) {
      const op = toks[i]![0];
      if (op === 'M' || op === 'L') {
        const [px, py] = toks[i]!.slice(1).split(',').map(Number) as [number, number];
        const ax = x + px * u;
        const ay = yTop + py * u;
        if (op === 'L') cv.seg(cx, cy, ax, ay, t, c);
        cx = ax;
        cy = ay;
        i += 1;
      } else if (op === 'Q') {
        const [qx, qy] = toks[i]!.slice(1).split(',').map(Number) as [number, number];
        const [px, py] = toks[i + 1]!.split(',').map(Number) as [number, number];
        cv.quad(cx, cy, x + qx * u, yTop + qy * u, x + px * u, yTop + py * u, t, c);
        cx = x + px * u;
        cy = yTop + py * u;
        i += 2;
      } else {
        throw new Error('bad glyph op ' + op);
      }
    }
  }
}
type TextOpts = { weight?: number; track?: number; align?: 'l' | 'c' | 'r'; maxW?: number };
function drawText(cv: Canvas, text: string, x: number, yTop: number, size: number, c: RGB, o: TextOpts = {}): number {
  const track = o.track ?? 0;
  const w = textWidth(text, size, track);
  let sx = x;
  if (o.align === 'c') sx = x - w / 2;
  if (o.align === 'r') sx = x - w;
  const t = size * (o.weight ?? 0.115);
  let cx = sx;
  const u = size / 7;
  for (const ch of text) {
    if (ch !== ' ') drawGlyph(cv, ch, cx, yTop, size, t, c);
    cx += (advOf(ch) + track) * u;
  }
  return w;
}
// Shrink the size until the text fits maxW (never below minSize); returns used size.
function fitText(cv: Canvas, text: string, x: number, yTop: number, size: number, maxW: number, c: RGB, o: TextOpts = {}, minS = 8): number {
  let s = size;
  while (s > minS && textWidth(text, s, o.track ?? 0) > maxW) s -= 0.5;
  drawText(cv, text, x, yTop, s, c, o);
  return s;
}
// Greedy word wrap into at most maxLines lines that fit maxW at size.
function wrapLines(text: string, size: number, maxW: number, maxLines: number, track = 0): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (textWidth(test, size, track) <= maxW || !cur) cur = test;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    // Merge overflow into the last line, trimming words until it fits.
    const merged = lines.slice(maxLines - 1).join(' ');
    const head = lines.slice(0, maxLines - 1);
    let tail = merged;
    while (textWidth(tail, size, track) > maxW && tail.includes(' ')) tail = tail.slice(0, tail.lastIndexOf(' '));
    head.push(tail);
    return head;
  }
  return lines;
}
function drawLines(cv: Canvas, lines: string[], x: number, yTop: number, size: number, leading: number, c: RGB, o: TextOpts = {}): void {
  lines.forEach((ln, i) => drawText(cv, ln, x, yTop + i * leading, size, c, o));
}

// ---------- the 13 drawn scenes (flat vector, zero grain, zero noise) ----------
// Each scene fills its box (x, y, w, h) with at least 5 layers: sky, far ground,
// midground, focus subject, foreground/detail. Palettes and subjects differ.
type Scene = (cv: Canvas, x: number, y: number, w: number, h: number) => void;

const sceneTaipei: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [58, 64, 120], [232, 150, 84]); // dusk indigo to amber
  cv.circle(x + w * 0.78, y + h * 0.30, h * 0.13, [255, 214, 130]); // low sun
  cv.rect(x, y + h * 0.72, w, h * 0.28, [52, 48, 66]); // city base
  cv.rect(x + w * 0.06, y + h * 0.55, w * 0.10, h * 0.45, [70, 66, 88]); // block
  cv.rect(x + w * 0.80, y + h * 0.60, w * 0.12, h * 0.40, [70, 66, 88]); // block
  // Taipei 101: stepped tower, teal glass
  const tx = x + w * 0.38;
  const tw = w * 0.24;
  for (let i = 0; i < 6; i++) {
    const sw = tw * (1 - i * 0.10);
    cv.rect(tx + (tw - sw) / 2, y + h * 0.10 + i * h * 0.085, sw, h * 0.085, [46, 110, 104]);
  }
  cv.rect(tx + tw * 0.42, y + h * 0.02, tw * 0.16, h * 0.08, [46, 110, 104]); // spire
  cv.seg(tx + tw * 0.5, y + h * 0.02, tx + tw * 0.5, y - h * 0.04, 2, [46, 110, 104]);
  for (let i = 0; i < 6; i++) cv.rect(tx + w * 0.02, y + h * 0.13 + i * h * 0.085, tw * 0.96, 2, [255, 214, 130]); // lit floors
  for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) cv.rect(tx + tw * (0.14 + c * 0.30), y + h * (0.13 + r * 0.085), 2, 3, [200, 230, 220]); // tower windows
  for (let i = 0; i < 5; i++) cv.circle(x + w * (0.10 + i * 0.18), y + h * 0.88, 2.5, [255, 214, 130]); // street lights
  cv.rect(x, y + h * 0.94, w, h * 0.06, [34, 32, 44]); // street
  cv.fellipse(x + w * 0.12, y + h * 0.12, w * 0.12, h * 0.05, [130, 118, 158]); // clouds
  cv.rect(x + w * 0.68, y + h * 0.66, w * 0.09, h * 0.34, [62, 58, 80]); // block
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) cv.rect(x + w * (0.70 + c * 0.035), y + h * (0.70 + r * 0.08), 2, 3, [255, 214, 130]);
};

const sceneKunar: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [214, 164, 96], [238, 214, 170]); // dusty ochre sky
  cv.poly([[x, y + h * 0.55], [x + w * 0.30, y + h * 0.18], [x + w * 0.55, y + h * 0.55]], [150, 110, 74]); // mountain
  cv.poly([[x + w * 0.45, y + h * 0.55], [x + w * 0.75, y + h * 0.22], [x + w, y + h * 0.55]], [132, 96, 64]); // mountain
  cv.rect(x, y + h * 0.55, w, h * 0.45, [196, 158, 110]); // ground
  // school: cream walls, blue roof
  cv.rect(x + w * 0.10, y + h * 0.58, w * 0.42, h * 0.30, [242, 234, 214]);
  cv.poly([[x + w * 0.08, y + h * 0.58], [x + w * 0.31, y + h * 0.44], [x + w * 0.54, y + h * 0.58]], [52, 96, 140]);
  for (let i = 0; i < 4; i++) cv.seg(x + w * (0.14 + i * 0.09), y + h * 0.56, x + w * (0.18 + i * 0.09), y + h * 0.50, 1.5, [40, 76, 120]); // roof tiles
  cv.rect(x + w * 0.16, y + h * 0.66, w * 0.07, h * 0.10, [52, 96, 140]);
  cv.rect(x + w * 0.38, y + h * 0.66, w * 0.07, h * 0.10, [52, 96, 140]);
  cv.rect(x + w * 0.27, y + h * 0.70, w * 0.08, h * 0.18, [120, 84, 52]); // door
  // dust plume, flat grey-beige puffs (no texture)
  cv.fellipse(x + w * 0.72, y + h * 0.52, w * 0.16, h * 0.14, [216, 196, 168]);
  cv.fellipse(x + w * 0.82, y + h * 0.40, w * 0.11, h * 0.10, [226, 208, 182]);
  cv.fellipse(x + w * 0.62, y + h * 0.42, w * 0.09, h * 0.08, [226, 208, 182]);
  // rubble blocks in the foreground
  cv.poly([[x + w * 0.60, y + h * 0.88], [x + w * 0.72, y + h * 0.80], [x + w * 0.82, y + h * 0.88]], [120, 100, 80]);
  cv.poly([[x + w * 0.78, y + h * 0.90], [x + w * 0.88, y + h * 0.82], [x + w * 0.96, y + h * 0.90]], [100, 84, 66]);
  for (let i = 0; i < 5; i++) cv.rect(x + w * (0.06 + i * 0.05), y + h * 0.82, 2, h * 0.08, [90, 70, 50]); // fence posts
  cv.seg(x + w * 0.06, y + h * 0.84, x + w * 0.26, y + h * 0.84, 2, [90, 70, 50]);
  cv.seg(x + w * 0.55, y + h * 0.16, x + w * 0.58, y + h * 0.13, 2, [60, 50, 40]); // birds
  cv.seg(x + w * 0.58, y + h * 0.13, x + w * 0.61, y + h * 0.16, 2, [60, 50, 40]);
};

const sceneWedding: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [120, 140, 170], [196, 214, 190]); // storm-grey sky
  cv.fellipse(x + w * 0.20, y + h * 0.10, w * 0.24, h * 0.10, [70, 78, 96]); // dark cloud
  cv.fellipse(x + w * 0.70, y + h * 0.06, w * 0.26, h * 0.11, [82, 90, 108]);
  cv.poly([[x, y + h * 0.62], [x + w * 0.35, y + h * 0.38], [x + w * 0.70, y + h * 0.62]], [96, 140, 88]); // hills
  cv.poly([[x + w * 0.55, y + h * 0.62], [x + w * 0.85, y + h * 0.44], [x + w, y + h * 0.62]], [80, 124, 76]);
  cv.rect(x, y + h * 0.62, w, h * 0.38, [126, 168, 104]); // lawn
  // white wedding marquee
  cv.poly([[x + w * 0.24, y + h * 0.60], [x + w * 0.50, y + h * 0.38], [x + w * 0.76, y + h * 0.60]], [250, 246, 238]);
  cv.rect(x + w * 0.24, y + h * 0.60, w * 0.52, h * 0.22, [250, 246, 238]);
  cv.rect(x + w * 0.24, y + h * 0.60, w * 0.52, h * 0.03, [178, 35, 27]); // red valance
  cv.rect(x + w * 0.30, y + h * 0.86, w * 0.12, h * 0.05, [178, 35, 27]); // table cloth
  cv.rect(x + w * 0.58, y + h * 0.86, w * 0.12, h * 0.05, [178, 35, 27]);
  for (let i = 0; i < 4; i++) cv.circle(x + w * (0.30 + i * 0.14), y + h * 0.44, 2.5, [255, 214, 130]); // string lights
  cv.circle(x + w * 0.12, y + h * 0.90, 4, [232, 120, 130]); // flowers
  cv.circle(x + w * 0.88, y + h * 0.90, 4, [232, 120, 130]);
  cv.seg(x + w * 0.10, y + h * 0.30, x + w * 0.90, y + h * 0.30, 2, [90, 80, 70]); // bunting line
  for (let i = 0; i < 6; i++) cv.poly([[x + w * (0.16 + i * 0.13), y + h * 0.30], [x + w * (0.20 + i * 0.13), y + h * 0.30], [x + w * (0.18 + i * 0.13), y + h * 0.38]], i % 2 ? RED : GOLD);
  cv.rect(x + w * 0.86, y + h * 0.50, w * 0.02, h * 0.16, [96, 70, 44]); // tree
  cv.fellipse(x + w * 0.87, y + h * 0.44, w * 0.06, h * 0.08, [70, 110, 70]);
};

const sceneVictoria: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [90, 150, 205], [214, 232, 240]); // clear blue sky
  cv.fellipse(x + w * 0.18, y + h * 0.14, w * 0.14, h * 0.07, [255, 255, 255]); // cloud
  cv.fellipse(x + w * 0.74, y + h * 0.10, w * 0.18, h * 0.08, [255, 255, 255]);
  cv.rect(x, y + h * 0.70, w, h * 0.30, [120, 150, 110]); // lawn
  // parliament: sandstone colonnade and dome
  cv.rect(x + w * 0.14, y + h * 0.42, w * 0.72, h * 0.30, [214, 190, 150]);
  cv.poly([[x + w * 0.38, y + h * 0.42], [x + w * 0.50, y + h * 0.26], [x + w * 0.62, y + h * 0.42]], [190, 164, 122]);
  cv.circle(x + w * 0.50, y + h * 0.28, h * 0.05, [120, 130, 140]); // dome finial
  for (let i = 0; i < 6; i++) cv.rect(x + w * (0.19 + i * 0.11), y + h * 0.48, w * 0.045, h * 0.22, [244, 230, 204]); // columns
  cv.rect(x + w * 0.14, y + h * 0.42, w * 0.72, h * 0.04, [190, 164, 122]);
  // gum tree left, ballot box right
  cv.rect(x + w * 0.05, y + h * 0.52, w * 0.02, h * 0.22, [96, 70, 44]);
  cv.fellipse(x + w * 0.06, y + h * 0.44, w * 0.07, h * 0.10, [70, 110, 70]);
  cv.rect(x + w * 0.84, y + h * 0.74, w * 0.12, h * 0.14, [178, 35, 27]); // ballot box
  cv.rect(x + w * 0.87, y + h * 0.70, w * 0.06, h * 0.04, [250, 246, 238]);
  cv.seg(x + w * 0.50, y + h * 0.26, x + w * 0.50, y + h * 0.14, 2, [60, 50, 40]); // flag pole
  cv.poly([[x + w * 0.50, y + h * 0.14], [x + w * 0.58, y + h * 0.17], [x + w * 0.50, y + h * 0.20]], RED); // flag
  cv.rect(x + w * 0.14, y + h * 0.72, w * 0.72, h * 0.03, [190, 164, 122]); // steps
  for (let i = 0; i < 4; i++) cv.rect(x + w * (0.22 + i * 0.14), y + h * 0.50, 3, 4, [90, 80, 60]); // windows
};

const sceneRiyadh: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [16, 22, 44], [52, 66, 104]); // night sky
  for (const [sx, sy] of [[0.12, 0.12], [0.30, 0.08], [0.55, 0.16], [0.82, 0.10], [0.68, 0.06], [0.42, 0.20]] as [number, number][]) {
    cv.circle(x + w * sx, y + h * sy, 1.6, [255, 255, 255]); // stars
  }
  cv.circle(x + w * 0.86, y + h * 0.22, h * 0.09, [238, 230, 200]); // moon
  // skyline
  cv.rect(x, y + h * 0.68, w, h * 0.32, [24, 28, 48]);
  cv.rect(x + w * 0.06, y + h * 0.50, w * 0.10, h * 0.50, [36, 42, 66]);
  cv.rect(x + w * 0.20, y + h * 0.56, w * 0.12, h * 0.44, [36, 42, 66]);
  cv.rect(x + w * 0.58, y + h * 0.52, w * 0.10, h * 0.48, [36, 42, 66]);
  cv.rect(x + w * 0.74, y + h * 0.58, w * 0.12, h * 0.42, [36, 42, 66]);
  // minaret
  cv.rect(x + w * 0.88, y + h * 0.34, w * 0.04, h * 0.66, [52, 58, 86]);
  cv.poly([[x + w * 0.87, y + h * 0.34], [x + w * 0.90, y + h * 0.26], [x + w * 0.93, y + h * 0.34]], [52, 58, 86]);
  // missile streak and intercept burst
  cv.seg(x + w * 0.30, y + h * 0.62, x + w * 0.62, y + h * 0.30, 3, [255, 190, 90]);
  cv.circle(x + w * 0.62, y + h * 0.30, h * 0.07, [255, 214, 130]);
  cv.circle(x + w * 0.62, y + h * 0.30, h * 0.13, [255, 120, 60]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    cv.seg(x + w * 0.62, y + h * 0.30, x + w * 0.62 + Math.cos(a) * w * 0.16, y + h * 0.30 + Math.sin(a) * h * 0.16, 2, [255, 190, 90]);
  }
  for (let i = 0; i < 8; i++) cv.rect(x + w * (0.08 + i * 0.11), y + h * 0.72, 2, 3, [255, 214, 130]); // lit windows
  cv.rect(x + w * 0.36, y + h * 0.60, w * 0.08, h * 0.40, [30, 36, 58]); // more towers
  cv.rect(x + w * 0.46, y + h * 0.64, w * 0.07, h * 0.36, [30, 36, 58]);
  for (let i = 0; i < 5; i++) cv.rect(x + w * (0.38 + i * 0.11), y + h * 0.66, 2, 3, [255, 214, 130]);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) cv.rect(x + w * (0.08 + c * 0.04), y + h * (0.54 + r * 0.04), 2, 2, [255, 214, 130]);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) cv.rect(x + w * (0.22 + c * 0.05), y + h * (0.60 + r * 0.04), 2, 2, [255, 214, 130]);
  cv.circle(x + w * 0.22, y + h * 0.28, 1.6, [255, 255, 255]);
  cv.circle(x + w * 0.94, y + h * 0.16, 1.6, [255, 255, 255]);
};

const sceneDrones: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [26, 32, 62], [70, 80, 120]); // night sky, lifted so drones read
  for (const [sx, sy] of [[0.10, 0.14], [0.26, 0.08], [0.48, 0.18], [0.70, 0.10], [0.88, 0.20], [0.60, 0.06]] as [number, number][]) {
    cv.circle(x + w * sx, y + h * sy, 1.6, [255, 255, 255]);
  }
  cv.circle(x + w * 0.82, y + h * 0.18, h * 0.08, [230, 226, 210]); // moon
  // searchlight beams
  cv.poly([[x + w * 0.18, y + h], [x + w * 0.30, y + h * 0.20], [x + w * 0.38, y + h * 0.20], [x + w * 0.30, y + h]], [120, 130, 170]);
  cv.poly([[x + w * 0.72, y + h], [x + w * 0.62, y + h * 0.24], [x + w * 0.70, y + h * 0.24], [x + w * 0.82, y + h]], [120, 130, 170]);
  // city silhouette
  cv.rect(x, y + h * 0.78, w, h * 0.22, [18, 20, 36]);
  cv.rect(x + w * 0.10, y + h * 0.66, w * 0.12, h * 0.34, [18, 20, 36]);
  cv.rect(x + w * 0.66, y + h * 0.70, w * 0.12, h * 0.30, [18, 20, 36]);
  // drones: dark X quadcopters with red lights
  const drone = (dx: number, dy: number, s: number): void => {
    cv.seg(x + w * dx - s, y + h * dy - s * 0.6, x + w * dx + s, y + h * dy + s * 0.6, 2.5, [10, 10, 14]);
    cv.seg(x + w * dx + s, y + h * dy - s * 0.6, x + w * dx - s, y + h * dy + s * 0.6, 2.5, [10, 10, 14]);
    cv.circle(x + w * dx, y + h * dy, 2.5, [220, 40, 30]);
  };
  drone(0.30, 0.34, 9);
  drone(0.55, 0.26, 8);
  drone(0.78, 0.40, 9);
  // orange intercept bursts
  cv.circle(x + w * 0.44, y + h * 0.46, h * 0.08, [255, 170, 60]);
  cv.circle(x + w * 0.44, y + h * 0.46, h * 0.04, [255, 230, 150]);
  cv.circle(x + w * 0.66, y + h * 0.52, h * 0.06, [255, 170, 60]);
  cv.circle(x + w * 0.66, y + h * 0.52, h * 0.03, [255, 230, 150]);
  for (let i = 0; i < 5; i++) cv.rect(x + w * (0.14 + i * 0.18), y + h * 0.82, 2, 3, [255, 214, 130]); // windows
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) cv.rect(x + w * (0.05 + i * 0.16), y + h * (0.70 + r * 0.05), 2, 2, [255, 214, 130]);
};

const sceneGaza: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [168, 196, 214], [232, 226, 208]); // pale sky
  cv.fellipse(x + w * 0.78, y + h * 0.16, w * 0.16, h * 0.08, [255, 255, 255]); // cloud
  cv.rect(x, y + h * 0.66, w, h * 0.34, [196, 178, 146]); // ground
  // clinic: white block, blue trim, cross sign
  cv.rect(x + w * 0.16, y + h * 0.40, w * 0.50, h * 0.34, [248, 246, 240]);
  cv.rect(x + w * 0.16, y + h * 0.40, w * 0.50, h * 0.04, [40, 90, 150]);
  cv.rect(x + w * 0.24, y + h * 0.54, w * 0.08, h * 0.10, [40, 90, 150]);
  cv.rect(x + w * 0.50, y + h * 0.54, w * 0.08, h * 0.10, [40, 90, 150]);
  for (let i = 0; i < 3; i++) cv.rect(x + w * (0.22 + i * 0.13), y + h * 0.44, 3, 4, [40, 90, 150]); // upper windows
  cv.rect(x + w * 0.37, y + h * 0.58, w * 0.08, h * 0.16, [90, 70, 50]); // door
  cv.rect(x + w * 0.70, y + h * 0.30, w * 0.10, h * 0.10, [255, 255, 255]); // sign board
  cv.rect(x + w * 0.735, y + h * 0.315, w * 0.03, h * 0.07, [200, 40, 30]);
  cv.rect(x + w * 0.715, y + h * 0.335, w * 0.07, h * 0.03, [200, 40, 30]);
  cv.seg(x + w * 0.75, y + h * 0.40, x + w * 0.75, y + h * 0.66, 2, [120, 100, 80]); // sign post
  // smoke plume, flat grey puffs
  cv.fellipse(x + w * 0.86, y + h * 0.44, w * 0.10, h * 0.09, [150, 146, 140]);
  cv.fellipse(x + w * 0.92, y + h * 0.34, w * 0.08, h * 0.07, [168, 164, 158]);
  // ambulance + olive tree
  cv.rect(x + w * 0.06, y + h * 0.80, w * 0.22, h * 0.10, [255, 255, 255]);
  cv.rect(x + w * 0.06, y + h * 0.80, w * 0.22, h * 0.02, [200, 40, 30]);
  cv.circle(x + w * 0.11, y + h * 0.91, 3, [30, 30, 30]);
  cv.circle(x + w * 0.23, y + h * 0.91, 3, [30, 30, 30]);
  cv.rect(x + w * 0.90, y + h * 0.70, w * 0.02, h * 0.20, [96, 70, 44]);
  cv.fellipse(x + w * 0.91, y + h * 0.62, w * 0.08, h * 0.09, [90, 120, 70]);
  cv.rect(x + w * 0.02, y + h * 0.52, w * 0.10, h * 0.22, [228, 222, 206]); // side building
  cv.rect(x + w * 0.04, y + h * 0.56, w * 0.03, h * 0.05, [40, 90, 150]);
  cv.rect(x + w * 0.07, y + h * 0.56, w * 0.03, h * 0.05, [40, 90, 150]);
  for (let i = 0; i < 6; i++) cv.rect(x + w * (0.34 + i * 0.06), y + h * 0.78, 2, h * 0.06, [120, 100, 80]); // fence
};

const sceneKenya: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [226, 200, 150], [240, 220, 180]); // warm pale sky
  cv.circle(x + w * 0.82, y + h * 0.16, h * 0.10, [255, 200, 110]); // sun
  cv.rect(x, y + h * 0.64, w, h * 0.36, [178, 96, 52]); // red earth
  // acacia tree
  cv.seg(x + w * 0.14, y + h * 0.64, x + w * 0.12, y + h * 0.42, 3, [96, 66, 38]);
  cv.seg(x + w * 0.14, y + h * 0.52, x + w * 0.20, y + h * 0.44, 2.5, [96, 66, 38]);
  cv.fellipse(x + w * 0.16, y + h * 0.38, w * 0.16, h * 0.06, [96, 130, 62]);
  // courthouse: columns and pediment
  cv.rect(x + w * 0.38, y + h * 0.40, w * 0.52, h * 0.28, [232, 220, 196]);
  cv.poly([[x + w * 0.36, y + h * 0.40], [x + w * 0.64, y + h * 0.26], [x + w * 0.92, y + h * 0.40]], [210, 196, 168]);
  for (let i = 0; i < 4; i++) cv.rect(x + w * (0.42 + i * 0.12), y + h * 0.44, w * 0.05, h * 0.24, [250, 244, 226]);
  cv.rect(x + w * 0.60, y + h * 0.56, w * 0.08, h * 0.12, [120, 90, 56]); // door
  // scales of justice, foreground
  cv.seg(x + w * 0.26, y + h * 0.78, x + w * 0.26, y + h * 0.94, 2.5, [60, 50, 40]);
  cv.seg(x + w * 0.18, y + h * 0.80, x + w * 0.34, y + h * 0.80, 2.5, [60, 50, 40]);
  cv.poly([[x + w * 0.14, y + h * 0.86], [x + w * 0.18, y + h * 0.80], [x + w * 0.22, y + h * 0.86]], [198, 142, 38]);
  cv.poly([[x + w * 0.30, y + h * 0.86], [x + w * 0.34, y + h * 0.80], [x + w * 0.38, y + h * 0.86]], [198, 142, 38]);
  cv.rect(x + w * 0.38, y + h * 0.68, w * 0.52, h * 0.03, [210, 196, 168]); // steps
  for (let i = 0; i < 3; i++) cv.seg(x + w * 0.40, y + h * (0.46 + i * 0.06), x + w * 0.88, y + h * (0.46 + i * 0.06), 1.5, [200, 184, 154]); // brick lines
  for (let i = 0; i < 5; i++) cv.seg(x + w * (0.06 + i * 0.04), y + h * 0.96, x + w * (0.07 + i * 0.04), y + h * 0.90, 2, [120, 140, 70]); // grass
  cv.seg(x + w * 0.94, y + h * 0.64, x + w * 0.93, y + h * 0.48, 3, [96, 66, 38]);
  cv.fellipse(x + w * 0.93, y + h * 0.44, w * 0.06, h * 0.05, [96, 130, 62]);
};

const scenePeru: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [110, 170, 210], [220, 232, 238]); // andean sky
  cv.fellipse(x + w * 0.16, y + h * 0.12, w * 0.16, h * 0.07, [255, 255, 255]);
  cv.fellipse(x + w * 0.72, y + h * 0.08, w * 0.14, h * 0.06, [255, 255, 255]);
  // snow peaks
  cv.poly([[x, y + h * 0.62], [x + w * 0.24, y + h * 0.20], [x + w * 0.48, y + h * 0.62]], [110, 130, 150]);
  cv.poly([[x + w * 0.20, y + h * 0.28], [x + w * 0.24, y + h * 0.20], [x + w * 0.28, y + h * 0.28]], [255, 255, 255]);
  cv.poly([[x + w * 0.42, y + h * 0.62], [x + w * 0.70, y + h * 0.26], [x + w * 0.98, y + h * 0.62]], [96, 116, 136]);
  cv.poly([[x + w * 0.66, y + h * 0.34], [x + w * 0.70, y + h * 0.26], [x + w * 0.74, y + h * 0.34]], [255, 255, 255]);
  // green valley + river
  cv.poly([[x, y + h * 0.62], [x + w, y + h * 0.62], [x + w, y + h], [x, y + h]], [96, 150, 84]);
  cv.poly([[x + w * 0.42, y + h * 0.62], [x + w * 0.52, y + h * 0.62], [x + w * 0.58, y + h], [x + w * 0.40, y + h]], [90, 140, 180]);
  for (let i = 0; i < 3; i++) cv.seg(x + w * (0.06 + i * 0.04), y + h * (0.70 + i * 0.07), x + w * (0.36 + i * 0.02), y + h * (0.70 + i * 0.07), 2, [80, 130, 72]); // terraces
  // helicopter silhouette
  const hx = x + w * 0.50;
  const hy = y + h * 0.34;
  cv.fellipse(hx, hy, w * 0.11, h * 0.06, [40, 44, 52]);
  cv.rect(hx + w * 0.10, hy - 2, w * 0.12, 3, [40, 44, 52]); // tail
  cv.seg(hx - w * 0.14, hy - h * 0.06, hx + w * 0.14, hy - h * 0.06, 2.5, [40, 44, 52]); // rotor
  cv.seg(hx, hy - h * 0.06, hx, hy - h * 0.02, 2, [40, 44, 52]);
  cv.seg(hx + w * 0.20, hy, hx + w * 0.24, hy + h * 0.05, 2, [40, 44, 52]); // tail rotor
  // foreground shrubs
  cv.fellipse(x + w * 0.12, y + h * 0.90, w * 0.10, h * 0.06, [70, 120, 64]);
  cv.fellipse(x + w * 0.86, y + h * 0.92, w * 0.10, h * 0.06, [70, 120, 64]);
  cv.seg(x + w * 0.30, y + h * 0.16, x + w * 0.33, y + h * 0.13, 2, [50, 50, 50]); // birds
  cv.seg(x + w * 0.33, y + h * 0.13, x + w * 0.36, y + h * 0.16, 2, [50, 50, 50]);
  cv.fellipse(x + w * 0.50, y + h * 0.06, w * 0.12, h * 0.05, [255, 255, 255]);
  for (let i = 0; i < 4; i++) cv.circle(x + w * (0.20 + i * 0.20), y + h * 0.94, 2.5, [220, 90, 90]); // flowers
};

const sceneQuake: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [240, 170, 120], [250, 220, 170]); // hazy orange sky
  cv.circle(x + w * 0.78, y + h * 0.18, h * 0.11, [255, 226, 160]); // sun
  // skyline, one tower leaning
  cv.rect(x + w * 0.04, y + h * 0.46, w * 0.12, h * 0.54, [90, 96, 110]);
  cv.poly([[x + w * 0.22, y + h * 0.38], [x + w * 0.30, y + h * 0.36], [x + w * 0.34, y + h], [x + w * 0.24, y + h]], [110, 116, 130]); // leaning tower
  cv.rect(x + w * 0.44, y + h * 0.54, w * 0.12, h * 0.46, [90, 96, 110]);
  cv.rect(x + w * 0.66, y + h * 0.48, w * 0.12, h * 0.52, [100, 106, 120]);
  cv.rect(x + w * 0.84, y + h * 0.58, w * 0.12, h * 0.42, [90, 96, 110]);
  for (let i = 0; i < 6; i++) cv.rect(x + w * (0.07 + i * 0.15), y + h * 0.52, 2, 3, [255, 214, 130]); // windows
  // freeway with a zigzag crack
  cv.rect(x, y + h * 0.82, w, h * 0.18, [70, 68, 66]);
  cv.seg(x + w * 0.10, y + h * 0.84, x + w * 0.22, y + h * 0.90, 3, [30, 28, 26]);
  cv.seg(x + w * 0.22, y + h * 0.90, x + w * 0.34, y + h * 0.83, 3, [30, 28, 26]);
  cv.seg(x + w * 0.34, y + h * 0.83, x + w * 0.48, y + h * 0.91, 3, [30, 28, 26]);
  cv.seg(x + w * 0.48, y + h * 0.91, x + w * 0.62, y + h * 0.84, 3, [30, 28, 26]);
  cv.seg(x + w * 0.62, y + h * 0.84, x + w * 0.74, y + h * 0.92, 3, [30, 28, 26]);
  // palm trees
  const palm = (px: number): void => {
    cv.seg(x + w * px, y + h * 0.82, x + w * px, y + h * 0.62, 3, [110, 84, 52]);
    cv.seg(x + w * px, y + h * 0.62, x + w * (px - 0.06), y + h * 0.56, 2.5, [70, 120, 64]);
    cv.seg(x + w * px, y + h * 0.62, x + w * (px + 0.06), y + h * 0.56, 2.5, [70, 120, 64]);
    cv.seg(x + w * px, y + h * 0.62, x + w * px, y + h * 0.54, 2.5, [70, 120, 64]);
  };
  palm(0.56);
  palm(0.90);
  // dust cloud
  cv.fellipse(x + w * 0.30, y + h * 0.78, w * 0.12, h * 0.06, [226, 200, 170]);
  cv.rect(x + w * 0.10, y + h * 0.86, w * 0.12, h * 0.05, [40, 90, 150]); // cars
  cv.rect(x + w * 0.68, y + h * 0.88, w * 0.12, h * 0.05, [178, 35, 27]);
  cv.circle(x + w * 0.13, y + h * 0.92, 2.5, [20, 20, 20]);
  cv.circle(x + w * 0.19, y + h * 0.92, 2.5, [20, 20, 20]);
  for (let i = 0; i < 4; i++) cv.rect(x + w * (0.47 + i * 0.03), y + h * 0.58, 2, 3, [255, 214, 130]);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cv.rect(x + w * (0.06 + c * 0.035), y + h * (0.50 + r * 0.06), 2, 3, [255, 214, 130]);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cv.rect(x + w * (0.68 + c * 0.035), y + h * (0.52 + r * 0.06), 2, 3, [255, 214, 130]);
};

const sceneCrete: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [120, 180, 220], [210, 228, 238]); // sea sky
  cv.circle(x + w * 0.80, y + h * 0.14, h * 0.10, [255, 214, 130]); // sun
  cv.rect(x, y + h * 0.52, w, h * 0.48, [40, 110, 160]); // sea
  // cliffs left
  cv.poly([[x, y + h * 0.52], [x + w * 0.22, y + h * 0.30], [x + w * 0.26, y + h * 0.52]], [190, 170, 140]);
  cv.poly([[x, y + h * 0.52], [x + w * 0.10, y + h * 0.40], [x + w * 0.14, y + h * 0.52]], [150, 120, 90]);
  // coast guard ship
  cv.rect(x + w * 0.46, y + h * 0.56, w * 0.34, h * 0.08, [255, 255, 255]);
  cv.rect(x + w * 0.52, y + h * 0.48, w * 0.10, h * 0.08, [200, 40, 30]);
  cv.seg(x + w * 0.57, y + h * 0.48, x + w * 0.57, y + h * 0.40, 2, [40, 40, 40]);
  cv.rect(x + w * 0.46, y + h * 0.64, w * 0.34, h * 0.03, [200, 40, 30]); // hull stripe
  for (let i = 0; i < 4; i++) cv.circle(x + w * (0.50 + i * 0.07), y + h * 0.60, 2, [40, 110, 160]); // portholes
  // orange lifeboats with people dots
  const boat = (bx: number, by: number): void => {
    cv.poly([[x + w * bx, y + h * by], [x + w * (bx + 0.16), y + h * by], [x + w * (bx + 0.13), y + h * (by + 0.06)], [x + w * (bx + 0.03), y + h * (by + 0.06)]], [240, 120, 40]);
    for (let i = 0; i < 3; i++) cv.circle(x + w * (bx + 0.04 + i * 0.05), y + h * (by - 0.02), 2.5, [30, 30, 40]);
  };
  boat(0.30, 0.72);
  boat(0.62, 0.80);
  // wave lines
  for (let i = 0; i < 3; i++) cv.seg(x + w * (0.06 + i * 0.30), y + h * 0.68, x + w * (0.16 + i * 0.30), y + h * 0.68, 2, [200, 225, 240]);
  // gulls
  cv.seg(x + w * 0.36, y + h * 0.20, x + w * 0.40, y + h * 0.17, 2, [40, 40, 40]);
  cv.seg(x + w * 0.40, y + h * 0.17, x + w * 0.44, y + h * 0.20, 2, [40, 40, 40]);
  cv.rect(x + w * 0.20, y + h * 0.22, w * 0.04, h * 0.22, [250, 246, 238]); // lighthouse on the cliff
  cv.rect(x + w * 0.20, y + h * 0.22, w * 0.04, h * 0.04, [200, 40, 30]);
  cv.circle(x + w * 0.22, y + h * 0.19, 3, [255, 214, 130]);
  for (let i = 0; i < 3; i++) cv.seg(x + w * (0.30 + i * 0.22), y + h * 0.86, x + w * (0.40 + i * 0.22), y + h * 0.86, 2, [200, 225, 240]);
  cv.seg(x + w * 0.55, y + h * 0.18, x + w * 0.58, y + h * 0.15, 2, [40, 40, 40]);
  cv.seg(x + w * 0.58, y + h * 0.15, x + w * 0.61, y + h * 0.18, 2, [40, 40, 40]);
};

const sceneParade: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [110, 170, 220], [216, 232, 244]); // blue sky
  cv.fellipse(x + w * 0.14, y + h * 0.10, w * 0.16, h * 0.07, [255, 255, 255]);
  cv.fellipse(x + w * 0.72, y + h * 0.08, w * 0.14, h * 0.06, [255, 255, 255]);
  // avenue buildings
  cv.rect(x + w * 0.02, y + h * 0.42, w * 0.16, h * 0.58, [120, 110, 120]);
  cv.rect(x + w * 0.82, y + h * 0.38, w * 0.16, h * 0.62, [132, 122, 130]);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) cv.rect(x + w * (0.05 + c * 0.06), y + h * (0.48 + r * 0.10), 4, 5, [255, 214, 130]);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) cv.rect(x + w * (0.85 + c * 0.06), y + h * (0.44 + r * 0.10), 4, 5, [255, 214, 130]);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) cv.rect(x + w * (0.04 + c * 0.05), y + h * (0.68 + r * 0.06), 3, 4, [255, 214, 130]);
  // giant round balloon
  cv.circle(x + w * 0.50, y + h * 0.34, h * 0.20, [255, 200, 40]);
  cv.circle(x + w * 0.44, y + h * 0.30, h * 0.035, [30, 30, 30]); // eyes
  cv.circle(x + w * 0.56, y + h * 0.30, h * 0.035, [30, 30, 30]);
  cv.quad(x + w * 0.44, y + h * 0.38, x + w * 0.50, y + h * 0.44, x + w * 0.56, y + h * 0.38, 2.5, [30, 30, 30]); // smile
  cv.seg(x + w * 0.50, y + h * 0.54, x + w * 0.50, y + h * 0.78, 2, [90, 80, 70]); // tether
  // street + crowd + confetti
  cv.rect(x, y + h * 0.82, w, h * 0.18, [90, 88, 86]);
  cv.rect(x, y + h * 0.82, w, 2, [255, 255, 255]);
  for (let i = 0; i < 10; i++) cv.circle(x + w * (0.05 + i * 0.10), y + h * 0.92, 3, [i % 2 ? 178 : 40, i % 2 ? 35 : 90, i % 3 ? 60 : 150]); // crowd dots
  const conf: [number, number, RGB][] = [[0.24, 0.58, RED], [0.62, 0.52, GOLD], [0.72, 0.66, [40, 90, 150]], [0.30, 0.68, [40, 140, 80]], [0.58, 0.70, RED]];
  for (const [cx, cy, cc] of conf) cv.rect(x + w * cx, y + h * cy, 4, 3, cc);
  cv.circle(x + w * 0.20, y + h * 0.30, h * 0.10, [40, 140, 180]); // small balloon
  cv.circle(x + w * 0.17, y + h * 0.28, h * 0.02, [30, 30, 30]);
  cv.circle(x + w * 0.23, y + h * 0.28, h * 0.02, [30, 30, 30]);
  cv.seg(x + w * 0.20, y + h * 0.40, x + w * 0.20, y + h * 0.62, 2, [90, 80, 70]);
  for (let i = 0; i < 6; i++) cv.circle(x + w * (0.30 + i * 0.07), y + h * 0.88, 3, [40, 90, 150]); // band dots
};

const sceneFalklands: Scene = (cv, x, y, w, h) => {
  cv.vgrad(x, y, w, h, [150, 170, 180], [210, 216, 210]); // grey-green sky
  cv.fellipse(x + w * 0.20, y + h * 0.12, w * 0.18, h * 0.07, [235, 235, 230]);
  cv.fellipse(x + w * 0.68, y + h * 0.08, w * 0.16, h * 0.06, [235, 235, 230]);
  cv.rect(x, y + h * 0.58, w, h * 0.42, [70, 110, 120]); // sea
  // offshore platform
  cv.rect(x + w * 0.42, y + h * 0.44, w * 0.28, h * 0.05, [60, 64, 70]);
  cv.seg(x + w * 0.46, y + h * 0.58, x + w * 0.44, y + h * 0.44, 3, [60, 64, 70]);
  cv.seg(x + w * 0.66, y + h * 0.58, x + w * 0.68, y + h * 0.44, 3, [60, 64, 70]);
  cv.rect(x + w * 0.52, y + h * 0.30, w * 0.04, h * 0.14, [60, 64, 70]); // derrick
  cv.poly([[x + w * 0.50, y + h * 0.30], [x + w * 0.54, y + h * 0.22], [x + w * 0.58, y + h * 0.30]], [60, 64, 70]);
  cv.seg(x + w * 0.44, y + h * 0.49, x + w * 0.68, y + h * 0.49, 2, [90, 94, 100]); // platform lattice
  cv.seg(x + w * 0.46, y + h * 0.54, x + w * 0.66, y + h * 0.54, 2, [90, 94, 100]);
  cv.rect(x + w * 0.60, y + h * 0.36, w * 0.08, h * 0.08, [200, 60, 40]); // cabin
  // supply ship
  cv.poly([[x + w * 0.08, y + h * 0.74], [x + w * 0.30, y + h * 0.74], [x + w * 0.26, y + h * 0.80], [x + w * 0.12, y + h * 0.80]], [40, 44, 52]);
  cv.rect(x + w * 0.14, y + h * 0.66, w * 0.08, h * 0.08, [240, 240, 235]);
  // waves + gulls
  for (let i = 0; i < 4; i++) cv.seg(x + w * (0.04 + i * 0.24), y + h * (0.66 + (i % 2) * 0.10), x + w * (0.14 + i * 0.24), y + h * (0.66 + (i % 2) * 0.10), 2, [200, 220, 225]);
  cv.seg(x + w * 0.78, y + h * 0.24, x + w * 0.82, y + h * 0.21, 2, [40, 40, 40]);
  cv.seg(x + w * 0.82, y + h * 0.21, x + w * 0.86, y + h * 0.24, 2, [40, 40, 40]);
  // foreground rocks
  cv.poly([[x + w * 0.78, y + h], [x + w * 0.88, y + h * 0.88], [x + w, y + h]], [90, 96, 92]);
  for (let i = 0; i < 3; i++) cv.seg(x + w * (0.10 + i * 0.28), y + h * 0.88, x + w * (0.20 + i * 0.28), y + h * 0.88, 2, [200, 220, 225]);
  cv.seg(x + w * 0.30, y + h * 0.14, x + w * 0.33, y + h * 0.11, 2, [40, 40, 40]);
  cv.seg(x + w * 0.33, y + h * 0.11, x + w * 0.36, y + h * 0.14, 2, [40, 40, 40]);
  cv.rect(x + w * 0.61, y + h * 0.38, 3, 3, [255, 214, 130]);
  cv.rect(x + w * 0.65, y + h * 0.38, 3, 3, [255, 214, 130]);
};

// ---------- numbered world map ----------
const CONTINENTS: [number, number][][] = [
  [[0.02, 0.18], [0.10, 0.08], [0.20, 0.10], [0.24, 0.20], [0.20, 0.30], [0.14, 0.42], [0.08, 0.34], [0.03, 0.26]],
  [[0.24, 0.06], [0.28, 0.04], [0.30, 0.09], [0.26, 0.11]],
  [[0.20, 0.48], [0.26, 0.46], [0.30, 0.52], [0.28, 0.66], [0.24, 0.78], [0.21, 0.64], [0.19, 0.54]],
  [[0.48, 0.42], [0.56, 0.40], [0.62, 0.46], [0.60, 0.60], [0.55, 0.72], [0.50, 0.62], [0.47, 0.50]],
  [[0.60, 0.10], [0.75, 0.06], [0.92, 0.10], [0.97, 0.18], [0.90, 0.26], [0.80, 0.30], [0.72, 0.24], [0.62, 0.26], [0.58, 0.18]],
  [[0.82, 0.38], [0.86, 0.40], [0.84, 0.44]],
  [[0.84, 0.62], [0.90, 0.60], [0.94, 0.64], [0.92, 0.70], [0.86, 0.70]],
  [[0.55, 0.16], [0.57, 0.15], [0.57, 0.19]],
  [[0.93, 0.22], [0.95, 0.24], [0.93, 0.28]],
];
const PINS: [number, number, number, number, number][] = [
  // [story number, lon, lat, pin offset x, pin offset y] — offsets spread the
  // crowded Europe / Middle East cluster so no two pins touch.
  [1, 121, 25, 0, 0], [2, 71, 34.8, 0, 0], [3, 97, 19.8, 0, 0], [4, 145, -37.8, 0, 0],
  [5, 46.7, 24.6, 16, 10], [6, 32, 49, -14, -12], [7, 34.5, 31.5, 8, 4],
  [8, 38, -1, 0, 0], [9, -74, -12, 0, 0], [10, -118.4, 34, 0, 0],
  [11, 25, 35.2, -16, 10], [12, -74, 40.7, 0, 0], [13, -59, -51.7, 0, 0],
];
function drawMap(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [214, 226, 232]); // sea
  for (const cont of CONTINENTS) {
    cv.poly(cont.map(([px, py]) => [x + px * w, y + py * h] as [number, number]), [206, 190, 158]);
  }
  for (const [n, lon, lat, ox, oy] of PINS) {
    const tx = x + ((lon + 180) / 360) * w;
    const ty = y + ((90 - lat) / 180) * h;
    const px = tx + ox;
    const py = ty + oy;
    if (ox !== 0 || oy !== 0) cv.seg(tx, ty, px, py, 1.5, INK);
    cv.circle(tx, ty, 2, INK);
    // Two-digit story numbers get a slightly wider pin so the label fits.
    const r = n >= 10 ? 8.5 : 7.5;
    cv.circle(px, py, r, RED);
    cv.ring(px, py, r, 1.5, WHITE);
    const lbl = String(n);
    drawText(cv, lbl, px - textWidth(lbl, 9.5) / 2, py - 4.5, 9.5, WHITE, { weight: 0.16 });
  }
}

// ---------- the single data table (every number on the page comes from here) ----------
// Header numbers must equal story numbers; the Russian claim lives only in panel 6
// as a CLAIM with attribution; no Kyiv tally appears anywhere.
const NUMBERS = {
  kunarDead: 10, kunarWounded: 110, weddingDead: 21, shakaholaCount: 123,
  peruDead: 8, creteRescued: 1000, russiaClaim: 1246, taiwanKmt: 11,
  taiwanIndep: 1, taiwanDpp: 10, chiangPct: '53.7%', shenPct: '45.7%',
  falklandsVote: '18-3', laAftershocks: 40,
};

type Chip = 'OFFICIAL' | 'CONFIRMED' | 'REPORTED' | 'CLAIM';
const CHIP_BG: Record<Chip, RGB> = {
  OFFICIAL: NAVY, CONFIRMED: [40, 110, 70], REPORTED: [150, 110, 20], CLAIM: RED,
};
type Panel = {
  n: number; scene: Scene; region: string; headline: string; deck: string;
  source: string; chip: Chip;
};
const PANELS: Panel[] = [
  { n: 2, scene: sceneKunar, region: 'SOUTH ASIA · KUNAR', headline: 'BLAST BESIDE A SCHOOL KILLS 10', deck: 'A DEPOT BLAST WOUNDS 110; THE TOLL MAY RISE.', source: '05:30 UTC · AP · NPR · CNN', chip: 'OFFICIAL' },
  { n: 3, scene: sceneWedding, region: 'SE ASIA · MOE BYE', headline: 'AIRSTRIKE HITS WEDDING: 21 DEAD', deck: 'FIVE OF THE DEAD ARE CHILDREN, WITNESSES SAY.', source: '05:30 UTC · AFP · AL JAZEERA', chip: 'REPORTED' },
  { n: 4, scene: sceneVictoria, region: 'OCEANIA · VICTORIA', headline: 'LABOR LOSES AFTER 12 YEARS', deck: 'JESS WILSON TO BE FIRST WOMAN ELECTED PREMIER.', source: '09:30 UTC · ABC · GUARDIAN', chip: 'CONFIRMED' },
  { n: 5, scene: sceneRiyadh, region: 'MIDEAST · RIYADH', headline: 'SAUDIS DOWN A HOUTHI MISSILE', deck: 'A CRUISE MISSILE AIMED AT THE CAPITAL IS DOWNED.', source: '09:30 UTC · REUTERS · AP', chip: 'REPORTED' },
  { n: 6, scene: sceneDrones, region: 'E. EUROPE · UKRAINE', headline: 'MOSCOW CLAIMS 1,246 DRONES DOWN', deck: "MOSCOW'S OWN TALLY: NOT INDEPENDENTLY CHECKED.", source: '28 NOV · REUTERS', chip: 'CLAIM' },
  { n: 7, scene: sceneGaza, region: 'MIDEAST · GAZA', headline: 'STRIKE KILLS TWO MSF STAFF', deck: 'ISRAEL SAYS IT STRUCK NEAR A CLINIC.', source: '28 NOV · MSF · FRANCE 24 · BBC', chip: 'CONFIRMED' },
  { n: 8, scene: sceneKenya, region: 'AFRICA · SHAKAHOLA', headline: 'CULT LEADER GUILTY: 123 DEAD', deck: 'MACKENZIE CONVICTED OVER THE SHAKAHOLA DEATHS.', source: '28 NOV · BBC · AL JAZEERA', chip: 'OFFICIAL' },
  { n: 9, scene: scenePeru, region: 'S. AMERICA · VRAEM', headline: 'HELICOPTER CRASH KILLS 8 IN PERU', deck: 'THE PILOT IS THE ONLY SURVIVOR OF THE CRASH.', source: '28 NOV · AIR FORCE · AP', chip: 'REPORTED' },
  { n: 10, scene: sceneQuake, region: 'USA · LOS ANGELES', headline: 'M5.0 QUAKE ROCKS LOS ANGELES', deck: 'STRONGEST NEAR LA SINCE 2014; 40+ AFTERSHOCKS.', source: '17:30 UTC · USGS · CNN', chip: 'CONFIRMED' },
  { n: 11, scene: sceneCrete, region: 'S. EUROPE · CRETE', headline: '1,000 MIGRANTS RESCUED IN A DAY', deck: 'TWO DEAD AND 41 RESCUED OFF GAVDOS.', source: '28 NOV · REUTERS · AP', chip: 'REPORTED' },
  { n: 12, scene: sceneParade, region: 'USA · NEW YORK', headline: "100TH MACY'S PARADE MARCHES", deck: 'TWO DAYS LATE AFTER ITS FIRST-EVER POSTPONEMENT.', source: '13:30 UTC · CBS · AP', chip: 'CONFIRMED' },
  { n: 13, scene: sceneFalklands, region: 'ATLANTIC · HAMBURG', headline: 'FALKLANDS OIL BID REJECTED', deck: '18-3 AGAINST ARGENTINA OVER SEA LION OIL.', source: '28 NOV · ITLOS · CNN · BBC', chip: 'OFFICIAL' },
];
// Index: 26 one-line entries, grouped by region into 3 columns (9 / 9 / 8).
const INDEX_COLS: { label: string; items: [number, string][] }[] = [
  { label: 'EUROPE · AFRICA · MIDDLE EAST', items: [
    [14, 'KYIV: ZELENSKY ON TRUMP · AP'],
    [15, 'TULA: REFINERY HIT · AP'],
    [16, 'PARIS: OUTLOOK CUT · AP'],
    [17, 'LEBANON: STRIKE IN SOUTH · AP'],
    [18, 'IRAN: PORT BLOCKADE ROW · AP'],
    [19, 'TIRANA: PROTEST VIOLENT · AP'],
    [20, 'SAAB EUR 450M ORDER · AP'],
    [21, 'DR CONGO: FAMILIES FLEE · AP'],
    [22, 'GENEVA: CHESS DRAW · AP'],
  ] },
  { label: 'ASIA · OCEANIA', items: [
    [23, 'KAMCHATKA: M6.7 QUAKE · USGS'],
    [24, 'DELHI: MEASLES ALERT · WHO'],
    [25, 'KAZAKHSTAN: SNOW · AP'],
    [26, 'TOKYO: SHINJI A WINS NHK · AP'],
    [27, 'SEOUL: SIX GO HOME · AP'],
    [28, 'INDIA 116/6 AFTER NZ 356 · AP'],
    [29, 'MATILDAS WIN 3-1 · AP'],
    [30, 'RUSSELL ON POLE · REUTERS'],
    [31, 'MARKETS: S+P 7,297 · AP'],
  ] },
  { label: 'AMERICAS · SPORT', items: [
    [32, 'VIRGINIA: 51 MEASLES · AP'],
    [33, 'WYOMING: 18 INCHES SNOW · AP'],
    [34, 'FLORIDA: RIVER RECORD · AP'],
    [35, 'HONDURAS: 9 DIE IN CRASH · AP'],
    [36, 'MEXICO BEAT HAITI 4-2 · AP'],
    [37, 'CANADA REACH 2027 CUP · AP'],
    [38, 'BRENTFORD WIN 4-0 · AP'],
    [39, 'PALMEIRAS WIN FINAL · AP'],
  ] },
];

// ---------- small drawing helpers ----------
function chip(cv: Canvas, x: number, y: number, label: Chip): number {
  const w = textWidth(label, 8.5, 0.4) + 10;
  cv.rect(x, y, w, 12, CHIP_BG[label]);
  drawText(cv, label, x + 5, y + 2.5, 8.5, WHITE, { weight: 0.16, track: 0.4 });
  return w;
}
function numBadge(cv: Canvas, x: number, y: number, n: number): void {
  const w = n >= 10 ? 20 : 17;
  cv.rect(x, y, w, 17, RED);
  const lbl = String(n);
  drawText(cv, lbl, x + w / 2 - textWidth(lbl, 11) / 2, y + 3.5, 11, WHITE, { weight: 0.16 });
}
function hbar(cv: Canvas, x: number, y: number, wMax: number, v: number, vmax: number, label: string, c: RGB): void {
  drawText(cv, label, x, y, 11, INK, { weight: 0.14 });
  const bx = x + 52;
  const bw = Math.max(4, (wMax - 84) * (v / vmax));
  cv.rect(bx, y + 1, bw, 9, c);
  drawText(cv, String(v), bx + bw + 5, y, 11, INK, { weight: 0.16 });
}

// ---------- the page ----------
function renderPage(): Canvas {
  const cv = new Canvas(W, H, CREAM);
  // Top strip
  drawText(cv, 'THE WORLD IN ONE DAY · 39 STORIES · ALL HAPPENED OR FIRST REPORTED ON SAT 28 NOV 2026', 512, 7, 12.5, INK, { align: 'c', weight: 0.14, track: 0.3 });
  cv.rect(10, 24, 1004, 1.5, INK);
  // Masthead: the date, giant
  drawText(cv, 'SATURDAY 28 NOVEMBER 2026', 512, 30, 42, INK, { align: 'c', weight: 0.15 });
  drawText(cv, "TAIWAN VOTES BLUE · A WEDDING BOMBED · A QUAKE SHAKES LOS ANGELES", 512, 76, 15, RED, { align: 'c', weight: 0.13 });
  // Numbers band (single table of numbers)
  const bandY = 98;
  cv.rect(10, bandY, 1004, 1, INK);
  const cells: [string, string][] = [
    [String(NUMBERS.kunarDead), 'DEAD IN KUNAR'],
    [String(NUMBERS.kunarWounded), 'WOUNDED IN KUNAR'],
    [String(NUMBERS.weddingDead), 'DEAD IN MOE BYE'],
    [String(NUMBERS.shakaholaCount), 'SHAKAHOLA COUNT'],
    [String(NUMBERS.peruDead), 'DEAD IN PERU'],
    [NUMBERS.creteRescued.toLocaleString('en-US'), 'RESCUED OFF CRETE'],
  ];
  cells.forEach(([v, lab], i) => {
    const cx = 10 + (i + 0.5) * (1004 / 6);
    if (i > 0) cv.rect(10 + i * (1004 / 6), bandY + 4, 1, 22, GREY);
    drawText(cv, v, cx, bandY + 3, 21, INK, { align: 'c', weight: 0.15 });
    drawText(cv, lab, cx, bandY + 26, 8.5, GREY, { align: 'c', weight: 0.13, track: 0.4 });
  });
  cv.rect(10, bandY + 36, 1004, 1, INK);
  // Timeline strip (two lines, UTC)
  const tlY = 136;
  cv.rect(10, tlY, 1004, 36, NAVY);
  drawText(cv, 'SATURDAY IN UTC', 22, tlY + 5, 11, [255, 214, 130], { weight: 0.16, track: 0.4 });
  drawText(cv, '05:30 KUNAR BLAST · 08:00 TAIWAN POLLS CLOSE · 09:30 VICTORIA CONCESSION', 600, tlY + 4, 11.5, WHITE, { align: 'c', weight: 0.12 });
  drawText(cv, "13:30 MACY'S PARADE · 17:30 LA QUAKE · 20:00 LIBERTADORES FINAL", 600, tlY + 20, 11.5, WHITE, { align: 'c', weight: 0.12 });
  // Hero: Taipei illustration + headline + chart + map
  const hy = 178;
  const hh = 164;
  sceneTaipei(cv, 10, hy, 290, hh);
  cv.rect(10, hy, 290, 1.5, INK);
  cv.rect(10, hy + hh - 1.5, 290, 1.5, INK);
  cv.rect(10, hy, 1.5, hh, INK);
  cv.rect(10 + 290 - 1.5, hy, 1.5, hh, INK);
  // hero text column
  const hx = 312;
  const hw = 360;
  drawText(cv, '1 · TAIWAN · ELECTION', hx, hy + 2, 11, RED, { weight: 0.16, track: 0.4 });
  chip(cv, hx + hw - (textWidth('CONFIRMED', 8.5, 0.4) + 10), hy + 1, 'CONFIRMED');
  drawText(cv, 'TAIWAN VOTES BLUE:', hx, hy + 16, 24, INK, { weight: 0.15 });
  drawText(cv, 'KMT TAKES 11 CITIES', hx, hy + 42, 24, INK, { weight: 0.15 });
  const deckLines = wrapLines('CHIANG KEEPS TAIPEI AS KMT WINS 11 OF 22; DPP DOUBLES TO 10.', 12.5, hw, 2);
  drawLines(cv, deckLines, hx, hy + 72, 12.5, 14, INK, { weight: 0.11 });
  hbar(cv, hx, hy + 104, hw, NUMBERS.taiwanKmt, 11, 'KMT', [40, 90, 160]);
  hbar(cv, hx, hy + 117, hw, NUMBERS.taiwanDpp, 11, 'DPP', [40, 130, 80]);
  hbar(cv, hx, hy + 130, hw, NUMBERS.taiwanIndep, 11, 'INDEP', GREY);
  drawText(cv, `TAIPEI: CHIANG ${NUMBERS.chiangPct} · SHEN ${NUMBERS.shenPct}`, hx, hy + 142, 12, INK, { weight: 0.15 });
  drawText(cv, '08:00 UTC · FOCUS TAIWAN/CNA · AP · REUTERS', hx, hy + 156, 10, GREY, { weight: 0.11 });
  // map column
  const mx = 684;
  const mw = 330;
  drawText(cv, 'WHERE IT HAPPENED', mx, hy + 2, 11, INK, { weight: 0.16, track: 0.4 });
  drawMap(cv, mx, hy + 18, mw, hh - 18);
  cv.rect(mx, hy + 18, mw, 1.5, INK);
  cv.rect(mx, hy + hh - 1.5, mw, 1.5, INK);
  cv.rect(mx, hy + 18, 1.5, hh - 18, INK);
  cv.rect(mx + mw - 1.5, hy + 18, 1.5, hh - 18, INK);
  // 12 illustrated panels, 3 rows x 4 cols
  const colW = 245;
  const colGap = 8;
  const rowH = 152;
  const rowGap = 5;
  const py0 = 348;
  PANELS.forEach((p, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const px = 10 + col * (colW + colGap);
    const py = py0 + row * (rowH + rowGap);
    p.scene(cv, px, py, colW, 58);
    cv.rect(px, py, colW, 1.5, INK);
    cv.rect(px, py + 56.5, colW, 1.5, INK);
    cv.rect(px, py, 1.5, 58, INK);
    cv.rect(px + colW - 1.5, py, 1.5, 58, INK);
    numBadge(cv, px, py + 62, p.n);
    const cw = textWidth(p.chip, 8.5, 0.4) + 10;
    fitText(cv, p.region, px + 24, py + 65, 10.5, colW - 24 - cw - 6, INK, { weight: 0.14, track: 0.2 }, 9);
    chip(cv, px + colW - cw, py + 62, p.chip);
    const hl = wrapLines(p.headline, 16, colW, 2);
    drawLines(cv, hl, px, py + 84, 16, 16.5, INK, { weight: 0.14 });
    const dl = wrapLines(p.deck, 11.5, colW, 2);
    drawLines(cv, dl, px, py + 119, 11.5, 12, GREY, { weight: 0.11 });
    drawText(cv, p.source, px, py + 144, 10, GREY, { weight: 0.11 });
  });
  // Index header + region subheads
  const iy = 818;
  drawText(cv, 'ALSO ON SATURDAY 28 NOVEMBER — 26 MORE STORIES, EACH WITH ITS SOURCE', 512, iy, 13, INK, { align: 'c', weight: 0.15, track: 0.2 });
  cv.rect(10, iy + 17, 1004, 1, INK);
  const colW3 = (1004 - 16) / 3;
  INDEX_COLS.forEach((col, ci) => {
    const cx0 = 10 + ci * (colW3 + 8);
    drawText(cv, col.label, cx0 + colW3 / 2, iy + 21, 10, RED, { align: 'c', weight: 0.15, track: 0.3 });
    col.items.forEach(([n, line], ri) => {
      const ly = iy + 33 + ri * 14.0;
      drawText(cv, String(n), cx0, ly, 13, RED, { weight: 0.16 });
      fitText(cv, line, cx0 + 27, ly, 14, colW3 - 27, INK, { weight: 0.11 });
    });
  });
  // Date check + left out
  const dy = 980;
  cv.rect(10, dy, 1004, 28, PAPER);
  cv.rect(10, dy, 1004, 1.5, RED);
  cv.rect(10, dy + 26.5, 1004, 1.5, RED);
  drawText(cv, 'DATE CHECK: ALL 39 STORIES ARE FROM SATURDAY, 28 NOVEMBER 2026.', 512, dy + 3, 11, INK, { align: 'c', weight: 0.14 });
  drawText(cv, 'LEFT OUT — NOT SATURDAY: BLACK FRIDAY (FRI 27) · SPAIN VOTES (SUN 29) · MACY\'S PARADE DELAY (WED 25)', 512, dy + 17, 10, RED, { align: 'c', weight: 0.12 });
  // Legend footer
  drawText(cv, 'OFFICIAL: AN AUTHORITY\'S WORD · CONFIRMED: 2+ OUTLETS · REPORTED: ONE OUTLET · CLAIM: ONE SIDE, UNVERIFIED · DRAWN SCENES, NOT PHOTOGRAPHS', 512, 1011, 8.5, GREY, { align: 'c', weight: 0.11 });
  return cv;
}

// ---------- glyph test sheet: alphabet, digits, punctuation, every page word ----------
function allPageWords(): string[] {
  const texts: string[] = [
    'THE WORLD IN ONE DAY 39 STORIES ALL HAPPENED OR FIRST REPORTED ON SAT 28 NOV 2026',
    'SATURDAY 28 NOVEMBER 2026 TAIWAN VOTES BLUE A WEDDING BOMBED A QUAKE SHAKES LOS ANGELES',
    'DEAD IN KUNAR WOUNDED IN MOE BYE SHAKAHOLA COUNT PERU RESCUED OFF CRETE',
    'SATURDAY IN UTC KUNAR BLAST TAIWAN POLLS CLOSE VICTORIA CONCESSION MACY PARADE LA QUAKE LIBERTADORES FINAL',
    'TAIWAN ELECTION CHIANG KEEPS TAIPEI AS KMT WINS OF DPP DOUBLES TO CHINA SENT JETS AND WARSHIPS INDEP',
  ];
  for (const p of PANELS) texts.push(`${p.n} ${p.region} ${p.headline} ${p.deck} ${p.source} ${p.chip}`);
  for (const c of INDEX_COLS) for (const [n, line] of c.items) texts.push(`${n} ${line}`);
  texts.push('ALSO ON SATURDAY 28 NOVEMBER 26 MORE STORIES EACH WITH ITS SOURCE EUROPE AFRICA MIDDLE EAST ASIA OCEANIA AMERICAS SPORT');
  texts.push('DATE CHECK ALL 39 STORIES ARE FROM SATURDAY 28 NOVEMBER 2026 LEFT OUT NOT SATURDAY BLACK FRIDAY FRI SPAIN VOTES SUN MACY PARADE DELAY WED');
  texts.push('OFFICIAL AN AUTHORITY WORD CONFIRMED OUTLETS REPORTED ONE OUTLET CLAIM ONE SIDE UNVERIFIED DRAWN SCENES NOT PHOTOGRAPHS');
  texts.push('WHERE IT HAPPENED RIYADH HOUTHI MOE BYE ARGENTINA DRONES GUILTY MSF SABTU KYIV SHAKAHOLA LABOR');
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of texts) {
    for (const w of t.split(/[^A-Z0-9]+/).filter(Boolean)) {
      if (!seen.has(w)) {
        seen.add(w);
        out.push(w);
      }
    }
  }
  return out.sort();
}
function renderGlyphSheet(): Canvas {
  const cv = new Canvas(1024, 1024, PAPER);
  drawText(cv, 'GLYPH TEST — V4 FONT (VECTOR STROKES)', 512, 14, 22, INK, { align: 'c', weight: 0.15 });
  let y = 52;
  const rows: [string, string][] = [
    ['A-Z', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
    ['0-9', '0123456789'],
    ['PUNCT', '.,:;\'"()-—·/%+?! ='],
  ];
  for (const [lab, s] of rows) {
    drawText(cv, lab, 16, y, 14, RED, { weight: 0.16 });
    drawText(cv, s, 90, y, 26, INK, { weight: 0.13 });
    y += 38;
  }
  drawText(cv, 'EVERY WORD ON THE PAGE:', 16, y, 14, RED, { weight: 0.16 });
  y += 26;
  const words = allPageWords();
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (textWidth(test, 19) > 980) {
      drawText(cv, line, 16, y, 19, INK, { weight: 0.12 });
      y += 26;
      line = w;
    } else line = test;
  }
  if (line) drawText(cv, line, 16, y, 19, INK, { weight: 0.12 });
  return cv;
}

// ---------- main ----------
function main(): void {
  mkdirSync(OUT_DIR, { recursive: true });
  if (process.env.GLYPH_TEST === '1') {
    const png = encodePNG(renderGlyphSheet());
    writeFileSync(join(OUT_DIR, 'glyph-sheet.png'), png);
    console.log('glyph-sheet.png', png.length, 'bytes');
    return;
  }
  const png = encodePNG(renderPage());
  writeFileSync(join(OUT_DIR, 'entry.png'), png);
  console.log('entry.png', png.length, 'bytes');
}
main();
