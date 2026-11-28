/**
 * DSK-10 furniture: every piece stands on the floor plane (or hangs on the wall) at a
 * real scale for 48 px characters (~39 px tall ≈ 1.65 m), with a top face, a side
 * face and a contact shadow. Original pixels only. No altars or religious items.
 */
import type { RgbaImage, RoomType } from "../shared/types.js";
import {
  BLUE, CLOTH, CONCRETE, CREAM, GLASS, GREEN, RED, STEEL, TEAK, WHITE, YELLOW,
  ball, fillRect, hash, hline, mark, markRect, mix, pick, ramp, rect, rgb, setPx, shiftRamp, vline, wallClock, type Rgb,
} from "./paint.js";
import { Z, box3d, contactShadow, lightPool, shadePx, sideShift, wallShadow } from "./paint3d.js";
import { FLOOR_BACK, VP_X, type RoomTheme } from "./theme.js";
import { DSK11_WALL, dsk11Draw } from "./roomsDsk11.js";

export interface FCtx {
  img: RgbaImage;
  marks: Uint8Array;
  zones: Uint8Array;
  type: RoomType;
  theme: RoomTheme;
  seed: number;
}

export interface Piece {
  id: string;
  x: number;
  /** top */
  y: number;
  w: number;
  h: number;
  /** floor depth (px in front of the back wall) or -1 for wall-hung */
  d: number;
  variant: number;
}

const WOOD = (th: RoomTheme) => shiftRamp(TEAK, th.hue * 0.25);
const LAMINATE = ramp("#8a8478", "#aaa498", "#c8c2b6", "#e0dace", "#f0ece4");
const OFFWHITE = ramp("#9a9890", "#b8b6ae", "#d4d2ca", "#e8e6de", "#f6f4ee");
const TERRACOTTA = ramp("#5a2a18", "#8a4428", "#b0603a", "#cc7c50", "#e0a078");
const LEAF = ramp("#1e3a22", "#2e5a32", "#3e7a44", "#5a9a58", "#86c07a");

function goodsRow(c: FCtx, x0: number, x1: number, base: number, salt: number, rowH: number, pals?: Rgb[][]): void {
  const t = c.type;
  const list: Rgb[][] = pals ?? (t === "gold" ? [YELLOW, RED, CREAM]
    : t === "hospital" ? [GREEN, BLUE, OFFWHITE, CREAM]
    : t === "post" ? [CREAM, RED, YELLOW, CLOTH]
    : t === "stationery" ? [BLUE, YELLOW, RED, GREEN, CREAM]
    : t === "clothes" ? [RED, BLUE, GREEN, CLOTH, YELLOW]
    : t === "cafe" || t === "roti" || t === "noodle" ? [RED, YELLOW, GREEN, CLOTH, CREAM]
    : t.startsWith("house") ? [CLOTH, CREAM, BLUE, RED, GREEN]
    : [RED, YELLOW, GREEN, BLUE, CLOTH, STEEL]);
  let x = x0, i = 0;
  while (x < x1 - 2) {
    const w = 2 + ((hash(x, base, c.seed + salt + i) * 4) | 0);
    const pal = list[(hash(x, c.seed + salt, i) * list.length) | 0]!;
    const h = Math.max(3, Math.min(rowH, 3 + ((hash(i, base, c.seed + salt) * (rowH - 2)) | 0)));
    const ww = Math.min(w, x1 - x);
    fillRect(c.img, x, base - h, ww, h, pal, (_xx, yy) => 0.42 + (base - yy) / 18, 0.25);
    hline(c.img, x, x + ww - 1, base - h, pal[pal.length - 1]!);
    x += w + (hash(i, salt, 3) > 0.8 ? 2 : 0);
    i++;
  }
}

/** Open shelving unit standing on the floor against the wall. */
function shelfUnit(c: FCtx, p: Piece, rowH = 11): void {
  const wood = WOOD(c.theme);
  const civic = c.type === "hospital" || c.type === "post" || c.type === "district" || c.type === "office" || c.type === "police" || c.type === "bank";
  const frame = civic ? ramp("#7a8086", "#9aa0a6", "#b8bec2", "#d4d8dc", "#eceef0") : wood;
  box3d(c.img, p.x, p.y, p.w, p.h, frame, { zones: c.zones, top: 0 });
  const inner = frame.map((v) => mix(v, [20, 16, 12], 0.55)) as Rgb[];
  fillRect(c.img, p.x + 2, p.y + 2, p.w - 4, p.h - 7, inner, (_x, y) => 0.4 + (y - p.y) / (p.h * 4), 0.12);
  for (let base = p.y + 2 + rowH; base < p.y + p.h - 6; base += rowH + 2) {
    goodsRow(c, p.x + 3, p.x + p.w - 3, base, base, rowH - 1);
    hline(c.img, p.x + 2, p.x + p.w - 3, base, frame[4]!);
    hline(c.img, p.x + 2, p.x + p.w - 3, base + 1, frame[2]!);
  }
  fillRect(c.img, p.x, p.y + p.h - 5, p.w, 5, frame, () => 0.3, 0.1);
}

/** Tall glass vitrine (gold shop): closed base, lit glass upper with trays of gold. */
function vitrine(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y, p.w, p.h, wood, { zones: c.zones, top: 0, tone: 0.42 });
  const gx = p.x + 3, gy = p.y + 5, gw = p.w - 6, gh = p.h - 22;
  const velvet = ramp("#3a0a10", "#5a1018", "#7a1a22", "#9a2a30");
  fillRect(c.img, gx, gy, gw, gh, velvet, (_x, y) => 0.55 - (y - gy) / (gh * 3), 0.12);
  for (let r = 0; r < 3; r++) {
    const ry = gy + 4 + r * Math.floor(gh / 3);
    for (let k = 0; k < gw - 4; k += 5) {
      // chains: little arcs; bangles: rings
      if (r === 1) { ball(c.img, gx + 3 + k, ry + 3, 2, YELLOW); setPx(c.img, gx + 3 + k, ry + 3, velvet[1]!); }
      else for (let a = 0; a < 4; a++) setPx(c.img, gx + 2 + k + a, ry + 1 + (a === 0 || a === 3 ? 0 : 2), YELLOW[4 - (a % 2)]!);
    }
    hline(c.img, gx, gx + gw - 1, ry + 7, mix(GLASS[4]!, wood[3]!, 0.3));
  }
  // glass sheen + lit strip
  for (let y = gy; y < gy + gh; y++) for (let x = gx; x < gx + gw; x++) if ((x - gx + (y - gy)) % 13 < 2) setPx(c.img, x, y, mix(GLASS[4]!, YELLOW[4]!, 0.3), 255);
  hline(c.img, gx, gx + gw - 1, gy, rgb("#fff4c0"));
  markRect(c.marks, c.img.width, gx, gy, gw, gh, "light");
  lightPool(c.img, c.zones, p.x + p.w / 2, p.y + p.h / 2, p.w * 0.9, p.h * 0.6, 0.1, [Z.wall]);
  // closed base with panels
  rect(c.img, p.x + 4, p.y + p.h - 13, p.w - 8, 1, wood[1]!);
}

/** Free-standing glass display counter (~1 m) with goods inside. */
function glassCase(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  const s = sideShift(p.x + p.w / 2);
  box3d(c.img, p.x, p.y, p.w, p.h, wood, { zones: c.zones, top: 3, topPal: GLASS, tone: 0.45 });
  const gx = p.x + 2, gy = p.y + 2, gw = p.w - 4, gh = p.h - 8;
  const inside = c.type === "gold" ? ramp("#4a0e14", "#6a1820", "#8a2a30") : ramp("#c8c0b0", "#ddd6c8", "#eee8de");
  fillRect(c.img, gx, gy, gw, gh, inside, () => 0.5, 0.1);
  goodsRow(c, gx + 1, gx + gw - 1, gy + gh - 1, p.x, Math.min(6, gh - 2));
  for (let y = gy; y < gy + gh; y++) for (let x = gx; x < gx + gw; x++) if ((x - gx + (y - gy)) % 11 < 1) setPx(c.img, x, y, GLASS[4]!);
  if (c.type === "gold") markRect(c.marks, c.img.width, gx, gy, gw, gh, "light");
  void s;
}

function safe(c: FCtx, p: Piece): void {
  const pal = ramp("#2a3a34", "#3a4e46", "#4e665c", "#6a8478", "#90a89c");
  box3d(c.img, p.x, p.y, p.w, p.h, pal, { zones: c.zones, tone: 0.5 });
  rect(c.img, p.x + 3, p.y + 3, p.w - 6, p.h - 8, pal[1]!);
  ball(c.img, p.x + (p.w >> 1), p.y + (p.h >> 1) - 2, 3, STEEL);
  vline(c.img, p.x + p.w - 6, p.y + 8, p.y + 14, YELLOW[3]!);
  fillRect(c.img, p.x + 1, p.y + p.h - 3, p.w - 2, 3, STEEL, () => 0.2, 0.1);
}

function table(c: FCtx, p: Piece, pal: Rgb[] = WOOD(c.theme), cloth?: Rgb[]): void {
  // top slab + two visible legs + apron
  box3d(c.img, p.x, p.y, p.w, 3, cloth ?? pal, { zones: c.zones, top: 4 });
  const legs = [p.x + 2, p.x + p.w - 5];
  for (const lx of legs) box3d(c.img, lx, p.y + 3, 3, p.h - 3, pal, { zones: c.zones, top: 0, side: 1, tone: 0.4 });
  if (cloth) for (let y = p.y + 3; y < p.y + 8; y++) hline(c.img, p.x, p.x + p.w - 1, y, pick(cloth, 0.42, p.x, y, 0.1));
}

function stool(c: FCtx, p: Piece): void {
  const pal = p.variant % 2 ? RED : BLUE; // plastic stools
  box3d(c.img, p.x, p.y, p.w, 2, pal, { zones: c.zones, top: 3 });
  for (let y = p.y + 2; y < p.y + p.h; y++) {
    const spread = Math.round((y - p.y) * 0.25);
    setPx(c.img, p.x + 1 - spread, y, pal[2]!);
    setPx(c.img, p.x + p.w - 2 + spread, y, pal[1]!);
  }
  hline(c.img, p.x, p.x + p.w - 1, p.y + p.h - 4, pal[1]!);
}

function chair(c: FCtx, p: Piece, pal: Rgb[] = WOOD(c.theme), facing = 1): void {
  // side-on dining chair: seat at 55 %, back post on one side
  const seat = p.y + Math.round(p.h * 0.5);
  box3d(c.img, p.x, seat, p.w, 2, pal, { zones: c.zones, top: 2, side: 0 });
  const bx = facing > 0 ? p.x : p.x + p.w - 2;
  for (let y = p.y; y < seat; y++) { setPx(c.img, bx, y, pal[3]!); setPx(c.img, bx + 1, y, pal[1]!); }
  hline(c.img, bx - (facing > 0 ? 0 : 3), bx + (facing > 0 ? 4 : 1), p.y + 2, pal[2]!);
  for (let y = seat + 2; y < p.y + p.h; y++) { setPx(c.img, p.x + 1, y, pal[2]!); setPx(c.img, p.x + p.w - 2, y, pal[1]!); }
}

function sofa(c: FCtx, p: Piece, pal: Rgb[], batik = false): void {
  const frame = WOOD(c.theme);
  // back cushion, seat, arms, short legs
  box3d(c.img, p.x + 3, p.y, p.w - 6, 10, pal, { zones: c.zones, top: 2, tone: 0.52 });
  box3d(c.img, p.x + 3, p.y + 10, p.w - 6, 6, pal, { zones: c.zones, top: 3, tone: 0.62 });
  box3d(c.img, p.x, p.y + 5, 5, p.h - 8, pal, { zones: c.zones, top: 2, side: 0, tone: 0.45 });
  box3d(c.img, p.x + p.w - 5, p.y + 5, 5, p.h - 8, pal, { zones: c.zones, top: 2, side: 0, tone: 0.4 });
  for (let k = 1; k < 3; k++) vline(c.img, p.x + 3 + Math.round(((p.w - 6) * k) / 3), p.y + 1, p.y + 15, pal[1]!);
  if (batik) for (let y = p.y + 1; y < p.y + 9; y++) for (let x = p.x + 4; x < p.x + p.w - 4; x++) if ((x + y) % 5 === 0) setPx(c.img, x, y, YELLOW[3]!);
  fillRect(c.img, p.x + 1, p.y + p.h - 3, p.w - 2, 1, frame, () => 0.3, 0.1);
  for (const lx of [p.x + 2, p.x + p.w - 4]) rect(c.img, lx, p.y + p.h - 2, 2, 2, frame[1]!);
}

function cabinet(c: FCtx, p: Piece, glass = false): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y, p.w, p.h, wood, { zones: c.zones });
  const half = p.w >> 1;
  for (const dx of [0, half]) {
    const dx0 = p.x + dx + 2, dw = half - 3;
    if (glass) {
      fillRect(c.img, dx0, p.y + 3, dw, p.h - 12, ramp("#3a2a20", "#4a3a2c", "#5a4a3a"), () => 0.5, 0.1);
      for (let r = p.y + 3 + 9; r < p.y + p.h - 9; r += 10) { goodsRow(c, dx0 + 1, dx0 + dw - 1, r, r + dx, 7, [CREAM, BLUE, GREEN, YELLOW]); hline(c.img, dx0, dx0 + dw - 1, r, wood[3]!); }
      for (let y = p.y + 3; y < p.y + p.h - 9; y++) if (y % 9 === 0) setPx(c.img, dx0 + 2, y, GLASS[4]!);
    } else {
      rect(c.img, dx0, p.y + 3, dw, p.h - 10, wood[2]!);
      rect(c.img, dx0 + 1, p.y + 4, dw - 2, p.h - 12, wood[3]!);
    }
    setPx(c.img, dx === 0 ? p.x + half - 2 : p.x + half + 1, p.y + (p.h >> 1), YELLOW[3]!);
  }
  hline(c.img, p.x + 1, p.x + p.w - 2, p.y + p.h - 6, wood[1]!);
}

function plant(c: FCtx, p: Piece): void {
  const potH = Math.max(7, Math.round(p.h * 0.32));
  const potW = Math.max(8, p.w - 4);
  const px = p.x + ((p.w - potW) >> 1);
  box3d(c.img, px, p.y + p.h - potH, potW, potH, p.variant % 2 ? TERRACOTTA : OFFWHITE, { zones: c.zones, top: 2 });
  const cx = p.x + (p.w >> 1), top = p.y;
  const leafH = p.h - potH;
  for (let k = 0; k < 7; k++) {
    const ang = -1.25 + k * 0.42 + (hash(k, p.x, 2) - 0.5) * 0.3;
    const len = leafH * (0.7 + hash(k, p.y, 4) * 0.35);
    for (let s = 0; s < len; s++) {
      const x = Math.round(cx + Math.sin(ang) * s * 0.55);
      const y = Math.round(top + leafH - Math.cos(ang) * s);
      setPx(c.img, x, y, pick(LEAF, 0.35 + (s / len) * 0.5, x, y, 0.15));
      if (s > len * 0.3 && s < len * 0.85) setPx(c.img, x + 1, y, pick(LEAF, 0.55, x, y, 0.15));
      c.zones[y * c.img.width + x] = Z.item;
    }
  }
}

function bed(c: FCtx, p: Piece, pal: Rgb[], hospital = false): void {
  const frame = hospital ? ramp("#8a9094", "#b0b6ba", "#d0d6da", "#e8ecee", "#f6f8f8") : WOOD(c.theme);
  const mattY = p.y + p.h - 12;
  // headboard at the left, footboard at the right
  box3d(c.img, p.x, p.y, 4, p.h - 2, frame, { zones: c.zones, top: 0, side: 0 });
  box3d(c.img, p.x + 4, mattY, p.w - 8, 6, frame, { zones: c.zones, top: 0 });
  box3d(c.img, p.x + 4, mattY - 4, p.w - 8, 5, hospital ? OFFWHITE : CREAM, { zones: c.zones, top: 4, tone: 0.7 });
  // blanket over the far two thirds
  for (let y = mattY - 7; y < mattY + 1; y++) for (let x = p.x + Math.round(p.w * 0.38); x < p.x + p.w - 6; x++) {
    setPx(c.img, x, y, pick(pal, 0.5 + (y === mattY - 7 ? 0.3 : 0) + ((x >> 3) % 2) * 0.05, x, y, 0.12));
  }
  box3d(c.img, p.x + 6, mattY - 8, 14, 4, WHITE ? OFFWHITE : CREAM, { zones: c.zones, top: 2, side: 0, tone: 0.8 });
  box3d(c.img, p.x + p.w - 4, p.y + 8, 4, p.h - 10, frame, { zones: c.zones, top: 0, side: 0 });
  if (hospital) {
    // side rail + wheels
    hline(c.img, p.x + 20, p.x + p.w - 20, mattY - 2, STEEL[3]!);
    for (const wx of [p.x + 6, p.x + p.w - 8]) ball(c.img, wx, p.y + p.h - 2, 1, STEEL);
  } else {
    for (const lx of [p.x + 1, p.x + p.w - 3]) rect(c.img, lx, p.y + p.h - 2, 2, 2, frame[1]!);
  }
}

function desk(c: FCtx, p: Piece, monitor = true): void {
  const top = c.type === "office" || c.type === "bank" ? LAMINATE : WOOD(c.theme);
  // office chair behind (drawn first, deeper)
  const chx = p.x + (p.w >> 1) - 5;
  fillRect(c.img, chx, p.y - 12, 10, 12, ramp("#1e2228", "#2a3038", "#3a424c"), () => 0.5, 0.1);
  box3d(c.img, p.x, p.y, p.w, 3, top, { zones: c.zones, top: 4 });
  box3d(c.img, p.x + 1, p.y + 3, 12, p.h - 3, top, { zones: c.zones, top: 0, tone: 0.42 });
  for (let k = 0; k < 3; k++) hline(c.img, p.x + 3, p.x + 10, p.y + 6 + k * 4, top[1]!);
  box3d(c.img, p.x + p.w - 3, p.y + 3, 2, p.h - 3, top, { zones: c.zones, top: 0, side: 0, tone: 0.35 });
  fillRect(c.img, p.x + 13, p.y + 3, p.w - 16, Math.max(2, p.h - 9), top, () => 0.22, 0.1);
  if (monitor) {
    const mx = p.x + p.w - 22;
    box3d(c.img, mx, p.y - 12, 14, 10, ramp("#16181c", "#22262c", "#30363e"), { zones: c.zones, top: 0, side: 1 });
    fillRect(c.img, mx + 1, p.y - 11, 12, 7, ramp("#3a6a9a", "#5a8aba", "#8ab4d8"), (_x, y) => 0.5 - (y - p.y) / 30, 0.15);
    markRect(c.marks, c.img.width, mx + 1, p.y - 11, 12, 7, "light");
    rect(c.img, mx + 6, p.y - 2, 2, 2, STEEL[1]!);
    rect(c.img, mx - 10, p.y - 2, 8, 2, OFFWHITE[3]!); // papers
    rect(c.img, mx - 9, p.y - 3, 6, 1, CREAM[4]!);
  }
}

function filing(c: FCtx, p: Piece): void {
  const pal = ramp("#5a6066", "#7a8086", "#9aa0a6", "#b8bec2", "#d4d8dc");
  box3d(c.img, p.x, p.y, p.w, p.h, pal, { zones: c.zones });
  const n = Math.max(2, Math.round(p.h / 11));
  for (let k = 1; k < n; k++) hline(c.img, p.x + 1, p.x + p.w - 2, p.y + Math.round((p.h * k) / n), pal[1]!);
  for (let k = 0; k < n; k++) rect(c.img, p.x + (p.w >> 1) - 2, p.y + Math.round((p.h * k) / n) + 3, 4, 1, pal[4]!);
}

function lockers(c: FCtx, p: Piece): void {
  const pal = shiftRamp(BLUE, -10).map((v) => mix(v, [150, 150, 150], 0.4)) as Rgb[];
  box3d(c.img, p.x, p.y, p.w, p.h, pal, { zones: c.zones });
  for (let x = p.x + 10; x < p.x + p.w - 2; x += 10) vline(c.img, x, p.y + 1, p.y + p.h - 2, pal[1]!);
  for (let x = p.x + 2; x < p.x + p.w - 4; x += 10) { for (let k = 0; k < 3; k++) hline(c.img, x + 2, x + 6, p.y + 4 + k * 2, pal[1]!); rect(c.img, x + 7, p.y + (p.h >> 1), 1, 3, pal[4]!); }
}

function watercooler(c: FCtx, p: Piece): void {
  box3d(c.img, p.x, p.y + 10, p.w, p.h - 10, OFFWHITE, { zones: c.zones });
  for (let y = p.y; y < p.y + 10; y++) for (let x = p.x + 2; x < p.x + p.w - 2; x++) setPx(c.img, x, y, pick(ramp("#5a8ab0", "#8ab8d8", "#c0dcf0"), 0.5 + (x - p.x) / 30, x, y, 0.1));
  rect(c.img, p.x + 2, p.y + 14, 2, 2, BLUE[3]!);
  rect(c.img, p.x + p.w - 4, p.y + 14, 2, 2, RED[3]!);
}

function copier(c: FCtx, p: Piece): void {
  box3d(c.img, p.x, p.y + 4, p.w, p.h - 4, OFFWHITE, { zones: c.zones, top: 3 });
  box3d(c.img, p.x + 3, p.y, p.w - 8, 4, ramp("#6a6e72", "#8a8e92", "#aab0b4"), { zones: c.zones, top: 2, side: 0 });
  rect(c.img, p.x + p.w - 7, p.y + 6, 4, 2, ramp("#2a6a3a")[0]!);
  markRect(c.marks, c.img.width, p.x + p.w - 7, p.y + 6, 4, 2, "light");
  for (let k = 0; k < 2; k++) hline(c.img, p.x + 2, p.x + p.w - 4, p.y + 12 + k * 5, OFFWHITE[1]!);
}

function cooler(c: FCtx, p: Piece): void {
  const body = c.type === "noodle" || c.type === "grocery" ? RED : BLUE;
  box3d(c.img, p.x, p.y, p.w, p.h, body, { zones: c.zones, top: 0 });
  const gx = p.x + 2, gy = p.y + 5, gw = p.w - 4, gh = p.h - 12;
  fillRect(c.img, gx, gy, gw, gh, ramp("#dfeef4", "#eef8fc", "#ffffff"), () => 0.5, 0.05);
  for (let r = 0; r < 4; r++) {
    const base = gy + 3 + Math.round(((gh - 3) * (r + 1)) / 4) - 1;
    goodsRow(c, gx + 1, gx + gw - 1, base, r + p.x, 7, [GREEN, RED, YELLOW, BLUE]);
    hline(c.img, gx, gx + gw - 1, base, STEEL[3]!);
  }
  markRect(c.marks, c.img.width, gx, gy, gw, gh, "light");
  rect(c.img, gx, p.y + 1, gw, 3, WHITE);
  vline(c.img, p.x + p.w - 3, gy + 4, gy + 14, STEEL[4]!);
}

function noodleCart(c: FCtx, p: Piece): void {
  const steel = ramp("#7a8288", "#9aa2a8", "#bcc4ca", "#dce2e6", "#f2f4f6");
  // cabinet base on castors
  box3d(c.img, p.x, p.y + 14, p.w, p.h - 16, steel, { zones: c.zones, top: 3 });
  rect(c.img, p.x + 3, p.y + 18, p.w - 6, 1, steel[1]!);
  for (const wx of [p.x + 4, p.x + p.w - 6]) ball(c.img, wx, p.y + p.h - 2, 2, STEEL);
  // glass box with noodles / meatballs on the left, soup pots on the right
  const gx = p.x + 2, gw = Math.round(p.w * 0.5);
  fillRect(c.img, gx, p.y + 2, gw, 11, ramp("#e8f2f6", "#f4fafc"), () => 0.5, 0.05);
  for (let k = 0; k < gw - 4; k += 6) { rect(c.img, gx + 2 + k, p.y + 8, 4, 4, k % 12 ? CREAM[2]! : YELLOW[3]!); }
  rect(c.img, gx, p.y + 2, gw, 1, steel[4]!);
  for (let y = p.y + 2; y < p.y + 13; y++) setPx(c.img, gx, y, steel[3]!), setPx(c.img, gx + gw - 1, y, steel[2]!);
  const potX = gx + gw + 3;
  for (let k = 0; k < 2; k++) {
    const px = potX + k * 14;
    box3d(c.img, px, p.y + 4, 12, 10, steel, { zones: c.zones, top: 2 });
    hline(c.img, px, px + 11, p.y + 3, steel[4]!);
  }
  // steam
  for (let k = 0; k < 9; k++) setPx(c.img, potX + 6 + Math.round(Math.sin(k * 0.8) * 2), p.y - 2 - k, mix(WHITE, CREAM[2]!, 0.4), 180);
  markRect(c.marks, c.img.width, p.x, p.y, p.w, 16, "interior");
}

function rotiCart(c: FCtx, p: Piece): void {
  const steel = ramp("#7a8288", "#9aa2a8", "#bcc4ca", "#dce2e6", "#f2f4f6");
  box3d(c.img, p.x, p.y + 10, p.w, p.h - 12, GREEN.map((v) => mix(v, [200, 200, 190], 0.25)) as Rgb[], { zones: c.zones, top: 3 });
  for (const wx of [p.x + 4, p.x + p.w - 6]) ball(c.img, wx, p.y + p.h - 2, 2, STEEL);
  // flat griddle with roti
  box3d(c.img, p.x + 4, p.y + 8, p.w - 26, 2, ramp("#1e1e1e", "#2e2e2e", "#3e3e3e"), { zones: c.zones, top: 3, side: 0 });
  for (let k = 0; k < 3; k++) for (let d = -3; d <= 3; d++) setPx(c.img, p.x + 10 + k * 10 + d, p.y + 6, YELLOW[3 + (d % 2 ? 0 : 1)]!);
  // glass box with folded roti
  fillRect(c.img, p.x + p.w - 20, p.y, 18, 9, ramp("#e8f2f6", "#f4fafc"), () => 0.5, 0.05);
  for (let k = 0; k < 3; k++) rect(c.img, p.x + p.w - 18 + k * 5, p.y + 5, 4, 3, YELLOW[4]!);
  rect(c.img, p.x + p.w - 20, p.y, 18, 1, steel[4]!);
}

function urns(c: FCtx, p: Piece): void {
  // tea stand: wooden stand with two steel urns and a pulled-tea mug
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y + 14, p.w, p.h - 14, wood, { zones: c.zones, top: 3 });
  for (let k = 0; k < 2; k++) {
    const ux = p.x + 2 + k * 12;
    box3d(c.img, ux, p.y + 2, 10, 12, STEEL, { zones: c.zones, top: 2 });
    rect(c.img, ux + 8, p.y + 9, 3, 1, STEEL[1]!);
  }
  rect(c.img, p.x + p.w - 6, p.y + 9, 4, 5, CREAM[3]!);
}

function cakeCase(c: FCtx, p: Piece): void {
  box3d(c.img, p.x, p.y + 10, p.w, p.h - 10, WOOD(c.theme), { zones: c.zones, top: 0 });
  fillRect(c.img, p.x, p.y, p.w, 10, ramp("#e6f0f4", "#f6fbfc"), () => 0.5, 0.05);
  for (let k = 0; k < p.w - 6; k += 8) {
    rect(c.img, p.x + 3 + k, p.y + 5, 6, 4, k % 16 ? CREAM[3]! : CLOTH[2]!);
    hline(c.img, p.x + 3 + k, p.x + 8 + k, p.y + 5, k % 16 ? RED[4]! : CREAM[4]!);
  }
  hline(c.img, p.x, p.x + p.w - 1, p.y, STEEL[4]!);
  markRect(c.marks, c.img.width, p.x, p.y, p.w, 10, "light");
}

function riceSack(c: FCtx, p: Piece): void {
  const pal = ramp("#8a7a5a", "#aa9a74", "#c8b890", "#e0d4b0");
  for (let y = p.y; y < p.y + p.h; y++) {
    const bulge = Math.round(Math.sin(((y - p.y) / p.h) * Math.PI) * 2);
    for (let x = p.x - bulge; x < p.x + p.w + bulge; x++) setPx(c.img, x, y, pick(pal, 0.6 - (x - p.x) / (p.w * 3), x, y, 0.2));
  }
  hline(c.img, p.x + 1, p.x + p.w - 2, p.y + 5, GREEN[2]!);
}

function waterJar(c: FCtx, p: Piece): void {
  const pal = ramp("#2a1a10", "#4a2c1a", "#6a4024", "#8a5a34", "#a87a50");
  for (let y = p.y; y < p.y + p.h; y++) {
    const t = (y - p.y) / p.h;
    const r = Math.round((p.w / 2) * (t < 0.15 ? 0.65 : Math.sin(0.4 + t * 2.4)));
    for (let x = -r; x <= r; x++) setPx(c.img, p.x + (p.w >> 1) + x, y, pick(pal, 0.65 - (x + r) / (r * 3 + 1), x, y, 0.12));
  }
  hline(c.img, p.x + 2, p.x + p.w - 3, p.y, pal[4]!);
}

function benchRow(c: FCtx, p: Piece, steel = true): void {
  // row of joined waiting seats on a beam
  const seat = steel ? (c.type === "hospital" ? GREEN : c.type === "bank" ? BLUE : shiftRamp(BLUE, 30)) : WOOD(c.theme);
  const n = Math.max(2, Math.round(p.w / 14));
  const sw = Math.floor(p.w / n);
  hline(c.img, p.x, p.x + p.w - 1, p.y + 12, STEEL[1]!);
  for (let k = 0; k < n; k++) {
    const sx = p.x + k * sw;
    box3d(c.img, sx + 1, p.y, sw - 2, 7, seat, { zones: c.zones, top: 0, side: 0, tone: 0.55 });
    box3d(c.img, sx + 1, p.y + 8, sw - 2, 2, seat, { zones: c.zones, top: 3, side: 0, tone: 0.65 });
  }
  for (const lx of [p.x + 3, p.x + p.w - 5]) { vline(c.img, lx, p.y + 10, p.y + p.h - 1, STEEL[2]!); hline(c.img, lx - 2, lx + 2, p.y + p.h - 1, STEEL[1]!); }
}

function woodBench(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y + 6, p.w, 3, wood, { zones: c.zones, top: 3 });
  for (const lx of [p.x + 3, p.x + p.w - 6]) box3d(c.img, lx, p.y + 9, 3, p.h - 9, wood, { zones: c.zones, top: 0, side: 1, tone: 0.38 });
  hline(c.img, p.x + 3, p.x + p.w - 4, p.y + p.h - 4, wood[1]!);
}

function medicineCab(c: FCtx, p: Piece): void {
  box3d(c.img, p.x, p.y, p.w, p.h, OFFWHITE, { zones: c.zones, top: 0 });
  fillRect(c.img, p.x + 2, p.y + 2, p.w - 4, p.h - 4, ramp("#d8e8ec", "#eef6f8"), () => 0.5, 0.05);
  for (let r = 0; r < 3; r++) { const b = p.y + 3 + Math.round(((p.h - 4) * (r + 1)) / 3) - 1; goodsRow(c, p.x + 3, p.x + p.w - 3, b, r + 40, 6, [GREEN, BLUE, OFFWHITE, YELLOW]); hline(c.img, p.x + 2, p.x + p.w - 3, b, OFFWHITE[1]!); }
  // green cross plate
  rect(c.img, p.x + (p.w >> 1) - 1, p.y - 7, 3, 6, GREEN[3]!);
  rect(c.img, p.x + (p.w >> 1) - 3, p.y - 5, 7, 2, GREEN[3]!);
}

function privacy(c: FCtx, p: Piece): void {
  // ceiling-hung curtain rail with a pleated curtain, half drawn
  const cur = ramp("#5a8a8a", "#7aa8a6", "#9cc4c0", "#c0dcd8");
  hline(c.img, p.x - 2, p.x + p.w + 1, p.y, STEEL[3]!);
  for (const rx of [p.x - 2, p.x + p.w + 1]) for (let y = 86; y < p.y; y++) if (c.zones[y * c.img.width + rx] === Z.wall) setPx(c.img, rx, y, STEEL[2]!);
  for (let y = p.y + 1; y < p.y + p.h; y++) for (let x = p.x; x < p.x + Math.round(p.w * 0.55); x++) {
    setPx(c.img, x, y, pick(cur, 0.5 + ((x - p.x) % 4 < 2 ? 0.12 : -0.1), x, y, 0.08));
    c.zones[y * c.img.width + x] = Z.item;
  }
}

function ivStand(c: FCtx, p: Piece): void {
  vline(c.img, p.x + 3, p.y + 2, p.y + p.h - 2, STEEL[3]!);
  hline(c.img, p.x, p.x + 6, p.y + 2, STEEL[3]!);
  rect(c.img, p.x + 4, p.y + 3, 4, 7, rgb("#e8f4f8"));
  rect(c.img, p.x + 4, p.y + 7, 4, 3, rgb("#c0dcea"));
  vline(c.img, p.x + 6, p.y + 10, p.y + 22, rgb("#c0dcea"));
  hline(c.img, p.x, p.x + 6, p.y + p.h - 1, STEEL[1]!);
}

function wheelchair(c: FCtx, p: Piece): void {
  for (let a = 0; a < 40; a++) {
    const ang = (a / 40) * Math.PI * 2;
    setPx(c.img, Math.round(p.x + 8 + Math.cos(ang) * 7), Math.round(p.y + p.h - 8 + Math.sin(ang) * 7), STEEL[1]!);
  }
  box3d(c.img, p.x + 3, p.y + 9, 14, 3, BLUE, { zones: c.zones, top: 2, side: 0 });
  vline(c.img, p.x + 3, p.y, p.y + 10, STEEL[2]!);
  box3d(c.img, p.x + 3, p.y + 1, 3, 8, BLUE, { zones: c.zones, top: 0, side: 0 });
  ball(c.img, p.x + 17, p.y + p.h - 2, 1, STEEL);
}

function atm(c: FCtx, p: Piece): void {
  const body = ramp("#3a4a5a", "#4a5e72", "#5e7690", "#7a94ac", "#a8bccc");
  box3d(c.img, p.x, p.y, p.w, p.h, body, { zones: c.zones, top: 0 });
  rect(c.img, p.x + 2, p.y + 2, p.w - 4, 4, YELLOW[3]!);
  fillRect(c.img, p.x + 4, p.y + 9, p.w - 8, 8, ramp("#2a6a8a", "#4a8aaa", "#8ac4dc"), (_x, y) => 0.6 - (y - p.y) / 40, 0.1);
  markRect(c.marks, c.img.width, p.x + 2, p.y + 2, p.w - 4, 15, "light");
  for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) setPx(c.img, p.x + 6 + j * 3, p.y + 21 + k * 2, STEEL[4]!);
  rect(c.img, p.x + p.w - 8, p.y + 22, 4, 1, rgb("#101418"));
  rect(c.img, p.x + 3, p.y + 29, p.w - 6, 2, rgb("#101418"));
}

function kiosk(c: FCtx, p: Piece): void {
  box3d(c.img, p.x + 2, p.y + 8, p.w - 4, p.h - 8, OFFWHITE, { zones: c.zones });
  box3d(c.img, p.x, p.y, p.w, 9, OFFWHITE, { zones: c.zones, top: 2 });
  fillRect(c.img, p.x + 2, p.y + 2, p.w - 4, 5, ramp("#2a6a8a", "#5a9aba"), () => 0.5, 0.1);
  markRect(c.marks, c.img.width, p.x + 2, p.y + 2, p.w - 4, 5, "light");
  rect(c.img, p.x + 3, p.y + 12, p.w - 6, 1, rgb("#202020"));
  setPx(c.img, p.x + 4, p.y + 13, WHITE);
}

function postBox(c: FCtx, p: Piece): void {
  box3d(c.img, p.x + 4, p.y + 18, p.w - 8, p.h - 18, STEEL, { zones: c.zones, tone: 0.35 });
  box3d(c.img, p.x, p.y + 2, p.w, 17, RED, { zones: c.zones, top: 2 });
  for (let x = p.x; x < p.x + p.w; x++) setPx(c.img, x, p.y + 1, RED[4]!);
  rect(c.img, p.x + 3, p.y + 6, p.w - 6, 2, rgb("#2a0a08"));
  rect(c.img, p.x + 3, p.y + 11, p.w - 6, 3, CREAM[4]!);
}

function parcels(c: FCtx, p: Piece): void {
  const pal = ramp("#7a5a34", "#9a7448", "#b8905c", "#d0ac78", "#e4c896");
  let y = p.y + p.h;
  let k = 0;
  while (y > p.y + 4) {
    const bw = Math.max(8, p.w - k * 6 - ((hash(k, p.x, 3) * 6) | 0));
    const bh = 6 + ((hash(k, p.y, 2) * 5) | 0);
    const bx = p.x + ((p.w - bw) >> 1) + (k % 2 ? 2 : -1);
    box3d(c.img, bx, y - bh, bw, bh, pal, { zones: c.zones, top: 2 });
    vline(c.img, bx + (bw >> 1), y - bh, y - 1, RED[3]!);
    y -= bh + 2;
    k++;
  }
}

function pigeonholes(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y, p.w, p.h, wood, { zones: c.zones, top: 0 });
  const cols = Math.max(3, Math.round(p.w / 10)), rows = Math.max(3, Math.round((p.h - 8) / 9));
  const cw = (p.w - 4) / cols, rh = (p.h - 10) / rows;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x0 = Math.round(p.x + 2 + k * cw), y0 = Math.round(p.y + 2 + r * rh);
    rect(c.img, x0 + 1, y0 + 1, Math.round(cw) - 1, Math.round(rh) - 1, wood[0]!);
    if (hash(r, k, c.seed) > 0.35) rect(c.img, x0 + 2, y0 + Math.round(rh) - 4, Math.round(cw) - 3, 3, hash(k, r, 4) > 0.5 ? CREAM[4]! : rgb("#d4c4a0"));
  }
}

function scaleStand(c: FCtx, p: Piece): void {
  box3d(c.img, p.x, p.y + p.h - 5, p.w, 5, STEEL, { zones: c.zones, top: 3 });
  vline(c.img, p.x + p.w - 3, p.y, p.y + p.h - 5, STEEL[2]!);
  box3d(c.img, p.x + p.w - 8, p.y, 9, 7, OFFWHITE, { zones: c.zones, top: 0, side: 0 });
  rect(c.img, p.x + p.w - 7, p.y + 2, 6, 3, rgb("#2a4a2a"));
  markRect(c.marks, c.img.width, p.x + p.w - 7, p.y + 2, 6, 3, "light");
}

function rail(c: FCtx, p: Piece): void {
  // clothes rail with hanging garments
  vline(c.img, p.x + 1, p.y, p.y + p.h - 2, STEEL[3]!);
  vline(c.img, p.x + p.w - 2, p.y, p.y + p.h - 2, STEEL[2]!);
  hline(c.img, p.x, p.x + p.w - 1, p.y, STEEL[4]!);
  for (const lx of [p.x + 1, p.x + p.w - 2]) hline(c.img, lx - 3, lx + 3, p.y + p.h - 1, STEEL[1]!);
  const pals = [RED, BLUE, GREEN, CLOTH, YELLOW, shiftRamp(RED, 300)];
  for (let x = p.x + 3; x < p.x + p.w - 6; x += 5) {
    const pal = pals[(hash(x, p.y, c.seed) * pals.length) | 0]!;
    const len = 14 + ((hash(x, 2, c.seed) * 10) | 0);
    setPx(c.img, x + 2, p.y + 1, STEEL[2]!);
    for (let y = p.y + 2; y < p.y + 2 + len; y++) for (let k = 0; k < 5; k++) {
      const shoulder = y < p.y + 4 && (k === 0 || k === 4);
      if (!shoulder) setPx(c.img, x + k, y, pick(pal, 0.55 - k * 0.05 + (k === 0 ? 0.15 : 0), x + k, y, 0.12));
    }
  }
}

function mannequin(c: FCtx, p: Piece): void {
  const cx = p.x + (p.w >> 1);
  hline(c.img, cx - 4, cx + 4, p.y + p.h - 1, STEEL[1]!);
  vline(c.img, cx, p.y + 24, p.y + p.h - 1, STEEL[2]!);
  // torso form wearing a dress (headless dress form)
  const dress = shiftRamp(RED, 330);
  for (let y = p.y + 2; y < p.y + 26; y++) {
    const t = (y - p.y - 2) / 24;
    const hw = Math.round(t < 0.35 ? 4 + t * 3 : t < 0.5 ? 3 : 3 + (t - 0.5) * 10);
    for (let x = cx - hw; x <= cx + hw; x++) setPx(c.img, x, y, pick(dress, 0.6 - (x - cx + hw) / (hw * 5 + 1), x, y, 0.1));
  }
  rect(c.img, cx - 1, p.y, 3, 2, CREAM[2]!);
}

function mirror(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y, p.w, p.h, wood, { zones: c.zones, top: 0, side: 1 });
  fillRect(c.img, p.x + 2, p.y + 2, p.w - 4, p.h - 6, ramp("#a8c0cc", "#c8dce4", "#e8f2f6"), (x, y) => 0.4 + ((x - p.x + (y - p.y)) % 12 < 3 ? 0.4 : 0), 0.05);
}

function foldedShelf(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y, p.w, p.h, wood, { zones: c.zones, top: 0 });
  const cols = Math.max(2, Math.round(p.w / 16)), rows = Math.max(2, Math.round(p.h / 14));
  const pals = [RED, BLUE, GREEN, CLOTH, YELLOW, CREAM];
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x0 = p.x + 2 + Math.round(((p.w - 4) * k) / cols), y0 = p.y + 2 + Math.round(((p.h - 4) * r) / rows);
    const cw = Math.round((p.w - 4) / cols) - 1, ch = Math.round((p.h - 4) / rows) - 1;
    rect(c.img, x0, y0, cw, ch, wood[0]!);
    const pal = pals[(hash(r, k, c.seed) * pals.length) | 0]!;
    for (let s = 0; s < 3; s++) { rect(c.img, x0 + 1, y0 + ch - 3 - s * 3, cw - 2, 2, pal[2 + (s % 2)]!); hline(c.img, x0 + 1, x0 + cw - 2, y0 + ch - 3 - s * 3, pal[4]!); }
  }
}

function fitting(c: FCtx, p: Piece): void {
  privacy(c, { ...p, w: p.w });
  const sign = rgb("#3a2a30");
  rect(c.img, p.x + 2, p.y - 8, 18, 5, sign);
  hline(c.img, p.x + 4, p.x + 17, p.y - 6, CREAM[4]!);
}

function spinner(c: FCtx, p: Piece): void {
  const cx = p.x + (p.w >> 1);
  vline(c.img, cx, p.y, p.y + p.h - 1, STEEL[2]!);
  hline(c.img, cx - 5, cx + 5, p.y + p.h - 1, STEEL[1]!);
  for (let r = 0; r < 4; r++) {
    const y = p.y + 2 + r * 8;
    for (let k = -1; k <= 1; k++) rect(c.img, cx - 6 + (k + 1) * 4, y, 3, 6, [BLUE, RED, YELLOW][(k + 1 + r) % 3]![3]!);
  }
}

function tvSet(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y + 20, p.w, p.h - 20, wood, { zones: c.zones, top: 3 });
  rect(c.img, p.x + 3, p.y + 24, (p.w >> 1) - 4, p.h - 28, wood[1]!);
  rect(c.img, p.x + (p.w >> 1) + 1, p.y + 24, (p.w >> 1) - 4, p.h - 28, wood[1]!);
  const tw = Math.min(p.w - 8, 30);
  const tx = p.x + ((p.w - tw) >> 1);
  box3d(c.img, tx, p.y, tw, 17, ramp("#121418", "#1c2026", "#2a3038"), { zones: c.zones, top: 0, side: 1 });
  fillRect(c.img, tx + 1, p.y + 1, tw - 2, 14, ramp("#284a6a", "#3a6a8a", "#6aa0c0"), (x, y) => 0.3 + ((x + y) % 9 < 2 ? 0.3 : 0) + (p.y + 14 - y) / 50, 0.1);
  markRect(c.marks, c.img.width, tx + 1, p.y + 1, tw - 2, 14, "light");
  rect(c.img, tx + (tw >> 1) - 3, p.y + 17, 6, 3, rgb("#22262c"));
}

function lowTable(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y, p.w, 3, wood, { zones: c.zones, top: 4 });
  for (const lx of [p.x + 2, p.x + p.w - 5]) box3d(c.img, lx, p.y + 3, 3, p.h - 3, wood, { zones: c.zones, top: 0, side: 0, tone: 0.38 });
  // tea set
  rect(c.img, p.x + (p.w >> 1) - 5, p.y - 4, 5, 4, CREAM[3]!);
  rect(c.img, p.x + (p.w >> 1) + 2, p.y - 3, 3, 3, CREAM[2]!);
}

function cushions(c: FCtx, p: Piece): void {
  // triangle "axe" pillows (หมอนขวาน) on the floor mat
  for (let k = 0; k < p.w; k += 16) {
    const x0 = p.x + k;
    for (let y = 0; y < p.h; y++) for (let x = 0; x < 13; x++) {
      if (x < 13 - Math.round((y / p.h) * 4) && x >= Math.round(((p.h - y) / p.h) * 0)) {
        const pal = k % 32 ? RED : shiftRamp(YELLOW, 0);
        setPx(c.img, x0 + x, p.y + y, pick(pal, 0.55 + ((x >> 1) % 2) * 0.12 - y * 0.02, x0 + x, p.y + y, 0.08));
      }
    }
    hline(c.img, x0, x0 + 11, p.y, YELLOW[4]!);
  }
}

function fan(c: FCtx, p: Piece): void {
  // standing fan
  const cx = p.x + (p.w >> 1);
  hline(c.img, cx - 5, cx + 5, p.y + p.h - 1, OFFWHITE[1]!);
  hline(c.img, cx - 4, cx + 4, p.y + p.h - 2, OFFWHITE[2]!);
  vline(c.img, cx, p.y + 12, p.y + p.h - 2, OFFWHITE[3]!);
  for (let a = 0; a < 48; a++) {
    const ang = (a / 48) * Math.PI * 2;
    setPx(c.img, Math.round(cx + Math.cos(ang) * 6), Math.round(p.y + 6 + Math.sin(ang) * 6), BLUE[3]!);
  }
  for (let k = -4; k <= 4; k++) { setPx(c.img, cx + k, p.y + 6, BLUE[4]!); setPx(c.img, cx, p.y + 6 + k, BLUE[4]!); }
  ball(c.img, cx, p.y + 6, 1, OFFWHITE);
}

function kitchenRun(c: FCtx, p: Piece, stilt: boolean): void {
  const wood = WOOD(c.theme);
  const top = stilt ? wood : ramp("#8a8a86", "#aaaaa4", "#c8c8c0", "#e2e2da", "#f2f2ec");
  box3d(c.img, p.x, p.y, p.w, p.h, wood, { zones: c.zones, top: 4, topPal: top });
  const n = Math.max(2, Math.round(p.w / 22));
  for (let k = 1; k < n; k++) vline(c.img, p.x + Math.round((p.w * k) / n), p.y + 2, p.y + p.h - 3, wood[1]!);
  for (let k = 0; k < n; k++) setPx(c.img, p.x + Math.round((p.w * (k + 0.5)) / n), p.y + 5, YELLOW[3]!);
  // sink + tap on the left, gas ring + pot on the right
  rect(c.img, p.x + 8, p.y - 2, 16, 2, STEEL[1]!);
  vline(c.img, p.x + 16, p.y - 8, p.y - 3, STEEL[3]!);
  hline(c.img, p.x + 16, p.x + 20, p.y - 8, STEEL[3]!);
  box3d(c.img, p.x + p.w - 30, p.y - 4, 22, 3, ramp("#1e1e1e", "#2e2e2e", "#4a4a4a"), { zones: c.zones, top: 0, side: 0 });
  box3d(c.img, p.x + p.w - 26, p.y - 13, 12, 9, STEEL, { zones: c.zones, top: 2, side: 0 });
  // rice cooker + dish rack
  box3d(c.img, p.x + 30, p.y - 9, 10, 9, OFFWHITE, { zones: c.zones, top: 2, side: 0 });
  for (let k = 0; k < 4; k++) vline(c.img, p.x + 46 + k * 3, p.y - 8, p.y - 1, CREAM[3 + (k % 2)]!);
  markRect(c.marks, c.img.width, p.x, p.y - 14, p.w, 16, "interior");
}

function wallCabinets(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y, p.w, p.h, wood, { zones: c.zones, top: 0 });
  const n = Math.max(2, Math.round(p.w / 20));
  for (let k = 1; k < n; k++) vline(c.img, p.x + Math.round((p.w * k) / n), p.y + 1, p.y + p.h - 2, wood[1]!);
  for (let k = 0; k < n; k++) setPx(c.img, p.x + Math.round((p.w * (k + 0.5)) / n), p.y + p.h - 4, YELLOW[3]!);
  // under-cabinet shadow on the wall
  for (let k = 0; k < 4; k++) for (let x = p.x; x < p.x + p.w; x++) if (c.zones[(p.y + p.h + k) * c.img.width + x] === Z.wall) shadePx(c.img, x, p.y + p.h + k, 0.75 + k * 0.06);
}

function fridge(c: FCtx, p: Piece): void {
  const pal = p.variant % 2 ? OFFWHITE : ramp("#7a9aa4", "#9ab8c0", "#bcd4da", "#dceaee", "#f0f6f8");
  box3d(c.img, p.x, p.y, p.w, p.h, pal, { zones: c.zones, top: 0 });
  hline(c.img, p.x + 1, p.x + p.w - 2, p.y + 13, pal[1]!);
  vline(c.img, p.x + p.w - 4, p.y + 4, p.y + 10, STEEL[3]!);
  vline(c.img, p.x + p.w - 4, p.y + 16, p.y + 26, STEEL[3]!);
  rect(c.img, p.x + 3, p.y + 18, 3, 3, RED[3]!); // magnet
}

function stoveCharcoal(c: FCtx, p: Piece): void {
  // clay charcoal stove (เตาถ่าน) on the floor with a pot
  for (let y = p.y + 6; y < p.y + p.h; y++) {
    const r = Math.round(p.w / 2 - (y - p.y - 6) * 0.15);
    for (let x = -r; x <= r; x++) setPx(c.img, p.x + (p.w >> 1) + x, y, pick(TERRACOTTA, 0.6 - (x + r) / (r * 4 + 1), x, y, 0.15));
  }
  rect(c.img, p.x + (p.w >> 1) - 2, p.y + p.h - 6, 4, 3, rgb("#e06020"));
  markRect(c.marks, c.img.width, p.x + (p.w >> 1) - 2, p.y + p.h - 6, 4, 3, "light");
  box3d(c.img, p.x + 1, p.y, p.w - 2, 6, ramp("#1e1e1e", "#3a3a3a", "#5a5a5a"), { zones: c.zones, top: 2, side: 0 });
}

function wardrobe(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y, p.w, p.h, wood, { zones: c.zones, top: 0 });
  vline(c.img, p.x + (p.w >> 1), p.y + 3, p.y + p.h - 5, wood[1]!);
  rect(c.img, p.x + 3, p.y + 4, (p.w >> 1) - 5, p.h - 12, wood[3]!);
  fillRect(c.img, p.x + (p.w >> 1) + 2, p.y + 4, (p.w >> 1) - 5, p.h - 12, ramp("#a8c0cc", "#c8dce4", "#e8f2f6"), (x, y) => 0.4 + ((x + y) % 12 < 3 ? 0.4 : 0), 0.05);
  setPx(c.img, p.x + (p.w >> 1) - 2, p.y + (p.h >> 1), YELLOW[3]!);
  setPx(c.img, p.x + (p.w >> 1) + 1, p.y + (p.h >> 1), YELLOW[3]!);
  hline(c.img, p.x, p.x + p.w - 1, p.y + p.h - 4, wood[1]!);
}

function dresser(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y + 16, p.w, p.h - 16, wood, { zones: c.zones, top: 3 });
  for (let k = 0; k < 2; k++) { hline(c.img, p.x + 2, p.x + p.w - 3, p.y + 21 + k * 5, wood[1]!); setPx(c.img, p.x + (p.w >> 1), p.y + 19 + k * 5, YELLOW[3]!); }
  // oval mirror on the wall above
  for (let y = p.y; y < p.y + 13; y++) for (let x = p.x + 6; x < p.x + p.w - 6; x++) {
    const nx = (x - (p.x + p.w / 2)) / ((p.w - 12) / 2), ny = (y - (p.y + 6.5)) / 6.5;
    const d = nx * nx + ny * ny;
    if (d <= 1) setPx(c.img, x, y, d > 0.7 ? wood[3]! : pick(GLASS, 0.6 + ((x + y) % 9 < 2 ? 0.3 : 0), x, y, 0.05));
  }
  rect(c.img, p.x + 4, p.y + 12, 3, 4, CLOTH[3]!);
  rect(c.img, p.x + p.w - 8, p.y + 13, 2, 3, BLUE[3]!);
}

function nightstand(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y + 12, p.w, p.h - 12, wood, { zones: c.zones, top: 3 });
  hline(c.img, p.x + 2, p.x + p.w - 3, p.y + 17, wood[1]!);
  // lamp
  vline(c.img, p.x + (p.w >> 1), p.y + 5, p.y + 10, STEEL[2]!);
  for (let r = 0; r < 5; r++) hline(c.img, p.x + (p.w >> 1) - 2 - (r >> 1), p.x + (p.w >> 1) + 2 + (r >> 1), p.y + r, CREAM[3 + (r === 0 ? 1 : 0)]!);
  markRect(c.marks, c.img.width, p.x, p.y, p.w, 6, "light");
  lightPool(c.img, c.zones, p.x + p.w / 2, p.y + 2, 22, 16, 0.12, [Z.wall]);
}

function mosquitoNet(c: FCtx, p: Piece): void {
  // floor mattress under a white net tied up at the top (Thai house bedroom)
  const mattY = p.y + p.h - 6;
  box3d(c.img, p.x, mattY, p.w, 5, shiftRamp(RED, 10).map((v) => mix(v, [240, 230, 210], 0.35)) as Rgb[], { zones: c.zones, top: 4 });
  box3d(c.img, p.x + 4, mattY - 4, 14, 3, CREAM, { zones: c.zones, top: 2, side: 0 });
  for (let y = p.y; y < mattY - 1; y++) for (let x = p.x - 2; x < p.x + p.w + 2; x++) {
    const t = (y - p.y) / (mattY - p.y);
    const inside = x > p.x - 2 + (1 - t) * 6 && x < p.x + p.w + 2 - (1 - t) * 6;
    if (!inside) continue;
    if ((x + y) % 3 === 0 || y === p.y || x === Math.round(p.x - 2 + (1 - t) * 6) + 1) {
      const q = c.img.data;
      const i = (y * c.img.width + x) * 4;
      q[i] = Math.round(q[i]! * 0.5 + 125); q[i + 1] = Math.round(q[i + 1]! * 0.5 + 124); q[i + 2] = Math.round(q[i + 2]! * 0.5 + 120);
    }
  }
}

function homeShelf(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y, p.w, p.h, wood, { zones: c.zones, top: 0 });
  const inner = wood.map((v) => mix(v, [20, 16, 12], 0.5)) as Rgb[];
  fillRect(c.img, p.x + 2, p.y + 2, p.w - 4, p.h - 6, inner, () => 0.45, 0.1);
  const rows = Math.max(2, Math.round((p.h - 6) / 12));
  for (let r = 1; r <= rows; r++) {
    const b = p.y + 2 + Math.round(((p.h - 6) * r) / rows) - 1;
    if (r === 1 && c.type === "house_chinese") {
      // family photos (portraits), not an altar
      for (let k = 0; k < 3; k++) photo(c, p.x + 4 + k * 10, b - 10, 8, 9, k);
    } else goodsRow(c, p.x + 3, p.x + p.w - 3, b, r + p.x, 9, [CLOTH, CREAM, BLUE, RED, GREEN]);
    hline(c.img, p.x + 2, p.x + p.w - 3, b, wood[3]!);
  }
}

function rug(c: FCtx, p: Piece, pal: Rgb[]): void {
  // a rug lying on the floor plane: trapezoid getting wider toward the front
  const y0 = p.y, y1 = p.y + p.h;
  for (let y = y0; y < y1; y++) {
    const t = (y - y0) / Math.max(1, y1 - y0);
    const spread = Math.round(((p.x + p.w / 2 - VP_X) / VP_X) * 4 * t);
    const x0 = p.x - Math.round(t * 2) + spread, x1 = p.x + p.w + Math.round(t * 2) + spread;
    for (let x = x0; x < x1; x++) {
      const border = y === y0 || y === y1 - 1 || x - x0 < 3 || x1 - x <= 3;
      const pat = ((x >> 2) + (y >> 1)) % 4 === 0;
      setPx(c.img, x, y, border ? pal[1]! : pick(pal, pat ? 0.72 : 0.52, x, y, 0.1));
    }
  }
}

// ---- wall-hung ----
function photo(c: FCtx, x: number, y: number, w: number, h: number, v: number): void {
  const wood = WOOD(c.theme);
  rect(c.img, x, y, w, h, wood[1]!);
  rect(c.img, x + 1, y + 1, w - 2, h - 2, mix(CREAM[2]!, BLUE[4]!, 0.15 * (v % 3)));
  const cx = x + (w >> 1);
  ball(c.img, cx, y + 3 + (h >> 3), Math.max(1, (w >> 2) - 1), CLOTH);
  rect(c.img, cx - (w >> 2), y + h - 1 - Math.max(2, h >> 2), Math.max(2, w >> 1), Math.max(2, h >> 2), shiftRamp(BLUE, v * 40)[2]!);
  for (let k = 1; k <= 2; k++) shadePx(c.img, x + w - 1 + k, y + k + 1, 0.82);
}

function poster(c: FCtx, p: Piece): void {
  const pals = [GREEN, BLUE, YELLOW, RED];
  const pal = pals[p.variant % pals.length]!;
  rect(c.img, p.x, p.y, p.w, p.h, CREAM[4]!);
  rect(c.img, p.x + 1, p.y + 1, p.w - 2, Math.round(p.h * 0.45), pal[3]!);
  ball(c.img, p.x + (p.w >> 1), p.y + Math.round(p.h * 0.25), Math.max(2, p.w >> 3), WHITE ? CREAM : pal);
  for (let k = 0; k < 3; k++) hline(c.img, p.x + 2, p.x + p.w - 3 - (k % 2) * 4, p.y + Math.round(p.h * 0.58) + k * 3, pal[1]!);
  for (let yy = p.y + 1; yy <= p.y + p.h; yy++) shadePx(c.img, p.x + p.w, yy, 0.82);
  hline(c.img, p.x + 1, p.x + p.w, p.y + p.h, mix(CREAM[0]!, CREAM[1]!, 0.5));
}

function calendar(c: FCtx, p: Piece): void {
  rect(c.img, p.x, p.y, p.w, p.h, WHITE);
  rect(c.img, p.x, p.y, p.w, Math.round(p.h * 0.45), shiftRamp(RED, p.variant * 20)[3]!);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) setPx(c.img, p.x + 2 + k * 3, p.y + Math.round(p.h * 0.55) + r * 3, STEEL[1]!);
  vline(c.img, p.x + (p.w >> 1), p.y - 2, p.y, STEEL[1]!);
  for (let yy = p.y + 1; yy <= p.y + p.h; yy++) shadePx(c.img, p.x + p.w, yy, 0.85);
}

function noticeBoard(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  rect(c.img, p.x, p.y, p.w, p.h, wood[2]!);
  fillRect(c.img, p.x + 2, p.y + 2, p.w - 4, p.h - 4, ramp("#9a7a4a", "#b8945c", "#c8a46c"), () => 0.5, 0.25);
  for (let k = 0; k < 6; k++) {
    const nx = p.x + 3 + ((hash(k, p.x, 1) * (p.w - 12)) | 0), ny = p.y + 3 + ((hash(k, p.y, 2) * (p.h - 12)) | 0);
    rect(c.img, nx, ny, 7, 8, [WHITE, CREAM[4]!, YELLOW[5]!, BLUE[5]!][k % 4]!);
    hline(c.img, nx + 1, nx + 5, ny + 3, STEEL[2]!);
    setPx(c.img, nx + 3, ny, RED[3]!);
  }
  for (let yy = p.y + 2; yy <= p.y + p.h + 1; yy++) { shadePx(c.img, p.x + p.w, yy, 0.8); shadePx(c.img, p.x + p.w + 1, yy, 0.9); }
}

function whiteboard(c: FCtx, p: Piece): void {
  rect(c.img, p.x, p.y, p.w, p.h, STEEL[3]!);
  fillRect(c.img, p.x + 1, p.y + 1, p.w - 2, p.h - 2, ramp("#e8ecee", "#f6f8f8"), () => 0.5, 0.05);
  for (let k = 0; k < 4; k++) hline(c.img, p.x + 4, p.x + 4 + ((hash(k, p.x, 7) * (p.w - 10)) | 0), p.y + 4 + k * 4, k % 2 ? BLUE[2]! : RED[2]!);
  hline(c.img, p.x + 2, p.x + p.w - 3, p.y + p.h, STEEL[2]!);
  for (let yy = p.y + 1; yy <= p.y + p.h; yy++) shadePx(c.img, p.x + p.w, yy, 0.82);
}

function queueDisplay(c: FCtx, p: Piece): void {
  rect(c.img, p.x, p.y, p.w, p.h, rgb("#141618"));
  rect(c.img, p.x + 2, p.y + 2, p.w - 4, p.h - 4, rgb("#2a0806"));
  for (let k = 0; k < 3; k++) {
    const dx = p.x + 4 + k * 6;
    for (const [ox, oy] of [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2], [2, 3], [2, 4], [1, 4], [0, 4]] as const) setPx(c.img, dx + ox, p.y + 3 + oy, rgb("#ff5a3a"));
  }
  markRect(c.marks, c.img.width, p.x + 2, p.y + 2, p.w - 4, p.h - 4, "light");
  vline(c.img, p.x + 3, p.y - 4, p.y - 1, STEEL[2]!);
  vline(c.img, p.x + p.w - 4, p.y - 4, p.y - 1, STEEL[2]!);
}

function menuBoard(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  rect(c.img, p.x, p.y, p.w, p.h, wood[1]!);
  fillRect(c.img, p.x + 2, p.y + 2, p.w - 4, p.h - 4, ramp("#1e2a24", "#26342c", "#2e3e34"), () => 0.5, 0.15);
  for (let k = 0; k < Math.floor((p.h - 6) / 4); k++) {
    hline(c.img, p.x + 4, p.x + 4 + 8 + ((hash(k, p.x, 2) * (p.w - 24)) | 0), p.y + 4 + k * 4, CREAM[4]!);
    hline(c.img, p.x + p.w - 9, p.x + p.w - 5, p.y + 4 + k * 4, YELLOW[4]!);
  }
  for (let yy = p.y + 2; yy <= p.y + p.h + 1; yy++) shadePx(c.img, p.x + p.w, yy, 0.8);
}

function vaultDoor(c: FCtx, p: Piece): void {
  const cx = p.x + (p.w >> 1), cy = p.y + (p.h >> 1), r = Math.min(p.w, p.h) >> 1;
  rect(c.img, p.x, p.y, p.w, p.h, STEEL[1]!);
  ball(c.img, cx, cy, r - 2, STEEL);
  ball(c.img, cx, cy, r - 7, ramp("#6a747c", "#8a949c", "#aab4bc", "#c8d0d6"));
  for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * Math.PI * 2;
    for (let k = 2; k < r - 8; k++) setPx(c.img, Math.round(cx + Math.cos(ang) * k), Math.round(cy + Math.sin(ang) * k), STEEL[4]!);
  }
  ball(c.img, cx, cy, 2, YELLOW);
}

function wallShelf(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y + p.h - 3, p.w, 3, wood, { zones: c.zones, top: 0 });
  goodsRow(c, p.x + 2, p.x + p.w - 2, p.y + p.h - 3, p.x, p.h - 4, c.type === "cafe" ? [CREAM, CLOTH, GREEN] : undefined);
  for (const bx of [p.x + 3, p.x + p.w - 5]) { setPx(c.img, bx, p.y + p.h, wood[1]!); setPx(c.img, bx, p.y + p.h + 1, wood[1]!); }
  for (let x = p.x; x < p.x + p.w; x++) for (let k = 0; k < 3; k++) if (c.zones[(p.y + p.h + k) * c.img.width + x] === Z.wall) shadePx(c.img, x, p.y + p.h + k, 0.8 + k * 0.06);
}

function wallFan(c: FCtx, p: Piece): void {
  const cx = p.x + (p.w >> 1);
  rect(c.img, cx - 2, p.y + p.h - 4, 4, 4, OFFWHITE[2]!);
  for (let a = 0; a < 40; a++) {
    const ang = (a / 40) * Math.PI * 2;
    setPx(c.img, Math.round(cx + Math.cos(ang) * 6), Math.round(p.y + 6 + Math.sin(ang) * 6), OFFWHITE[3]!);
  }
  for (let k = -4; k <= 4; k++) setPx(c.img, cx + k, p.y + 6 + (k >> 2), BLUE[3]!);
  ball(c.img, cx, p.y + 6, 1, OFFWHITE);
}

function mapBoard(c: FCtx, p: Piece): void {
  rect(c.img, p.x, p.y, p.w, p.h, WOOD(c.theme)[1]!);
  fillRect(c.img, p.x + 2, p.y + 2, p.w - 4, p.h - 4, ramp("#7aa8c8", "#9ac0d8"), () => 0.5, 0.1);
  for (let y = p.y + 3; y < p.y + p.h - 3; y++) for (let x = p.x + 3; x < p.x + p.w - 3; x++) {
    if (hash(x >> 2, y >> 2, 31) > 0.45) setPx(c.img, x, y, pick(GREEN, 0.6 + hash(x >> 3, y >> 3, 3) * 0.3, x, y, 0.1));
  }
  for (let k = 0; k < 4; k++) setPx(c.img, p.x + 6 + ((hash(k, 1, 2) * (p.w - 12)) | 0), p.y + 5 + ((hash(k, 2, 2) * (p.h - 10)) | 0), RED[3]!);
  for (let yy = p.y + 2; yy <= p.y + p.h + 1; yy++) shadePx(c.img, p.x + p.w, yy, 0.8);
}

export function isWallPiece(id: string): boolean {
  return ["poster", "calendar", "notice", "photo", "clock", "whiteboard", "queue", "menu", "vault", "wallshelf", "wallfan", "map", "medicine", "wallcab", "pigeon_wall"].includes(id) || DSK11_WALL.has(id);
}

export function drawPiece(c: FCtx, p: Piece): void {
  const th = c.theme;
  const floor = p.d >= 0;
  const base = p.y + p.h;
  const stilt = c.type === "house_thai" || c.type === "house_teal" || c.type === "house_kampung";
  const noShadow = new Set(["rug", "privacy", "fitting", "mat"]);
  if (floor && !noShadow.has(p.id)) {
    if (p.h > 26 && p.d <= 3) wallShadow(c.img, c.zones, p.x, p.y, p.w, base - 1, 3, 0.16);
    contactShadow(c.img, p.x, p.w, base, p.id === "plant" || p.id === "fan" || p.id === "iv" || p.id === "rail" || p.id === "mannequin" || p.id === "spinner" ? 0.6 : 1, c.zones);
  } else if (!floor && p.id !== "clock") {
    // a soft drop shadow for anything hung on the wall
    for (let yy = p.y + 2; yy <= p.y + p.h + 1; yy++) for (let k = 1; k <= 2; k++) if (c.zones[yy * c.img.width + p.x + p.w - 1 + k] === Z.wall) shadePx(c.img, p.x + p.w - 1 + k, yy, 0.86 + k * 0.04);
  }
  switch (p.id) {
    case "shelfgoods": case "papershelf": shelfUnit(c, p); break;
    case "vitrine": vitrine(c, p); break;
    case "case": glassCase(c, p); break;
    case "safe": safe(c, p); break;
    case "table": table(c, p, WOOD(th), c.type === "noodle" ? undefined : undefined); break;
    case "cafetable": table(c, p, STEEL, ramp("#c8b8a0", "#e0d4c0", "#f0e8dc", "#faf6ee")); break;
    case "diningtable": table(c, p, WOOD(th)); break;
    case "stool": stool(c, p); break;
    case "chair": chair(c, p, WOOD(th), p.variant % 2 ? 1 : -1); break;
    case "rattan": chair(c, p, ramp("#7a5a2a", "#a07a3a", "#c49a50", "#dcb870", "#ecd49a"), p.variant % 2 ? 1 : -1); break;
    case "sofa": sofa(c, p, c.type === "house_kampung" ? shiftRamp(GREEN, 0) : shiftRamp(CLOTH, th.hue), c.type === "house_kampung"); break;
    case "cabinet": cabinet(c, p, true); break;
    case "plant": plant(c, p); break;
    case "bed": bed(c, p, c.type === "hospital" ? ramp("#7aa8c0", "#9ac4d8", "#c0dcec", "#e0f0f8") : shiftRamp(CLOTH, th.hue + 180), c.type === "hospital"); break;
    case "net": mosquitoNet(c, p); break;
    case "desk": desk(c, p, true); break;
    case "filing": filing(c, p); break;
    case "lockers": lockers(c, p); break;
    case "watercooler": watercooler(c, p); break;
    case "copier": copier(c, p); break;
    case "cooler": cooler(c, p); break;
    case "cart": noodleCart(c, p); break;
    case "roticart": rotiCart(c, p); break;
    case "urn": urns(c, p); break;
    case "cake": cakeCase(c, p); break;
    case "sack": riceSack(c, p); break;
    case "jar": waterJar(c, p); break;
    case "bench": c.type === "hospital" || c.type === "bank" || c.type === "district" || c.type === "post" || c.type === "police" ? benchRow(c, p, true) : woodBench(c, p); break;
    case "woodbench": woodBench(c, p); break;
    case "medicine": medicineCab(c, p); break;
    case "privacy": privacy(c, p); break;
    case "iv": ivStand(c, p); break;
    case "wheelchair": wheelchair(c, p); break;
    case "atm": atm(c, p); break;
    case "kiosk": kiosk(c, p); break;
    case "postbox": postBox(c, p); break;
    case "parcel": parcels(c, p); break;
    case "pigeon": pigeonholes(c, p); break;
    case "scale": scaleStand(c, p); break;
    case "rail": rail(c, p); break;
    case "mannequin": mannequin(c, p); break;
    case "mirror": mirror(c, p); break;
    case "folded": foldedShelf(c, p); break;
    case "fitting": fitting(c, p); break;
    case "spinner": spinner(c, p); break;
    case "tv": tvSet(c, p); break;
    case "lowtable": lowTable(c, p); break;
    case "cushion": cushions(c, p); break;
    case "fan": fan(c, p); break;
    case "kitchen": kitchenRun(c, p, stilt); break;
    case "wallcab": wallCabinets(c, p); break;
    case "fridge": fridge(c, p); break;
    case "stove": stoveCharcoal(c, p); break;
    case "wardrobe": wardrobe(c, p); break;
    case "dresser": dresser(c, p); break;
    case "nightstand": nightstand(c, p); break;
    case "homeshelf": homeShelf(c, p); break;
    case "rug": rug(c, p, c.type === "house_kampung" || c.type === "house_teal" ? shiftRamp(RED, 0) : shiftRamp(CLOTH, th.hue + 30)); break;
    case "mat": rug(c, p, ramp("#8a6234", "#b08248", "#c89a60", "#d8b078", "#e8c890")); break;
    case "photo": photo(c, p.x, p.y, p.w, p.h, p.variant); break;
    case "poster": poster(c, p); break;
    case "calendar": calendar(c, p); break;
    case "notice": noticeBoard(c, p); break;
    case "whiteboard": whiteboard(c, p); break;
    case "queue": queueDisplay(c, p); break;
    case "menu": menuBoard(c, p); break;
    case "vault": vaultDoor(c, p); break;
    case "wallshelf": wallShelf(c, p); break;
    case "wallfan": wallFan(c, p); break;
    case "map": mapBoard(c, p); break;
    case "wallcabinet": wallCabinets(c, p); break;
    case "clock": wallClock(c.img, p.x + (p.w >> 1), p.y + (p.h >> 1), p.w >> 1); break;
    default: if (!dsk11Draw(c, p)) box3d(c.img, p.x, p.y, p.w, p.h, CONCRETE, { zones: c.zones });
  }
  void mark;
}
