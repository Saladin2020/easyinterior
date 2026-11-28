/**
 * DSK-11 room types as a plug-in for the DSK-10 perspective generator:
 *   rental (ห้องเช่า), hotel (lobby + reception), hotel_room, school (classroom), university (lecture hall).
 *
 * Each type is a furniture plan in the same shape `planFor` returns (floor groups by zone,
 * wall requests, lights) plus a few new pieces painted in DSK-10's 3D style (box3d faces,
 * contact shadow from drawPiece). Shell, door, windows, floor apron `prop_int_<type>_floor`
 * and the night version come from the generator. No religious decoration, no altars.
 */
import type { RgbaImage, RoomType } from "../shared/types.js";
import { BLUE, CLOTH, CREAM, GREEN, RED, STEEL, TEAK, WHITE, YELLOW, fillRect, hash, hline, markRect, mix, ramp, rect, setPx, shiftRamp, vline, type Rgb } from "./paint.js";
import { box3d, shadePx } from "./paint3d.js";
import type { FCtx, Piece } from "./furniture.js";
import type { RoomTheme } from "./theme.js";

export const DSK11_TYPES = ["rental", "hotel", "hotel_room", "school", "university"] as const;
export type Dsk11Type = (typeof DSK11_TYPES)[number];
export const isDsk11 = (t: string): t is Dsk11Type => (DSK11_TYPES as readonly string[]).includes(t);

/** Wall-hung pieces added by DSK-11 (drawn without a floor contact shadow). */
export const DSK11_WALL = new Set(["blackboard", "keyrack", "projscreen", "timetable", "artframe"]);

// Structural copies of the generator's plan types (kept here so this module has no import cycle).
export interface D11Group { w: number; make: (x: number) => Piece[]; must?: boolean }
export interface D11Wall { id: string; w: number; h: number; y: number; variant?: number; must?: boolean; above?: string }
export interface D11Plan {
  rightNeed: number; leftNeed: number;
  L: D11Group[]; B: D11Group[]; R: D11Group[];
  all?: D11Group[]; overlays?: Piece[]; wall: D11Wall[];
  lights: "tube" | "pendant" | "bulb" | "fan" | "tube+fan" | "pendant+fan" | "bulb+fan";
}
export interface D11Helpers {
  F: (id: string, w: number, h: number, d?: number, variant?: number) => D11Group;
  must: (g: D11Group) => D11Group;
  fp: (id: string, x: number, w: number, h: number, d: number, variant?: number) => Piece;
}

/** Plan for a DSK-11 room, or undefined for any other type. */
export function dsk11Plan(type: RoomType, _theme: RoomTheme, cw: number, h: D11Helpers): D11Plan | undefined {
  const { F, must, fp } = h;
  const P = (id: string, w: number, hh: number, y: number, extra?: Partial<D11Wall>): D11Wall => ({ id, w, h: hh, y, ...extra });
  /** two rows of pupils' desks, back row deeper in the room */
  const deskRows = (n: number, dw: number, id = "schooldesk"): D11Group => ({
    w: n * (dw + 8),
    make: (x) => {
      const out: Piece[] = [];
      for (let i = 0; i < n; i++) out.push(fp(id, x + i * (dw + 8) + 4, dw, 22, 12, i));
      for (let i = 0; i < n; i++) out.push(fp(id, x + i * (dw + 8), dw, 22, 26, i + 7));
      return out;
    },
  });
  switch (type) {
    case "rental":
      // one-room rental: bed, small desk, clothes rail, rice cooker shelf, luggage
      return {
        leftNeed: 0, rightNeed: 0, lights: "bulb+fan", L: [], B: [], R: [],
        all: [
          F("nightstand", 14, 24, 2),
          must({ w: 96, make: (x) => [fp("mat", x + 6, 84, 12, 26), fp("bed", x + 2, 90, 24, 4)] }),
          F("wardrobe", 32, 50, 0),
          must(F("studydesk", 44, 34, 6)),
          F("luggage", 18, 24, 14),
          F("kitchenette", 40, 32, 0),
          F("fan", 12, 30, 8),
        ],
        wall: [P("calendar", 14, 20, 132), P("clock", 14, 14, 104), P("poster", 18, 24, 128, { variant: 1 })],
      };
    case "hotel":
      // lobby: reception counter (seller = receptionist), key rack behind, sofas, luggage trolley
      return {
        leftNeed: 50, rightNeed: 120, lights: "pendant",
        L: [F("plant", 14, 30, 2), F("luggage", 18, 24, 12, 1)],
        B: [must(F("cabinet", Math.min(60, cw - 30), 36, 0))],
        R: [must({ w: 104, make: (x) => [fp("rug", x + 4, 96, 14, 26), fp("sofa", x + 6, 80, 22, 6), fp("lowtable", x + 30, 34, 9, 18)] }), F("plant", 14, 30, 2)],
        wall: [P("keyrack", 40, 22, 122, { must: true }), P("clock", 14, 14, 104), P("artframe", 34, 22, 124), P("artframe", 26, 20, 126, { variant: 1 })],
      };
    case "hotel_room":
      return {
        leftNeed: 0, rightNeed: 0, lights: "pendant", L: [], B: [], R: [],
        all: [
          F("lamp", 12, 30, 2),
          must({ w: 112, make: (x) => [fp("rug", x + 8, 96, 12, 26), fp("bed", x + 2, 108, 26, 4, 1)] }),
          F("nightstand", 14, 24, 2),
          F("tv", 50, 38, 0),
          F("luggage", 18, 24, 14),
          must(F("studydesk", 44, 34, 6, 1)),
          F("plant", 12, 24, 3),
        ],
        wall: [P("artframe", 40, 22, 124, { must: true }), P("clock", 14, 14, 104)],
      };
    case "school":
      // classroom: teacher's desk is the counter; blackboard, two rows of desks, bookshelf
      return {
        leftNeed: 40, rightNeed: 150, lights: "tube+fan",
        L: [F("homeshelf", 32, 46, 0), F("plant", 12, 24, 4)],
        B: [F("cabinet", Math.min(50, cw - 30), 30, 0)],
        R: [must(deskRows(3, 24)), F("homeshelf", 30, 44, 0)],
        wall: [P("blackboard", 96, 34, 120, { must: true }), P("timetable", 30, 22, 128), P("clock", 14, 14, 104), P("map", 34, 24, 128)],
      };
    case "university":
      // lecture hall: lectern is the counter; projector screen, long tiered desks
      return {
        leftNeed: 40, rightNeed: 170, lights: "tube",
        L: [F("watercooler", 12, 30, 0), F("plant", 14, 28, 2)],
        B: [],
        R: [must(deskRows(3, 34, "lecturedesk")), F("homeshelf", 36, 50, 0)],
        wall: [P("projscreen", 92, 40, 112, { must: true }), P("notice", 40, 26, 128), P("clock", 14, 14, 104)],
      };
    default:
      return undefined;
  }
}

const WOOD = (th: RoomTheme) => shiftRamp(TEAK, th.hue * 0.25);
const DARK = ramp("#1a1c1e", "#26292c", "#34383c", "#464b50", "#5a6066");
const BOARD = ramp("#123222", "#1a4430", "#22563c", "#2e6a4a", "#3e7e5a");

function blackboard(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  rect(c.img, p.x, p.y, p.w, p.h, wood[2]!);
  fillRect(c.img, p.x + 2, p.y + 2, p.w - 4, p.h - 6, BOARD, (x, y) => 0.45 + ((x * 3 + y) % 23 === 0 ? 0.15 : 0), 0.08);
  // chalk: a few lines of "writing" (abstract strokes, not real text) and a simple sum
  for (let k = 0; k < 4; k++) {
    const len = 18 + ((hash(k, p.x, 5) * (p.w - 40)) | 0);
    for (let x = p.x + 6; x < p.x + 6 + len; x++) if ((x + k) % 5 !== 0) setPx(c.img, x, p.y + 6 + k * 6, mix(WHITE, BOARD[3]!, 0.25));
  }
  const sx = p.x + p.w - 22, sy = p.y + 8;
  hline(c.img, sx, sx + 4, sy + 2, WHITE); vline(c.img, sx + 2, sy, sy + 4, WHITE); // +
  hline(c.img, sx + 8, sx + 12, sy + 1, WHITE); hline(c.img, sx + 8, sx + 12, sy + 3, WHITE); // =
  // chalk ledge with chalk and a duster
  hline(c.img, p.x + 1, p.x + p.w - 2, p.y + p.h - 3, wood[3]!);
  hline(c.img, p.x + 1, p.x + p.w - 2, p.y + p.h - 2, wood[1]!);
  rect(c.img, p.x + 10, p.y + p.h - 4, 4, 1, WHITE);
  rect(c.img, p.x + 18, p.y + p.h - 4, 3, 1, YELLOW[4]!);
  rect(c.img, p.x + p.w - 16, p.y + p.h - 5, 7, 2, CLOTH[2]!);
  for (let yy = p.y + 2; yy <= p.y + p.h + 1; yy++) shadePx(c.img, p.x + p.w, yy, 0.8);
}

function keyrack(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  rect(c.img, p.x, p.y, p.w, p.h, wood[1]!);
  fillRect(c.img, p.x + 1, p.y + 1, p.w - 2, p.h - 2, wood, () => 0.55, 0.1);
  const cols = Math.max(3, Math.floor((p.w - 4) / 7));
  for (let r = 0; r < 2; r++) for (let k = 0; k < cols; k++) {
    const x = p.x + 4 + k * 7, y = p.y + 4 + r * 9;
    setPx(c.img, x, y, STEEL[4]!);
    if (hash(k, r, c.seed) > 0.3) { vline(c.img, x, y + 1, y + 3, YELLOW[3]!); rect(c.img, x - 1, y + 4, 3, 2, [RED, BLUE, GREEN][(k + r) % 3]![3]!); }
  }
  for (let yy = p.y + 1; yy <= p.y + p.h; yy++) shadePx(c.img, p.x + p.w, yy, 0.82);
}

function projscreen(c: FCtx, p: Piece): void {
  // roller case, white screen with a projected slide (bars), pull cord
  rect(c.img, p.x - 2, p.y, p.w + 4, 3, DARK[3]!);
  fillRect(c.img, p.x, p.y + 3, p.w, p.h - 5, ramp("#d8dcdc", "#eef0f0", "#fafbfb"), (_x, y) => 0.6 - (y - p.y) / 200, 0.03);
  const bx = p.x + 10, by = p.y + p.h - 8;
  hline(c.img, bx, p.x + p.w - 10, by, STEEL[2]!);
  vline(c.img, bx, p.y + 9, by, STEEL[2]!);
  [10, 16, 7, 20, 13].forEach((hh, k) => rect(c.img, bx + 6 + k * 12, by - hh, 7, hh, [BLUE, GREEN, YELLOW, RED, BLUE][k]![3]!));
  rect(c.img, p.x + 8, p.y + 6, 28, 2, BLUE[2]!);
  markRect(c.marks, c.img.width, p.x, p.y + 3, p.w, p.h - 5, "light");
  hline(c.img, p.x, p.x + p.w - 1, p.y + p.h - 2, DARK[2]!);
  vline(c.img, p.x + (p.w >> 1), p.y + p.h - 1, p.y + p.h + 2, DARK[2]!);
}

function timetable(c: FCtx, p: Piece): void {
  rect(c.img, p.x, p.y, p.w, p.h, STEEL[2]!);
  fillRect(c.img, p.x + 1, p.y + 1, p.w - 2, p.h - 2, ramp("#eef0ea", "#fbfcf8"), () => 0.5, 0.03);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) {
    const pal = [BLUE, GREEN, YELLOW, RED, CLOTH][(r * 3 + k + c.seed) % 5]!;
    rect(c.img, p.x + 3 + k * 6, p.y + 3 + r * 4, 5, 3, pal[4]!);
  }
  for (let yy = p.y + 1; yy <= p.y + p.h; yy++) shadePx(c.img, p.x + p.w, yy, 0.82);
}

function artframe(c: FCtx, p: Piece): void {
  // framed landscape: sky, hills, sea or rice field (no figures, no religious motifs)
  const wood = WOOD(c.theme);
  rect(c.img, p.x, p.y, p.w, p.h, wood[1]!);
  rect(c.img, p.x + 1, p.y + 1, p.w - 2, p.h - 2, wood[3]!);
  const ix = p.x + 3, iy = p.y + 3, iw = p.w - 6, ih = p.h - 6;
  const ground: Rgb[] = p.variant % 2 ? BLUE : GREEN;
  for (let y = iy; y < iy + ih; y++) for (let x = ix; x < ix + iw; x++) {
    const hill = iy + Math.round(ih * 0.55 + Math.sin((x - ix) / 4 + c.seed) * 2);
    setPx(c.img, x, y, y < hill ? mix(BLUE[4]!, CREAM[4]!, (y - iy) / ih) : ground[2 + ((x + y) % 7 === 0 ? 1 : 0)]!);
  }
  setPx(c.img, ix + iw - 4, iy + 2, YELLOW[4]!); setPx(c.img, ix + iw - 3, iy + 2, YELLOW[4]!);
  for (let yy = p.y + 1; yy <= p.y + p.h; yy++) shadePx(c.img, p.x + p.w, yy, 0.82);
}

function schooldesk(c: FCtx, p: Piece, wide: boolean): void {
  const wood = WOOD(c.theme);
  const metal = ramp("#3a4a5a", "#4e6072", "#66788a", "#8a9aaa", "#b0bcc8");
  const topY = p.y + 6;
  // chair behind the desk (back row of the seat sticks up)
  const chx = p.x + (p.w >> 1) - 4;
  box3d(c.img, chx, p.y + 2, 8, 6, wood, { zones: c.zones, top: 0, side: 0, tone: 0.4 });
  // desk top + metal legs + book bag hook
  box3d(c.img, p.x, topY, p.w, 3, wide ? ramp("#8a8478", "#aaa498", "#c8c2b6", "#e0dace", "#f0ece4") : wood, { zones: c.zones, top: 4 });
  for (const lx of [p.x + 1, p.x + p.w - 3]) box3d(c.img, lx, topY + 3, 2, p.h - 9, metal, { zones: c.zones, top: 0, side: 0, tone: 0.4 });
  if (!wide) rect(c.img, p.x + 2, topY + 4, p.w - 4, 4, metal[1]!); // book shelf under the top
  hline(c.img, p.x + 2, p.x + p.w - 3, p.y + p.h - 3, metal[1]!); // foot bar
  // things on the desk: a book or notebook, a pencil case
  const v = p.variant;
  rect(c.img, p.x + 3 + (v % 3) * 2, topY - 2, 7, 2, [BLUE, RED, GREEN, YELLOW][v % 4]![3]!);
  if (v % 2) rect(c.img, p.x + p.w - 9, topY - 1, 5, 1, CLOTH[3]!);
  if (wide && v % 3 === 0) { rect(c.img, p.x + p.w - 14, topY - 4, 9, 4, DARK[2]!); rect(c.img, p.x + p.w - 13, topY - 3, 7, 2, BLUE[3]!); } // laptop
}

function studydesk(c: FCtx, p: Piece): void {
  const wood = WOOD(c.theme);
  const topY = p.y + p.h - 18;
  box3d(c.img, p.x, topY, p.w, 3, wood, { zones: c.zones, top: 4 });
  box3d(c.img, p.x + p.w - 14, topY + 3, 12, 15, wood, { zones: c.zones, top: 0, tone: 0.42 });
  for (let k = 0; k < 2; k++) hline(c.img, p.x + p.w - 12, p.x + p.w - 5, topY + 7 + k * 5, wood[1]!);
  box3d(c.img, p.x + 2, topY + 3, 2, 15, wood, { zones: c.zones, top: 0, side: 0, tone: 0.35 });
  // desk lamp + books / laptop
  vline(c.img, p.x + 5, topY - 10, topY - 1, STEEL[2]!);
  rect(c.img, p.x + 3, topY - 12, 7, 3, p.variant ? CREAM[3]! : GREEN[3]!);
  markRect(c.marks, c.img.width, p.x + 4, topY - 9, 5, 2, "light");
  for (let k = 0; k < 3; k++) rect(c.img, p.x + 12 + k * 3, topY - 8 + k, 2, 8 - k, [BLUE, RED, YELLOW][k]![3]!);
  rect(c.img, p.x + 24, topY - 4, 12, 4, DARK[2]!); rect(c.img, p.x + 25, topY - 3, 10, 2, BLUE[3]!);
  // stool
  box3d(c.img, p.x + 16, topY + 8, 10, 2, wood, { zones: c.zones, top: 2, side: 0 });
  for (const lx of [p.x + 17, p.x + 24]) vline(c.img, lx, topY + 10, p.y + p.h - 1, wood[1]!);
}

function luggage(c: FCtx, p: Piece): void {
  const pal = p.variant % 2 ? shiftRamp(BLUE, c.seed * 13) : shiftRamp(RED, c.seed * 7);
  box3d(c.img, p.x, p.y + 6, p.w, p.h - 8, pal, { zones: c.zones, top: 2 });
  for (let k = 1; k < 3; k++) vline(c.img, p.x + Math.round((p.w * k) / 3), p.y + 8, p.y + p.h - 4, pal[1]!);
  // telescopic handle + wheels
  vline(c.img, p.x + 3, p.y, p.y + 5, STEEL[2]!); vline(c.img, p.x + p.w - 4, p.y, p.y + 5, STEEL[2]!);
  hline(c.img, p.x + 3, p.x + p.w - 4, p.y, STEEL[3]!);
  setPx(c.img, p.x + 2, p.y + p.h - 1, DARK[1]!); setPx(c.img, p.x + p.w - 3, p.y + p.h - 1, DARK[1]!);
}

function lamp(c: FCtx, p: Piece): void {
  const shade = ramp("#a88a5a", "#c8a870", "#e8cc90", "#f4e2b0", "#fff4d0");
  vline(c.img, p.x + (p.w >> 1), p.y + 8, p.y + p.h - 2, STEEL[1]!);
  hline(c.img, p.x + 2, p.x + p.w - 3, p.y + p.h - 1, STEEL[1]!);
  box3d(c.img, p.x + 1, p.y, p.w - 2, 8, shade, { zones: c.zones, top: 0, side: 0, tone: 0.75 });
  markRect(c.marks, c.img.width, p.x + 1, p.y, p.w - 2, 8, "light");
}

function kitchenette(c: FCtx, p: Piece): void {
  // low shelf with a rice cooker, kettle and dishes (rental rooms have no kitchen)
  const wood = WOOD(c.theme);
  box3d(c.img, p.x, p.y + 12, p.w, p.h - 12, wood, { zones: c.zones, top: 3 });
  hline(c.img, p.x + 2, p.x + p.w - 3, p.y + 21, wood[1]!);
  for (let k = 0; k < 4; k++) rect(c.img, p.x + 3 + k * 8, p.y + 23, 6, 2, CREAM[3 + (k % 2)]!);
  rect(c.img, p.x + 3, p.y + 3, 12, 9, CREAM[4]!); rect(c.img, p.x + 4, p.y + 2, 10, 2, CREAM[3]!); setPx(c.img, p.x + 8, p.y + 6, RED[3]!);
  rect(c.img, p.x + 20, p.y + 5, 8, 7, STEEL[3]!); rect(c.img, p.x + 28, p.y + 7, 2, 2, STEEL[2]!);
}

/** Paint a DSK-11 piece; false when the id is not one of ours. */
export function dsk11Draw(c: FCtx, p: Piece): boolean {
  switch (p.id) {
    case "blackboard": blackboard(c, p); return true;
    case "keyrack": keyrack(c, p); return true;
    case "projscreen": projscreen(c, p); return true;
    case "timetable": timetable(c, p); return true;
    case "artframe": artframe(c, p); return true;
    case "schooldesk": schooldesk(c, p, false); return true;
    case "lecturedesk": schooldesk(c, p, true); return true;
    case "studydesk": studydesk(c, p); return true;
    case "luggage": luggage(c, p); return true;
    case "lamp": lamp(c, p); return true;
    case "kitchenette": kitchenette(c, p); return true;
    default: return false;
  }
}

/**
 * Repaint the counter front for staffed DSK-11 rooms (the generic counter shows shop goods):
 * hotel = wood reception desk with a brass strip and a bell, school = teacher's desk with
 * drawers, university = lectern-style desk with a laptop. Keeps the top face drawn by the generator.
 */
export function dsk11CounterFront(type: RoomType, theme: RoomTheme, img: RgbaImage, head: number): void {
  if (type !== "hotel" && type !== "school" && type !== "university") return;
  const w = img.width, h = img.height;
  const wood = WOOD(theme);
  const fy = head + 4, fb = h - 4;
  for (let y = fy; y < fb; y++) for (let x = 0; x < w; x++) {
    let t = 0.5 - ((y - fy) / Math.max(1, fb - fy)) * 0.15;
    if (y === fy) t = 0.28;
    if (x < 2) t += 0.12;
    if (x >= w - 2) t -= 0.12;
    setPx(img, x, y, wood[Math.max(0, Math.min(wood.length - 1, Math.round(t * (wood.length - 1) + (hash(x, y, 9) - 0.5) * 0.8)))]!);
  }
  if (type === "hotel") {
    const n = Math.max(2, Math.round(w / 40));
    for (let k = 0; k < n; k++) {
      const x0 = Math.round((w * k) / n) + 4, x1 = Math.round((w * (k + 1)) / n) - 4;
      rect(img, x0, fy + 3, x1 - x0, fb - fy - 6, wood[1]!);
      fillRect(img, x0 + 1, fy + 4, x1 - x0 - 2, fb - fy - 8, wood, () => 0.62, 0.08);
    }
    hline(img, 1, w - 2, fy + 1, YELLOW[3]!);
    // bell and a guest book on the top
    rect(img, (w >> 1) + 20, head - 3, 5, 3, YELLOW[3]!); setPx(img, (w >> 1) + 22, head - 4, YELLOW[4]!);
    rect(img, (w >> 1) - 30, head - 2, 12, 2, CLOTH[2]!);
  } else if (type === "school") {
    // two drawer columns and a modesty panel between them; books and a pot of chalk on top
    for (const x0 of [3, w - 23]) {
      rect(img, x0, fy + 2, 20, fb - fy - 3, wood[1]!);
      for (let k = 0; k < 3; k++) { fillRect(img, x0 + 1, fy + 3 + k * 7, 18, 6, wood, () => 0.6, 0.06); rect(img, x0 + 8, fy + 5 + k * 7, 4, 1, STEEL[3]!); }
    }
    fillRect(img, 25, fy + 4, w - 50, fb - fy - 10, wood, () => 0.38, 0.06);
    for (let k = 0; k < 3; k++) rect(img, 8 + k * 4, head - 6 + k, 3, 6 - k, [BLUE, RED, GREEN][k]![3]!);
    rect(img, w - 18, head - 4, 5, 4, CREAM[3]!); setPx(img, w - 17, head - 5, WHITE);
  } else {
    // lecture desk: grey laminate panel, cable grommet, laptop and a microphone on the top
    const lam = ramp("#5a5a58", "#7a7a76", "#9a9a94", "#bcbcb4", "#dadad2");
    for (let y = fy + 2; y < fb - 1; y++) for (let x = 3; x < w - 3; x++) setPx(img, x, y, lam[(y - fy) % 9 === 0 ? 1 : 2]!);
    hline(img, 3, w - 4, fy + 2, wood[3]!);
    rect(img, (w >> 1) - 10, fy + 6, 20, 2, lam[0]!);
    rect(img, 8, head - 6, 14, 6, DARK[2]!); rect(img, 9, head - 5, 12, 4, BLUE[3]!);
    vline(img, w - 14, head - 8, head - 1, DARK[3]!); rect(img, w - 15, head - 10, 3, 2, DARK[1]!);
  }
}
