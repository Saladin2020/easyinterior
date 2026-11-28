/**
 * DSK-8 painted style: hue-shifted ramps, own-colour outlines, cheap textures.
 * Original pixels only — no third-party art.
 */
import { NIGHT_CODE, type NightKind, type RgbaImage } from "../shared/types.js";
import { THAI_SIGNS, type ThaiSignKey } from "./thaiSignText.js";

export type Rgb = [number, number, number];

export function createImage(width: number, height: number): RgbaImage {
  return { width, height, data: new Uint8Array(width * height * 4) };
}

export function setPx(img: RgbaImage, x: number, y: number, c: Rgb, a = 255): void {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  img.data[i] = c[0];
  img.data[i + 1] = c[1];
  img.data[i + 2] = c[2];
  img.data[i + 3] = a;
}

export function getPx(img: RgbaImage, x: number, y: number): [number, number, number, number] | undefined {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  return [img.data[i]!, img.data[i + 1]!, img.data[i + 2]!, img.data[i + 3]!];
}

export function rgb(hex: string): Rgb {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

export function ramp(...hexes: string[]): Rgb[] {
  return hexes.map(rgb);
}

/** Five-stop ramp around a wall colour (dark → light). */
export function shadeRamp(hex: string): Rgb[] {
  const c = rgb(hex);
  const dark = mix(c, [20, 16, 12], 0.55);
  const mid = mix(c, [20, 16, 12], 0.22);
  const lit = mix(c, [255, 250, 240], 0.22);
  const hi = mix(c, [255, 250, 240], 0.45);
  return [dark, mid, c, lit, hi];
}

export function hueShift(c: Rgb, deg: number): Rgb {
  const [r, g, b] = c.map((v) => v / 255) as Rgb;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  h = (h + deg + 360) % 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hk = h / 360;
  const t = (x: number) => {
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [t(hk + 1 / 3), t(hk), t(hk - 1 / 3)].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)) as Rgb;
}

export function shiftRamp(pal: Rgb[], deg: number): Rgb[] {
  return pal.map((c) => hueShift(c, deg));
}

export function hash(x: number, y: number, s = 0): number {
  let n = (x * 374761393 + y * 668265263 + s * 1274126177) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedHash(...parts: Array<string | number>): number {
  let h = 2166136261;
  const s = parts.join(":");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pick(pal: Rgb[], t: number, x: number, y: number, noise = 0.25): Rgb {
  const n = t + (hash(x, y, 3) - 0.5) * noise;
  const i = Math.max(0, Math.min(pal.length - 1, n * (pal.length - 1)));
  const lo = Math.floor(i);
  return mix(pal[lo]!, pal[Math.min(pal.length - 1, lo + 1)]!, i - lo);
}

export function hline(img: RgbaImage, x0: number, x1: number, y: number, c: Rgb, a = 255): void {
  const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
  for (let x = lo; x <= hi; x++) setPx(img, x, y, c, a);
}

export function vline(img: RgbaImage, x: number, y0: number, y1: number, c: Rgb, a = 255): void {
  const lo = Math.min(y0, y1), hi = Math.max(y0, y1);
  for (let y = lo; y <= hi; y++) setPx(img, x, y, c, a);
}

export function rect(img: RgbaImage, x: number, y: number, w: number, h: number, c: Rgb, a = 255): void {
  for (let yy = y; yy < y + h; yy++) hline(img, x, x + w - 1, yy, c, a);
}

export function fillRect(
  img: RgbaImage,
  x: number,
  y: number,
  w: number,
  h: number,
  pal: Rgb[],
  t: (x: number, y: number) => number,
  noise = 0.3,
): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) setPx(img, xx, yy, pick(pal, t(xx, yy), xx, yy, noise));
}

export function bevel(img: RgbaImage, x: number, y: number, w: number, h: number, pal: Rgb[], mid = 2): void {
  const hi = pal[pal.length - 1]!;
  const lo = pal[0]!;
  const left = pal[Math.min(pal.length - 1, mid + 1)]!;
  const right = pal[Math.max(0, mid - 1)]!;
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    let c: Rgb;
    if (yy === y) c = hi;
    else if (yy === y + h - 1) c = lo;
    else if (xx === x) c = left;
    else if (xx === x + w - 1) c = right;
    else c = pick(pal, 0.55, xx, yy, 0.2);
    setPx(img, xx, yy, c);
  }
}

export function ball(img: RgbaImage, cx: number, cy: number, r: number, pal: Rgb[]): void {
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d <= r) setPx(img, x, y, pick(pal, 0.7 - (x - cx + r) / (r * 3) - d / (r * 4), x, y, 0.2));
  }
}

export function shade(img: RgbaImage, x: number, y: number, w: number, h: number, amt: number): void {
  const k = Math.max(0, 1 - amt);
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    const p = getPx(img, xx, yy);
    if (!p || p[3] === 0) continue;
    setPx(img, xx, yy, [Math.round(p[0] * k), Math.round(p[1] * k), Math.round(p[2] * k)], p[3]);
  }
}

/** Own-colour outline: darken a pixel's own hue where it meets transparency or a much darker neighbour. */
export function selOutline(img: RgbaImage, strength = 0.45): void {
  const { width: w, height: h, data } = img;
  const copy = new Uint8Array(data);
  const lum = (i: number) => copy[i]! * 3 + copy[i + 1]! * 5 + copy[i + 2]!;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (copy[i + 3]! < 8) continue;
    let edge = false;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) { edge = true; break; }
      const j = (ny * w + nx) * 4;
      if (copy[j + 3]! < 8 || lum(j) < lum(i) * 0.45) { edge = true; break; }
    }
    if (!edge) continue;
    data[i] = Math.round(copy[i]! * (1 - strength));
    data[i + 1] = Math.round(copy[i + 1]! * (1 - strength));
    data[i + 2] = Math.round(copy[i + 2]! * (1 - strength));
  }
}

export function createMarks(w: number, h: number): Uint8Array {
  return new Uint8Array(w * h);
}

export function mark(marks: Uint8Array, w: number, x: number, y: number, kind: NightKind): void {
  if (x < 0 || y < 0 || x >= w) return;
  const i = y * w + x;
  if (i >= 0 && i < marks.length) marks[i] = NIGHT_CODE[kind];
}

export function markRect(marks: Uint8Array, w: number, x: number, y: number, bw: number, bh: number, kind: NightKind): void {
  for (let yy = y; yy < y + bh; yy++) for (let xx = x; xx < x + bw; xx++) mark(marks, w, xx, yy, kind);
}

export function signW(key: ThaiSignKey): number { return THAI_SIGNS[key].width; }
export function signH(key: ThaiSignKey): number { return THAI_SIGNS[key].height; }

export function signText(img: RgbaImage, key: ThaiSignKey, x: number, y: number, c: Rgb, shadow?: Rgb): void {
  const s = THAI_SIGNS[key];
  for (let row = 0; row < s.height; row++) {
    const line = s.rows[row] ?? "";
    for (let col = 0; col < s.width; col++) {
      if (line[col] !== "#") continue;
      if (shadow) setPx(img, x + col + 1, y + row + 1, shadow);
      setPx(img, x + col, y + row, c);
    }
  }
}

export function board(
  img: RgbaImage,
  key: ThaiSignKey,
  cx: number,
  y: number,
  pal: Rgb[],
  text: Rgb,
  padX = 6,
  padY = 3,
  shadow?: Rgb,
): { x: number; w: number; h: number } {
  const w = signW(key) + padX * 2;
  const h = signH(key) + padY * 2;
  const x = Math.round(cx - w / 2);
  bevel(img, x, y, w, h, pal, 2);
  signText(img, key, x + padX, y + padY, text, shadow);
  return { x, w, h };
}

export const WHITE: Rgb = [250, 246, 236];
export const TEAK = ramp("#3a2214", "#5a3820", "#7a522e", "#a07040", "#c49860", "#e0c08a");
export const STEEL = ramp("#2a3036", "#4a525a", "#6a747c", "#8a949c", "#b4bcc2", "#dce2e6");
export const CONCRETE = ramp("#5a5854", "#7a7670", "#9a948c", "#b8b2aa", "#d4cec6");
export const RED = ramp("#4a1210", "#7a2018", "#a83228", "#cc4a3a", "#e87860", "#f0b098");
export const GREEN = ramp("#14301c", "#1e5a32", "#2e8c52", "#4aaa68", "#7cc890", "#b4e0c0");
export const BLUE = ramp("#142038", "#1e3a64", "#2a5a96", "#4a82c0", "#7aa8d8", "#bcd4ec");
export const YELLOW = ramp("#5a3a10", "#8a5a14", "#c48a1c", "#e8b430", "#f0d86a", "#f8eeb0");
export const CLOTH = ramp("#3a2a22", "#6a4a38", "#9a7060", "#c4a090", "#e8d0c4");
export const GLASS = ramp("#6a8aa0", "#8aacc0", "#b0d0e0", "#d4eaf0", "#f0f8fc");
export const CREAM = ramp("#c4b090", "#d8c8a4", "#e8dcc0", "#f4ecdc", "#fbf6ee");

/** Pendant / tube light — marked as a night light. */
export function tubeLight(img: RgbaImage, marks: Uint8Array, x: number, y: number, w: number): void {
  hline(img, x, x + w, y, STEEL[1]!);
  for (let i = 0; i < w; i++) {
    setPx(img, x + i, y + 1, i < 2 || i > w - 3 ? STEEL[3]! : YELLOW[4]!);
    setPx(img, x + i, y + 2, i < 2 || i > w - 3 ? STEEL[2]! : YELLOW[3]!);
  }
  markRect(marks, img.width, x, y, w + 1, 5, "light");
}

export function wallClock(img: RgbaImage, cx: number, cy: number, r: number): void {
  ball(img, cx, cy, r, STEEL);
  ball(img, cx, cy, Math.max(3, r - 2), CREAM);
  for (let a = 0; a < 12; a++) {
    const rad = (a / 12) * Math.PI * 2;
    setPx(img, Math.round(cx + Math.sin(rad) * (r - 3)), Math.round(cy - Math.cos(rad) * (r - 3)), STEEL[0]!);
  }
  for (let k = 1; k < r - 3; k++) setPx(img, cx, cy - k, STEEL[0]!);
  for (let k = 1; k < r - 5; k++) setPx(img, cx + k, cy + Math.floor(k * 0.3), STEEL[1]!);
  setPx(img, cx, cy, RED[3]!);
}

export function shelf(img: RgbaImage, x0: number, x1: number, y: number, pal: Rgb[] = TEAK): void {
  bevel(img, x0, y, x1 - x0 + 1, 3, pal, 3);
}

/** Rows of colourful boxes / tins / packets on a shelf. */
export function goods(img: RgbaImage, x0: number, x1: number, y: number, seed: number, rowH = 10): void {
  const pals = [RED, YELLOW, GREEN, BLUE, CLOTH, STEEL];
  let x = x0;
  let i = 0;
  while (x < x1 - 4) {
    const w = 4 + ((hash(x, y, seed + i) * 5) | 0);
    const pal = pals[(hash(x, seed, i) * pals.length) | 0]!;
    const h = 5 + ((hash(i, y, seed) * (rowH - 4)) | 0);
    fillRect(img, x, y - h, Math.min(w, x1 - x), h, pal, (_xx, yy) => 0.4 + (y - yy) / 20, 0.35);
    x += w + 1;
    i++;
  }
}

/**
 * Doorway cut-out showing the street / sky outside (the way out).
 * Marked as "outside" so night paints a night sky instead of warming the wall.
 */
export function doorway(
  img: RgbaImage,
  marks: Uint8Array,
  x0: number,
  w: number,
  top: number,
  nightSky = false,
): void {
  const IH = img.height;
  for (let y = top; y < IH; y++) for (let x = x0; x < x0 + w; x++) {
    const sky = y < top + 28;
    if (sky) {
      const pal = nightSky ? ramp("#1a2438", "#2a3a58", "#4a5a78") : ramp("#7cb8e0", "#a8d4f0", "#d6eef8");
      setPx(img, x, y, pick(pal, 0.35 + (y - top) / 50, x, y, 0.3));
    } else {
      setPx(img, x, y, y < IH - 14 ? pick(CONCRETE, 0.55 + hash(x >> 3, y >> 3, 5) * 0.2, x, y, 0.4) : CONCRETE[2]!);
    }
    mark(marks, img.width, x, y, "outside");
  }
  for (let y = top - 4; y < IH; y++) {
    for (let k = 0; k < 4; k++) {
      setPx(img, x0 - 4 + k, y, TEAK[2 + (k === 0 ? 2 : 0)]!);
      setPx(img, x0 + w + k, y, TEAK[k === 3 ? 1 : 3]!);
    }
  }
  for (let y = top - 4; y < top; y++) hline(img, x0 - 4, x0 + w + 3, y, y === top - 4 ? TEAK[5]! : TEAK[3]!);
}

/** Framed window with optional curtains; marked as a night window. */
export function windowPane(
  img: RgbaImage,
  marks: Uint8Array,
  x: number,
  y: number,
  w: number,
  h: number,
  curtain?: Rgb[],
): void {
  bevel(img, x, y, w, h, TEAK, 3);
  markRect(marks, img.width, x + 2, y + 2, w - 4, h - 4, "window");
  for (let yy = y + 2; yy < y + h - 2; yy++) for (let xx = x + 2; xx < x + w - 2; xx++) {
    const mull = xx === x + (w >> 1) || yy === y + (h >> 1);
    setPx(img, xx, yy, mull ? TEAK[2]! : pick(GLASS, 0.65 - (yy - y) / (h * 2), xx, yy, 0.3));
  }
  if (curtain) {
    const cw = Math.max(3, (w / 5) | 0);
    for (let yy = y + 2; yy < y + h - 2; yy++) for (let k = 0; k < cw; k++) {
      setPx(img, x + 2 + k, yy, pick(curtain, 0.5 + hash(k, yy, 2) * 0.3, k, yy, 0.3));
      setPx(img, x + w - 3 - k, yy, pick(curtain, 0.4 + hash(k, yy, 7) * 0.3, k, yy, 0.3));
    }
  }
}

const NIGHT_SKY = ramp("#121828", "#1c2840", "#2a3a58");

/** Derive a night image from day art + the mark plane. */
export function applyNight(day: RgbaImage, marks: Uint8Array): RgbaImage {
  const img = createImage(day.width, day.height);
  const moon = (c: Rgb): Rgb => {
    const cool = mix(c, [90, 110, 160], 0.38);
    return [Math.round(cool[0] * 0.55), Math.round(cool[1] * 0.58), Math.round(cool[2] * 0.7)];
  };
  const warm = (c: Rgb): Rgb => mix(c, [255, 200, 120], 0.22);
  for (let y = 0; y < day.height; y++) for (let x = 0; x < day.width; x++) {
    const p = getPx(day, x, y);
    if (!p) continue;
    if (p[3] === 0) continue;
    const m = marks[y * day.width + x] ?? 0;
    const c: Rgb = [p[0], p[1], p[2]];
    if (m === NIGHT_CODE.outside) {
      const sky = y < day.height * 0.55;
      setPx(img, x, y, sky ? pick(NIGHT_SKY, 0.4 + y / 400, x, y, 0.3) : mix(moon(c), [40, 42, 48], 0.3), p[3]);
    } else if (m === NIGHT_CODE.light) {
      setPx(img, x, y, mix(c, YELLOW[4]!, 0.15), p[3]);
    } else if (m === NIGHT_CODE.window) {
      const lit = hash(x >> 2, y >> 2, 11) > 0.28;
      setPx(img, x, y, lit ? mix(c, [255, 210, 130], 0.55) : moon(c), p[3]);
    } else if (m === NIGHT_CODE.interior) {
      setPx(img, x, y, warm(c), p[3]);
    } else {
      setPx(img, x, y, moon(c), p[3]);
    }
  }
  return img;
}

/** Trim empty columns from a Thai sign bitmap, then stamp it at `scale` (default 2× for legibility). */
export function signTextScaled(
  img: RgbaImage,
  key: ThaiSignKey,
  x: number,
  y: number,
  c: Rgb,
  shadow?: Rgb,
  scale = 2,
): { w: number; h: number } {
  const s = THAI_SIGNS[key];
  let x0 = s.width, x1 = 0;
  for (let row = 0; row < s.height; row++) {
    const line = s.rows[row] ?? "";
    for (let col = 0; col < s.width; col++) {
      if (line[col] === "#") { if (col < x0) x0 = col; if (col > x1) x1 = col; }
    }
  }
  if (x1 < x0) return { w: 0, h: 0 };
  const tw = x1 - x0 + 1, th = s.height;
  for (let row = 0; row < th; row++) {
    const line = s.rows[row] ?? "";
    for (let col = x0; col <= x1; col++) {
      if (line[col] !== "#") continue;
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
        if (shadow) setPx(img, x + (col - x0) * scale + dx + 1, y + row * scale + dy + 1, shadow);
        setPx(img, x + (col - x0) * scale + dx, y + row * scale + dy, c);
      }
    }
  }
  const tws = tw * scale, ths = th * scale;
  if (scale >= 2) {
    const copy: Array<[number, number]> = [];
    for (let row = 0; row < ths; row++) for (let col = 0; col < tws; col++) {
      const p = getPx(img, x + col, y + row);
      if (p && p[0] === c[0] && p[1] === c[1] && p[2] === c[2] && p[3] === 255) copy.push([col, row]);
    }
    for (const [col, row] of copy) {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
        const p = getPx(img, x + col + dx, y + row + dy);
        if (p && p[3] > 200 && p[0] === c[0]) continue;
        setPx(img, x + col + dx, y + row + dy, c);
      }
    }
  }
  return { w: tws, h: ths };
}

export function boardScaled(
  img: RgbaImage,
  key: ThaiSignKey,
  cx: number,
  y: number,
  pal: Rgb[],
  text: Rgb,
  padX = 5,
  padY = 3,
  scale = 2,
  shadow?: Rgb,
): { x: number; w: number; h: number } {
  const s = THAI_SIGNS[key];
  let x0 = s.width, x1 = 0;
  for (let row = 0; row < s.height; row++) {
    const line = s.rows[row] ?? "";
    for (let col = 0; col < s.width; col++) {
      if (line[col] === "#") { if (col < x0) x0 = col; if (col > x1) x1 = col; }
    }
  }
  const tw = Math.max(0, x1 - x0 + 1) * scale;
  const th = s.height * scale;
  const w = tw + padX * 2;
  const h = th + padY * 2;
  const x = Math.round(cx - w / 2);
  bevel(img, x, y, w, h, pal, 2);
  signTextScaled(img, key, x + padX, y + padY, text, shadow, scale);
  return { x, w, h };
}

/** Soft oval — rugs, light pools, furniture shadows. */
export function oval(img: RgbaImage, cx: number, cy: number, rx: number, ry: number, pal: Rgb[], t = 0.55, noise = 0.2): void {
  for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) {
    const nx = (x - cx) / Math.max(1, rx), ny = (y - cy) / Math.max(1, ry);
    if (nx * nx + ny * ny <= 1) setPx(img, x, y, pick(pal, t - (nx * nx + ny * ny) * 0.2, x, y, noise));
  }
}

/** Darken a low ellipse under a piece of furniture (grounded shadow). */
export function groundShadow(img: RgbaImage, x: number, bottom: number, w: number, amt = 0.32): void {
  const cx = x + (w >> 1), rx = Math.max(6, Math.round(w * 0.48)), ry = 3;
  for (let yy = bottom - 1; yy <= bottom + ry; yy++) for (let xx = cx - rx; xx <= cx + rx; xx++) {
    const nx = (xx - cx) / rx, ny = (yy - bottom) / Math.max(1, ry);
    if (nx * nx + ny * ny > 1) continue;
    const p = getPx(img, xx, yy);
    if (!p || p[3] === 0) continue;
    const k = 1 - amt * (1 - (nx * nx + ny * ny));
    setPx(img, xx, yy, [Math.round(p[0] * k), Math.round(p[1] * k), Math.round(p[2] * k)], p[3]);
  }
}
