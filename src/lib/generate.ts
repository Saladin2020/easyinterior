/**
 * Seeded interior generator: a painted shell (walls, floor, windows, lights, door)
 * plus a per-room-type furniture library. Same type + seed is always the same room.
 */
import { DEFAULT_SIZE, ROOM_INFO, counterPartIdFor, partIdFor, sceneIdFor } from "../shared/catalog.js";
import type { CounterMeta, DoorMeta, GenerateOptions, InteriorDoc, PlacedProp, RgbaImage, RoomType } from "../shared/types.js";
import {
  BLUE, CLOTH, CONCRETE, CREAM, GREEN, GLASS, RED, STEEL, TEAK, WHITE, YELLOW,
  applyNight, ball, bevel, board, createImage, createMarks, doorway, fillRect, goods,
  hash, hueShift, hline, markRect, mix, mulberry32, pick, rect, rgb, ramp, seedHash,
  selOutline, setPx, shade, shadeRamp, shiftRamp, signText, signW, shelf, tubeLight,
  vline, wallClock, windowPane, type Rgb,
} from "./paint.js";
import type { ThaiSignKey } from "./thaiSignText.js";

export interface GeneratedInterior {
  doc: InteriorDoc;
  wall: RgbaImage;
  wallNight: RgbaImage;
  counter?: RgbaImage;
  counterNight?: RgbaImage;
}

const DOOR_W = 44;
const DOOR_X = 12;
const DOOR_TOP = 112;

function doorMeta(side: "left" | "right", width: number): DoorMeta {
  const x = side === "left" ? DOOR_X : width - DOOR_X - DOOR_W;
  return { x, w: DOOR_W, side, kind: "exit" };
}

function drawShell(
  img: RgbaImage,
  marks: Uint8Array,
  opts: { wallHex: string; hue: number; dado?: "tile" | "wood" | "none"; dadoHex?: string; type: RoomType; seed: number; door: DoorMeta; windows: number; lights: number },
): void {
  const { width: IW, height: IH } = img;
  const wall = shiftRamp(shadeRamp(opts.wallHex), opts.hue);
  const rng = mulberry32(seedHash("shell", opts.type, opts.seed));
  for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) {
    const t = 0.55 + (hash(x >> 3, y >> 3, opts.seed) - 0.5) * 0.08 - (y > IH - 54 ? 0.06 : 0) - (y < 14 ? 0.1 : 0);
    setPx(img, x, y, pick(wall, t, x, y, 0.35));
  }
  // ceiling beam
  for (let y = 0; y < 10; y++) hline(img, 0, IW - 1, y, pick(TEAK, 0.5 - y * 0.03, 0, y, 0.2));

  const dadoTop = IH - 54;
  if (opts.dado === "tile") {
    const grout = CLOTH[1]!;
    const a = shiftRamp(ramp(opts.dadoHex ?? "#5e8a7a", "#7aa696", "#9cc2b2"), opts.hue * 0.4);
    for (let y = dadoTop; y < IH; y++) for (let x = 0; x < IW; x++) {
      setPx(img, x, y, (x % 12 === 0 || (y - dadoTop) % 12 === 0) ? grout : pick(a, 0.5 + ((x / 12) | 0) % 2 * 0.15, x, y, 0.3));
    }
    hline(img, 0, IW - 1, dadoTop - 1, TEAK[4]!);
    hline(img, 0, IW - 1, dadoTop, TEAK[2]!);
  } else if (opts.dado === "wood") {
    const boards = shiftRamp(TEAK, opts.hue * 0.3);
    for (let y = dadoTop; y < IH; y++) for (let x = 0; x < IW; x++) {
      setPx(img, x, y, (y - dadoTop) % 8 === 0 ? boards[1]! : pick(boards, 0.55 + hash(x >> 4, (y - dadoTop) >> 3, 2) * 0.2, x, y, 0.25));
    }
    hline(img, 0, IW - 1, dadoTop, TEAK[5]!);
  } else {
    // skirting only
    for (let y = IH - 6; y < IH; y++) hline(img, 0, IW - 1, y, pick(TEAK, 0.4, 0, y, 0.2));
  }

  doorway(img, marks, opts.door.x, opts.door.w, DOOR_TOP);

  // windows (avoid the door)
  const winW = 36, winH = 44;
  const slots: number[] = [];
  for (let i = 0; i < opts.windows; i++) {
    const x = 80 + i * Math.floor((IW - 160) / Math.max(1, opts.windows)) + ((rng() * 12) | 0);
    if (x + winW < opts.door.x - 8 || x > opts.door.x + opts.door.w + 8) slots.push(x);
  }
  const curtain = opts.type.startsWith("house") ? shiftRamp(CLOTH, opts.hue) : undefined;
  for (const x of slots) windowPane(img, marks, x, 36, winW, winH, curtain);

  // lights
  for (let i = 0; i < opts.lights; i++) {
    const x = 50 + i * Math.floor((IW - 80) / Math.max(1, opts.lights));
    tubeLight(img, marks, x, 16, 36);
  }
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

function teakTable(img: RgbaImage, x: number, y: number, w: number, h: number): void {
  bevel(img, x, y, w, 4, TEAK, 3);
  vline(img, x + 3, y + 4, y + h - 1, TEAK[1]!);
  vline(img, x + w - 4, y + 4, y + h - 1, TEAK[2]!);
}

function stool(img: RgbaImage, x: number, y: number): void {
  bevel(img, x, y, 12, 3, TEAK, 3);
  vline(img, x + 2, y + 3, y + 14, TEAK[1]!);
  vline(img, x + 9, y + 3, y + 14, TEAK[2]!);
}

function chair(img: RgbaImage, x: number, y: number, pal: Rgb[] = TEAK): void {
  bevel(img, x, y + 10, 14, 3, pal, 3);
  rect(img, x + 1, y, 12, 11, pal[3]!);
  hline(img, x + 1, x + 12, y, pal[5] ?? pal[pal.length - 1]!);
  vline(img, x + 2, y + 13, y + 22, pal[1]!);
  vline(img, x + 11, y + 13, y + 22, pal[2]!);
}

function sofa(img: RgbaImage, x: number, y: number, w: number, pal: Rgb[]): void {
  fillRect(img, x, y + 8, w, 18, pal, (_xx, yy) => 0.5 + (yy - y) / 40, 0.25);
  // back + arms
  fillRect(img, x, y, w, 12, pal, () => 0.65, 0.2);
  fillRect(img, x, y + 6, 6, 20, pal, () => 0.4, 0.2);
  fillRect(img, x + w - 6, y + 6, 6, 20, pal, () => 0.35, 0.2);
  // cushions
  for (let i = 0; i < Math.max(1, Math.floor((w - 14) / 22)); i++) {
    rect(img, x + 8 + i * 22, y + 10, 18, 10, pal[Math.min(pal.length - 1, 3 + (i % 2))]!);
  }
}

function cabinet(img: RgbaImage, x: number, y: number, w: number, h: number, pal: Rgb[] = TEAK): void {
  bevel(img, x, y, w, h, pal, 2);
  vline(img, x + (w >> 1), y + 4, y + h - 5, pal[1]!);
  for (const dx of [Math.floor(w * 0.25), Math.floor(w * 0.75)]) {
    setPx(img, x + dx, y + (h >> 1), pal[5] ?? WHITE);
  }
}

function plant(img: RgbaImage, x: number, y: number, variant = 0): void {
  const pot = variant % 2 ? RED : CREAM;
  fillRect(img, x + 2, y + 10, 10, 10, pot, () => 0.5, 0.2);
  ball(img, x + 7, y + 8, 6 + (variant % 2), GREEN);
}

function bed(img: RgbaImage, x: number, y: number, w: number, pal: Rgb[]): void {
  fillRect(img, x, y + 8, w, 22, TEAK, () => 0.45, 0.2);
  fillRect(img, x + 2, y + 4, w - 4, 20, pal, (_xx, yy) => 0.55 + (yy - y) / 50, 0.2);
  rect(img, x + 4, y, 16, 10, mix(pal[pal.length - 1] ?? WHITE, WHITE, 0.4));
  hline(img, x + 4, x + 18, y + 9, pal[1]!);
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
  fillRect(img, x, y, w, 28, STEEL, (_xx, yy) => 0.45 + (yy - y) / 40, 0.2);
  // pot
  ball(img, x + 16, y - 2, 8, ramp("#2a2a2e", "#4a4a52", "#7a7a82"));
  // steam
  for (const dx of [-3, 0, 3]) for (let k = 0; k < 8; k++) if (hash(x + dx, y - 8 - k, 3) > 0.4) setPx(img, x + 16 + dx + (k % 2), y - 10 - k, STEEL[4]!, 160);
  // wok / burner
  ball(img, x + w - 18, y + 6, 6, STEEL);
  setPx(img, x + w - 18, y + 6, RED[3]!);
}

function urn(img: RgbaImage, x: number, y: number): void {
  fillRect(img, x, y, 14, 22, STEEL, (_xx, yy) => 0.6 - (yy - y) / 40, 0.2);
  hline(img, x + 2, x + 11, y + 6, STEEL[5] ?? WHITE);
  rect(img, x + 4, y - 4, 6, 5, STEEL[2]!);
}

function goldCase(img: RgbaImage, marks: Uint8Array, x: number, y: number, w: number, h: number): void {
  bevel(img, x, y, w, h, TEAK, 3);
  for (let yy = y + 3; yy < y + h - 3; yy++) for (let xx = x + 3; xx < x + w - 3; xx++) {
    setPx(img, xx, yy, mix(GLASS[3]!, YELLOW[3]!, 0.25));
  }
  markRect(marks, img.width, x + 3, y + 3, w - 6, 8, "light");
  for (let i = 0; i < Math.floor((w - 10) / 10); i++) {
    // necklace / ring dots
    ball(img, x + 8 + i * 10, y + 10, 2, YELLOW);
  }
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
  for (let i = 0; i < 4; i++) {
    rect(img, x + 6 + (i % 2) * Math.floor((w - 16) / 2), y + 6 + Math.floor(i / 2) * Math.floor((h - 16) / 2), Math.floor((w - 20) / 2), Math.floor((h - 18) / 2), i % 2 ? CREAM[3]! : WHITE);
  }
}

function queuePost(img: RgbaImage, x: number, y: number): void {
  vline(img, x, y, y + 28, STEEL[4]!);
  vline(img, x + 1, y, y + 28, STEEL[2]!);
  ball(img, x, y, 3, RED);
}

function drawFurniture(img: RgbaImage, marks: Uint8Array, type: RoomType, items: PlacedProp[], rng: () => number): void {
  const cloths = [shiftRamp(RED, 10), shiftRamp(BLUE, 8), shiftRamp(GREEN, 6), shiftRamp(CLOTH, 20), shiftRamp(YELLOW, -8)];
  for (const p of items) {
    switch (p.id) {
      case "table": teakTable(img, p.x, p.y, p.w, p.h); break;
      case "stool": stool(img, p.x, p.y); break;
      case "chair": chair(img, p.x, p.y, TEAK); break;
      case "sofa": sofa(img, p.x, p.y, p.w, cloths[p.variant % cloths.length]!); break;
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
      case "lowtable": teakTable(img, p.x, p.y, p.w, 6); break;
      case "tv": {
        bevel(img, p.x, p.y, p.w, p.h, STEEL, 1);
        markScreen(img, p.x + 3, p.y + 3, p.w - 6, p.h - 8);
        markRect(marks, img.width, p.x + 3, p.y + 3, p.w - 6, p.h - 8, "light");
        rect(img, p.x + (p.w >> 1) - 4, p.y + p.h - 4, 8, 4, STEEL[2]!);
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
        vline(img, p.x, p.y, p.y + p.h, STEEL[3]!);
        const pal = ramp("#d0e0e8", "#e8f0f4", "#f4f8fa");
        for (let yy = p.y + 2; yy < p.y + p.h - 4; yy++) for (let xx = p.x + 1; xx < p.x + p.w; xx++) {
          const wave = Math.sin((yy + p.variant * 5) / 3) * 2;
          if (xx < p.x + p.w - 2 + wave) setPx(img, xx, yy, pick(pal, 0.5, xx, yy, 0.2));
        }
        hline(img, p.x, p.x + p.w, p.y, STEEL[4]!);
        break;
      }
      case "safe": {
        fillRect(img, p.x, p.y, p.w, p.h, STEEL, () => 0.45, 0.15);
        ball(img, p.x + p.w - 8, p.y + (p.h >> 1), 3, YELLOW);
        break;
      }
      case "scale": {
        vline(img, p.x + 8, p.y, p.y + 16, STEEL[2]!);
        hline(img, p.x, p.x + 16, p.y, STEEL[4]!);
        ball(img, p.x + 2, p.y + 2, 3, STEEL);
        ball(img, p.x + 14, p.y + 2, 3, STEEL);
        break;
      }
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
        const key = (["noodle", "coffee", "teashop", "roti"] as ThaiSignKey[])[p.variant % 4]!;
        board(img, key, p.x + (p.w >> 1), p.y, RED.slice(1) as Rgb[], YELLOW[4]!, 6, 3);
        break;
      }
      default:
        break;
    }
  }
  void rng;
}

function furniturePlan(type: RoomType, door: DoorMeta, IH: number, IW: number): Array<{ id: string; w: number; h: number; y: number; xMin: number; xMax: number; zone?: Zone; fixed?: boolean }> {
  const floor = IH - 26;
  const mid = IH - 90;
  const avoidL = door.side === "left" ? door.x + door.w + 10 : 16;
  const avoidR = door.side === "right" ? door.x - 8 : IW - 12;
  const A = (
    id: string, w: number, h: number, y: number, x: number,
    extra?: { zone?: Zone; fixed?: boolean; xMax?: number },
  ) => ({
    id, w, h, y, xMin: x, xMax: extra?.xMax ?? x + w,
    zone: extra?.zone ?? (y < 150 ? "wall" as Zone : "floor" as Zone),
    fixed: extra?.fixed ?? true,
  });

  switch (type) {
    case "grocery":
      return [
        A("shelfgoods", 150, 120, 40, 96, { zone: "wall" }),
        A("shelfgoods", 160, 120, 40, 260, { zone: "wall" }),
        A("calendar", 28, 36, 48, 440, { zone: "wall" }),
        A("fan", 20, 20, 18, 250, { zone: "wall" }),
        A("sack", 18, 22, floor, avoidL),
        A("sack", 18, 22, floor - 6, avoidL + 16),
        A("jar", 20, 26, floor, 448),
      ];
    case "noodle":
      return [
        A("shelfgoods", 100, 100, 44, 90, { zone: "wall" }),
        A("stove", 80, 32, mid, 200, { zone: "wall" }),
        A("table", 64, 18, floor, 300),
        A("stool", 12, 16, floor + 2, 292),
        A("stool", 12, 16, floor + 2, 356),
        A("table", 64, 18, floor, 400),
        A("stool", 12, 16, floor + 2, 392),
        A("stool", 12, 16, floor + 2, 456),
        A("calendar", 28, 36, 44, 440, { zone: "wall" }),
        A("fan", 20, 20, 18, 280, { zone: "wall" }),
        A("plant", 14, 20, floor, 460),
      ];
    case "roti":
      return [
        A("stove", 70, 32, mid, 96, { zone: "wall" }),
        A("urn", 14, 22, mid - 6, 176, { zone: "wall" }),
        A("urn", 14, 22, mid - 6, 196, { zone: "wall" }),
        A("cabinet", 50, 40, mid, 230, { zone: "wall" }),
        A("table", 56, 16, floor, 300),
        A("stool", 12, 16, floor + 2, 292),
        A("stool", 12, 16, floor + 2, 348),
        A("table", 56, 16, floor, 390),
        A("stool", 12, 16, floor + 2, 384),
        A("stool", 12, 16, floor + 2, 438),
        A("fan", 20, 20, 18, 260, { zone: "wall" }),
        A("plant", 14, 20, floor, 456),
      ];
    case "cafe":
      return [
        A("cabinet", 56, 40, mid, 96, { zone: "wall" }),
        A("urn", 14, 22, mid - 8, 160, { zone: "wall" }),
        A("plant", 14, 20, 80, 420, { zone: "wall" }),
        A("table", 40, 16, floor, 260),
        A("chair", 14, 22, floor - 8, 248),
        A("chair", 14, 22, floor - 8, 292),
        A("table", 40, 16, floor, 350),
        A("chair", 14, 22, floor - 8, 338),
        A("chair", 14, 22, floor - 8, 382),
        A("table", 40, 16, floor, 430),
        A("chair", 14, 22, floor - 8, 420),
        A("plant", 14, 20, floor, 460),
      ];
    case "gold":
      return [
        A("goldcase", 110, 56, 64, 96, { zone: "wall" }),
        A("goldcase", 110, 56, 64, 230, { zone: "wall" }),
        A("goldcase", 80, 48, 80, 360, { zone: "wall" }),
        A("safe", 40, 44, mid, 430, { zone: "wall" }),
        A("scale", 18, 18, mid + 8, 200, { zone: "wall" }),
        A("calendar", 28, 36, 44, 444, { zone: "wall" }),
      ];
    case "clothes":
      return [
        A("rack", 32, 100, 50, 96, { zone: "wall" }),
        A("rack", 32, 100, 50, 160, { zone: "wall" }),
        A("rack", 32, 100, 50, 224, { zone: "wall" }),
        A("rack", 32, 100, 50, 300, { zone: "wall" }),
        A("rack", 32, 100, 50, 364, { zone: "wall" }),
        A("cabinet", 44, 40, mid, 420, { zone: "wall" }),
        A("plant", 14, 20, floor, 456),
      ];
    case "stationery":
      return [
        A("papershelf", 140, 120, 40, 90, { zone: "wall" }),
        A("papershelf", 130, 120, 40, 250, { zone: "wall" }),
        A("cabinet", 44, 40, mid, 400, { zone: "wall" }),
        A("calendar", 28, 36, 44, 444, { zone: "wall" }),
        A("plant", 14, 20, floor, 456),
      ];
    case "house_thai":
      return [
        A("cabinet", 56, 56, mid - 8, 380, { zone: "wall" }),
        A("mat", 90, 26, floor + 2, 200),
        A("lowtable", 56, 10, floor - 6, 216),
        A("vase", 14, 20, mid + 16, 170, { zone: "wall" }),
        A("vase", 14, 20, mid + 16, 340, { zone: "wall" }),
        A("plant", 14, 20, floor, 456),
        A("fan", 20, 20, 18, 250, { zone: "wall" }),
      ];
    case "house_modern":
      return [
        A("tv", 56, 34, 70, 250, { zone: "wall" }),
        A("cabinet", 48, 40, mid, 400, { zone: "wall" }),
        A("sofa", 110, 28, floor - 6, 180),
        A("lowtable", 48, 10, floor, 210),
        A("plant", 14, 20, floor, 150),
        A("plant", 14, 20, floor, 456),
      ];
    case "house_teal":
      return [
        A("cabinet", 50, 50, mid, 380, { zone: "wall" }),
        A("mat", 80, 24, floor + 2, 200),
        A("lowtable", 50, 10, floor - 4, 214),
        A("vase", 14, 20, mid + 12, 160, { zone: "wall" }),
        A("plant", 14, 20, floor, 150),
        A("plant", 14, 20, floor, 456),
      ];
    case "house_kampung":
      return [
        A("cabinet", 52, 48, mid, 380, { zone: "wall" }),
        A("mat", 90, 26, floor + 2, 190),
        A("lowtable", 54, 10, floor - 4, 208),
        A("plant", 14, 20, floor, 456),
        A("fan", 20, 20, 18, 230, { zone: "wall" }),
        A("vase", 14, 20, mid + 14, 160, { zone: "wall" }),
      ];
    case "house_chinese":
      return [
        A("screen", 54, 100, 48, 400, { zone: "wall" }),
        A("cabinet", 44, 40, mid, 96, { zone: "wall" }),
        A("sofa", 110, 28, floor - 6, 180),
        A("lowtable", 50, 10, floor, 210),
        A("vase", 14, 20, mid + 10, 150, { zone: "wall" }),
        A("vase", 14, 20, mid + 10, 340, { zone: "wall" }),
        A("plant", 14, 20, floor, 456),
      ];
    case "hospital":
      return [
        A("waiting", 16, 20, floor, 80),
        A("waiting", 16, 20, floor, 104),
        A("waiting", 16, 20, floor, 128),
        A("waiting", 16, 20, floor, 152),
        A("plant", 14, 20, floor, 176),
        A("privacy", 28, 90, 70, 300, { zone: "wall" }),
        A("bed", 96, 34, floor - 10, 340),
        A("filing", 32, 54, mid, 444, { zone: "wall" }),
        A("calendar", 28, 36, 44, 250, { zone: "wall" }),
      ];
    case "police":
      return [
        A("waiting", 16, 20, floor, 80),
        A("waiting", 16, 20, floor, 108),
        A("waiting", 16, 20, floor, 136),
        A("notice", 70, 56, 48, 250, { zone: "wall" }),
        A("filing", 40, 58, mid, 350, { zone: "wall" }),
        A("cabinet", 44, 44, mid, 420, { zone: "wall" }),
        A("plant", 14, 20, floor, 456),
      ];
    case "post":
      return [
        A("pigeon", 110, 70, 48, 90, { zone: "wall" }),
        A("pigeon", 80, 60, 56, 230, { zone: "wall" }),
        A("parcel", 20, 16, floor, 90),
        A("parcel", 24, 18, floor, 114),
        A("parcel", 18, 14, floor, 142),
        A("parcel", 22, 16, floor, 320),
        A("parcel", 16, 14, floor, 348),
        A("scale", 18, 18, mid, 240, { zone: "wall" }),
        A("filing", 36, 52, mid, 430, { zone: "wall" }),
      ];
    case "bank":
      return [
        A("waiting", 16, 20, floor, 80),
        A("waiting", 16, 20, floor, 108),
        A("waiting", 16, 20, floor, 136),
        A("queue", 4, 30, floor - 8, 200),
        A("queue", 4, 30, floor - 8, 240),
        A("queue", 4, 30, floor - 8, 280),
        A("plant", 14, 20, floor, 320),
        A("safe", 44, 54, mid, 400, { zone: "wall" }),
        A("filing", 32, 50, mid, 444, { zone: "wall" }),
        A("notice", 60, 48, 50, 250, { zone: "wall" }),
      ];
    case "district":
      return [
        A("waiting", 16, 20, floor, 80),
        A("waiting", 16, 20, floor, 108),
        A("waiting", 16, 20, floor, 136),
        A("waiting", 16, 20, floor, 164),
        A("queue", 4, 30, floor - 8, 220),
        A("queue", 4, 30, floor - 8, 260),
        A("notice", 80, 58, 46, 300, { zone: "wall" }),
        A("filing", 36, 54, mid, 430, { zone: "wall" }),
        A("plant", 14, 20, floor, 456),
      ];
    case "office":
      return [
        A("desk", 70, 24, mid + 4, 90, { zone: "wall" }),
        A("desk", 70, 24, mid + 4, 200, { zone: "wall" }),
        A("desk", 70, 24, mid + 4, 310, { zone: "wall" }),
        A("chair", 14, 22, floor - 6, 110),
        A("chair", 14, 22, floor - 6, 220),
        A("chair", 14, 22, floor - 6, 330),
        A("filing", 36, 54, mid, 400, { zone: "wall" }),
        A("watercooler", 16, 32, mid, 440, { zone: "wall" }),
        A("plant", 14, 20, floor, 456),
      ];
  }
}

function dadoFor(type: RoomType): "tile" | "wood" | "none" {
  if (type.startsWith("house")) return "wood";
  if (type === "hospital" || type === "bank" || type === "office" || type === "police" || type === "district") return "tile";
  return "tile";
}

function dadoHex(type: RoomType): string | undefined {
  switch (type) {
    case "hospital": return "#9ab8bc";
    case "police": return "#6a88a4";
    case "bank": return "#8aa090";
    case "office": return "#8a8e96";
    case "district": return "#8a9a8a";
    case "gold": return "#8a3030";
    case "cafe": return "#6a8a6a";
    case "roti": return "#5a8a6a";
    default: return undefined;
  }
}

function windowCount(type: RoomType, rng: () => number): number {
  if (type.startsWith("house")) return 2 + ((rng() * 2) | 0);
  if (type === "gold") return 0;
  return 1 + ((rng() * 2) | 0);
}

function lightCount(type: RoomType, rng: () => number): number {
  if (type === "gold" || type === "office") return 3 + ((rng() * 2) | 0);
  return 2 + ((rng() * 2) | 0);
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
    // desk items
    rect(img, w - 40, 1, 22, 6, STEEL[3]!);
    markRect(marks, w, w - 38, 2, 8, 3, "light");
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
  const hue = (opts.hue ?? 0) + (rng() * 16 - 8);
  const windows = windowCount(opts.type, rng);
  const lights = lightCount(opts.type, rng);
  const id = opts.id ?? sceneIdFor(opts.type, seed);
  const name = opts.name ?? info.name;
  const halal = opts.halal ?? info.halal;

  const wall = createImage(width, height);
  const marks = createMarks(width, height);
  drawShell(wall, marks, {
    wallHex: info.wall,
    hue,
    dado: dadoFor(opts.type),
    dadoHex: dadoHex(opts.type),
    type: opts.type,
    seed,
    door,
    windows,
    lights,
  });

  const used: Array<{ x: number; y: number; w: number; h: number; zone?: Zone }> = [
    { x: door.x - 6, y: DOOR_TOP - 4, w: door.w + 12, h: height - DOOR_TOP + 4, zone: "any" },
  ];
  // reserve the counter span on the floor only, so wall shelves can still sit behind the clerk
  let counterMeta: CounterMeta | undefined;
  if (info.hasCounter && info.counter) {
    const cw = info.counter.w, ch = info.counter.h;
    const cx = Math.max(door.x + door.w + 24, Math.min(width - cw - 16, 176));
    counterMeta = {
      x: cx,
      y: height - ch,
      w: cw,
      h: ch,
      seller: { x: cx + Math.round(cw / 2), y: height },
      counterTop: 0,
    };
    used.push({ x: cx - 8, y: height - 50, w: cw + 16, h: 50, zone: "floor" });
  }

  const items = place(rng, used, furniturePlan(opts.type, door, height, width));
  drawFurniture(wall, marks, opts.type, items, rng);

  // clock + optional sign
  wallClock(wall, Math.round(width / 2), 28, 7);
  if (info.signKey) {
    const pal = opts.type === "gold" || opts.type === "noodle" ? RED.slice(1) as Rgb[] : opts.type === "roti" ? GREEN.slice(1) as Rgb[] : opts.type === "hospital" ? GREEN.slice(1) as Rgb[] : opts.type === "police" ? BLUE.slice(1) as Rgb[] : opts.type === "post" ? RED.slice(1) as Rgb[] : TEAK.slice(1) as Rgb[];
    const text = opts.type === "gold" ? YELLOW[4]! : WHITE;
    board(wall, info.signKey as ThaiSignKey, Math.round(width * 0.55), 8, pal, text, 8, 3);
  }
  if (halal && info.signKey !== "halal") {
    // small halal plaque, not a religious decoration — just the word ฮาลาล
    board(wall, "halal", 90, 48, GREEN.slice(1) as Rgb[], WHITE, 4, 2);
  }

  // warm interior wash behind shelves (night)
  markRect(marks, width, 80, 40, width - 120, 80, "interior");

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
      wall: info.wall,
      floor: dadoFor(opts.type),
      dado: dadoHex(opts.type),
      door,
      windows,
      lights,
    },
    furniture: items,
    counter: counterMeta,
    exit: door,
    tags: ["interior", "easyinterior", ...info.tags],
    ...(halal ? { halal: true } : {}),
    part: partIdFor(opts.type),
    counterPart: counterPartIdFor(opts.type),
  };

  return { doc, wall, wallNight, counter, counterNight };
}

export const DEFAULT_SEEDS = [1, 2, 7, 13] as const;
