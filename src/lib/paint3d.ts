/**
 * DSK-10 depth helpers: room zones, cheated perspective, boxes with a top and side
 * face, contact shadows, wall shadows and light pools. Original pixels only.
 */
import type { RgbaImage } from "../shared/types.js";
import { getPx, mix, pick, setPx, type Rgb } from "./paint.js";
import { CEIL_BACK, FLOOR_BACK, K_Y, SIDE_W, VP_X, VP_Y } from "./theme.js";

/** Zone plane codes. */
export const Z = { none: 0, ceil: 1, wall: 2, side: 3, floor: 4, face: 5, under: 6, poche: 7, item: 8 } as const;

export function createZones(w: number, h: number): Uint8Array {
  return new Uint8Array(w * h);
}

/** Horizontal widening of the floor / ceiling from the back plane to the front. */
export function kx(width: number): number {
  return (width / 2) / (width / 2 - SIDE_W);
}

/** Back-wall height `yb` seen on the left / right side wall at column x. */
export function sideY(yb: number, x: number, width: number): number {
  const u = x < SIDE_W ? (SIDE_W - x) / SIDE_W : x >= width - SIDE_W ? (x - (width - SIDE_W) + 1) / SIDE_W : 0;
  return VP_Y + (yb - VP_Y) * (1 + (K_Y - 1) * u);
}

/** Inverse of sideY: the back-wall height a side-wall pixel shows. */
export function sideBack(y: number, x: number, width: number): number {
  const u = x < SIDE_W ? (SIDE_W - x) / SIDE_W : x >= width - SIDE_W ? (x - (width - SIDE_W) + 1) / SIDE_W : 0;
  return VP_Y + (y - VP_Y) / (1 + (K_Y - 1) * u);
}

/** Floor depth for a floor pixel row: 1 at the back wall, K_Y at the front edge. */
export function floorScale(y: number): number {
  return (y - VP_Y) / (FLOOR_BACK - VP_Y);
}
export function ceilScale(y: number): number {
  return (VP_Y - y) / (VP_Y - CEIL_BACK);
}

/** Map a floor / ceiling pixel to back-plane x for seams (planks, tiles). */
export function backX(x: number, s: number, width: number): number {
  const k = 1 + (kx(width) - 1) * (s - 1) / (K_Y - 1);
  return VP_X + (x - VP_X) / k;
}

/** Visible side-face width for an object centred at cx (objects left of centre show their right side). */
export function sideShift(cx: number, max = 3): number {
  return Math.max(-max, Math.min(max, Math.round(((VP_X - cx) / VP_X) * max)));
}

export function shadePx(img: RgbaImage, x: number, y: number, k: number): void {
  const p = getPx(img, x, y);
  if (!p || p[3] === 0) return;
  setPx(img, x, y, [Math.round(p[0] * k), Math.round(p[1] * k), Math.round(p[2] * k)], p[3]);
}

export function tintPx(img: RgbaImage, x: number, y: number, c: Rgb, t: number): void {
  const p = getPx(img, x, y);
  if (!p || p[3] === 0) return;
  setPx(img, x, y, mix([p[0], p[1], p[2]], c, t), p[3]);
}

export interface BoxOpts {
  /** Rows of top face (0 for things above eye level). */
  top?: number;
  /** Side face width override. */
  side?: number;
  /** Front-face tone 0..1. */
  tone?: number;
  noise?: number;
  /** Separate palette for the top face (e.g. glass top, marble). */
  topPal?: Rgb[];
  zones?: Uint8Array;
}

/**
 * A box standing with its front-bottom edge at y + h - 1: front face, a top face that
 * recedes toward the vanishing point, and a narrow side face.
 */
export function box3d(img: RgbaImage, x: number, y: number, w: number, h: number, pal: Rgb[], o: BoxOpts = {}): void {
  const T = o.top ?? (y > VP_Y ? Math.min(4, 1 + Math.round((y - VP_Y) / 22)) : 0);
  const s = o.side ?? sideShift(x + w / 2);
  const tone = o.tone ?? 0.5;
  const noise = o.noise ?? 0.18;
  const topPal = o.topPal ?? pal;
  // side face
  const as = Math.abs(s);
  for (let c = 1; c <= as; c++) {
    const xx = s > 0 ? x + w - 1 + c : x - c;
    const lift = T > 0 ? Math.round((T * c) / Math.max(1, as)) : 0;
    for (let yy = y - lift; yy < y + h - Math.max(0, Math.round(c * 0.6)); yy++) {
      setPx(img, xx, yy, pick(pal, tone - 0.28 - (yy - y) / (h * 6), xx, yy, noise * 0.6));
      if (o.zones) o.zones[yy * img.width + xx] = Z.item;
    }
  }
  // top face
  for (let i = 1; i <= T; i++) {
    const off = Math.round((s * i) / Math.max(1, T));
    const yy = y - i;
    for (let xx = x + Math.min(0, off); xx < x + w + Math.max(0, off); xx++) {
      const edge = i === 1;
      setPx(img, xx, yy, edge ? pick(topPal, 0.95, xx, yy, 0.05) : pick(topPal, 0.78 - i * 0.04, xx, yy, noise * 0.6));
      if (o.zones) o.zones[yy * img.width + xx] = Z.item;
    }
  }
  // front face
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    let t = tone - ((yy - y) / Math.max(1, h)) * 0.14;
    if (xx === x) t += 0.12;
    if (xx === x + w - 1) t -= 0.12;
    if (yy === y) t += 0.18;
    if (yy === y + h - 1) t -= 0.2;
    setPx(img, xx, yy, pick(pal, t, xx, yy, noise));
    if (o.zones) o.zones[yy * img.width + xx] = Z.item;
  }
}

/** Soft contact shadow on the floor under a piece (base = first floor row below it). */
export function contactShadow(img: RgbaImage, x: number, w: number, base: number, strength = 1, zones?: Uint8Array): void {
  const s = sideShift(x + w / 2, 4);
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    const yy = base + r;
    const amt = [0.42, 0.28, 0.16, 0.07][r]! * strength;
    const grow = r + 1;
    const x0 = x - grow + Math.min(0, s), x1 = x + w - 1 + grow + Math.max(0, s);
    for (let xx = x0; xx <= x1; xx++) {
      if (zones && zones[yy * img.width + xx] === Z.item) continue;
      const edge = Math.min(xx - x0, x1 - xx);
      const f = edge < 2 ? 0.5 + edge * 0.25 : 1;
      shadePx(img, xx, yy, 1 - amt * f);
    }
  }
  // tight ambient-occlusion line right under the front edge
  for (let xx = x; xx < x + w; xx++) shadePx(img, xx, base - 1, 1 - 0.3 * strength);
}

/** Shadow a piece throws on the back wall (light from the ceiling, slightly left). */
export function wallShadow(img: RgbaImage, zones: Uint8Array, x: number, top: number, w: number, bottom: number, dx = 3, amt = 0.2): void {
  for (let yy = top + 2; yy <= bottom; yy++) for (let xx = x + dx; xx < x + w + dx; xx++) {
    const z = zones[yy * img.width + xx];
    if (z !== Z.wall && z !== Z.floor) continue;
    const fall = xx >= x + w ? 0.65 : 1;
    shadePx(img, xx, yy, 1 - amt * fall);
  }
}

/** Additive warm light pool, limited to the given zones. */
export function lightPool(
  img: RgbaImage, zones: Uint8Array, cx: number, cy: number, rx: number, ry: number, amt: number,
  allow: number[], tint: Rgb = [255, 244, 214],
): void {
  for (let yy = Math.floor(cy - ry); yy <= cy + ry; yy++) for (let xx = Math.floor(cx - rx); xx <= cx + rx; xx++) {
    if (xx < 0 || yy < 0 || xx >= img.width || yy >= img.height) continue;
    const z = zones[yy * img.width + xx]!;
    if (!allow.includes(z)) continue;
    const nx = (xx - cx) / rx, ny = (yy - cy) / ry;
    const d = nx * nx + ny * ny;
    if (d >= 1) continue;
    tintPx(img, xx, yy, tint, amt * (1 - d) * (1 - d));
  }
}

/** Darken a zone near a seam (corner ambient occlusion). */
export function aoBand(img: RgbaImage, zones: Uint8Array, zone: number, test: (x: number, y: number) => number): void {
  for (let yy = 0; yy < img.height; yy++) for (let xx = 0; xx < img.width; xx++) {
    if (zones[yy * img.width + xx] !== zone) continue;
    const a = test(xx, yy);
    if (a > 0) shadePx(img, xx, yy, 1 - a);
  }
}
