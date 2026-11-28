/**
 * Seeded interior generator: a painted shell (walls, floor, windows, lights, door)
 * plus a per-room-type furniture library. Same type + seed is always the same room.
 */
import { DEFAULT_SIZE, ROOM_INFO, counterPartIdFor, partIdFor, sceneIdFor } from "../shared/catalog.js";
import type { CounterMeta, DoorMeta, GenerateOptions, InteriorDoc, PlacedProp, RgbaImage, RoomType } from "../shared/types.js";
import {
  BLUE, CLOTH, CONCRETE, CREAM, GREEN, GLASS, RED, STEEL, TEAK, WHITE, YELLOW,
  applyNight, ball, bevel, boardScaled, createImage, createMarks, doorway, fillRect, goods,
  groundShadow, hash, hline, markRect, mix, mulberry32, oval, pick, rect, rgb, ramp, seedHash,
  selOutline, setPx, shadeRamp, shiftRamp, shelf, tubeLight,
  vline, wallClock, windowPane, type Rgb,
} from "./paint.js";
import type { ThaiSignKey } from "./thaiSignText.js";
import { DOOR_TOP, DOOR_W, DOOR_X, FLOOR_H, DADO_H, houseRoomKind, themeFor, type FloorMat, type RoomTheme, type WallPat } from "./theme.js";
export { houseRoomKind } from "./theme.js";

export interface GeneratedInterior {
  doc: InteriorDoc;
  wall: RgbaImage;
  wallNight: RgbaImage;
  counter?: RgbaImage;
  counterNight?: RgbaImage;
}

function doorMeta(side: "left" | "right", width: number): DoorMeta {
  const x = side === "left" ? DOOR_X : width - DOOR_X - DOOR_W;
  return { x, w: DOOR_W, side, kind: "exit" };
}

function paintPattern(img: RgbaImage, x0: number, y0: number, x1: number, y1: number, pal: Rgb[], pattern: WallPat, seed: number): void {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    let t = 0.55 + (hash(x >> 3, y >> 3, seed) - 0.5) * 0.08;
    if (pattern === "stripe" && (x % 10 < 2)) t -= 0.1;
    if (pattern === "paper" && ((x + y * 3) % 11 === 0)) t += 0.08;
    if (pattern === "speckle" && hash(x, y, seed + 9) > 0.93) t -= 0.18;
    if (pattern === "plank") {
      const row = (y / 7) | 0;
      t = 0.45 + hash(x >> 5, row, seed) * 0.25;
      if (y % 7 === 0) t -= 0.2;
    }
    if (pattern === "batik") {
      const m = ((x >> 2) + (y >> 2)) % 4;
      if (m === 0 || ((x ^ y) & 7) === 0) t -= 0.12;
    }
    if (pattern === "tile" && (x % 14 === 0 || y % 14 === 0)) t -= 0.16;
    setPx(img, x, y, pick(pal, t, x, y, pattern === "plank" ? 0.2 : 0.32));
  }
}

function paintFloor(img: RgbaImage, mat: FloorMat, seed: number, hue: number): void {
  const { width: IW, height: IH } = img;
  const y0 = IH - FLOOR_H;
  if (mat === "brick") {
    const pal = shiftRamp(ramp("#3a2418", "#5a3824", "#7a4e30", "#9a6440", "#b87e54"), hue * 0.2);
    for (let y = y0; y < IH; y++) for (let x = 0; x < IW; x++) {
      const row = ((y - y0) / 6) | 0;
      const off = (row % 2) * 8;
      const grout = (x + off) % 16 === 0 || (y - y0) % 6 === 0;
      setPx(img, x, y, grout ? pal[0]! : pick(pal, 0.5 + hash((x + off) >> 4, row, seed) * 0.2, x, y, 0.25));
    }
  } else if (mat === "teak") {
    const pal = shiftRamp(TEAK, hue * 0.3);
    for (let y = y0; y < IH; y++) for (let x = 0; x < IW; x++) {
      const board = (x / 22) | 0;
      setPx(img, x, y, (x % 22 === 0 || y === y0) ? pal[1]! : pick(pal, 0.5 + hash(board, y, seed) * 0.2, x, y, 0.22));
    }
  } else if (mat === "tile") {
    const pal = shiftRamp(ramp("#6a726c", "#8a928c", "#a8b0aa", "#c8d0ca", "#e0e6e2"), hue * 0.2);
    for (let y = y0; y < IH; y++) for (let x = 0; x < IW; x++) {
      const grout = x % 12 === 0 || (y - y0) % 9 === 0;
      setPx(img, x, y, grout ? pal[1]! : pick(pal, 0.55 + (((x / 12) | 0) % 2) * 0.1, x, y, 0.2));
    }
  } else if (mat === "mat") {
    const pal = shiftRamp(ramp("#6a4a28", "#8a6234", "#b08248", "#c89a60", "#d8b078"), hue * 0.25);
    for (let y = y0; y < IH; y++) for (let x = 0; x < IW; x++) {
      const weave = ((x + y) % 2 === 0);
      setPx(img, x, y, pick(pal, weave ? 0.45 : 0.65, x, y, 0.2));
    }
  } else if (mat === "concrete") {
    const pal = shiftRamp(CONCRETE, hue * 0.15);
    fillRect(img, 0, y0, IW, FLOOR_H, pal, () => 0.5, 0.35);
    hline(img, 0, IW - 1, y0, pal[1]!);
  } else {
    const pal = shiftRamp(ramp("#5a5850", "#7a766c", "#9a9488", "#b8b0a4", "#d0c8bc"), hue * 0.2);
    fillRect(img, 0, y0, IW, FLOOR_H, pal, (_x, y) => 0.45 + (y - y0) / 40, 0.25);
    hline(img, 0, IW - 1, y0, pal[1]!);
  }
}

function backDoor(img: RgbaImage, x: number, y: number, w: number, h: number, pal: Rgb[] = TEAK): void {
  bevel(img, x, y, w, h, pal, 2);
  rect(img, x + 3, y + 4, w - 6, Math.floor(h * 0.42) - 4, pal[3]!);
  rect(img, x + 3, y + Math.floor(h * 0.48), w - 6, Math.floor(h * 0.42), pal[2]!);
  rect(img, x + w - 8, y + (h >> 1) - 1, 4, 3, YELLOW[3]!);
}

function innerWindow(img: RgbaImage, x: number, y: number, w: number, h: number): void {
  bevel(img, x, y, w, h, TEAK, 2);
  const inner = ramp("#2a241c", "#3a3228", "#4a4234", "#5a5244");
  for (let yy = y + 2; yy < y + h - 2; yy++) for (let xx = x + 2; xx < x + w - 2; xx++) {
    const mull = xx === x + (w >> 1) || yy === y + (h >> 1);
    setPx(img, xx, yy, mull ? TEAK[1]! : pick(inner, 0.4 + hash(xx >> 2, yy >> 2, 6) * 0.3, xx, yy, 0.25));
  }
  hline(img, x + 4, x + w - 5, y + h - 10, TEAK[2]!);
}

function goodsOnShelf(img: RgbaImage, x0: number, x1: number, y: number, seed: number, rowH: number, type: RoomType): void {
  const pals: Rgb[][] = type === "gold" ? [YELLOW, RED, CREAM]
    : type === "hospital" ? [GREEN, BLUE, STEEL, CREAM]
    : type === "post" ? [CREAM, RED, YELLOW, CLOTH]
    : type === "stationery" ? [BLUE, YELLOW, RED, GREEN, CREAM]
    : type === "clothes" ? [RED, BLUE, GREEN, CLOTH, YELLOW]
    : type === "cafe" || type === "roti" || type === "noodle" ? [RED, YELLOW, GREEN, CLOTH, CREAM]
    : [RED, YELLOW, GREEN, BLUE, CLOTH, STEEL];
  let x = x0;
  let i = 0;
  while (x < x1 - 4) {
    const w = 4 + ((hash(x, y, seed + i) * 6) | 0);
    const pal = pals[(hash(x, seed, i) * pals.length) | 0]!;
    const h = 5 + ((hash(i, y, seed) * (rowH - 4)) | 0);
    fillRect(img, x, y - h, Math.min(w, x1 - x), h, pal, (_xx, yy) => 0.4 + (y - yy) / 20, 0.3);
    x += w + 1;
    i++;
  }
}

function drawShell(
  img: RgbaImage,
  marks: Uint8Array,
  opts: { theme: RoomTheme; type: RoomType; seed: number; door: DoorMeta; counterX?: number; counterW?: number },
): void {
  const { width: IW, height: IH } = img;
  const th = opts.theme;
  const wall = shiftRamp(shadeRamp(th.wallHex), th.hue);
  const floorY = IH - FLOOR_H;
  const dadoTop = floorY - DADO_H;

  paintPattern(img, 0, 0, IW, floorY, wall, th.pattern, opts.seed);

  const beamPal = shiftRamp(TEAK, th.hue * 0.25);
  for (let y = 0; y < 8; y++) hline(img, 0, IW - 1, y, pick(beamPal, 0.55 - y * 0.04, 0, y, 0.15));
  const beams = 2 + (opts.seed % 3);
  for (let i = 0; i < beams; i++) {
    const bx = 40 + i * Math.floor((IW - 60) / Math.max(1, beams));
    for (let x = bx; x < bx + 8; x++) for (let y = 8; y < 20; y++) setPx(img, x, y, pick(beamPal, 0.45 + (x - bx) / 16, x, y, 0.15));
  }
  hline(img, 0, IW - 1, 8, beamPal[4]!);

  if (th.dado === "tile") {
    const grout = CLOTH[1]!;
    const a = shiftRamp(ramp(th.dadoHex ?? "#5e8a7a", "#7aa696", "#9cc2b2", "#b8d4c8"), th.hue * 0.3);
    for (let y = dadoTop; y < floorY; y++) for (let x = 0; x < IW; x++) {
      setPx(img, x, y, (x % 12 === 0 || (y - dadoTop) % 12 === 0) ? grout : pick(a, 0.5 + ((x / 12) | 0) % 2 * 0.15, x, y, 0.28));
    }
    hline(img, 0, IW - 1, dadoTop - 1, TEAK[4]!);
    hline(img, 0, IW - 1, dadoTop, TEAK[2]!);
  } else if (th.dado === "wood") {
    const boards = shiftRamp(TEAK, th.hue * 0.3);
    for (let y = dadoTop; y < floorY; y++) for (let x = 0; x < IW; x++) {
      setPx(img, x, y, (y - dadoTop) % 8 === 0 ? boards[1]! : pick(boards, 0.55 + hash(x >> 4, (y - dadoTop) >> 3, 2) * 0.2, x, y, 0.22));
    }
    hline(img, 0, IW - 1, dadoTop, TEAK[5]!);
  }
  for (let y = floorY - 5; y < floorY; y++) hline(img, 0, IW - 1, y, pick(TEAK, 0.4, 0, y, 0.2));

  paintFloor(img, th.floor, opts.seed, th.hue);

  doorway(img, marks, opts.door.x, opts.door.w, DOOR_TOP);

  const winW = 36, winH = 44;
  const slots: number[] = [];
  const rng = mulberry32(seedHash("shell", opts.type, opts.seed));
  for (let i = 0; i < th.windows; i++) {
    const x = 80 + i * Math.floor((IW - 160) / Math.max(1, th.windows)) + ((rng() * 12) | 0);
    if (x + winW < opts.door.x - 8 || x > opts.door.x + opts.door.w + 8) slots.push(x);
  }
  const curtain = opts.type.startsWith("house") ? shiftRamp(CLOTH, th.hue) : undefined;
  for (const x of slots) windowPane(img, marks, x, 36, winW, winH, curtain);

  const backX = opts.door.side === "left" ? IW - 90 - ((opts.seed * 13) % 40) : 80 + ((opts.seed * 11) % 30);
  if (backX > opts.door.x + opts.door.w + 20 && backX + 36 < IW - 8) {
    backDoor(img, backX, dadoTop - 86, 32, 86);
  }
  const iwX = Math.round((slots[0] ?? 200) + 50);
  if (iwX > opts.door.x + opts.door.w + 16 && iwX + 44 < IW - 16 && Math.abs(iwX - backX) > 40) {
    innerWindow(img, iwX, 44, 44, 36);
  }

  if (opts.counterX != null && opts.counterW) {
    const sx = opts.counterX + 8, sw = opts.counterW - 16;
    const sy = dadoTop - 52;
    bevel(img, sx, sy, sw, 52, shiftRamp(TEAK, th.hue * 0.2), 2);
    for (let r = 0; r < 3; r++) {
      const y = sy + 8 + r * 14;
      goodsOnShelf(img, sx + 3, sx + sw - 3, y + 10, opts.seed * 3 + r, 9, opts.type);
      shelf(img, sx + 2, sx + sw - 3, y + 10);
    }
  }

  for (let i = 0; i < th.lights; i++) {
    const x = 50 + i * Math.floor((IW - 80) / Math.max(1, th.lights));
    const mid = Math.round(IW * 0.55);
    const lx = (x + 36 > mid - 50 && x < mid + 50) ? (x < mid ? mid - 90 : mid + 54) : x;
    tubeLight(img, marks, lx, 12, 36);
    oval(img, lx + 18, floorY + 6, 28, 5, shiftRamp(wall, 0), 0.82, 0.1);
    markRect(marks, IW, lx - 2, floorY, 40, FLOOR_H, "interior");
  }
  markRect(marks, IW, 80, 40, IW - 120, 80, "interior");
}


type Zone = "wall" | "floor" | "any";

function occupy(
  used: Array<{ x: number; y: number; w: number; h: number; zone?: Zone }>,
  box: { x: number; y: number; w: number; h: number; zone?: Zone },
  pad = 4,
): boolean {
  return used.some((u) => {
    // A floor reserve (the counter / door mat) must not block wall-hung furniture.
    if (box.zone === "wall" && u.zone === "floor") return false;
    if (box.zone === "floor" && u.zone === "wall") return false;
    return box.x < u.x + u.w + pad && box.x + box.w + pad > u.x && box.y < u.y + u.h + pad && box.y + box.h + pad > u.y;
  });
}

function place(
  rng: () => number,
  used: Array<{ x: number; y: number; w: number; h: number; zone?: Zone }>,
  cand: Array<{ id: string; w: number; h: number; y: number; xMin: number; xMax: number; zone?: Zone; fixed?: boolean }>,
): PlacedProp[] {
  const out: PlacedProp[] = [];
  for (const c of cand) {
    const zone: Zone = c.zone ?? (c.y < 140 ? "wall" : "floor");
    const span = Math.max(0, c.xMax - c.xMin - c.w);
    const preferred = c.fixed || span === 0 ? c.xMin : c.xMin + Math.round(span * rng());
    const tries = c.fixed ? [preferred] : [preferred, c.xMin, c.xMin + span, ...Array.from({ length: 6 }, () => c.xMin + ((rng() * (span + 1)) | 0))];
    let placed = false;
    for (const x of tries) {
      const box = { x: Math.max(c.xMin, Math.min(x, c.xMax - c.w)), y: c.y, w: c.w, h: c.h, zone };
      if (occupy(used, box)) continue;
      used.push(box);
      out.push({ id: c.id, x: box.x, y: c.y, w: c.w, h: c.h, variant: (rng() * 4) | 0 });
      placed = true;
      break;
    }
    if (!placed && c.fixed) {
      // last resort: drop it at xMin even if it slightly overlaps (set pieces must appear)
      used.push({ x: c.xMin, y: c.y, w: c.w, h: c.h, zone });
      out.push({ id: c.id, x: c.xMin, y: c.y, w: c.w, h: c.h, variant: (rng() * 4) | 0 });
    }
  }
  return out;
}

// ---------------- furniture drawers (anchor = top-left of the piece) ----------------

function teakTable(img: RgbaImage, x: number, y: number, w: number, h: number, set = false): void {
  const pal = set ? shiftRamp(TEAK, -12) : TEAK;
  bevel(img, x, y, w, Math.max(4, Math.min(8, h - 4)), pal, 3);
  vline(img, x + 3, y + 4, y + h - 1, pal[1]!);
  vline(img, x + w - 4, y + 4, y + h - 1, pal[2]!);
  if (set) {
    // teapot + cups so the table reads against a wood floor
    ball(img, x + 16, y, 5, ramp("#3a3a40", "#6a6a72", "#9a9aa2"));
    rect(img, x + 14, y - 3, 5, 3, STEEL[2]!);
    for (const cx of [x + 30, x + 40]) {
      ball(img, cx, y + 2, 3, CREAM);
    }
  }
}

function stool(img: RgbaImage, x: number, y: number): void {
  bevel(img, x, y, 12, 3, TEAK, 3);
  vline(img, x + 2, y + 3, y + 14, TEAK[1]!);
  vline(img, x + 9, y + 3, y + 14, TEAK[2]!);
}

function chair(img: RgbaImage, x: number, y: number, pal: Rgb[] = TEAK, rattan = false): void {
  bevel(img, x, y + 10, 16, 3, pal, 3);
  fillRect(img, x + 1, y, 14, 12, pal, () => rattan ? 0.55 : 0.65, rattan ? 0.35 : 0.15);
  if (rattan) {
    for (let yy = y + 2; yy < y + 12; yy += 2) hline(img, x + 2, x + 13, yy, pal[2]!);
  }
  hline(img, x + 1, x + 14, y, pal[5] ?? pal[pal.length - 1]!);
  vline(img, x + 2, y + 13, y + 24, pal[1]!);
  vline(img, x + 13, y + 13, y + 24, pal[2]!);
}

function sofa(img: RgbaImage, x: number, y: number, w: number, pal: Rgb[], batik = false): void {
  const seatY = y + 16;
  for (const lx of [x + 4, x + w - 6]) {
    vline(img, lx, seatY + 12, y + 34, TEAK[1]!);
    vline(img, lx + 1, seatY + 12, y + 34, TEAK[2]!);
  }
  fillRect(img, x + 2, y, w - 4, 18, pal, (_xx, yy) => 0.6 - (yy - y) / 40, 0.2);
  hline(img, x + 2, x + w - 3, y, pal[pal.length - 1]!);
  fillRect(img, x, y + 8, 10, 22, pal, () => 0.4, 0.15);
  fillRect(img, x + w - 10, y + 8, 10, 22, pal, () => 0.35, 0.15);
  fillRect(img, x + 10, seatY, w - 20, 14, pal, (_xx, yy) => 0.55 + (yy - y) / 50, 0.2);
  const n = Math.max(2, Math.floor((w - 20) / 26));
  const cw = Math.floor((w - 24) / n);
  for (let i = 0; i < n; i++) {
    const cx = x + 12 + i * cw;
    const cpal = batik ? (i % 2 ? shiftRamp(RED, 8) : shiftRamp(YELLOW, -6)) : pal;
    bevel(img, cx, y + 14, cw - 2, 12, cpal, 2);
    if (batik) {
      for (let yy = y + 16; yy < y + 24; yy += 3) {
        for (let xx = cx + 2; xx < cx + cw - 4; xx += 4) setPx(img, xx, yy, cpal[1]!);
      }
    }
  }
}

function cabinet(img: RgbaImage, x: number, y: number, w: number, h: number, pal: Rgb[] = TEAK): void {
  const body = pal === TEAK ? shiftRamp(TEAK, -16) : pal;
  bevel(img, x, y, w, h, body, 2);
  const midX = x + (w >> 1);
  vline(img, midX, y + 4, y + h - 5, body[0]!);
  // inset door panels so a wardrobe reads against a wood wall
  rect(img, x + 3, y + 4, midX - x - 6, h - 10, body[3]!);
  rect(img, midX + 3, y + 4, x + w - midX - 6, h - 10, body[3]!);
  for (const dx of [Math.floor(w * 0.25), Math.floor(w * 0.75)]) {
    setPx(img, x + dx, y + (h >> 1), YELLOW[3]!);
    setPx(img, x + dx + 1, y + (h >> 1), YELLOW[4]!);
  }
}

function plant(img: RgbaImage, x: number, y: number, variant = 0): void {
  const pot = variant % 2 ? RED : CREAM;
  fillRect(img, x + 2, y + 10, 10, 10, pot, () => 0.5, 0.2);
  ball(img, x + 7, y + 8, 6 + (variant % 2), GREEN);
}

function bed(img: RgbaImage, x: number, y: number, w: number, pal: Rgb[]): void {
  fillRect(img, x, y + 12, w, 22, TEAK, () => 0.45, 0.15);
  vline(img, x + 2, y + 30, y + 36, TEAK[1]!);
  vline(img, x + w - 3, y + 30, y + 36, TEAK[1]!);
  fillRect(img, x, y, 12, 34, TEAK, () => 0.5, 0.15);
  hline(img, x, x + 11, y, TEAK[4]!);
  fillRect(img, x + 12, y + 10, w - 16, 20, pal, (_xx, yy) => 0.6 - (yy - y) / 40, 0.18);
  hline(img, x + 12, x + w - 5, y + 10, pal[pal.length - 1]!);
  bevel(img, x + 14, y + 4, 24, 12, CREAM, 2);
  bevel(img, x + 36, y + 6, 18, 10, CREAM, 2);
  fillRect(img, x + 52, y + 12, w - 58, 16, pal, () => 0.45, 0.15);
  hline(img, x + 52, x + w - 6, y + 12, pal[1]!);
}

function desk(img: RgbaImage, x: number, y: number, w: number): void {
  bevel(img, x, y, w, 5, TEAK, 3);
  vline(img, x + 3, y + 5, y + 22, TEAK[1]!);
  vline(img, x + w - 4, y + 5, y + 22, TEAK[2]!);
  // computer
  rect(img, x + 10, y - 16, 22, 14, STEEL[1]!);
  rect(img, x + 12, y - 14, 18, 10, BLUE[1]!);
  markScreen(img, x + 12, y - 14, 18, 10);
  rect(img, x + 18, y - 2, 6, 2, STEEL[2]!);
}

function markScreen(img: RgbaImage, x: number, y: number, w: number, h: number): void {
  // caller marks night separately; draw a lit-looking display
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    setPx(img, xx, yy, pick(ramp("#143050", "#2a6a9a", "#7ec8e8"), 0.4 + hash(xx, yy, 4) * 0.4, xx, yy, 0.4));
  }
}

function waitingChair(img: RgbaImage, x: number, y: number, pal: Rgb[] = STEEL): void {
  bevel(img, x, y + 8, 16, 3, pal, 2);
  rect(img, x + 1, y, 14, 9, pal[3]!);
  vline(img, x + 2, y + 11, y + 20, pal[1]!);
  vline(img, x + 13, y + 11, y + 20, pal[1]!);
}

function rack(img: RgbaImage, x: number, y: number, h: number, n: number, pals: Rgb[][]): void {
  vline(img, x, y, y + h, STEEL[2]!);
  vline(img, x + 28, y, y + h, STEEL[2]!);
  hline(img, x, x + 28, y, STEEL[3]!);
  for (let i = 0; i < n; i++) {
    const pal = pals[i % pals.length]!;
    const yy = y + 8 + i * Math.floor((h - 16) / Math.max(1, n));
    // hanging garment
    for (let k = 0; k < 18; k++) {
      hline(img, x + 4, x + 24, yy + k, pick(pal, 0.5 + k / 40, x, yy + k, 0.2));
    }
    hline(img, x + 2, x + 26, yy, STEEL[4]!);
  }
}

function parcel(img: RgbaImage, x: number, y: number, w: number, h: number, variant: number): void {
  const pal = variant % 2 ? CREAM : CLOTH;
  fillRect(img, x, y, w, h, pal, () => 0.55, 0.2);
  hline(img, x, x + w - 1, y + (h >> 1), RED[3]!);
  vline(img, x + (w >> 1), y, y + h - 1, RED[3]!);
}

function stove(img: RgbaImage, x: number, y: number, w: number): void {
  fillRect(img, x, y + 8, w, 20, STEEL, (_xx, yy) => 0.4 + (yy - y) / 50, 0.15);
  hline(img, x, x + w - 1, y + 8, STEEL[4]!);
  // knobs
  for (const kx of [x + 8, x + 20]) ball(img, kx, y + 24, 2, STEEL);
  // burners + pots
  ball(img, x + 16, y + 6, 8, ramp("#2a2a2e", "#4a4a52", "#7a7a82"));
  rect(img, x + 12, y - 2, 8, 3, STEEL[1]!); // lid
  ball(img, x + w - 20, y + 10, 6, STEEL);
  setPx(img, x + w - 20, y + 10, RED[3]!);
  // light steam
  for (let k = 0; k < 5; k++) if (hash(x, y, k) > 0.4) setPx(img, x + 16 + (k % 3) - 1, y - 4 - k, STEEL[4]!, 120);
}

function urn(img: RgbaImage, x: number, y: number): void {
  fillRect(img, x, y, 14, 22, STEEL, (_xx, yy) => 0.6 - (yy - y) / 40, 0.2);
  hline(img, x + 2, x + 11, y + 6, STEEL[5] ?? WHITE);
  rect(img, x + 4, y - 4, 6, 5, STEEL[2]!);
}

function goldCase(img: RgbaImage, marks: Uint8Array, x: number, y: number, w: number, h: number): void {
  bevel(img, x, y, w, h, TEAK, 3);
  // legs
  vline(img, x + 3, y + h, y + h + 4, TEAK[1]!);
  vline(img, x + w - 4, y + h, y + h + 4, TEAK[1]!);
  const inner = { x: x + 3, y: y + 3, w: w - 6, h: h - 6 };
  for (let yy = inner.y; yy < inner.y + inner.h; yy++) for (let xx = inner.x; xx < inner.x + inner.w; xx++) {
    setPx(img, xx, yy, mix(GLASS[3]!, YELLOW[4]!, 0.12 + (yy - inner.y) / 200));
  }
  const rows = h > 40 ? 2 : 1;
  const rh = Math.floor(inner.h / (rows + 0.3));
  for (let r = 0; r < rows; r++) {
    const yy = inner.y + 4 + r * rh;
    hline(img, inner.x, inner.x + inner.w - 1, yy + rh - 6, TEAK[3]!);
    for (let i = 0; i < Math.floor((w - 12) / 10); i++) {
      const gx = inner.x + 6 + i * 10;
      if (i % 3 === 0) {
        ball(img, gx, yy + 6, 3, YELLOW);
      } else if (i % 3 === 1) {
        hline(img, gx - 3, gx + 3, yy + 5, YELLOW[3]!);
        ball(img, gx, yy + 8, 2, YELLOW);
      } else {
        rect(img, gx - 2, yy + 3, 5, 7, YELLOW[2]!);
        hline(img, gx - 2, gx + 2, yy + 3, YELLOW[4]!);
      }
    }
  }
  // glass highlight
  for (let k = 0; k < 4; k++) vline(img, inner.x + 2 + k, inner.y + 1, inner.y + inner.h - 2, mix(GLASS[4]!, WHITE, 0.5), 80);
  markRect(marks, img.width, inner.x, inner.y, inner.w, 6, "light");
}

function riceSack(img: RgbaImage, x: number, y: number): void {
  for (let yy = y; yy < y + 22; yy++) for (let xx = x; xx < x + 18; xx++) {
    if (Math.abs(xx - (x + 9)) < 9 - Math.max(0, y + 3 - yy)) setPx(img, xx, yy, pick(CLOTH, 0.7 - (xx - x) / 20, xx, yy, 0.35));
  }
  hline(img, x + 4, x + 13, y + 8, GREEN[3]!);
}

function waterJar(img: RgbaImage, x: number, y: number): void {
  ball(img, x + 10, y + 14, 12, ramp("#3a1a12", "#5e2c18", "#8a4422", "#b06030", "#d08850"));
  rect(img, x + 4, y, 12, 3, TEAK[1]!);
}

function calendar(img: RgbaImage, x: number, y: number): void {
  rect(img, x, y, 28, 36, CLOTH[3]!);
  rect(img, x, y, 28, 9, RED[3]!);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) rect(img, x + 3 + c * 5, y + 12 + r * 6, 3, 3, r === 2 && c === 3 ? RED[3]! : STEEL[2]!);
}

function noticeBoard(img: RgbaImage, x: number, y: number, w: number, h: number): void {
  bevel(img, x, y, w, h, TEAK, 2);
  rect(img, x + 3, y + 3, w - 6, h - 6, rgb("#5a3a22"));
  const pw = Math.floor((w - 20) / 2), ph = Math.floor((h - 18) / 2);
  const skin = ramp("#6a3a24", "#8a5230", "#b07048", "#d49870");
  for (let i = 0; i < 4; i++) {
    const px = x + 6 + (i % 2) * (pw + 4);
    const py = y + 6 + Math.floor(i / 2) * (ph + 4);
    rect(img, px, py, pw, ph, i % 2 ? CREAM[3]! : WHITE);
    rect(img, px, py, pw, 4, RED[3]!);
    ball(img, px + (pw >> 1), py + 10, 3, skin);
    rect(img, px + 3, py + 14, pw - 6, Math.max(3, ph - 16), STEEL[2]!);
  }
}

function queuePost(img: RgbaImage, x: number, y: number): void {
  vline(img, x, y, y + 28, STEEL[4]!);
  vline(img, x + 1, y, y + 28, STEEL[2]!);
  ball(img, x, y, 3, RED);
}

function bench(img: RgbaImage, x: number, y: number, w: number, pal: Rgb[]): void {
  // connected waiting bench, seat ~14 px, back ~22, scaled to a 39 px character
  fillRect(img, x, y + 8, w, 12, pal, (_xx, yy) => 0.5 + (yy - y) / 30, 0.2);
  fillRect(img, x, y, w, 10, pal, () => 0.65, 0.2);
  // legs
  vline(img, x + 2, y + 18, y + 24, pal[1]!);
  vline(img, x + w - 3, y + 18, y + 24, pal[1]!);
  vline(img, x + (w >> 1), y + 18, y + 24, pal[1]!);
  // seat divisions
  for (let i = 1; i < Math.max(2, Math.floor(w / 18)); i++) vline(img, x + i * 18, y + 8, y + 18, pal[1]!);
}

function medicineCab(img: RgbaImage, x: number, y: number, w: number, h: number): void {
  bevel(img, x, y, w, h, STEEL, 2);
  for (let r = 0; r < 3; r++) {
    const yy = y + 4 + r * Math.floor((h - 8) / 3);
    hline(img, x + 2, x + w - 3, yy + 10, STEEL[1]!);
    for (let k = 0; k < Math.floor((w - 8) / 8); k++) {
      const pal = [GREEN, BLUE, RED, CREAM, YELLOW][k % 5]!;
      rect(img, x + 4 + k * 8, yy + 2, 6, 8, pal[3]!);
    }
  }
  // glass sheen
  for (let yy = y + 2; yy < y + h - 2; yy++) setPx(img, x + 3, yy, mix(GLASS[4]!, STEEL[4]!, 0.4), 140);
}

function photoFrame(img: RgbaImage, x: number, y: number, w: number, h: number, variant: number): void {
  bevel(img, x, y, w, h, variant % 2 ? TEAK : STEEL, 2);
  rect(img, x + 2, y + 2, w - 4, h - 4, CREAM[3]!);
  // simple head-and-shoulders portrait — a family photo, not an altar
  const cx = x + (w >> 1), hy = y + 5 + (h > 16 ? 2 : 0);
  const skin = ramp("#6a3a24", "#8a5230", "#b07048", "#d49870");
  ball(img, cx, hy + 3, Math.max(3, (w >> 3) + 2), variant % 3 === 0 ? TEAK : skin);
  const shirt = [RED, BLUE, GREEN, CLOTH][variant % 4]!;
  fillRect(img, cx - 6, hy + 8, 12, Math.max(5, h - 16), shirt, () => 0.55, 0.2);
}

function queueDisplay(img: RgbaImage, marks: Uint8Array, x: number, y: number): void {
  bevel(img, x, y, 36, 22, STEEL, 1);
  rect(img, x + 3, y + 3, 30, 16, rgb("#121410"));
  // amber "A 17"-ish glyphs
  const on = YELLOW[3]!;
  for (const [dx, rows] of [[5, [0, 1, 2, 3, 4]], [7, [0, 2, 4]], [9, [0, 1, 2, 3, 4]], [18, [0, 1, 2, 3, 4],], [20, [0, 4],], [22, [0, 1, 2, 3, 4]]] as Array<[number, number[]]>) {
    for (const r of rows) rect(img, x + dx, y + 5 + r * 2, 2, 2, on);
  }
  markRect(marks, img.width, x + 3, y + 3, 30, 16, "light");
}

function poster(img: RgbaImage, x: number, y: number, w: number, h: number, variant: number): void {
  bevel(img, x, y, w, h, STEEL, 1);
  const pal = [GREEN, BLUE, RED, CREAM, YELLOW][variant % 5]!;
  fillRect(img, x + 2, y + 2, w - 4, h - 4, pal, () => 0.7, 0.25);
  rect(img, x + 4, y + 4, w - 8, 4, pal[1]!);
  for (let r = 0; r < 3; r++) hline(img, x + 4, x + w - 5, y + 12 + r * 5, pal[2]!);
}

function rug(img: RgbaImage, x: number, y: number, w: number, h: number, pal: Rgb[]): void {
  fillRect(img, x, y, w, h, pal, (xx, yy) => 0.5 + ((xx + yy) % 4 === 0 ? 0.1 : 0), 0.25);
  hline(img, x, x + w - 1, y, pal[1]!);
  hline(img, x, x + w - 1, y + h - 1, pal[1]!);
}

function ivStand(img: RgbaImage, x: number, y: number, h: number): void {
  vline(img, x + 4, y, y + h, STEEL[3]!);
  hline(img, x, x + 10, y, STEEL[4]!);
  ball(img, x + 1, y + 4, 3, GLASS);
  rect(img, x + 2, y + h - 3, 6, 3, STEEL[2]!);
}

function tellerWindows(img: RgbaImage, x: number, y: number, w: number, h: number, n: number): void {
  bevel(img, x, y, w, h, STEEL, 2);
  const cw = Math.floor((w - 4) / n);
  for (let i = 0; i < n; i++) {
    const xx = x + 2 + i * cw;
    rect(img, xx, y + 2, cw - 2, h - 8, mix(GLASS[3]!, STEEL[4]!, 0.3));
    vline(img, xx + cw - 2, y + 2, y + h - 3, STEEL[1]!);
    // small speaking slot
    rect(img, xx + 6, y + h - 10, cw - 14, 3, STEEL[0]!);
  }
}


function homeShelf(img: RgbaImage, x: number, y: number, w: number, h: number): void {
  vline(img, x, y, y + h, TEAK[3]!);
  vline(img, x + w, y, y + h, TEAK[2]!);
  const rows = 3;
  const rh = Math.floor(h / rows);
  const bookPals = [BLUE, RED, GREEN, CLOTH, YELLOW, CREAM];
  for (let s = 0; s < rows; s++) {
    const yy = y + s * rh + rh - 3;
    shelf(img, x, x + w, yy);
    let xx = x + 4;
    let k = 0;
    while (xx < x + w - 8) {
      const kind = (hash(x, yy, k) * 5) | 0;
      if (kind === 0) {
        const pal = bookPals[k % bookPals.length]!;
        const bw = 3 + (k % 3);
        rect(img, xx, yy - 12, bw, 12, pal[3]!);
        xx += bw + 1;
      } else if (kind === 1) {
        ball(img, xx + 4, yy - 6, 4, k % 2 ? CREAM : GREEN);
        xx += 10;
      } else if (kind === 2) {
        photoFrame(img, xx, yy - 16, 14, 16, k);
        xx += 16;
      } else {
        rect(img, xx, yy - 8, 7, 8, CREAM[3]!);
        xx += 9;
      }
      k++;
    }
  }
}

function lamp(img: RgbaImage, marks: Uint8Array, x: number, y: number): void {
  vline(img, x + 4, y + 8, y + 22, STEEL[2]!);
  fillRect(img, x, y, 10, 8, YELLOW, () => 0.7, 0.15);
  ball(img, x + 5, y + 8, 3, YELLOW);
  markRect(marks, img.width, x, y, 10, 8, "light");
}

function drawFurniture(img: RgbaImage, marks: Uint8Array, type: RoomType, items: PlacedProp[], rng: () => number): void {
  const cloths = [shiftRamp(RED, 10), shiftRamp(BLUE, 8), shiftRamp(GREEN, 6), shiftRamp(CLOTH, 20), shiftRamp(YELLOW, -8)];
  for (const p of items) {
    switch (p.id) {
      case "table": teakTable(img, p.x, p.y, p.w, p.h); break;
      case "stool": stool(img, p.x, p.y); break;
      case "chair": chair(img, p.x, p.y, TEAK, type === "house_kampung" || type === "house_teal"); break;
      case "sofa": sofa(img, p.x, p.y, p.w, cloths[p.variant % cloths.length]!, type === "house_kampung" || type === "house_teal"); break;
      case "cabinet": cabinet(img, p.x, p.y, p.w, p.h); break;
      case "plant": plant(img, p.x, p.y, p.variant); break;
      case "bed": bed(img, p.x, p.y, p.w, cloths[p.variant % cloths.length]!); break;
      case "desk": desk(img, p.x, p.y, p.w); markRect(marks, img.width, p.x + 12, p.y - 14, 18, 10, "light"); break;
      case "waiting": waitingChair(img, p.x, p.y, type === "hospital" ? GREEN : STEEL); break;
      case "rack": rack(img, p.x, p.y, p.h, 3 + (p.variant % 2), cloths); break;
      case "parcel": parcel(img, p.x, p.y, p.w, p.h, p.variant); break;
      case "stove": stove(img, p.x, p.y, p.w); markRect(marks, img.width, p.x, p.y - 16, p.w, 20, "interior"); break;
      case "urn": urn(img, p.x, p.y); break;
      case "goldcase": goldCase(img, marks, p.x, p.y, p.w, p.h); break;
      case "sack": riceSack(img, p.x, p.y); break;
      case "jar": waterJar(img, p.x, p.y); break;
      case "calendar": calendar(img, p.x, p.y); break;
      case "notice": noticeBoard(img, p.x, p.y, p.w, p.h); break;
      case "queue": queuePost(img, p.x, p.y); break;
      case "shelfgoods": {
        for (let s = 0; s < 4; s++) {
          const y = p.y + s * 24;
          goods(img, p.x + 4, p.x + p.w - 4, y + 18, p.variant * 11 + s, 12);
          shelf(img, p.x, p.x + p.w, y + 18);
        }
        vline(img, p.x, p.y, p.y + p.h, TEAK[3]!);
        vline(img, p.x + p.w, p.y, p.y + p.h, TEAK[2]!);
        break;
      }
      case "papershelf": {
        for (let s = 0; s < 5; s++) {
          const y = p.y + s * 18;
          for (let k = 0; k < Math.floor((p.w - 6) / 6); k++) {
            const pal = k % 3 === 0 ? BLUE : k % 3 === 1 ? RED : YELLOW;
            rect(img, p.x + 3 + k * 6, y + 6, 5, 12, pal[3]!);
          }
          shelf(img, p.x, p.x + p.w, y + 18);
        }
        vline(img, p.x, p.y, p.y + p.h, TEAK[3]!);
        vline(img, p.x + p.w, p.y, p.y + p.h, TEAK[2]!);
        break;
      }
      case "lowtable": teakTable(img, p.x, p.y, p.w, Math.max(10, p.h), true); break;
      case "tv": {
        bevel(img, p.x, p.y, p.w, p.h - 4, STEEL, 1);
        const sx = p.x + 4, sy = p.y + 3, sw = p.w - 8, sh = p.h - 10;
        for (let yy = sy; yy < sy + sh; yy++) for (let xx = sx; xx < sx + sw; xx++) {
          setPx(img, xx, yy, pick(ramp("#143050", "#1c4a78", "#3a7ab0"), yy > sy + sh - 4 ? 0.7 : 0.4, xx, yy, 0.08));
        }
        hline(img, sx + 2, sx + sw - 3, sy + sh - 3, WHITE);
        markRect(marks, img.width, sx, sy, sw, sh, "light");
        rect(img, p.x + (p.w >> 1) - 8, p.y + p.h - 5, 16, 3, STEEL[1]!);
        rect(img, p.x + (p.w >> 1) - 12, p.y + p.h - 2, 24, 2, STEEL[2]!);
        setPx(img, p.x + p.w - 5, p.y + p.h - 8, RED[3]!);
        break;
      }
      case "mat": {
        fillRect(img, p.x, p.y, p.w, p.h, cloths[p.variant % cloths.length]!, (_xx, yy) => 0.5, 0.3);
        break;
      }
      case "screen": { // lattice room screen (not a shrine)
        fillRect(img, p.x, p.y, 8, p.h, TEAK, () => 0.5, 0.2);
        for (let yy = p.y + 4; yy < p.y + p.h - 4; yy += 6) for (let xx = p.x + 10; xx < p.x + p.w - 2; xx += 6) {
          setPx(img, xx, yy, TEAK[4]!);
          setPx(img, xx + 3, yy + 3, TEAK[3]!);
        }
        fillRect(img, p.x + p.w - 8, p.y, 8, p.h, TEAK, () => 0.45, 0.2);
        break;
      }
      case "vase": {
        ball(img, p.x + 6, p.y + 10, 6, p.variant % 2 ? BLUE : RED);
        rect(img, p.x + 3, p.y + 10, 7, 8, p.variant % 2 ? BLUE[2]! : RED[2]!);
        break;
      }
      case "fan": {
        vline(img, p.x + 8, 10, p.y + 6, STEEL[2]!);
        ball(img, p.x + 8, p.y + 8, 3, STEEL);
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          for (let k = 4; k < 14; k++) setPx(img, p.x + 8 + dx * k, p.y + 8 + dy * Math.floor(k / 4), k > 11 ? STEEL[1]! : STEEL[4]!);
        }
        break;
      }
      case "privacy": { // hospital curtain
        const pal = ramp("#9aa8b0", "#c4d0d8", "#e0e8ec", "#f4f8fa");
        hline(img, p.x, p.x + p.w, p.y, STEEL[3]!);
        hline(img, p.x, p.x + p.w, p.y + 1, STEEL[4]!);
        vline(img, p.x, p.y, p.y + p.h, STEEL[2]!);
        for (let xx = p.x + 2; xx < p.x + p.w; xx += 5) {
          // hanging rings
          setPx(img, xx + 1, p.y + 2, STEEL[4]!);
          for (let yy = p.y + 3; yy < p.y + p.h - 2; yy++) {
            const wave = Math.sin((xx + p.variant * 3) / 4) * 2;
            const px = xx + Math.round(wave);
            setPx(img, px, yy, pick(pal, 0.4 + ((xx - p.x) % 10) / 20, px, yy, 0.15));
            setPx(img, px + 1, yy, pick(pal, 0.65, px, yy, 0.1));
          }
        }
        break;
      }
      case "safe": {
        fillRect(img, p.x, p.y, p.w, p.h, STEEL, () => 0.45, 0.15);
        ball(img, p.x + p.w - 8, p.y + (p.h >> 1), 3, YELLOW);
        break;
      }
      case "scale": {
        bevel(img, p.x, p.y + 10, p.w, 8, STEEL, 2);
        rect(img, p.x + 4, p.y + 4, p.w - 8, 8, STEEL[4]!);
        vline(img, p.x + (p.w >> 1), p.y, p.y + 6, STEEL[2]!);
        ball(img, p.x + (p.w >> 1), p.y, 2, STEEL);
        break;
      }
      case "homeshelf": homeShelf(img, p.x, p.y, p.w, p.h); break;
      case "lamp": lamp(img, marks, p.x, p.y); break;
      case "pigeon": { // post pigeonholes
        bevel(img, p.x, p.y, p.w, p.h, TEAK, 2);
        const cols = 5, rows = 3;
        const cw = Math.floor((p.w - 4) / cols), rh = Math.floor((p.h - 4) / rows);
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          rect(img, p.x + 2 + c * cw, p.y + 2 + r * rh, cw - 1, rh - 1, mix(CREAM[2]!, TEAK[1]!, 0.3));
          if (hash(c, r, p.variant) > 0.45) rect(img, p.x + 4 + c * cw, p.y + 4 + r * rh, cw - 5, rh - 5, YELLOW[4]!);
        }
        break;
      }
      case "filing": {
        cabinet(img, p.x, p.y, p.w, p.h, STEEL);
        for (let i = 0; i < 3; i++) hline(img, p.x + 3, p.x + p.w - 4, p.y + 8 + i * Math.floor(p.h / 3), STEEL[0]!);
        break;
      }
      case "watercooler": {
        fillRect(img, p.x, p.y + 10, 14, 22, STEEL, () => 0.5, 0.2);
        ball(img, p.x + 7, p.y + 8, 8, GLASS);
        markRect(marks, img.width, p.x + 2, p.y, 10, 12, "interior");
        break;
      }
      case "menu": {
        // chalkboard of dishes — not a second copy of the hanging shop sign
        bevel(img, p.x, p.y, p.w, p.h, TEAK, 2);
        rect(img, p.x + 2, p.y + 2, p.w - 4, p.h - 4, rgb("#2a2e28"));
        for (let r = 0; r < 4; r++) {
          hline(img, p.x + 6, p.x + p.w - 16, p.y + 6 + r * 5, CREAM[3]!);
          ball(img, p.x + p.w - 10, p.y + 7 + r * 5, 2, YELLOW);
        }
        break;
      }
      case "bench": bench(img, p.x, p.y, p.w, type === "hospital" ? GREEN : STEEL); break;
      case "medicine": medicineCab(img, p.x, p.y, p.w, p.h); break;
      case "photo": photoFrame(img, p.x, p.y, p.w, p.h, p.variant); break;
      case "queuedisp": queueDisplay(img, marks, p.x, p.y); break;
      case "poster": poster(img, p.x, p.y, p.w, p.h, p.variant); break;
      case "rug": rug(img, p.x, p.y, p.w, p.h, cloths[p.variant % cloths.length]!); break;
      case "iv": ivStand(img, p.x, p.y, p.h); break;
      case "teller": tellerWindows(img, p.x, p.y, p.w, p.h, 2 + (p.variant % 2)); break;
      default:
        break;
    }
  }
  for (const p of items) {
    if ((p.id === "table" || p.id === "stool" || p.id === "chair" || p.id === "sofa" || p.id === "bed"
      || p.id === "bench" || p.id === "lowtable" || p.id === "plant" || p.id === "cabinet"
      || p.id === "desk" || p.id === "goldcase" || p.id === "waiting" || p.id === "sack" || p.id === "jar")) {
      groundShadow(img, p.x, p.y + p.h, p.w);
    }
  }
  void rng;
}



function furniturePlan(
  type: RoomType,
  door: DoorMeta,
  IH: number,
  IW: number,
  theme: RoomTheme,
): Array<{ id: string; w: number; h: number; y: number; xMin: number; xMax: number; zone?: Zone; fixed?: boolean }> {
  const floor = IH - FLOOR_H - 24; // top of a ~24 px floor piece
  const floorSit = (h: number) => IH - FLOOR_H - h + 4;
  const dadoTop = IH - FLOOR_H - DADO_H;
  const eye = dadoTop - 40; // posters / clocks just above the dado rail
  const mid = dadoTop - 20;
  const avoidL = door.side === "left" ? door.x + door.w + 10 : 16;
  const avoidR = door.side === "right" ? door.x - 8 : IW - 12;
  const A = (
    id: string, w: number, h: number, y: number, x: number,
    extra?: { zone?: Zone; fixed?: boolean; xMax?: number },
  ) => ({
    id, w, h, y, xMin: x, xMax: extra?.xMax ?? x + w,
    zone: extra?.zone ?? (y < dadoTop - 8 ? "wall" as Zone : "floor" as Zone),
    fixed: extra?.fixed ?? true,
  });
  const cx = theme.counterX;
  const kind = theme.roomKind;

  const shopShelves = (goodsId: string, extra: ReturnType<typeof A>[] = []) => [
    A(goodsId, 130, 110, 36, Math.max(avoidL, 70), { zone: "wall" }),
    A(goodsId, 140, 110, 36, 250, { zone: "wall" }),
    A("poster", 28, 36, eye, 430, { zone: "wall" }),
    A("fan", 20, 20, 16, 240, { zone: "wall" }),
    A("plant", 14, 20, floorSit(20), avoidR - 20),
    ...extra,
  ];

  switch (type) {
    case "grocery":
      return shopShelves("shelfgoods", [
        A("sack", 18, 22, floorSit(22), avoidL),
        A("sack", 18, 22, floorSit(22), avoidL + 20),
        A("jar", 20, 26, floorSit(26), 448),
        A("calendar", 28, 36, eye, 400, { zone: "wall" }),
      ]);
    case "noodle":
      return [
        A("stove", 84, 36, mid - 4, Math.max(avoidL, 70), { zone: "wall" }),
        A("shelfgoods", 150, 100, 36, 180, { zone: "wall" }),
        A("rug", 70, 12, IH - FLOOR_H - 6, 300, { zone: "floor" }),
        A("table", 64, 16, floorSit(16), 300),
        A("stool", 12, 16, floorSit(16), 292),
        A("stool", 12, 16, floorSit(16), 356),
        A("table", 64, 16, floorSit(16), 400),
        A("stool", 12, 16, floorSit(16), 392),
        A("stool", 12, 16, floorSit(16), 456),
        A("menu", 56, 28, eye, 400, { zone: "wall" }),
        A("fan", 20, 20, 16, 260, { zone: "wall" }),
        A("plant", 14, 20, floorSit(20), 464),
      ];
    case "roti":
      return [
        A("stove", 70, 32, mid, Math.max(avoidL, 90), { zone: "wall" }),
        A("urn", 14, 22, mid - 6, 176, { zone: "wall" }),
        A("urn", 14, 22, mid - 6, 196, { zone: "wall" }),
        A("cabinet", 50, 40, mid, 230, { zone: "wall" }),
        A("shelfgoods", 90, 80, 40, 300, { zone: "wall" }),
        A("table", 56, 16, floorSit(16), 300),
        A("stool", 12, 16, floorSit(16), 292),
        A("stool", 12, 16, floorSit(16), 348),
        A("table", 56, 16, floorSit(16), 400),
        A("stool", 12, 16, floorSit(16), 392),
        A("stool", 12, 16, floorSit(16), 448),
        A("menu", 70, 28, eye, 240, { zone: "wall" }),
        A("plant", 14, 20, floorSit(20), 464),
      ];
    case "cafe":
      return [
        A("shelfgoods", 100, 96, 36, Math.max(avoidL, 80), { zone: "wall" }),
        A("urn", 14, 22, mid, 200, { zone: "wall" }),
        A("cabinet", 44, 40, mid, 230, { zone: "wall" }),
        A("table", 56, 16, floorSit(16), 300),
        A("chair", 14, 22, floorSit(22), 292),
        A("chair", 14, 22, floorSit(22), 348),
        A("table", 56, 16, floorSit(16), 400),
        A("chair", 14, 22, floorSit(22), 392),
        A("chair", 14, 22, floorSit(22), 448),
        A("poster", 26, 34, eye, 430, { zone: "wall" }),
        A("plant", 14, 20, floorSit(20), 464),
      ];
    case "gold":
      return [
        A("goldcase", 90, 50, mid, Math.max(avoidL, 80), { zone: "wall" }),
        A("goldcase", 90, 50, mid, 190, { zone: "wall" }),
        A("goldcase", 80, 36, floorSit(36), 80),
        A("goldcase", 80, 36, floorSit(36), 300),
        A("safe", 44, 54, mid, 400, { zone: "wall" }),
        A("poster", 26, 34, eye, 360, { zone: "wall" }),
        A("plant", 14, 20, floorSit(20), 464),
      ];
    case "clothes":
      return [
        A("rack", 30, 100, 40, Math.max(avoidL, 80), { zone: "wall" }),
        A("rack", 30, 100, 40, 130, { zone: "wall" }),
        A("rack", 30, 100, 40, 300, { zone: "wall" }),
        A("shelfgoods", 80, 80, 44, 180, { zone: "wall" }),
        A("cabinet", 50, 40, mid, 400, { zone: "wall" }),
        A("poster", 26, 34, eye, 360, { zone: "wall" }),
        A("plant", 14, 20, floorSit(20), 464),
      ];
    case "stationery":
      return [
        A("papershelf", 110, 110, 36, Math.max(avoidL, 80), { zone: "wall" }),
        A("papershelf", 110, 110, 36, 220, { zone: "wall" }),
        A("shelfgoods", 80, 80, 44, 350, { zone: "wall" }),
        A("poster", 26, 34, eye, 440, { zone: "wall" }),
        A("plant", 14, 20, floorSit(20), 464),
      ];
    case "hospital":
      return [
        A("bench", 88, 24, floorSit(24), Math.max(avoidL, 70)),
        A("plant", 14, 20, floorSit(20), 170),
        A("poster", 28, 36, eye, 200, { zone: "wall" }),
        A("poster", 28, 36, eye, 240, { zone: "wall" }),
        A("calendar", 28, 36, eye, 280, { zone: "wall" }),
        A("privacy", 36, 90, dadoTop - 86, 300, { zone: "wall" }),
        A("bed", 96, 28, floorSit(28), 340),
        A("iv", 12, 70, dadoTop - 66, 430, { zone: "wall" }),
        A("medicine", 48, 60, mid - 10, 430, { zone: "wall" }),
        A("plant", 14, 20, floorSit(20), 464),
      ];
    case "police":
      return [
        A("bench", 72, 24, floorSit(24), Math.max(avoidL, 70)),
        A("notice", 80, 56, 48, 180, { zone: "wall" }),
        A("poster", 26, 34, eye, 270, { zone: "wall" }),
        A("filing", 40, 58, mid, 350, { zone: "wall" }),
        A("cabinet", 44, 44, mid, 420, { zone: "wall" }),
        A("plant", 14, 20, floorSit(20), 464),
      ];
    case "post":
      return [
        A("pigeon", 120, 70, 40, Math.max(avoidL, 80), { zone: "wall" }),
        A("pigeon", 90, 60, 48, 230, { zone: "wall" }),
        A("parcel", 20, 16, floorSit(16), 90),
        A("parcel", 24, 18, floorSit(18), 114),
        A("parcel", 18, 14, floorSit(14), 142),
        A("parcel", 22, 16, floorSit(16), 320),
        A("parcel", 16, 14, floorSit(14), 348),
        A("scale", 24, 20, floorSit(20), 168),
        A("filing", 36, 52, mid, 430, { zone: "wall" }),
        A("poster", 26, 34, eye, 400, { zone: "wall" }),
      ];
    case "bank":
      return [
        A("bench", 72, 24, floorSit(24), Math.max(avoidL, 70)),
        A("waiting", 16, 22, floorSit(22), 160),
        A("waiting", 16, 22, floorSit(22), 180),
        A("teller", 120, 44, mid, cx - 10, { zone: "wall" }),
        A("queuedisp", 36, 22, 44, cx + 40, { zone: "wall" }),
        A("plant", 14, 20, floorSit(20), 300),
        A("safe", 44, 54, mid, 400, { zone: "wall" }),
        A("filing", 32, 50, mid, 444, { zone: "wall" }),
        A("poster", 28, 36, eye, 250, { zone: "wall" }),
      ];
    case "district":
      return [
        A("bench", 80, 24, floorSit(24), Math.max(avoidL, 70)),
        A("bench", 60, 24, floorSit(24), 170),
        A("teller", 130, 44, mid, cx - 8, { zone: "wall" }),
        A("queuedisp", 36, 22, 44, cx + 50, { zone: "wall" }),
        A("notice", 80, 56, eye - 8, 300, { zone: "wall" }),
        A("filing", 36, 54, mid, 430, { zone: "wall" }),
        A("plant", 14, 20, floorSit(20), 464),
      ];
    case "office":
      return [
        A("desk", 70, 24, mid + 4, Math.max(avoidL, 80), { zone: "wall" }),
        A("chair", 14, 22, floorSit(22), 100),
        A("desk", 70, 24, mid + 4, 200, { zone: "wall" }),
        A("chair", 14, 22, floorSit(22), 220),
        A("desk", 70, 24, mid + 4, 320, { zone: "wall" }),
        A("chair", 14, 22, floorSit(22), 340),
        A("filing", 36, 54, mid, 410, { zone: "wall" }),
        A("watercooler", 16, 32, mid, 450, { zone: "wall" }),
        A("poster", 28, 36, eye, 280, { zone: "wall" }),
        A("plant", 14, 20, floorSit(20), 464),
      ];
    default:
      break;
  }

  // houses — layout follows the seeded room kind
  if (kind === "kitchen") {
    const base = [
      A("stove", 84, 36, mid - 4, Math.max(avoidL, 80), { zone: "wall" }),
      A("homeshelf", 110, 80, 40, 190, { zone: "wall" }),
      A("cabinet", 50, 44, mid, 320, { zone: "wall" }),
      A("jar", 20, 26, floorSit(26), 150),
      A("table", 64, 16, floorSit(16), 300),
      A("stool", 12, 16, floorSit(16), 292),
      A("stool", 12, 16, floorSit(16), 356),
      A("calendar", 28, 36, eye, 400, { zone: "wall" }),
      A("plant", 14, 20, floorSit(20), 464),
    ];
    if (type === "house_kampung") base.push(A("jar", 20, 26, floorSit(26), 176));
    return base;
  }
  if (kind === "bedroom") {
    return [
      A("bed", 130, 36, floorSit(36), 200),
      A("cabinet", 48, 70, dadoTop - 66, Math.max(avoidL, 80), { zone: "wall" }),
      A("cabinet", 40, 44, mid, 400, { zone: "wall" }),
      A("lamp", 12, 24, floorSit(24), 340),
      A("homeshelf", 80, 50, 40, 280, { zone: "wall" }),
      A("mat", 100, 12, IH - FLOOR_H - 4, 210, { zone: "floor" }),
      A("poster", 26, 34, eye, 150, { zone: "wall" }),
      A("fan", 20, 20, 16, 300, { zone: "wall" }),
      ...(type === "house_chinese" ? [A("photo", 22, 26, eye, 360, { zone: "wall" }), A("photo", 22, 26, eye, 390, { zone: "wall" })] : []),
      A("plant", 14, 20, floorSit(20), 464),
    ];
  }
  // living room (default)
  const living = [
    A("mat", 130, 14, IH - FLOOR_H - 4, 190, { zone: "floor" }),
    A("rug", 90, 10, IH - FLOOR_H - 2, 210, { zone: "floor" }),
    A("sofa", 130, 34, floorSit(34), 210),
    A("lowtable", 56, 14, floorSit(14) - 6, 148),
    A("cabinet", 50, 44, mid, Math.max(avoidL, 80), { zone: "wall" }),
    A("tv", 48, 30, mid - 12, 88, { zone: "wall" }),
    A("homeshelf", 90, 60, 36, 280, { zone: "wall" }),
    A("fan", 20, 20, 16, 300, { zone: "wall" }),
    A("calendar", 28, 36, eye, 390, { zone: "wall" }),
    A("plant", 14, 20, floorSit(20), 464),
  ];
  if (type === "house_thai") {
    living.push(A("jar", 20, 26, floorSit(26), 120));
  }
  if (type === "house_kampung" || type === "house_teal") {
    living.push(A("chair", 14, 22, floorSit(22), 330));
    living.push(A("chair", 14, 22, floorSit(22), 360));
  }
  if (type === "house_chinese") {
    living.push(A("screen", 54, 100, 48, 400, { zone: "wall" }));
    living.push(A("photo", 22, 26, eye, 160, { zone: "wall" }));
    living.push(A("photo", 22, 26, eye, 190, { zone: "wall" }));
    living.push(A("photo", 26, 30, eye, 220, { zone: "wall" }));
    living.push(A("vase", 14, 20, mid + 10, 150, { zone: "wall" }));
    living.push(A("vase", 14, 20, mid + 10, 340, { zone: "wall" }));
  }
  if (type === "house_modern") {
    living.push(A("poster", 28, 36, eye, 360, { zone: "wall" }));
    living.push(A("desk", 70, 24, mid, 380, { zone: "wall" }));
  }
  return living;
}

function drawCounter(type: RoomType, w: number, h: number, seed: number): { img: RgbaImage; marks: Uint8Array } {
  const img = createImage(w, h);
  const marks = createMarks(w, h);
  const top = 8;
  if (type === "gold") {
    // glass jewellery case
    for (let y = 0; y < top; y++) for (let x = 8; x < w - 8; x++) setPx(img, x, y, pick(YELLOW, 0.5, x, y, 0.3));
    bevel(img, 0, top, w, 3, TEAK, 4);
    for (let y = top + 3; y < h - 4; y++) for (let x = 0; x < w; x++) {
      const frame = x < 3 || x >= w - 3 || (x % 50 < 2);
      setPx(img, x, y, frame ? TEAK[3]! : mix(GLASS[4]!, YELLOW[3]!, 0.3));
    }
    markRect(marks, w, 4, top + 3, w - 8, 6, "light");
  } else if (type === "hospital" || type === "bank" || type === "office" || type === "district" || type === "police" || type === "post") {
    const pal = type === "hospital" ? ramp("#d0e4e8", "#e8f2f4", "#f6fbfc") : type === "police" ? BLUE : type === "post" ? ramp("#c45a2a", "#e07840", "#f0a060") : STEEL;
    bevel(img, 0, top, w, 4, type === "post" ? TEAK : STEEL, 3);
    fillRect(img, 0, top + 4, w, h - top - 4, pal, (_x, y) => 0.5 - (y - top) / 40, 0.2);
    rect(img, w - 40, 1, 22, 6, STEEL[3]!);
    markRect(marks, w, w - 38, 2, 8, 3, "light");
    if (type === "post") {
      bevel(img, 18, 2, 22, 6, STEEL, 1);
      rect(img, 22, 0, 14, 4, STEEL[4]!);
    }
  } else if (type === "noodle" || type === "roti" || type === "cafe") {
    // bowls / jars / cups on the top
    const pals = type === "roti" ? [GREEN, YELLOW, CREAM] : type === "cafe" ? [CLOTH, CREAM, RED] : [RED, YELLOW, GREEN];
    for (const [i, pal] of pals.entries()) {
      const jx = 16 + i * 22;
      for (let y = 2; y < top; y++) for (let x = jx - 5; x <= jx + 5; x++) {
        if (Math.abs(x - jx) < 5 - Math.max(0, 3 - y)) setPx(img, x, y, pick(pal, 0.55, x, y, 0.3));
      }
    }
    bevel(img, 0, top, w, 3, TEAK, 4);
    fillRect(img, 0, top + 3, w, h - top - 3, TEAK, (_x, y) => 0.5 - (y - top) / 30, 0.25);
  } else {
    // generic shop: register + jars + glass case
    for (let y = 0; y < top; y++) for (let x = w - 50; x < w - 24; x++) setPx(img, x, y, y < 2 ? STEEL[4]! : pick(STEEL, 0.55, x, y, 0.3));
    rect(img, w - 46, 3, 6, 2, rgb("#1e3a2a"));
    markRect(marks, w, w - 45, 4, 4, 1, "light");
    for (const [i, pal] of [RED, YELLOW, GREEN].entries()) {
      const jx = 16 + i * 16;
      for (let y = 1; y < top; y++) for (let x = jx - 4; x <= jx + 4; x++) setPx(img, x, y, (x === jx - 4 || x === jx + 4) ? GLASS[4]! : pick(pal, 0.5, x, y, 0.4));
    }
    bevel(img, 0, top, w, 3, TEAK, 4);
    for (let y = top + 3; y < h - 5; y++) for (let x = 0; x < w; x++) {
      const frame = x < 3 || x >= w - 3 || (x % 44 < 2);
      setPx(img, x, y, frame ? TEAK[3]! : mix(GLASS[4]!, CLOTH[2]!, 0.35));
    }
    goods(img, 4, w - 4, h - 6, 70 + seed, 7);
    fillRect(img, 0, h - 5, w, 5, TEAK, (_x, y) => 0.4, 0.2);
  }
  selOutline(img, 0.4);
  return { img, marks };
}


export function generateInterior(opts: GenerateOptions): GeneratedInterior {
  const info = ROOM_INFO[opts.type];
  const seed = opts.seed;
  const rng = mulberry32(seedHash(opts.type, seed, "room"));
  const width = opts.width ?? DEFAULT_SIZE.width;
  const height = opts.height ?? DEFAULT_SIZE.height;
  const door = doorMeta(opts.door ?? "left", width);
  const theme = themeFor(opts.type, seed);
  if (opts.hue) theme.hue += opts.hue;
  const id = opts.id ?? sceneIdFor(opts.type, seed);
  const name = opts.name ?? info.name;
  const halal = opts.halal ?? info.halal;

  const used: Array<{ x: number; y: number; w: number; h: number; zone?: Zone }> = [
    { x: door.x - 6, y: DOOR_TOP - 4, w: door.w + 12, h: height - DOOR_TOP + 4, zone: "any" },
  ];
  let counterMeta: CounterMeta | undefined;
  if (info.hasCounter && info.counter) {
    const cw = info.counter.w, ch = info.counter.h;
    const cx = Math.max(door.x + door.w + 24, Math.min(width - cw - 16, theme.counterX));
    counterMeta = {
      x: cx,
      y: height - ch,
      w: cw,
      h: ch,
      seller: { x: cx + Math.round(cw / 2), y: height },
      counterTop: 8,
    };
    used.push({ x: cx - 8, y: height - 50, w: cw + 16, h: 50, zone: "floor" });
  }

  const wall = createImage(width, height);
  const marks = createMarks(width, height);
  drawShell(wall, marks, {
    theme,
    type: opts.type,
    seed,
    door,
    counterX: counterMeta?.x,
    counterW: counterMeta?.w,
  });

  const items = place(rng, used, furniturePlan(opts.type, door, height, width, theme));
  drawFurniture(wall, marks, opts.type, items, rng);

  const dadoTop = height - FLOOR_H - DADO_H;
  wallClock(wall, Math.max(door.x + door.w + 16, 90 + (seed % 30)), dadoTop - 24, 10);
  if (info.signKey) {
    const pal = opts.type === "gold" || opts.type === "noodle" ? RED.slice(1) as Rgb[]
      : opts.type === "roti" ? GREEN.slice(1) as Rgb[]
      : opts.type === "hospital" ? GREEN.slice(1) as Rgb[]
      : opts.type === "police" ? BLUE.slice(1) as Rgb[]
      : opts.type === "post" ? RED.slice(1) as Rgb[]
      : TEAK.slice(1) as Rgb[];
    const text = opts.type === "gold" ? YELLOW[4]! : WHITE;
    boardScaled(wall, info.signKey as ThaiSignKey, Math.round(width * 0.55), 10, pal, text, 6, 3, 2, pal[0]);
  }
  if (halal && info.signKey !== "halal") {
    boardScaled(wall, "halal", 96, dadoTop - 28, GREEN.slice(1) as Rgb[], WHITE, 4, 2, 2);
  }

  selOutline(wall, 0.28);
  const wallNight = applyNight(wall, marks);

  let counter: RgbaImage | undefined;
  let counterNight: RgbaImage | undefined;
  if (counterMeta) {
    const c = drawCounter(opts.type, counterMeta.w, counterMeta.h, seed);
    counter = c.img;
    counterNight = applyNight(c.img, c.marks);
  }

  const doc: InteriorDoc = {
    format: "easyinterior/1",
    id,
    type: opts.type,
    kind: info.kind,
    seed,
    name,
    size: { width, height },
    shell: {
      wall: theme.wallHex,
      floor: theme.floor,
      dado: theme.dadoHex,
      door,
      windows: theme.windows,
      lights: theme.lights,
    },
    furniture: items,
    counter: counterMeta,
    exit: door,
    tags: ["interior", "easyinterior", ...info.tags, ...(theme.roomKind ? [theme.roomKind] : [])],
    ...(halal ? { halal: true } : {}),
    part: partIdFor(opts.type),
    counterPart: counterPartIdFor(opts.type),
    ...(theme.roomKind ? { roomKind: theme.roomKind } : {}),
  };

  return { doc, wall, wallNight, counter, counterNight };
}

export const DEFAULT_SEEDS = [1, 2, 7, 13] as const;
