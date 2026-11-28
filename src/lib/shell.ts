/**
 * DSK-10 room shell: upper-storey cut-away (or exposed roof), slab face, ceiling plane,
 * back wall with cornice / dado / baseboard, side-wall wedges, a floor plane in
 * perspective, the floor slab edge and the under-floor. Door frame, windows and
 * ceiling lights are drawn here too. Colours come from the seeded theme (unchanged
 * from DSK-9); only the geometry and lighting are new.
 */
import type { DoorMeta, RgbaImage, RoomType } from "../shared/types.js";
import {
  CLOTH, CONCRETE, CREAM, GLASS, GREEN, RED, STEEL, TEAK, YELLOW,
  hash, hline, mark, markRect, mix, mulberry32, pick, ramp, rect, rgb, seedHash, setPx, shadeRamp, shiftRamp, vline, type Rgb,
} from "./paint.js";
import { Z, backX, box3d, ceilScale, contactShadow, floorScale, lightPool, shadePx, sideBack, sideY, tintPx } from "./paint3d.js";
import {
  BASE_H, CEIL_BACK, CEIL_FRONT, DADO_H, FACE_H, FLOOR_BACK, FLOOR_FRONT, K_Y, SIDE_W, SLAB_FACE, VP_X,
  type FloorMat, type RoomTheme, type WallPat,
} from "./theme.js";

export interface ShellCtx {
  img: RgbaImage;
  marks: Uint8Array;
  zones: Uint8Array;
  type: RoomType;
  seed: number;
  theme: RoomTheme;
  door: DoorMeta;
  /** Back-wall window left edges (from the furniture plan). */
  windows: number[];
  /** Ceiling light / fan x centres. */
  lights: Array<{ x: number; kind: "tube" | "pendant" | "bulb" | "fan" }>;
}

export const WIN_W = 30;
export const WIN_H = 34;
export const DADO_TOP = FLOOR_BACK - BASE_H - DADO_H;
export const WIN_TOP = DADO_TOP - 3 - WIN_H;

export function isStilt(type: RoomType): boolean {
  return type === "house_thai" || type === "house_teal" || type === "house_kampung";
}
export function isCivic(type: RoomType): boolean {
  return type === "hospital" || type === "police" || type === "post" || type === "bank" || type === "district" || type === "office";
}

export function wallPal(th: RoomTheme): Rgb[] {
  return shiftRamp(shadeRamp(th.wallHex), th.hue);
}

function patternT(x: number, y: number, pattern: WallPat, seed: number): number {
  let t = 0.56 + (hash(x >> 3, y >> 3, seed) - 0.5) * 0.06;
  if (pattern === "stripe" && x % 10 < 2) t -= 0.08;
  if (pattern === "paper" && (x + y * 3) % 11 === 0) t += 0.06;
  if (pattern === "speckle" && hash(x, y, seed + 9) > 0.94) t -= 0.14;
  if (pattern === "plank") {
    const row = (y / 7) | 0;
    t = 0.46 + hash(x >> 5, row, seed) * 0.2;
    if (y % 7 === 0) t -= 0.18;
  }
  if (pattern === "batik") {
    const m = ((x >> 2) + (y >> 2)) % 4;
    if (m === 0 || ((x ^ y) & 7) === 0) t -= 0.1;
  }
  if (pattern === "tile" && (x % 12 === 0 || y % 12 === 0)) t -= 0.14;
  return t;
}

function floorPal(mat: FloorMat, hue: number): Rgb[] {
  switch (mat) {
    case "brick": return shiftRamp(ramp("#3a2418", "#5a3824", "#7a4e30", "#9a6440", "#b87e54"), hue * 0.2);
    case "teak": return shiftRamp(TEAK, hue * 0.3);
    case "tile": return shiftRamp(ramp("#6a726c", "#8a928c", "#a8b0aa", "#c8d0ca", "#e0e6e2"), hue * 0.2);
    case "mat": return shiftRamp(ramp("#6a4a28", "#8a6234", "#b08248", "#c89a60", "#d8b078"), hue * 0.25);
    case "concrete": return shiftRamp(CONCRETE, hue * 0.15);
    default: return shiftRamp(ramp("#5a5850", "#7a766c", "#9a9488", "#b8b0a4", "#d0c8bc"), hue * 0.2);
  }
}

/** Floor material cell id at a floor pixel (seams are where the id changes). */
function floorCell(mat: FloorMat, xb: number, dz: number): [number, number] {
  switch (mat) {
    case "brick": { const r = Math.floor(dz * 6); return [r, Math.floor((xb + (r % 2) * 9) / 18)]; }
    case "teak": { const r = Math.floor(dz * 7); return [r, Math.floor((xb + ((r * 37) % 64)) / 64)]; }
    case "tile": { const r = Math.floor(dz * 4); return [r, Math.floor(xb / 20)]; }
    case "lino": { const r = Math.floor(dz * 3); return [r, Math.floor(xb / 28)]; }
    case "concrete": { const r = Math.floor(dz * 2); return [r, Math.floor(xb / 80)]; }
    default: { const r = Math.floor(dz * 7); return [r, Math.floor((xb + ((r * 37) % 64)) / 64)]; }
  }
}

function paintFloorPx(img: RgbaImage, x: number, y: number, mat: FloorMat, pal: Rgb[], seed: number, width: number): void {
  const s = floorScale(y);
  const xb = backX(x, s, width);
  const dz = (1 - 1 / s) / (1 - 1 / K_Y);
  const [r, c] = floorCell(mat, xb, dz);
  const sUp = floorScale(y - 1);
  const [rUp] = floorCell(mat, backX(x, sUp, width), (1 - 1 / sUp) / (1 - 1 / K_Y));
  const [, cL] = floorCell(mat, backX(x - 1, s, width), dz);
  const seamH = y > FLOOR_BACK && rUp !== r;
  const seamV = cL !== c;
  let t = 0.5 + hash(c, r, seed) * 0.18;
  if (mat === "lino") t = (r + c) % 2 ? 0.66 : 0.42;
  if (mat === "tile") t = 0.6 + ((r + c) % 2) * 0.06;
  if (mat === "mat") {
    // woven mat (เสื่อ) laid over teak boards
    const inMat = xb > 150 && xb < 330 && dz > 0.18 && dz < 0.9;
    if (inMat) {
      const wv = ((Math.floor(xb / 2) + Math.floor(dz * 40)) % 2) === 0;
      const band = Math.floor(xb / 22) % 4 === 0;
      setPx(img, x, y, pick(band ? shiftRamp(RED, 0) : pal, wv ? 0.5 : 0.68, x, y, 0.15));
      return;
    }
  }
  t += (dz - 0.5) * 0.12; // a touch lighter toward the front
  let col = pick(pal, t, x, y, mat === "concrete" ? 0.3 : 0.16);
  if (mat === "teak" || mat === "mat") {
    // grain streaks along the boards
    if (hash(Math.floor(xb / 3), r, seed + 4) > 0.86) col = mix(col, pal[1]!, 0.35);
  }
  if (seamH || (seamV && mat !== "concrete")) col = mat === "teak" || mat === "mat" ? pal[1]! : mix(col, pal[0]!, 0.55);
  if (mat === "concrete" && seamV) col = mix(col, pal[1]!, 0.4);
  setPx(img, x, y, col);
}

/** Classify and paint every pixel of the room shell. */
function paintPlanes(c: ShellCtx): void {
  const { img, zones, theme: th, type, seed } = c;
  const W = img.width, H = img.height;
  const wall = wallPal(th);
  const sideL = wall.map((v) => mix(v, [24, 18, 14], 0.16)) as Rgb[];
  const sideR = wall.map((v) => mix(v, [24, 18, 14], 0.08)) as Rgb[];
  const stilt = isStilt(type);
  const civic = isCivic(type);
  const fPal = floorPal(th.floor, th.hue);
  const beam = shiftRamp(TEAK, th.hue * 0.25);
  const slabPal = stilt || type.startsWith("house") ? beam : civic ? ramp("#8a8680", "#a8a49c", "#c4c0b8", "#dcd8d0", "#ece8e2") : ramp("#7a746c", "#9a948a", "#b4ada2", "#ccc6bc", "#e2dcd2");
  const ceilPal = wall.map((v) => mix(v, [250, 246, 236], 0.45)) as Rgb[];
  const dadoTile = shiftRamp(ramp(th.dadoHex ?? "#5e8a7a", "#7aa696", "#9cc2b2", "#b8d4c8"), th.hue * 0.3);
  const boards = shiftRamp(TEAK, th.hue * 0.3);
  const skirt = civic ? shiftRamp(ramp("#4a4a48", "#6a6a66", "#8a8a84", "#a8a8a2"), 0) : beam;
  const pocheA = rgb("#2a221e"), pocheB = rgb("#1e1816");

  const wallPxl = (x: number, yb: number, pal: Rgb[], px: number, py: number): Rgb => {
    const y = Math.round(yb);
    if (y >= FLOOR_BACK - BASE_H) {
      if (y === FLOOR_BACK - BASE_H) return skirt[3]!;
      return pick(skirt, 0.42 - (y - (FLOOR_BACK - BASE_H)) * 0.03, px, py, 0.12);
    }
    if (y >= DADO_TOP && th.dado !== "none") {
      if (y === DADO_TOP) return TEAK[4]!;
      if (y === DADO_TOP + 1) return TEAK[2]!;
      if (th.dado === "tile") {
        const grout = x % 12 === 0 || (y - DADO_TOP - 2) % 12 === 0;
        return grout ? mix(pal[1]!, CLOTH[1]!, 0.6) : pick(dadoTile, 0.5 + (((x / 12) | 0) % 2) * 0.12, px, py, 0.2);
      }
      const seam = (y - DADO_TOP - 2) % 8 === 0;
      return seam ? boards[1]! : pick(boards, 0.55 + hash(x >> 4, (y - DADO_TOP) >> 3, 2) * 0.18, px, py, 0.18);
    }
    if (th.band && y >= DADO_TOP - 34) {
      // two-tone wall: painted band with a thin rail
      if (y === DADO_TOP - 34) return mix(pal[3]!, CREAM[4]!, 0.4);
      if (y === DADO_TOP - 33) return mix(pal[1]!, dadoTile[1]!, 0.5);
      return pick(dadoTile.map((v, k) => mix(v, pal[Math.min(4, k + 2)]!, 0.45)) as Rgb[], 0.62 + (hash(x >> 3, y >> 3, seed) - 0.5) * 0.05, px, py, 0.14);
    }
    // plain upper wall, gentle top-to-bottom light falloff
    let t = patternT(x, y, th.pattern, seed);
    t += 0.05 - ((y - CEIL_BACK) / (DADO_TOP - CEIL_BACK)) * 0.06;
    if (y < CEIL_BACK + 4 && !stilt) {
      // cornice
      if (y === CEIL_BACK) return ceilPal[4]!;
      if (y === CEIL_BACK + 1) return ceilPal[3]!;
      if (y === CEIL_BACK + 2) return mix(pal[1]!, pal[2]!, 0.5);
    }
    return pick(pal, t, px, py, th.pattern === "plank" ? 0.16 : 0.24);
  };

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const inSide = x < SIDE_W || x >= W - SIDE_W;
    let z: number = Z.none;
    let yb = y;
    if (y >= FLOOR_FRONT + FACE_H) z = Z.under;
    else if (y >= FLOOR_FRONT) z = Z.face;
    else if (inSide) {
      yb = sideBack(y, x, W);
      if (yb > FLOOR_BACK) z = Z.floor;
      else if (yb >= CEIL_BACK) z = Z.side;
      else if (y >= CEIL_FRONT) z = Z.ceil;
      else z = Z.poche;
    } else if (y < SLAB_FACE) z = Z.poche;
    else if (y < CEIL_FRONT) z = Z.poche + 0; // slab face painted below
    else if (y < CEIL_BACK) z = Z.ceil;
    else if (y < FLOOR_BACK) z = Z.wall;
    else z = Z.floor;
    if (!inSide && y >= SLAB_FACE && y < CEIL_FRONT) z = Z.face;
    zones[i] = z;

    switch (z) {
      case Z.under: {
        const t = (y - FLOOR_FRONT - FACE_H) / (H - FLOOR_FRONT - FACE_H);
        setPx(img, x, y, mix(rgb("#2a201a"), rgb("#140f0c"), Math.min(1, t * 1.4)));
        break;
      }
      case Z.face: {
        if (y < CEIL_FRONT) {
          // ceiling slab / tie beam front face
          const t = y === SLAB_FACE ? 0.92 : y === CEIL_FRONT - 1 ? 0.22 : 0.6 - (y - SLAB_FACE) * 0.04;
          setPx(img, x, y, pick(slabPal, t, x, y, 0.12));
        } else {
          const t = y === FLOOR_FRONT ? 0.85 : y === FLOOR_FRONT + 1 ? 0.6 : 0.4 - (y - FLOOR_FRONT) * 0.04;
          const fp = th.floor === "teak" || th.floor === "mat" ? fPal : slabPal;
          let col = pick(fp, t, x, y, 0.16);
          if ((th.floor === "teak" || th.floor === "mat") && y > FLOOR_FRONT + 1 && x % 7 === 0) col = mix(col, fp[0]!, 0.5);
          setPx(img, x, y, col);
        }
        break;
      }
      case Z.poche: {
        if (stilt) break; // painted by the roof pass
        const band = y >= SLAB_FACE - 4;
        setPx(img, x, y, band ? pick(beam, 0.3, x, y, 0.15) : pick([pocheB, pocheA], 0.5 + hash(x >> 4, y >> 2, 21) * 0.4, x, y, 0.2));
        break;
      }
      case Z.ceil: {
        if (stilt) break;
        const s = ceilScale(y);
        const xb = backX(x, s, W);
        const dz = (1 - 1 / s) / (1 - 1 / K_Y);
        let t = 0.62 - dz * 0.22;
        if (civic) {
          // T-bar ceiling panels
          const r = Math.floor(dz * 3), rr = Math.floor((1 - 1 / ceilScale(y + 1)) / (1 - 1 / K_Y) * 3);
          const cc = Math.floor(xb / 40), cl = Math.floor(backX(x - 1, s, W) / 40);
          if (r !== rr || cc !== cl) t -= 0.18;
        } else if (type.startsWith("house")) {
          const cc = Math.floor(xb / 12), cl = Math.floor(backX(x - 1, s, W) / 12);
          if (cc !== cl) t -= 0.1;
        }
        setPx(img, x, y, pick(ceilPal, t, x, y, 0.1));
        break;
      }
      case Z.wall:
        setPx(img, x, y, wallPxl(x, y, wall, x, y));
        break;
      case Z.side: {
        const pal = x < SIDE_W ? sideL : sideR;
        // pattern runs along the side wall: use a pseudo-x from the wedge column
        const sx = x < SIDE_W ? x * 3 : (W - x) * 3;
        setPx(img, x, y, wallPxl(sx, yb, pal, x, y));
        break;
      }
      case Z.floor:
        paintFloorPx(img, x, y, th.floor, fPal, seed, W);
        break;
    }
  }

  // corner seams between back wall and side walls
  for (const sx of [SIDE_W - 1, W - SIDE_W]) {
    for (let y = CEIL_BACK; y < FLOOR_BACK; y++) shadePx(img, sx, y, 0.8);
  }
  // side-wall / floor and side-wall / ceiling edges
  for (let x = 0; x < W; x++) {
    if (x >= SIDE_W && x < W - SIDE_W) continue;
    const yf = Math.round(sideY(FLOOR_BACK, x, W));
    shadePx(img, x, yf, 0.7);
    if (!stilt) shadePx(img, x, Math.round(sideY(CEIL_BACK, x, W)), 0.82);
  }

  // ambient occlusion: wall top & bottom, floor near the wall, wall near the side corners
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const z = zones[y * W + x];
    if (z === Z.wall) {
      const dTop = y - CEIL_BACK, dSide = Math.min(x - SIDE_W, W - SIDE_W - 1 - x);
      let a = 0;
      if (dTop < 8 && !stilt) a += (8 - dTop) * 0.012;
      if (dSide < 10) a += (10 - dSide) * 0.012;
      if (a > 0) shadePx(img, x, y, 1 - a);
    } else if (z === Z.floor) {
      const d = y - FLOOR_BACK;
      if (d < 5) shadePx(img, x, y, 0.72 + d * 0.055);
      const dSide = x < SIDE_W * 2 ? x : x > W - SIDE_W * 2 ? W - 1 - x : 99;
      if (dSide < 30) shadePx(img, x, y, 0.86 + dSide * 0.0045);
    } else if (z === Z.ceil && !stilt) {
      const d = CEIL_BACK - y;
      if (d < 4) shadePx(img, x, y, 0.85 + d * 0.035);
    }
  }
}

/** Exposed roof for stilt houses: rafters, purlins and a big tie beam instead of a ceiling. */
function paintRoof(c: ShellCtx): void {
  const { img, zones, theme: th } = c;
  const W = img.width;
  const beam = shiftRamp(TEAK, th.hue * 0.25);
  const thatch = c.type === "house_kampung" ? ramp("#3a2a18", "#5a4024", "#7a5a34", "#9a7a4a") : ramp("#2e2a28", "#4a4440", "#6a625a", "#8a8278");
  for (let y = 0; y < CEIL_BACK; y++) for (let x = 0; x < W; x++) {
    const z = zones[y * W + x];
    if (z !== Z.poche && z !== Z.ceil && z !== Z.face) continue;
    // roof underside (zinc / attap), purlins every 9 px, darker toward the ridge
    let col = pick(thatch, 0.35 + (y / CEIL_BACK) * 0.4 + hash(x >> 3, y >> 1, 5) * 0.08, x, y, 0.12);
    if (c.type === "house_kampung" && (x + y) % 5 === 0) col = mix(col, thatch[0]!, 0.3);
    if (y % 9 === 4) col = pick(beam, 0.38, x, y, 0.1);
    setPx(img, x, y, col);
    zones[y * W + x] = Z.poche;
  }
  // rafters run toward the viewer: seams in perspective like the ceiling planks
  for (let y = 0; y < CEIL_BACK - 8; y++) {
    const s = 1 + ((CEIL_BACK - 8 - y) / (CEIL_BACK - 8)) * (K_Y - 1);
    for (let x = 1; x < W; x++) {
      const a0 = Math.floor(backX(x - 1, s, W) / 36), a1 = Math.floor(backX(x, s, W) / 36);
      if (a0 !== a1) for (let d = 0; d < 3; d++) setPx(img, x + d, y, pick(beam, d === 0 ? 0.68 : 0.4, x, y, 0.1));
    }
  }
  // ridge beam
  for (let y = 4; y < 10; y++) for (let x = 0; x < W; x++) setPx(img, x, y, pick(beam, y === 4 ? 0.8 : y === 9 ? 0.2 : 0.48, x, y, 0.1));
  for (let y = CEIL_BACK - 8; y < CEIL_BACK; y++) for (let x = 0; x < W; x++) {
    setPx(img, x, y, pick(beam, y === CEIL_BACK - 8 ? 0.85 : y === CEIL_BACK - 1 ? 0.18 : 0.5, x, y, 0.12));
    zones[y * W + x] = Z.face;
  }
  for (let y = CEIL_BACK; y < CEIL_BACK + 3; y++) for (let x = SIDE_W; x < W - SIDE_W; x++) shadePx(img, x, y, 0.7 + (y - CEIL_BACK) * 0.08);
}

function outsideView(img: RgbaImage, marks: Uint8Array, x0: number, y0: number, w: number, h: number, seed: number, ground: boolean): void {
  // sky, the shophouses across the street, a pavement (doors only)
  const sky = ramp("#7cb8e0", "#a8d4f0", "#d6eef8");
  const facades = [ramp("#c8b48c", "#e0ceaa", "#f0e2c4"), ramp("#8aa8a0", "#a8c4bc", "#c4dcd4"), ramp("#c89a8a", "#e0b8a8", "#f0d4c8"), ramp("#a8a8b8", "#c4c4d0", "#dcdce6")];
  const roofLine = y0 + Math.round(h * (ground ? 0.22 : 0.42));
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const gx = x + seed * 13;
    const blk = Math.floor(gx / 22);
    const top = roofLine + Math.floor(hash(blk, 1, seed) * 8) - 4;
    let col = pick(sky, 0.25 + (y - y0) / (h * 1.8), x, y, 0.06);
    if (y >= top) {
      const pal = facades[Math.floor(hash(blk, 2, seed) * facades.length)]!;
      const lx = ((gx % 22) + 22) % 22, ly = y - top;
      const win = lx > 4 && lx < 17 && lx !== 10 && lx !== 11 && ly % 12 > 3 && ly % 12 < 10;
      col = win ? pick(ramp("#3a4048", "#4a525c", "#5a6470"), 0.5, x, y, 0.1) : pick(pal, ly < 2 ? 0.25 : 0.6, x, y, 0.12);
      if (lx === 0) col = mix(col, pal[0]!, 0.6);
    }
    if (ground && y >= y0 + h - 11) {
      const k = y - (y0 + h - 11);
      col = k === 0 ? CONCRETE[1]! : pick(CONCRETE, 0.7 - k * 0.025, x, y, 0.16);
      if (k > 3 && (x + k) % 9 === 0) col = mix(col, CONCRETE[1]!, 0.5);
    }
    setPx(img, x, y, col);
    mark(marks, img.width, x, y, "outside");
  }
}

function drawDoor(c: ShellCtx): void {
  const { img, marks, zones, type, theme: th, door } = c;
  const W = img.width;
  const x0 = door.x, w = door.w, top = door.top ?? FLOOR_BACK - 54;
  const civic = isCivic(type), house = type.startsWith("house");
  const casing = house ? shiftRamp(TEAK, th.hue * 0.25) : civic ? STEEL : shiftRamp(TEAK, th.hue * 0.2);
  const trans = top - 12;
  // opening: street view, with a fanlight above
  outsideView(img, marks, x0, top, w, FLOOR_BACK - top, c.seed, true);
  outsideView(img, marks, x0, trans, w, 9, c.seed + 1, false);
  for (let x = x0; x < x0 + w; x++) {
    setPx(img, x, trans + 9, casing[2]!);
    setPx(img, x, trans + 10, casing[1]!);
    setPx(img, x, trans + 11, casing[1]!);
    if (house && (x - x0) % 6 === 0) for (let y = trans; y < trans + 9; y++) setPx(img, x, y, casing[2]!); // fretwork
  }
  // reveal: inner jamb on the side away from the vanishing point
  for (let y = trans; y < FLOOR_BACK; y++) for (let k = 0; k < 3; k++) setPx(img, x0 + k, y, pick(casing, 0.28 + k * 0.04, x0 + k, y, 0.1));
  // casing (architrave) 4 px each side + 5 px head, slightly proud of the wall
  const cx0 = x0 - 4, cx1 = x0 + w + 3;
  for (let y = trans - 5; y < FLOOR_BACK; y++) {
    for (let k = 0; k < 4; k++) {
      setPx(img, cx0 + k, y, pick(casing, k === 0 ? 0.85 : 0.6, cx0 + k, y, 0.1));
      setPx(img, x0 + w + k, y, pick(casing, k === 3 ? 0.25 : 0.55, x0 + w + k, y, 0.1));
    }
  }
  for (let y = trans - 5; y < trans; y++) for (let x = cx0; x <= cx1; x++) setPx(img, x, y, pick(casing, y === trans - 5 ? 0.92 : 0.58, x, y, 0.1));
  // casing shadow on the wall
  for (let y = trans - 3; y < FLOOR_BACK - BASE_H; y++) for (let k = 1; k <= 2; k++) if (zones[y * W + cx1 + k] === Z.wall) shadePx(img, cx1 + k, y, 0.8 + k * 0.06);
  if (!house) {
    // roller-shutter box / door closer
    box3d(img, cx0 - 1, trans - 12, w + 10, 7, civic ? STEEL : ramp("#4a4c50", "#6a6e72", "#8a9094", "#aab0b4"), { top: 0 });
    if (!civic) {
      // folded steel gate stacked at the jamb
      for (let y = top; y < FLOOR_BACK; y++) for (let k = 0; k < 5; k++) setPx(img, x0 + w - 5 + k, y, k % 2 ? STEEL[1]! : STEEL[3]!);
    }
  } else {
    // open door leaf folded back flat against the wall
    const lx = cx1 + 3, lw = 18, ly = trans + 2;
    for (let y = ly; y < FLOOR_BACK - 1; y++) for (let x = lx; x < lx + lw; x++) {
      const panel = (x > lx + 2 && x < lx + lw - 3) && ((y > ly + 4 && y < ly + 22) || (y > ly + 27 && y < FLOOR_BACK - 6));
      setPx(img, x, y, pick(casing, x === lx ? 0.8 : panel ? 0.38 : 0.55, x, y, 0.1));
      zones[y * W + x] = Z.item;
    }
    setPx(img, lx + lw - 3, ly + 25, YELLOW[3]!);
    for (let y = ly + 1; y < FLOOR_BACK - 1; y++) shadePx(img, lx + lw, y, 0.75);
    contactShadow(img, lx, lw, FLOOR_BACK, 0.6, zones);
  }
  // threshold
  box3d(img, cx0, FLOOR_BACK - 1, w + 8, 2, civic ? CONCRETE : TEAK, { top: 1, side: 0 });
  // daylight spilling in across the floor
  for (let y = FLOOR_BACK + 1; y < FLOOR_FRONT; y++) {
    const t = (y - FLOOR_BACK) / (FLOOR_FRONT - FLOOR_BACK);
    const a = x0 - 2 - t * 10, b = x0 + w + 2 + t * 26;
    for (let x = Math.floor(a); x <= b; x++) {
      if (zones[y * W + x] !== Z.floor) continue;
      const e = Math.min(x - a, b - x);
      tintPx(img, x, y, [255, 248, 226], (0.22 - t * 0.12) * Math.min(1, e / 6));
    }
  }
}

function drawWindow(c: ShellCtx, x: number): void {
  const { img, marks, zones, type, theme: th } = c;
  const W = img.width;
  const y = WIN_TOP, w = WIN_W, h = WIN_H;
  const house = type.startsWith("house"), stilt = isStilt(type), civic = isCivic(type);
  const frame = house ? shiftRamp(TEAK, th.hue * 0.25) : civic ? ramp("#8a9094", "#aab0b4", "#c8ced2", "#e2e6e8", "#f2f4f6") : shiftRamp(TEAK, th.hue * 0.2);
  outsideView(img, marks, x + 3, y + 3, w - 6, h - 6, c.seed + x, false);
  // reveal (wall thickness), lit on the right
  for (let yy = y + 3; yy < y + h - 3; yy++) {
    setPx(img, x + 3, yy, mix(wallPal(th)[1]!, frame[1]!, 0.3));
    setPx(img, x + 4, yy, mix(wallPal(th)[2]!, frame[2]!, 0.3));
  }
  // frame + mullion / transom bar
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    const edge = xx < x + 3 || xx >= x + w - 3 || yy < y + 3 || yy >= y + h - 3;
    const mull = Math.abs(xx - (x + (w >> 1))) < 1 || yy === y + 12;
    if (edge || mull) setPx(img, xx, yy, pick(frame, edge && (xx === x || yy === y) ? 0.88 : 0.55, xx, yy, 0.1));
  }
  if (!house) {
    // decorative steel grille (เหล็กดัด)
    for (let yy = y + 3; yy < y + h - 3; yy++) for (let xx = x + 3; xx < x + w - 3; xx++) {
      const d = ((xx - x) + (yy - y)) % 8 === 0 || ((xx - x) - (yy - y) + 64) % 8 === 0;
      if (d) setPx(img, xx, yy, civic ? STEEL[4]! : STEEL[1]!);
    }
  }
  // sill ledge with depth
  box3d(img, x - 3, y + h, w + 6, 2, frame, { top: 2, side: 0 });
  for (let k = 1; k <= 3; k++) for (let xx = x - 2; xx < x + w + 3; xx++) if (zones[(y + h + 1 + k) * W + xx] === Z.wall) shadePx(img, xx, y + h + 1 + k, 0.78 + k * 0.06);
  if (stilt) {
    // open shutters flat on the wall
    for (const [sx, lit] of [[x - 13, 0.62], [x + w + 1, 0.48]] as const) {
      for (let yy = y; yy < y + h; yy++) for (let xx = sx; xx < sx + 12; xx++) {
        const louvre = (yy - y) % 3 === 0;
        setPx(img, xx, yy, pick(frame, louvre ? lit - 0.2 : lit, xx, yy, 0.1));
        zones[yy * W + xx] = Z.item;
      }
      for (let yy = y + 1; yy < y + h + 1; yy++) shadePx(img, sx + 12, yy, 0.8);
    }
  } else if (house) {
    // curtains on a rod
    const cur = shiftRamp(CLOTH, th.hue);
    hline(img, x - 6, x + w + 5, y - 3, STEEL[2]!);
    for (const sx of [x - 5, x + w - 4]) {
      for (let yy = y - 2; yy < y + h + 4; yy++) for (let xx = sx; xx < sx + 9; xx++) {
        setPx(img, xx, yy, pick(cur, 0.45 + ((xx - sx) % 3 === 0 ? -0.15 : 0.08) + (yy - y) * 0.003, xx, yy, 0.12));
        zones[yy * W + xx] = Z.item;
      }
    }
  }
  // vent / transom band above (ช่องลม)
  const vy = y - 14;
  for (let yy = vy; yy < vy + 8; yy++) for (let xx = x; xx < x + w; xx++) {
    const hole = house ? ((xx - x) % 5 > 1 && (yy - vy) % 4 > 0 && (yy - vy) < 7) : ((xx - x) % 6 > 1 && (yy - vy) > 1 && (yy - vy) < 6);
    if (hole) { setPx(img, xx, yy, pick(ramp("#3a3430", "#4a4440"), 0.5, xx, yy, 0.2)); mark(marks, W, xx, yy, "outside"); }
    else setPx(img, xx, yy, pick(house ? frame : CONCRETE, 0.62, xx, yy, 0.12));
  }
  // sun patch on the floor below
  lightPool(img, zones, x + w / 2 + 10, FLOOR_BACK + 14, w * 0.9, 9, 0.16, [Z.floor]);
  lightPool(img, zones, x + w / 2, y + h / 2, w, h * 0.8, 0.08, [Z.wall]);
}

function drawLights(c: ShellCtx): void {
  const { img, marks, zones, type } = c;
  const W = img.width;
  const stilt = isStilt(type);
  for (const l of c.lights) {
    const x = Math.round(l.x);
    if (l.kind === "tube") {
      // surface fluorescent fitting on the ceiling plane
      const y = CEIL_BACK - 9;
      box3d(img, x - 16, y, 32, 3, ramp("#b4b8bc", "#d4d8dc", "#eef0f2"), { top: 0, side: 0 });
      hline(img, x - 14, x + 13, y + 3, rgb("#fffbe8"));
      hline(img, x - 14, x + 13, y + 4, rgb("#f4f0d8"));
      markRect(marks, W, x - 16, y, 33, 6, "light");
      lightPool(img, zones, x, y + 4, 40, 10, 0.16, [Z.ceil]);
      lightPool(img, zones, x, CEIL_BACK + 26, 46, 34, 0.12, [Z.wall, Z.side]);
      lightPool(img, zones, x, FLOOR_BACK + 18, 54, 14, 0.14, [Z.floor]);
    } else if (l.kind === "pendant" || l.kind === "bulb") {
      const y0 = stilt ? CEIL_BACK - 1 : CEIL_BACK - 12;
      const y1 = l.kind === "bulb" ? CEIL_BACK + 10 : CEIL_BACK + 6;
      vline(img, x, y0, y1, rgb("#2a2420"));
      if (l.kind === "pendant") {
        for (let r = 0; r < 6; r++) hline(img, x - 2 - r, x + 2 + r, y1 + r, r === 5 ? GREEN[1]! : pick(GREEN, 0.4 + r * 0.06, x, y1 + r, 0.1));
        hline(img, x - 3, x + 3, y1 + 6, rgb("#fff4c8"));
        markRect(marks, W, x - 8, y1, 17, 8, "light");
        lightPool(img, zones, x, y1 + 20, 30, 26, 0.12, [Z.wall, Z.side]);
      } else {
        for (let r = -2; r <= 2; r++) hline(img, x - 2 + Math.abs(r) / 2, x + 2 - Math.abs(r) / 2, y1 + 3 + r, rgb("#fff6d0"));
        markRect(marks, W, x - 3, y1, 7, 7, "light");
        lightPool(img, zones, x, y1 + 6, 34, 30, 0.14, [Z.wall, Z.side, Z.poche, Z.face]);
      }
      lightPool(img, zones, x, FLOOR_BACK + 16, 40, 12, 0.12, [Z.floor]);
    } else {
      // ceiling fan
      const y0 = stilt ? CEIL_BACK - 1 : CEIL_BACK - 10;
      const yb = CEIL_BACK + 4;
      vline(img, x, y0, yb, STEEL[2]!);
      vline(img, x + 1, y0, yb, STEEL[1]!);
      box3d(img, x - 3, yb, 8, 3, ramp("#d8d4cc", "#ece8e0", "#f8f4ee"), { top: 0, side: 0 });
      for (let k = 4; k < 26; k++) {
        setPx(img, x - k, yb + 2, CREAM[2]!);
        setPx(img, x - k, yb + 3, CREAM[1]!);
        setPx(img, x + 1 + k, yb + 1, CREAM[3]!);
        if (k < 22) setPx(img, x + 1 + k, yb + 2, CREAM[2]!);
      }
      for (let k = 0; k < 3; k++) setPx(img, x - 1 + k, yb + 4, CREAM[1]!);
    }
  }
}

export function drawShell(c: ShellCtx): void {
  paintPlanes(c);
  if (isStilt(c.type)) paintRoof(c);
  drawDoor(c);
  for (const x of c.windows) drawWindow(c, x);
  drawLights(c);
  void GLASS; void RED; void rect; void mulberry32; void seedHash;
}
