/** Seeded palette, pattern and layout choices so two seeds of the same room type look different. */
import { ROOM_INFO } from "../shared/catalog.js";
import type { RoomType } from "../shared/types.js";
import { seedHash } from "./paint.js";

/**
 * DSK-10 room geometry (cheated one-point perspective, vanishing point VP_X/VP_Y).
 * The painted room is ROOM_H (272) tall: the back-wall part keeps the classic 480×224
 * size (feet line y=224) and the rows below become the front floor apron part.
 *
 *   0 … SLAB_FACE        upper-storey cut-away (or exposed roof for stilt houses)
 *   SLAB_FACE … CEIL_FRONT   slab / beam front face
 *   CEIL_FRONT … CEIL_BACK   ceiling plane seen from below
 *   CEIL_BACK … FLOOR_BACK   back wall (dado + baseboard at the bottom)
 *   FLOOR_BACK … FLOOR_FRONT floor plane; characters stand at 224
 *   FLOOR_FRONT … +FACE_H    floor slab edge, then dark under-floor to ROOM_H
 *   0 … SIDE_W, W-SIDE_W … W side-wall wedges
 */
export const ROOM_H = 272;
export const FEET_Y = 224;
export const SLAB_FACE = 56;
export const CEIL_FRONT = 64;
export const CEIL_BACK = 84;
export const FLOOR_BACK = 196;
export const FLOOR_FRONT = 238;
export const FACE_H = 6;
export const SIDE_W = 20;
export const VP_X = 240;
export const VP_Y = 120;
/** Vertical scale from the back-wall plane to the front picture plane. */
export const K_Y = (FLOOR_FRONT - VP_Y) / (FLOOR_BACK - VP_Y);
export const BASE_H = 5;
/** Legacy names kept for callers; values are the DSK-10 scale (48 px characters). */
export const FLOOR_H = FEET_Y - FLOOR_BACK;
export const DADO_H = 26;
export const DOOR_W = 30;
export const DOOR_X = 26;
export const DOOR_TOP = FLOOR_BACK - 54;

export type HouseKind = "living" | "kitchen" | "bedroom";
export type FloorMat = "brick" | "teak" | "tile" | "lino" | "concrete" | "mat";
export type WallPat = "plaster" | "speckle" | "stripe" | "plank" | "batik" | "tile" | "paper";
export type DadoKind = "tile" | "wood" | "none";

const HOUSE_CYCLE: HouseKind[] = ["living", "kitchen", "bedroom", "living"];

/** Seeds 1, 2, 7, 13 hit living / kitchen / bedroom / living (a second living with a different palette). */
export function houseRoomKind(type: RoomType, seed: number): HouseKind | undefined {
  if (!type.startsWith("house")) return undefined;
  const known = [1, 2, 7, 13];
  const i = known.indexOf(seed);
  if (i >= 0) return HOUSE_CYCLE[i]!;
  return HOUSE_CYCLE[Math.abs(seedHash(type, seed, "kind")) % 3]!;
}

function pickI(n: number, type: RoomType, seed: number, salt: string): number {
  return Math.abs(seedHash(type, seed, salt)) % n;
}

export function pickOf<T>(arr: readonly T[], type: RoomType, seed: number, salt: string): T {
  return arr[pickI(arr.length, type, seed, salt)]!;
}

const WALL: Partial<Record<RoomType, string[]>> = {
  noodle: ["#f0d2b0", "#e8c4a0", "#f4e0c8", "#d8b898"],
  roti: ["#e8dcc0", "#f0e4c8", "#d8c8a8", "#ece0d0"],
  cafe: ["#e6d4c4", "#dcc8b4", "#f0e0d0", "#c8b49c"],
  gold: ["#c45a4a", "#a84840", "#d47858", "#8a3030"],
  clothes: ["#e8dce8", "#f0e4e8", "#dcd0e0", "#e8e0d4"],
  stationery: ["#dce6dc", "#e8eee4", "#d0dcc8", "#e4e8dc"],
  house_thai: ["#d8c4a0", "#c4a878", "#e8d4b0", "#b89868"],
  house_modern: ["#e4e0d8", "#f0ece4", "#d8d4cc", "#e8e4dc"],
  house_teal: ["#7aa8a0", "#68a098", "#8cb8b0", "#5a9088"],
  house_kampung: ["#e6d2b0", "#f0dcc0", "#d4c094", "#ecd8b8"],
  house_chinese: ["#e8d0b8", "#f0dcc8", "#d8b898", "#f4e4d0"],
  hospital: ["#e8eef0", "#f4ece8", "#e4eee8", "#e0e6f0"],
  police: ["#dce4ec", "#e4e8f0", "#d4dce4", "#e8ece8"],
  post: ["#efe6d2", "#f4ece0", "#e4d8c0", "#ece4d4"],
  bank: ["#e8eadc", "#f0f0e4", "#e0e4d4", "#ece8e0"],
  district: ["#e8e4d8", "#f0ece0", "#ddd6c8", "#e4e0d4"],
  office: ["#e4e0d6", "#ece8e0", "#d8d4cc", "#e8e4dc"],
  grocery: ["#e8d6a8", "#f0e0b8", "#dcc8a0", "#ece0c0"],
  rental: ["#dce8dc", "#e8e4d4", "#d4dce8", "#ece0d0"],
  hotel: ["#efe2c4", "#e8d8bc", "#f4ead4", "#e4d4b4"],
  hotel_room: ["#e8dccc", "#e0d4c8", "#ece4d8", "#dcd0c0"],
  school: ["#f0e6c4", "#eee8d0", "#e8dcb4", "#f2ecd8"],
  university: ["#e4dccb", "#ece4d4", "#dcd2c0", "#e8e0d0"],
};

const DADO_HEX: Partial<Record<RoomType, string[]>> = {
  hospital: ["#9ab8bc", "#8aa8a4", "#a8c0b8", "#7a9aa0"],
  police: ["#6a88a4", "#5a7898", "#7a98b0", "#4a6888"],
  bank: ["#8aa090", "#7a9078", "#9ab098", "#6a8068"],
  office: ["#8a8e96", "#7a7e86", "#9a9ea6", "#6a6e76"],
  district: ["#8a9a8a", "#7a8a7a", "#9aaaa0", "#6a7a6a"],
  gold: ["#8a3030", "#6a2020", "#a04038", "#5a1818"],
  cafe: ["#6a8a6a", "#5a7a5a", "#7a9a7a", "#4a6a4a"],
  roti: ["#5a8a6a", "#4a7a5a", "#6a9a7a", "#3a6a4a"],
  noodle: ["#5e8a7a", "#4e7a6a", "#6e9a8a", "#3e6a5a"],
  clothes: ["#8a7a8a", "#7a6a7a", "#9a8a9a", "#6a5a6a"],
  stationery: ["#6a8a72", "#5a7a62", "#7a9a82", "#4a6a52"],
  post: ["#c45a2a", "#b44a22", "#d46a3a", "#a43a18"],
  hotel: ["#8a6a4a", "#7a5a3a", "#9a7a5a", "#6a4a2a"],
  school: ["#6a8aa0", "#5a7a90", "#7a9ab0", "#4a6a80"],
  university: ["#8a5a4a", "#7a4a3a", "#9a6a5a", "#6a3a2a"],
};

const FLOORS: FloorMat[] = ["brick", "teak", "tile", "lino", "concrete", "mat"];

export interface RoomTheme {
  wallHex: string;
  hue: number;
  dado: DadoKind;
  dadoHex?: string;
  floor: FloorMat;
  pattern: WallPat;
  lights: number;
  windows: number;
  /** Preferred left edge of the counter, when the room has one. */
  counterX: number;
  roomKind?: HouseKind;
  /** DSK-10: two-tone wall (a painted band above the dado rail). */
  band: boolean;
}

export function themeFor(type: RoomType, seed: number): RoomTheme {
  const walls = WALL[type] ?? [ROOM_INFO[type].wall];
  const wallHex = pickOf(walls, type, seed, "wall");
  const hues = [0, -16, 18, 32, -28, 8];
  const hue = hues[pickI(hues.length, type, seed, "hue")]!;
  const house = type.startsWith("house");
  const civicTile = type === "hospital" || type === "bank" || type === "office" || type === "police" || type === "district" || type === "post";
  const dado: DadoKind = house ? "wood" : "tile";
  const dadoHex = DADO_HEX[type] ? pickOf(DADO_HEX[type]!, type, seed, "dado") : undefined;
  const floorPref: FloorMat[] = house
    ? (type === "house_thai" || type === "house_kampung" || type === "house_teal" ? ["teak", "mat", "teak", "brick"] : ["teak", "lino", "tile", "teak"])
    : civicTile
      ? ["tile", "lino", "concrete", "tile"]
      : type === "gold"
        ? ["teak", "tile", "teak", "brick"]
        : ["brick", "teak", "tile", "lino"];
  const floor = pickOf(floorPref, type, seed, "floor");
  const patPref: WallPat[] = house
    ? type === "house_thai" || type === "house_teal"
      ? ["plank", "paper", "plank", "speckle"]
      : type === "house_kampung"
        ? ["batik", "paper", "plank", "speckle"]
        : type === "house_chinese"
          ? ["paper", "speckle", "stripe", "plank"]
          : ["paper", "speckle", "stripe", "plaster"]
    : type === "hospital"
      ? ["tile", "speckle", "plaster", "paper"]
      : type === "gold"
        ? ["stripe", "paper", "speckle", "plaster"]
        : ["speckle", "plaster", "paper", "stripe"];
  const pattern = pickOf(patPref, type, seed, "pattern");
  const lights = type === "gold" || type === "office" ? 3 + pickI(2, type, seed, "lights") : 2 + pickI(2, type, seed, "lights");
  const windows = type === "gold" ? 0 : house ? 2 + pickI(2, type, seed, "win") : 1 + pickI(2, type, seed, "win");
  const counterSlots = [128, 152, 176, 200];
  const counterX = counterSlots[pickI(counterSlots.length, type, seed, "cx")]!;
  return {
    wallHex, hue, dado, dadoHex, floor, pattern, lights, windows, counterX,
    band: civicTile && pickI(2, type, seed, "band") === 1,
    roomKind: houseRoomKind(type, seed),
  };
}
