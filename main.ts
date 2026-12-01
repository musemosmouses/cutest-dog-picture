// Cutest Dog Picture Showdown — programmatic puppy portrait.
// Node stdlib only. Deterministic: no clock, no randomness, no network.
// Writes a 1024x1024 PNG to $MAKEFUN_OUTPUT_DIR/entry.png (default: out/).
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;
const img = new Uint8Array(W * H * 3);

type RGB = [number, number, number];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Composite one pixel with alpha.
function put(x: number, y: number, c: RGB, alpha: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H || alpha <= 0) return;
  const i = (y * W + x) * 3;
  const a = alpha > 1 ? 1 : alpha;
  img[i] = Math.round(img[i] * (1 - a) + c[0] * a);
  img[i + 1] = Math.round(img[i + 1] * (1 - a) + c[1] * a);
  img[i + 2] = Math.round(img[i + 2] * (1 - a) + c[2] * a);
}

// Filled ellipse (optionally rotated, in radians) with soft edge.
function ellipse(
  cx: number, cy: number, rx: number, ry: number,
  c: RGB, alpha: number, rot = 0,
): void {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const x0 = Math.max(0, Math.floor(cx - rx - ry - 2));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx + ry + 2));
  const y0 = Math.max(0, Math.floor(cy - rx - ry - 2));
  const y1 = Math.min(H - 1, Math.ceil(cy + rx + ry + 2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const u = (dx * cos + dy * sin) / rx;
      const v = (-dx * sin + dy * cos) / ry;
      const r = Math.sqrt(u * u + v * v);
      const a = alpha * (1 - smoothstep(0.94, 1.0, r));
      if (a > 0.004) put(x, y, c, a);
    }
  }
}

function circle(cx: number, cy: number, r: number, c: RGB, alpha: number): void {
  ellipse(cx, cy, r, r, c, alpha);
}

// Filled triangle with a soft edge.
function triangle(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, c: RGB, alpha: number,
): void {
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 2));
  const x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx) + 2));
  const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 2));
  const y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy) + 2));
  const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const w0 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / d;
      const w1 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / d;
      const w2 = 1 - w0 - w1;
      const m = Math.min(w0, w1, w2);
      const a = alpha * smoothstep(0, 0.06, m);
      if (a > 0.004) put(x, y, c, a);
    }
  }
}

// Stamp small dots along an arc (for smiles, brows, toe lines).
function arcDots(
  cx: number, cy: number, rx: number, ry: number,
  a0: number, a1: number, dotR: number, c: RGB, alpha: number,
): void {
  const steps = Math.max(8, Math.floor((a1 - a0) * Math.max(rx, ry) / 3));
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    circle(cx + rx * Math.cos(a), cy + ry * Math.sin(a), dotR, c, alpha);
  }
}

// ---------- palette ----------
const CREAM_BG_TOP: RGB = [255, 233, 201];
const CREAM_BG_BOT: RGB = [255, 214, 168];
const HALO: RGB = [255, 246, 230];
const FUR: RGB = [239, 180, 94];
const FUR_DARK: RGB = [196, 128, 58];
const FUR_LIGHT: RGB = [247, 205, 138];
const MUZZLE: RGB = [253, 235, 208];
const DARK: RGB = [43, 26, 18];
const NOSE: RGB = [58, 35, 24];
const TONGUE: RGB = [242, 125, 141];
const TONGUE_DARK: RGB = [224, 96, 116];
const BLUSH: RGB = [245, 163, 163];
const SHADOW: RGB = [120, 70, 30];
const WHITE: RGB = [255, 255, 255];

// ---------- background: warm vertical gradient + soft halo ----------
for (let y = 0; y < H; y++) {
  const t = y / (H - 1);
  const r = CREAM_BG_TOP[0] * (1 - t) + CREAM_BG_BOT[0] * t;
  const g = CREAM_BG_TOP[1] * (1 - t) + CREAM_BG_BOT[1] * t;
  const b = CREAM_BG_TOP[2] * (1 - t) + CREAM_BG_BOT[2] * t;
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3;
    img[i] = Math.round(r);
    img[i + 1] = Math.round(g);
    img[i + 2] = Math.round(b);
  }
}
// Radial glow centred on the portrait.
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const dx = (x - 512) / 560;
    const dy = (y - 450) / 560;
    const d = Math.sqrt(dx * dx + dy * dy);
    const a = 0.55 * (1 - smoothstep(0.25, 1.0, d));
    if (a > 0.004) put(x, y, HALO, a);
  }
}

// ---------- ground shadow, chest, paws ----------
ellipse(512, 905, 310, 52, SHADOW, 0.16);
ellipse(512, 880, 285, 205, FUR, 1); // chest
ellipse(512, 880, 200, 150, FUR_LIGHT, 0.55); // chest highlight
ellipse(398, 948, 78, 46, MUZZLE, 1); // left paw
ellipse(626, 948, 78, 46, MUZZLE, 1); // right paw
arcDots(398, 936, 34, 18, Math.PI * 1.15, Math.PI * 1.85, 3, DARK, 0.35);
arcDots(626, 936, 34, 18, Math.PI * 1.15, Math.PI * 1.85, 3, DARK, 0.35);

// ---------- floppy ears (behind the head) ----------
ellipse(238, 452, 92, 215, FUR_DARK, 1, 0.38);
ellipse(786, 452, 92, 215, FUR_DARK, 1, -0.38);
ellipse(258, 470, 58, 165, [176, 110, 48], 1, 0.38);
ellipse(766, 470, 58, 165, [176, 110, 48], 1, -0.38);

// ---------- head ----------
ellipse(512, 470, 296, 278, FUR, 1);
ellipse(512, 372, 185, 118, FUR_LIGHT, 0.7); // forehead patch
// Forehead tuft.
triangle(470, 210, 512, 148, 540, 214, FUR_DARK, 1);
triangle(498, 206, 540, 150, 566, 216, FUR, 1);

// ---------- cheeks + muzzle ----------
ellipse(330, 560, 78, 62, FUR_LIGHT, 0.8);
ellipse(694, 560, 78, 62, FUR_LIGHT, 0.8);
ellipse(512, 568, 168, 118, MUZZLE, 1);

// ---------- blush ----------
ellipse(322, 548, 46, 28, BLUSH, 0.55);
ellipse(702, 548, 46, 28, BLUSH, 0.55);

// ---------- eyes: big, dark, sparkling ----------
for (const ex of [398, 626]) {
  circle(ex, 428, 54, DARK, 1);
  circle(ex, 428, 54, [20, 12, 8], 0.4);
  circle(ex - 17, 408, 17, WHITE, 0.95); // main sparkle
  circle(ex + 15, 446, 8, WHITE, 0.8); // small sparkle
  // Raised happy brow.
  arcDots(ex, 372, 46, 26, Math.PI * 1.15, Math.PI * 1.85, 7, FUR_DARK, 0.85);
}

// ---------- nose ----------
ellipse(512, 522, 56, 38, NOSE, 1);
ellipse(512, 522, 56, 38, [30, 18, 12], 0.35);
circle(494, 510, 10, WHITE, 0.55); // nose shine

// ---------- tongue (happy pant), slightly wider with a soft shine ----------
ellipse(512, 650, 62, 76, TONGUE, 1);
ellipse(512, 650, 62, 76, TONGUE_DARK, 0.22);
ellipse(492, 622, 16, 26, [248, 150, 163], 0.8); // tongue shine
arcDots(512, 644, 3, 54, Math.PI * 0.5, Math.PI * 1.5, 3, TONGUE_DARK, 0.5);

// ---------- mouth: a wide open smile curving down around the tongue ----------
arcDots(460, 566, 54, 40, Math.PI * 0.02, Math.PI * 0.52, 4, DARK, 0.9);
arcDots(564, 566, 54, 40, Math.PI * 0.48, Math.PI * 0.98, 4, DARK, 0.9);
arcDots(512, 560, 4, 26, Math.PI * 0.5, Math.PI * 1.5, 4, DARK, 0.9);

// ---------- butterfly friend, floating clear of the ear ----------
// Two open wings on each side so it reads as a butterfly, not a blob.
ellipse(700, 218, 30, 40, [255, 158, 181], 1, -0.55); // left upper wing
ellipse(706, 268, 22, 30, [255, 190, 120], 1, 0.55); // left lower wing
ellipse(788, 218, 30, 40, [255, 158, 181], 1, 0.55); // right upper wing
ellipse(782, 268, 22, 30, [255, 190, 120], 1, -0.55); // right lower wing
ellipse(744, 244, 8, 30, DARK, 1); // slim body
arcDots(738, 210, 12, 14, Math.PI * 1.15, Math.PI * 1.65, 3, DARK, 0.9);
arcDots(750, 210, 12, 14, Math.PI * 1.35, Math.PI * 1.85, 3, DARK, 0.9);
circle(700, 214, 7, WHITE, 0.55);
circle(788, 214, 7, WHITE, 0.55);

// ---------- PNG encode (Sub filter, deflate level 9) ----------
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  const row = y * (1 + W * 3);
  raw[row] = 1; // Sub filter
  for (let x = 0; x < W; x++) {
    const s = (y * W + x) * 3;
    for (let ch = 0; ch < 3; ch++) {
      const prev = x === 0 ? 0 : img[s - 3 + ch];
      raw[row + 1 + x * 3 + ch] = (img[s + ch] - prev) & 0xff;
    }
  }
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // colour type RGB
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "out";
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "entry.png");
fs.writeFileSync(outPath, png);
console.log(`wrote ${outPath} (${png.length} bytes, ${W}x${H})`);
