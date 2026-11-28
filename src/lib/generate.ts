/**
 * Seeded interior generator (DSK-10 depth redesign).
 *
 * The room is painted as one 480×272 image in a cheated one-point perspective
 * (see theme.ts for the bands): a back wall with cornice, dado and baseboard, side-wall
 * wedges, a ceiling (or exposed roof), a floor plane with real depth and a slab edge.
 * Furniture is laid out per room type on the floor plane (with a depth in px from the
 * back wall) or hung on the wall, at 48 px character scale, with contact shadows.
 *
 * The image is then split: rows 0..223 → the back-wall part (unchanged 480×224 size and
 * id), rows 224..271 → a new front-layer floor apron part `prop_int_<type>_floor`, so the
 * floor runs in front of the characters' feet instead of the old street-brick strip.
 */
import { DEFAULT_SIZE, ROOM_INFO, counterPartIdFor, partIdFor, sceneIdFor } from "../shared/catalog.js";
import type { CounterMeta, DoorMeta, GenerateOptions, InteriorDoc, PlacedProp, RgbaImage, RoomType } from "../shared/types.js";
import {
  BLUE, CLOTH, CREAM, GREEN, GLASS, RED, STEEL, TEAK, WHITE, YELLOW,
  applyNight, ball, boardScaled, createImage, createMarks, fillRect, hash, hline, markRect, mix, mulberry32, pick, ramp, rect, rgb,
  seedHash, selOutline, setPx, shiftRamp, signW, vline, type Rgb,
} from "./paint.js";
import { Z, box3d, contactShadow, createZones, shadePx } from "./paint3d.js";
import { drawShell, isCivic, isStilt, WIN_H, WIN_TOP, WIN_W, type ShellCtx } from "./shell.js";
import { drawPiece, type FCtx, type Piece } from "./furniture.js";
import { dsk11CounterFront, dsk11Plan } from "./roomsDsk11.js";
import type { ThaiSignKey } from "./thaiSignText.js";
import { CEIL_BACK, DOOR_TOP, DOOR_W, DOOR_X, FEET_Y, FLOOR_BACK, ROOM_H, SIDE_W, houseRoomKind, themeFor, type RoomTheme } from "./theme.js";
export { houseRoomKind } from "./theme.js";

export interface GeneratedInterior {
  doc: InteriorDoc;
  /** Back wall + floor behind the feet line (0..height). */
  wall: RgbaImage;
  wallNight: RgbaImage;
  /** DSK-10: front floor apron below the feet line (height..ROOM_H), front layer. */
  floor?: RgbaImage;
  floorNight?: RgbaImage;
  counter?: RgbaImage;
  counterNight?: RgbaImage;
}

function doorMeta(side: "left" | "right", width: number): DoorMeta {
  const x = side === "left" ? DOOR_X : width - DOOR_X - DOOR_W;
  return { x, w: DOOR_W, top: DOOR_TOP, side, kind: "exit" };
}

// ---------------------------------------------------------------- layout

interface Group {
  w: number;
  make: (x: number) => Piece[];
  must?: boolean;
}

const F = (id: string, w: number, h: number, d = 0, variant = 0): Group => ({
  w,
  make: (x) => [{ id, x, y: FLOOR_BACK + 1 + d - h, w, h, d, variant }],
});
const must = (g: Group): Group => ({ ...g, must: true });
const fp = (id: string, x: number, w: number, h: number, d: number, variant = 0): Piece => ({ id, x, y: FLOOR_BACK + 1 + d - h, w, h, d, variant });

/** Table with a seat each side. */
function tableSet(table: string, seat: string, tw: number, th: number, sw: number, sh: number, d = 12): Group {
  const w = tw + sw * 2 + 4;
  return {
    w,
    make: (x) => [
      fp(seat, x, sw, sh, d - 3, 1),
      fp(table, x + sw + 2, tw, th, d),
      fp(seat, x + sw + tw + 4, sw, sh, d + 2, 0),
    ],
  };
}

function layout(groupsIn: Group[], x0: number, x1: number, rng: () => number): Piece[] {
  const span = x1 - x0;
  // seeded mirror of the arrangement inside a zone (keeps "must" pieces, changes the room)
  const groups = rng() < 0.5 ? groupsIn.slice().reverse() : groupsIn;
  const kept: Group[] = [];
  let used = 0;
  for (const g of groups) {
    const extra = kept.length ? 6 : 0;
    if (used + extra + g.w <= span || g.must) { kept.push(g); used += extra + g.w; }
  }
  if (!kept.length) return [];
  const slack = Math.max(0, span - used);
  const gaps = kept.length + 1;
  const out: Piece[] = [];
  let x = x0 + Math.round((slack / gaps) * (0.4 + rng() * 0.6));
  for (const [i, g] of kept.entries()) {
    out.push(...g.make(Math.round(Math.min(x, x1 - g.w))));
    x += g.w + 6 + (i < kept.length - 1 ? Math.round(slack / gaps) : 0);
  }
  return out;
}

interface WallReq { id: string; w: number; h: number; y: number; variant?: number; must?: boolean; /** hang above this floor piece */ above?: string }

interface Plan {
  rightNeed: number;
  leftNeed: number;
  L: Group[];
  B: Group[];
  R: Group[];
  /** whole-room groups for rooms without a counter */
  all?: Group[];
  /** floor overlays (rugs, mats) placed by x in the room, drawn first */
  overlays?: Piece[];
  wall: WallReq[];
  lights: "tube" | "pendant" | "bulb" | "fan" | "tube+fan" | "pendant+fan" | "bulb+fan";
}

function planFor(type: RoomType, theme: RoomTheme, cw: number): Plan {
  const kind = theme.roomKind;
  const shelfH = 64;
  const P = (id: string, w: number, h: number, y: number, extra?: Partial<WallReq>): WallReq => ({ id, w, h, y, ...extra });
  const d11 = dsk11Plan(type, theme, cw, { F, must, fp });
  if (d11) return d11;
  switch (type) {
    case "grocery":
      return {
        leftNeed: 40, rightNeed: 100, lights: "tube",
        L: [F("sack", 12, 14, 7), F("sack", 12, 14, 9, 1), F("jar", 14, 18, 3)],
        B: [must(F("shelfgoods", cw - 10, shelfH, 0))],
        R: [F("cooler", 24, 46, 1), F("shelfgoods", 50, 56, 0), F("plant", 12, 24, 8)],
        wall: [P("calendar", 14, 20, 132), P("clock", 14, 14, 106), P("poster", 18, 24, 130, { variant: 2 })],
      };
    case "noodle":
      return {
        leftNeed: 40, rightNeed: 110, lights: "tube+fan",
        L: [F("plant", 12, 22, 8)],
        B: [must(F("cart", Math.min(70, cw - 40), 34, 1)), F("shelfgoods", 40, 50, 0)],
        R: [must(tableSet("table", "stool", 40, 17, 9, 11, 12)), F("cooler", 24, 46, 1)],
        wall: [P("menu", 54, 24, 132), P("clock", 14, 14, 104), P("calendar", 14, 20, 134), P("wallshelf", 50, 10, 120)],
      };
    case "roti":
      return {
        leftNeed: 40, rightNeed: 110, lights: "tube+fan",
        L: [F("plant", 12, 22, 8)],
        B: [must(F("roticart", Math.min(64, cw - 46), 30, 1)), must(F("urn", 30, 28, 0))],
        R: [must(tableSet("table", "stool", 40, 17, 9, 11, 12)), F("cooler", 24, 46, 1)],
        wall: [P("menu", 54, 24, 132), P("clock", 14, 14, 104), P("wallshelf", 50, 10, 120)],
      };
    case "cafe":
      return {
        leftNeed: 46, rightNeed: 110, lights: "pendant",
        L: [F("cake", 38, 28, 4), F("plant", 12, 26, 6)],
        B: [must(F("cabinet", Math.min(70, cw - 30), 40, 0))],
        R: [must(tableSet("cafetable", "chair", 30, 18, 12, 22, 13)), F("plant", 14, 30, 2)],
        wall: [P("menu", 50, 26, 128), P("wallshelf", 56, 10, 114), P("poster", 18, 24, 132, { variant: 1 }), P("clock", 14, 14, 102)],
      };
    case "gold":
      return {
        leftNeed: 40, rightNeed: 110, lights: "tube",
        L: [F("safe", 24, 30, 2), F("plant", 12, 26, 6)],
        B: [must(F("vitrine", Math.floor((cw - 18) / 2), 58, 0)), must(F("vitrine", Math.floor((cw - 18) / 2), 58, 0))],
        R: [must({ w: 62, make: (x) => [fp("case", x, 50, 24, 8), fp("stool", x + 52, 9, 11, 14, 1)] }), F("mirror", 16, 46, 0), F("plant", 12, 24, 4)],
        wall: [P("clock", 14, 14, 104), P("calendar", 14, 20, 134)],
      };
    case "clothes":
      return {
        leftNeed: 30, rightNeed: 120, lights: "tube",
        L: [F("mannequin", 14, 42, 8)],
        B: [must(F("folded", cw - 20, 52, 0))],
        R: [must(F("rail", 48, 40, 7)), F("mirror", 16, 46, 0), F("fitting", 38, 58, 0)],
        wall: [P("poster", 18, 24, 130, { variant: 3 }), P("clock", 14, 14, 104)],
      };
    case "stationery":
      return {
        leftNeed: 30, rightNeed: 110, lights: "tube",
        L: [F("spinner", 16, 38, 8)],
        B: [must(F("papershelf", cw - 10, shelfH, 0))],
        R: [F("copier", 28, 26, 4), must(F("case", 46, 24, 8)), F("shelfgoods", 40, 56, 0)],
        wall: [P("poster", 18, 24, 130), P("calendar", 14, 20, 134), P("clock", 14, 14, 104)],
      };
    case "hospital":
      return {
        leftNeed: 34, rightNeed: 156, lights: "tube",
        L: [F("wheelchair", 20, 22, 9), F("kiosk", 14, 32, 2)],
        B: [F("filing", 18, 32, 0), F("filing", 18, 32, 0), F("watercooler", 12, 30, 0)],
        R: [
          must({ w: 96, make: (x) => [fp("privacy", x, 44, 60, 0), fp("bed", x + 2, 80, 24, 3), fp("iv", x + 86, 8, 44, 6)] }),
          must(F("bench", 54, 20, 7)),
        ],
        wall: [P("medicine", 50, 30, 126, { must: true }), P("poster", 18, 24, 130, { must: true, variant: 0 }), P("queue", 26, 12, 108), P("clock", 14, 14, 104), P("poster", 18, 24, 132, { variant: 1 })],
      };
    case "police":
      return {
        leftNeed: 40, rightNeed: 120, lights: "tube",
        L: [F("plant", 14, 28, 4), F("watercooler", 12, 30, 0)],
        B: [F("lockers", 40, 48, 0), F("filing", 18, 34, 0), F("filing", 18, 34, 0)],
        R: [must(F("desk", 50, 18, 9)), F("bench", 54, 20, 6)],
        wall: [P("notice", 44, 28, 128), P("map", 40, 28, 126), P("clock", 14, 14, 104)],
      };
    case "post":
      return {
        leftNeed: 40, rightNeed: 120, lights: "tube",
        L: [must(F("postbox", 16, 32, 7))],
        B: [must(F("pigeon", Math.min(72, cw - 50), 48, 0)), F("parcel", 28, 30, 2)],
        R: [F("scale", 18, 24, 7), F("parcel", 26, 22, 5), F("bench", 54, 20, 6)],
        wall: [P("poster", 18, 24, 130, { variant: 3 }), P("calendar", 14, 20, 134), P("queue", 26, 12, 108), P("clock", 14, 14, 104)],
      };
    case "bank":
      return {
        leftNeed: 50, rightNeed: 110, lights: "tube",
        L: [must(F("atm", 22, 42, 1)), F("kiosk", 14, 32, 6)],
        B: [F("filing", 18, 34, 0), F("filing", 18, 34, 0)],
        R: [must(F("bench", 60, 20, 7)), F("plant", 14, 30, 2)],
        wall: [P("vault", 40, 40, 118), P("queue", 26, 12, 108), P("poster", 20, 26, 128, { variant: 2 }), P("clock", 14, 14, 104)],
      };
    case "district":
      return {
        leftNeed: 40, rightNeed: 120, lights: "tube",
        L: [F("kiosk", 14, 32, 4), F("plant", 14, 28, 2)],
        B: [F("papershelf", 56, 58, 0), F("filing", 18, 34, 0), F("filing", 18, 34, 0)],
        R: [must(F("bench", 60, 20, 7)), F("desk", 46, 18, 10)],
        wall: [P("notice", 44, 28, 128), P("map", 40, 28, 126), P("queue", 26, 12, 108), P("clock", 14, 14, 104)],
      };
    case "office":
      return {
        leftNeed: 40, rightNeed: 150, lights: "tube",
        L: [F("plant", 14, 30, 2), F("watercooler", 12, 30, 0)],
        B: [F("filing", 18, 34, 0), F("copier", 28, 26, 2)],
        R: [must(F("desk", 46, 18, 10)), F("desk", 46, 18, 7), F("filing", 18, 34, 0)],
        wall: [P("whiteboard", 50, 28, 126), P("calendar", 14, 20, 134), P("clock", 14, 14, 104), P("poster", 18, 24, 130, { variant: 1 })],
      };
    default:
      break;
  }
  // houses
  const stilt = isStilt(type);
  const lights: Plan["lights"] = stilt ? "bulb" : "pendant+fan";
  const photos = type === "house_chinese"
    ? [P("photo", 12, 14, 128, { must: true }), P("photo", 12, 14, 128, { must: true }), P("photo", 14, 16, 126)]
    : [P("photo", 12, 14, 128)];
  if (kind === "kitchen") {
    return {
      leftNeed: 0, rightNeed: 0, lights, L: [], B: [], R: [],
      all: stilt
        ? [must(F("kitchen", 84, 22, 0)), F("stove", 14, 16, 8), F("jar", 16, 20, 2), must(tableSet("diningtable", "chair", 44, 18, 12, 22, 12)), F("plant", 12, 22, 4)]
        : [must(F("kitchen", 92, 22, 0)), F("fridge", 22, 44, 0), must(tableSet("diningtable", "chair", 46, 18, 12, 22, 12)), F("plant", 12, 24, 4)],
      wall: [P("wallcabinet", 70, 16, 124, { must: true, above: "kitchen" }), P("calendar", 14, 20, 132), P("clock", 14, 14, 104), ...photos],
    };
  }
  if (kind === "bedroom") {
    return {
      leftNeed: 0, rightNeed: 0, lights, L: [], B: [], R: [],
      all: stilt
        ? [must(F("net", 84, 36, 6)), F("wardrobe", 34, 50, 0), F("fan", 12, 30, 8), F("cabinet", 36, 34, 0)]
        : [F("nightstand", 14, 24, 2), must({ w: 92, make: (x) => [fp("rug", x + 10, 70, 12, 26), fp("bed", x + 2, 88, 24, 3)] }), F("wardrobe", 36, 52, 0), F("dresser", 32, 36, 0), F("fan", 12, 30, 8)],
      overlays: [],
      wall: [P("clock", 14, 14, 104), P("calendar", 14, 20, 132), ...photos],
    };
  }
  // living room
  return {
    leftNeed: 0, rightNeed: 0, lights, L: [], B: [], R: [],
    all: stilt
      ? [F("cabinet", 40, 40, 0), must({ w: 110, make: (x) => [fp("mat", x, 110, 22, 26), fp("cushion", x + 8, 44, 8, 6), fp("lowtable", x + 36, 40, 8, 15)] }), F("fan", 12, 30, 7), ...(type === "house_thai" ? [] : [F("tv", 46, 38, 0)]), F("plant", 12, 24, 3)]
      : [F("homeshelf", 40, 48, 0), must({ w: 100, make: (x) => [fp("rug", x + 6, 88, 18, 25), fp("sofa", x + 4, 80, 22, 4), fp("lowtable", x + 26, 36, 9, 16)] }), F("tv", 50, 38, 0), F("fan", 12, 30, 8), F("plant", 14, 28, 3)],
    overlays: [],
    wall: [...photos, P("calendar", 14, 20, 132), P("clock", 14, 14, 104)],
  };
}

interface Interval { a: number; b: number }

function overlaps(a: Interval, b: Interval, pad = 0): boolean {
  return a.a < b.b + pad && b.a < a.b + pad;
}

// ---------------------------------------------------------------- counter

const SCREEN_TYPES = new Set<RoomType>(["bank", "post", "district", "police"]);

function drawCounter(type: RoomType, theme: RoomTheme, w: number, h: number, seed: number, head: number): { img: RgbaImage; marks: Uint8Array } {
  const img = createImage(w, h);
  const marks = createMarks(w, h);
  const wood = shiftRamp(TEAK, theme.hue * 0.2);
  const civic = isCivic(type);
  const topT = head;
  const topH = 4;
  const kick = 4;
  const frontPal: Rgb[] =
    type === "gold" ? wood
    : type === "hospital" ? ramp("#9ab8bc", "#bcd4d6", "#d6e8ea", "#eaf4f4", "#f6fbfb")
    : type === "police" ? ramp("#2a3a5a", "#3a4e74", "#4e6690", "#6a84ac", "#9ab0cc")
    : type === "post" ? ramp("#8a3a14", "#b44a22", "#d46a3a", "#e88a5a", "#f4b088")
    : type === "bank" || type === "office" || type === "district" ? ramp("#6a5a48", "#8a7660", "#a8947a", "#c4b096", "#ddd0b8")
    : type === "noodle" ? ramp("#6a7278", "#8a9298", "#aab2b8", "#ccd2d6", "#e6eaec")
    : wood;
  const topPal: Rgb[] = civic || type === "noodle" ? ramp("#9a9890", "#bcbab2", "#d8d6ce", "#ecebe4", "#f8f7f2") : wood;
  // top face (receding), front nosing, front face, kick plate
  for (let r = 0; r < topH; r++) for (let x = 0; x < w; x++) setPx(img, x, topT + r, pick(topPal, r === topH - 1 ? 0.95 : 0.7 + r * 0.05, x, topT + r, 0.08));
  const fy = topT + topH;
  const fh = h - fy - kick;
  for (let y = fy; y < fy + fh; y++) for (let x = 0; x < w; x++) {
    let t = 0.55 - ((y - fy) / fh) * 0.15;
    if (y === fy) t = 0.25;
    if (x < 2) t += 0.12;
    if (x >= w - 2) t -= 0.12;
    setPx(img, x, y, pick(frontPal, t, x, y, 0.12));
  }
  // front design
  if (type === "gold") {
    // glass front showing gold on red velvet, lit
    const velvet = ramp("#3a0a10", "#5a1018", "#7a1a22", "#9a2a30");
    for (let y = fy + 2; y < fy + fh - 3; y++) for (let x = 4; x < w - 4; x++) {
      const post = (x - 4) % 46 < 2;
      setPx(img, x, y, post ? wood[3]! : pick(velvet, 0.55, x, y, 0.1));
    }
    for (let x = 8; x < w - 8; x += 6) if ((x - 4) % 46 > 4) { ball(img, x, fy + 6, 2, YELLOW); setPx(img, x, fy + 6, velvet[1]!); }
    for (let x = 6; x < w - 6; x += 4) if ((x - 4) % 46 > 3) hline(img, x, x + 2, fy + 11, YELLOW[4]!);
    for (let y = fy + 2; y < fy + fh - 3; y++) for (let x = 4; x < w - 4; x++) if ((x + y) % 17 < 2) setPx(img, x, y, mix(GLASS[4]!, YELLOW[4]!, 0.3));
    markRect(marks, w, 4, fy + 2, w - 8, fh - 5, "light");
  } else if (civic) {
    const n = Math.max(2, Math.round(w / 44));
    for (let k = 1; k < n; k++) vline(img, Math.round((w * k) / n), fy + 1, fy + fh - 1, frontPal[1]!);
    hline(img, 2, w - 3, fy + 3, frontPal[4]!);
    if (type === "hospital") { rect(img, (w >> 1) - 1, fy + 5, 3, 9, GREEN[3]!); rect(img, (w >> 1) - 4, fy + 8, 9, 3, GREEN[3]!); }
    if (type === "post") { rect(img, (w >> 1) - 7, fy + 5, 14, 9, CREAM[4]!); for (let k = 0; k < 7; k++) { setPx(img, (w >> 1) - 7 + k, fy + 5 + (k >> 1), RED[2]!); setPx(img, (w >> 1) + 6 - k, fy + 5 + (k >> 1), RED[2]!); } }
    if (type === "police") hline(img, 2, w - 3, fy + fh - 4, CREAM[4]!);
  } else if (type === "noodle" || type === "roti" || type === "cafe") {
    // tiled front
    const tile = type === "noodle" ? ramp("#4e7a6a", "#6e9a8a", "#9cc2b2") : type === "roti" ? ramp("#3a6a4a", "#5a8a6a", "#8ab49a") : ramp("#5a4030", "#7a5a44", "#9a7a60");
    for (let y = fy + 2; y < fy + fh - 1; y++) for (let x = 2; x < w - 2; x++) {
      const grout = (x - 2) % 8 === 0 || (y - fy - 2) % 8 === 0;
      setPx(img, x, y, grout ? mix(tile[0]!, CREAM[2]!, 0.5) : pick(tile, 0.5 + (((x >> 3) + (y >> 3)) % 2) * 0.12, x, y, 0.1));
    }
  } else {
    // panelled wood with a low glass display at one end
    const n = Math.max(2, Math.round(w / 40));
    for (let k = 0; k < n; k++) {
      const x0 = Math.round((w * k) / n) + 3, x1 = Math.round((w * (k + 1)) / n) - 3;
      rect(img, x0, fy + 3, x1 - x0, fh - 6, wood[2]!);
      rect(img, x0 + 1, fy + 4, x1 - x0 - 2, fh - 8, wood[3]!);
    }
    const gx = w - 52;
    for (let y = fy + 2; y < fy + fh - 2; y++) for (let x = gx; x < w - 4; x++) setPx(img, x, y, (x + y) % 13 < 2 ? GLASS[4]! : mix(GLASS[3]!, CLOTH[2]!, 0.3));
    for (let x = gx + 2; x < w - 6; x += 5) rect(img, x, fy + fh - 7, 3, 4, [RED, BLUE, YELLOW, GREEN][(x >> 2) % 4]![3]!);
  }
  for (let y = h - kick; y < h; y++) for (let x = 0; x < w; x++) setPx(img, x, y, pick(frontPal, 0.12 - (y - (h - kick)) * 0.02, x, y, 0.08));
  // things on the counter top
  const onTop = (x: number, bw: number, bh: number, pal: Rgb[]) => box3d(img, x, topT - bh + 1, bw, bh, pal, { top: 2, side: 0 });
  if (SCREEN_TYPES.has(type)) {
    // glass teller screen with speaking holes and pass-through slots
    const sy = 0, sh = topT - 1;
    const n = Math.max(2, Math.round(w / 56));
    for (let k = 0; k < n; k++) {
      const x0 = Math.round((w * k) / n) + 4, x1 = Math.round((w * (k + 1)) / n) - 4;
      for (let y = sy; y < sy + sh - 2; y++) for (let x = x0; x < x1; x++) {
        const c = (x + y) % 15 < 2 ? GLASS[4]! : GLASS[3]!;
        const p = img.data, i = (y * w + x) * 4;
        p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; p[i + 3] = 70;
      }
      hline(img, x0, x1 - 1, sy, STEEL[3]!);
      vline(img, x0, sy, sy + sh - 1, STEEL[2]!);
      vline(img, x1 - 1, sy, sy + sh - 1, STEEL[2]!);
      for (let a = 0; a < 3; a++) setPx(img, ((x0 + x1) >> 1) - 2 + a * 2, sy + 6, STEEL[1]!);
      rect(img, ((x0 + x1) >> 1) - 8, sy + sh - 3, 16, 2, STEEL[1]!);
      // window number plate
      rect(img, x0 + 3, sy + 2, 7, 5, BLUE[2]!);
      setPx(img, x0 + 6, sy + 4, WHITE);
    }
  }
  if (type === "noodle") {
    for (let k = 0; k < 4; k++) onTop(10 + k * 7, 5, 6, [RED, YELLOW, GREEN, CLOTH][k]!); // condiment caddy
    for (let k = 0; k < 3; k++) onTop(w - 50 + k * 2, 12, 3 + k, CREAM); // stacked bowls
  } else if (type === "roti") {
    onTop(12, 8, 9, CREAM); onTop(24, 6, 6, RED); onTop(w - 40, 14, 5, YELLOW);
  } else if (type === "cafe") {
    // espresso machine + cups
    onTop(14, 26, 14, ramp("#5a5e62", "#7a8086", "#a0a6ac", "#c8ced2"));
    rect(img, 18, topT - 7, 4, 3, rgb("#1e1e1e"));
    for (let k = 0; k < 3; k++) onTop(48 + k * 6, 4, 4, CREAM);
    onTop(w - 30, 16, 8, ramp("#1e1e1e", "#3a3a3a", "#5a5a5a"));
  } else if (type === "gold") {
    onTop(w - 34, 18, 7, STEEL); // scale
    rect(img, w - 30, topT - 9, 10, 2, YELLOW[3]!);
    onTop(12, 12, 4, ramp("#3a0a10", "#7a1a22", "#9a2a30")); // velvet tray
    for (let k = 0; k < 4; k++) setPx(img, 14 + k * 3, topT - 4, YELLOW[4]!);
  } else if (type === "hospital" || type === "office") {
    onTop(w - 40, 14, 10, ramp("#16181c", "#22262c", "#30363e"));
    fillRect(img, w - 39, topT - 10, 12, 7, ramp("#3a6a9a", "#8ab4d8"), () => 0.5, 0.1);
    markRect(marks, w, w - 39, topT - 10, 12, 7, "light");
    onTop(14, 10, 3, CREAM); // forms
    onTop(30, 4, 6, BLUE); // pen cup
  } else if (!SCREEN_TYPES.has(type)) {
    // register + jars
    onTop(w - 42, 20, 10, STEEL);
    rect(img, w - 38, topT - 8, 8, 2, rgb("#1e3a2a"));
    markRect(marks, w, w - 37, topT - 8, 6, 2, "light");
    for (const [i, pal] of [RED, YELLOW, GREEN].entries()) onTop(12 + i * 10, 7, 8, pal.map((v) => mix(v, GLASS[4]!, 0.25)) as Rgb[]);
  }
  selOutline(img, 0.3);
  void seed; void CREAM; void BLUE;
  return { img, marks };
}

// ---------------------------------------------------------------- generate

export function generateInterior(opts: GenerateOptions): GeneratedInterior {
  const info = ROOM_INFO[opts.type];
  const seed = opts.seed;
  const type = opts.type;
  const rng = mulberry32(seedHash(type, seed, "room"));
  const width = opts.width ?? DEFAULT_SIZE.width;
  const height = opts.height ?? DEFAULT_SIZE.height;
  const H = ROOM_H - DEFAULT_SIZE.height + height;
  const door = doorMeta(opts.door ?? "left", width);
  const theme = themeFor(type, seed);
  if (opts.hue) theme.hue += opts.hue;
  const id = opts.id ?? sceneIdFor(type, seed);
  const name = opts.name ?? info.name;
  const halal = opts.halal ?? info.halal;
  const mirror = door.side === "right";
  const roomL = SIDE_W + 64; // clear of the door casing / open leaf
  const roomR = width - SIDE_W - 6;

  // counter
  let counterMeta: CounterMeta | undefined;
  const cwIn = info.counter?.w ?? 0;
  const plan0 = planFor(type, theme, cwIn);
  // some seeds put the counter at the far end and the customer area by the door
  const flip = Boolean(info.hasCounter) && mulberry32(seedHash(type, seed, "flip"))() < 0.4;
  const plan: Plan = flip ? { ...plan0, L: plan0.R, R: plan0.L, leftNeed: plan0.rightNeed, rightNeed: plan0.leftNeed } : plan0;
  let head = 10;
  if (info.hasCounter && info.counter) {
    const cw = info.counter.w;
    head = SCREEN_TYPES.has(type) ? 24 : 10;
    const ch = info.counter.h + 6 + (head - 10);
    const lo = roomL + plan.leftNeed;
    const hi = roomR - cw - plan.rightNeed;
    const cx = Math.max(door.x + door.w + 24, Math.max(lo, Math.min(hi, theme.counterX)));
    counterMeta = { x: cx, y: height - ch, w: cw, h: ch, seller: { x: cx + Math.round(cw / 2), y: height }, counterTop: head };
  }

  // floor layout
  const pieces: Piece[] = [];
  if (counterMeta) {
    const cx = counterMeta.x, cw = counterMeta.w;
    pieces.push(...layout(plan.L, roomL, cx - 6, rng));
    pieces.push(...layout(plan.B, cx + 6, cx + cw - 6, rng));
    pieces.push(...layout(plan.R, cx + cw + 8, roomR, rng));
  } else {
    pieces.push(...layout(plan.all ?? [], roomL, roomR, rng));
  }

  // windows: on free wall above low furniture, never behind the counter's back shelves
  const tallBlocks: Interval[] = pieces.filter((p) => p.d <= 4 && p.y < WIN_TOP + WIN_H + 2).map((p) => ({ a: p.x, b: p.x + p.w }));
  const stilt = isStilt(type);
  const winPad = stilt ? 15 : type.startsWith("house") ? 8 : 4;
  const windows: number[] = [];
  const anchored = new Set(plan.wall.map((r) => r.above).filter(Boolean));
  const blockWin: Interval[] = [...tallBlocks, ...pieces.filter((p) => anchored.has(p.id)).map((p) => ({ a: p.x, b: p.x + p.w })), { a: 0, b: roomL - 4 }];
  if (counterMeta) blockWin.push({ a: counterMeta.x, b: counterMeta.x + counterMeta.w });
  const winCands: number[] = [];
  for (let x = roomL; x + WIN_W < roomR - winPad; x += 2) {
    const iv = { a: x - winPad, b: x + WIN_W + winPad };
    if (!blockWin.some((b) => overlaps(iv, b, 2))) winCands.push(x);
  }
  for (let i = 0; i < theme.windows && winCands.length; i++) {
    const pickX = winCands[Math.floor(((i + 0.5 + (rng() - 0.5) * 0.6) / Math.max(1, theme.windows)) * winCands.length)] ?? winCands[0]!;
    if (windows.some((w) => Math.abs(w - pickX) < WIN_W + winPad * 2 + 8)) continue;
    windows.push(pickX);
  }

  // sign board over the counter (kept clear of the HUD quest panel at the top right)
  let signBox: { x: number; y: number; w: number; h: number } | undefined;
  const signKey = info.signKey as ThaiSignKey | undefined;
  const signScale = signKey && signW(signKey) > 60 ? 1 : 2;
  if (signKey) {
    const sw = signW(signKey) * signScale + 12;
    const want = counterMeta ? counterMeta.x + counterMeta.w / 2 : width * 0.45;
    // clamp in on-screen (post-mirror) coordinates: the HUD quest panel starts at x = width - 206
    const hudLeft = width - 214;
    const jitter = Math.round((mulberry32(seedHash(type, seed, "signx"))() - 0.5) * 48);
    const onScreen = mirror ? width - want : want;
    const clampC = (c: number) => Math.round(Math.max(roomL + sw / 2, Math.min(hudLeft - sw / 2, c)));
    // seeded nudge applied after the clamp so rooms whose counter sits under the HUD still vary
    const cScreen = clampC(clampC(onScreen) - Math.abs(jitter) * 2);
    const cxs = mirror ? width - cScreen : cScreen;
    signBox = { x: cxs - Math.round(sw / 2), y: CEIL_BACK + 7, w: sw, h: 12 * signScale + 6 };
  }

  // wall-hung items
  const wallPieces: Piece[] = [];
  const wallBusy: Array<{ x: number; y: number; w: number; h: number }> = [
    ...windows.map((x) => ({ x: x - winPad, y: WIN_TOP - 16, w: WIN_W + winPad * 2, h: WIN_H + 22 })),
    ...pieces.filter((p) => p.d <= 6).map((p) => ({ x: p.x - 2, y: p.y - 6, w: p.w + 4, h: p.h + 6 })),
    // privacy-curtain rods hang from the ceiling: keep clocks / posters out of the frame
    ...pieces.filter((p) => p.id === "privacy").map((p) => ({ x: p.x - 8, y: 0, w: p.w + 16, h: p.y + 4 })),
    { x: 0, y: 0, w: roomL - 2, h: FLOOR_BACK },
  ];
  if (signBox) wallBusy.push({ x: signBox.x - 4, y: signBox.y - 2, w: signBox.w + 8, h: signBox.h + 6 });
  if (counterMeta) wallBusy.push({ x: counterMeta.x, y: FLOOR_BACK - 40, w: counterMeta.w, h: 40 });
  for (const req of plan.wall) {
    const anchor = req.above ? pieces.find((p) => p.id === req.above) : undefined;
    if (anchor) {
      const x = anchor.x + Math.round((anchor.w - req.w) / 2);
      wallBusy.push({ x: x - 3, y: req.y - 3, w: req.w + 6, h: req.h + 6 });
      wallPieces.push({ id: req.id, x, y: req.y, w: req.w, h: req.h, d: -1, variant: req.variant ?? 0 });
      continue;
    }
    const cands: number[] = [];
    for (let x = roomL; x + req.w < roomR; x += 3) cands.push(x);
    const start = Math.floor(rng() * cands.length);
    let placed = false;
    for (let k = 0; k < cands.length && !placed; k++) {
      const x = cands[(start + k * 7) % cands.length]!;
      const r = { x: x - 3, y: req.y - 3, w: req.w + 6, h: req.h + 6 };
      if (wallBusy.some((b) => r.x < b.x + b.w && b.x < r.x + r.w && r.y < b.y + b.h && b.y < r.y + r.h)) continue;
      wallBusy.push(r);
      wallPieces.push({ id: req.id, x, y: req.y, w: req.w, h: req.h, d: -1, variant: req.variant ?? 0 });
      placed = true;
    }
    if (!placed && req.must) {
      // relax: allow above the furniture line
      for (let y = req.y - 10; y >= CEIL_BACK + 6 && !placed; y -= 4) for (let k = 0; k < cands.length && !placed; k++) {
        const x = cands[(start + k * 5) % cands.length]!;
        const r = { x: x - 2, y: y - 2, w: req.w + 4, h: req.h + 4 };
        if (wallBusy.some((b) => r.x < b.x + b.w && b.x < r.x + r.w && r.y < b.y + b.h && b.y < r.y + r.h)) continue;
        wallBusy.push(r);
        wallPieces.push({ id: req.id, x, y, w: req.w, h: req.h, d: -1, variant: req.variant ?? 0 });
        placed = true;
      }
      if (!placed) wallPieces.push({ id: req.id, x: cands[start] ?? roomL, y: req.y, w: req.w, h: req.h, d: -1, variant: req.variant ?? 0 });
    }
  }

  // lights
  const lightKinds: Array<"tube" | "pendant" | "bulb" | "fan"> = [];
  const [main, extra] = plan.lights.split("+") as ["tube" | "pendant" | "bulb", "fan" | undefined];
  const n = Math.max(1, theme.lights);
  for (let i = 0; i < n; i++) lightKinds.push(extra && i % 2 === 1 ? "fan" : main);
  const lights = lightKinds.map((kind, i) => {
    let x = roomL + 10 + ((i + 0.5) * (roomR - roomL - 20)) / n;
    if (kind !== "tube" && signBox && x > signBox.x - 30 && x < signBox.x + signBox.w + 30) x = x < signBox.x + signBox.w / 2 ? signBox.x - 30 : signBox.x + signBox.w + 30;
    return { x: mirror ? width - x : x, kind };
  });

  // paint
  const img = createImage(width, H);
  const marks = createMarks(width, H);
  const zones = createZones(width, H);
  const mx = (x: number, w: number) => (mirror ? width - x - w : x);
  const shellCtx: ShellCtx = {
    img, marks, zones, type, seed, theme, door,
    windows: windows.map((x) => mx(x, WIN_W)),
    lights,
  };
  drawShell(shellCtx);
  const fctx: FCtx = { img, marks, zones, type, theme, seed };
  for (const o of plan.overlays ?? []) drawPiece(fctx, { ...o, x: mx(o.x, o.w) });
  for (const p of wallPieces.sort((a, b) => a.y - b.y)) drawPiece(fctx, { ...p, x: mx(p.x, p.w) });
  // the clerk's back counter shadow on the floor behind the counter
  const flat = (p: Piece) => (p.id === "rug" || p.id === "mat" ? 0 : 1);
  const floorPieces = pieces.slice().sort((a, b) => flat(a) - flat(b) || a.d - b.d || a.x - b.x);
  for (const p of floorPieces) drawPiece(fctx, { ...p, x: mx(p.x, p.w) });

  if (signKey && signBox) {
    const pal = type === "gold" || type === "noodle" ? RED.slice(1) as Rgb[]
      : type === "roti" ? GREEN.slice(1) as Rgb[]
      : type === "hospital" ? GREEN.slice(1) as Rgb[]
      : type === "police" ? BLUE.slice(1) as Rgb[]
      : type === "post" ? RED.slice(1) as Rgb[]
      : TEAK.slice(1) as Rgb[];
    const text = type === "gold" ? YELLOW[4]! : WHITE;
    const sx = mx(signBox.x, signBox.w) + Math.round(signBox.w / 2);
    // board shadow, then the board, lit from a small spot above
    for (let y = signBox.y + 2; y < signBox.y + signBox.h + 3; y++) for (let x = sx - (signBox.w >> 1) + 3; x < sx + (signBox.w >> 1) + 3; x++) if (zones[y * width + x] === Z.wall) shadePx(img, x, y, 0.8);
    boardScaled(img, signKey, sx, signBox.y, pal, text, 6, 3, signScale, pal[0]);
    markRect(marks, width, sx - (signBox.w >> 1), signBox.y, signBox.w, signBox.h, "light");
  }
  if (halal && info.signKey !== "halal") {
    const hx = mx(roomL + 6, 30) + 15;
    boardScaled(img, "halal", hx, WIN_TOP - 30, GREEN.slice(1) as Rgb[], WHITE, 4, 2, 1);
  }

  // counter contact shadow: on the floor apron in front, and a dark gap behind it
  if (counterMeta) {
    const cx = mx(counterMeta.x, counterMeta.w);
    contactShadow(img, cx, counterMeta.w, FEET_Y, 1.1);
  }

  // night marks: everything inside the room glows warm; outside views stay sky
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]!;
    if ((z === Z.wall || z === Z.side || z === Z.floor || z === Z.ceil || z === Z.item) && marks[i] === 0) marks[i] = 3;
  }

  selOutline(img, 0.12);
  const night = applyNight(img, marks);
  const crop = (src: RgbaImage, y0: number, y1: number): RgbaImage => {
    const out = createImage(src.width, y1 - y0);
    out.data.set(src.data.subarray(y0 * src.width * 4, y1 * src.width * 4));
    return out;
  };
  const wall = crop(img, 0, height);
  const wallNight = crop(night, 0, height);
  const floor = crop(img, height, H);
  const floorNight = crop(night, height, H);

  let counter: RgbaImage | undefined;
  let counterNight: RgbaImage | undefined;
  if (counterMeta) {
    const c = drawCounter(type, theme, counterMeta.w, counterMeta.h, seed, head);
    dsk11CounterFront(type, theme, c.img, head);
    counter = c.img;
    counterNight = applyNight(c.img, c.marks.map((m) => (m === 0 ? 3 : m)));
  }

  const furniture: PlacedProp[] = [...wallPieces, ...floorPieces].map((p) => ({ id: p.id, x: mx(p.x, p.w), y: p.y, w: p.w, h: p.h, variant: p.variant }));
  const doc: InteriorDoc = {
    format: "easyinterior/1",
    id,
    type,
    kind: info.kind,
    seed,
    name,
    size: { width, height },
    shell: {
      wall: theme.wallHex,
      floor: theme.floor,
      dado: theme.dadoHex,
      door,
      windows: windows.length,
      lights: lights.length,
    },
    furniture,
    counter: counterMeta ? { ...counterMeta, x: mx(counterMeta.x, counterMeta.w), seller: { x: mx(counterMeta.x, counterMeta.w) + Math.round(counterMeta.w / 2), y: height } } : undefined,
    exit: door,
    tags: ["interior", "easyinterior", ...info.tags, ...(theme.roomKind ? [theme.roomKind] : [])],
    ...(halal ? { halal: true } : {}),
    part: partIdFor(type),
    counterPart: counterPartIdFor(type),
    floorPart: floorPartIdFor(type),
    ...(theme.roomKind ? { roomKind: theme.roomKind } : {}),
  };

  void ball; void hash; void hline; void rgb; void CLOTH; void houseRoomKind;
  return { doc, wall, wallNight, floor, floorNight, counter, counterNight };
}

export function floorPartIdFor(type: RoomType): string {
  return `prop_int_${type}_floor`;
}

export const DEFAULT_SEEDS = [1, 2, 7, 13] as const;
