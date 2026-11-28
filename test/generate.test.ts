import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BUILDING_INTERIORS, ROOM_INFO, interiorOf, sceneIdFor } from "../src/shared/catalog.js";
import { ROOM_TYPES } from "../src/shared/types.js";
import { DEFAULT_SEEDS, generateInterior, houseRoomKind } from "../src/lib/generate.js";
import { writeAll } from "../src/lib/export.js";
import { encodePng } from "../src/lib/png.js";

function sha(buf: Buffer | Uint8Array): string {
  return createHash("sha256").update(buf).digest("hex");
}

describe("catalog", () => {
  it("maps every required building and skips stalls and religious places", () => {
    const need = [
      "prop_bld_noodle_shop",
      "prop_bld_roti_teashop",
      "prop_bld_shophouse_2f",
      "prop_bld_shophouse_3f_gold",
      "prop_bld_shophouse_clothes",
      "prop_bld_shophouse_stationery",
      "prop_bld_house_thai_wood",
      "prop_bld_house_modern",
      "prop_bld_malay_house",
      "prop_bld_house_kampung",
      "prop_bld_shophouse_chinese",
      "prop_bld_hospital",
      "prop_bld_police",
      "prop_bld_post_office",
      "prop_bld_bank",
      "prop_bld_district_office",
      "prop_bld_company_office",
      "prop_bld_shophouse_grocery",
    ];
    for (const id of need) {
      const row = interiorOf(id);
      expect(row, id).toBeTruthy();
      expect(row!.scene).toBeTruthy();
      expect(row!.part.startsWith("prop_int_")).toBe(true);
    }
    expect(interiorOf("prop_bld_fruit_stall")).toBeUndefined();
    expect(interiorOf("prop_bld_halal_stall")).toBeUndefined();
    expect(interiorOf("prop_bld_market_stall")).toBeUndefined();
    expect(interiorOf("prop_bld_wat_sala")).toBeUndefined();
    expect(interiorOf("prop_bld_mosque_wooden")).toBeUndefined();
    expect(interiorOf("prop_bld_chinese_shrine")).toBeUndefined();
    expect(interiorOf("prop_bld_roti_teashop")!.halal).toBe(true);
    expect(BUILDING_INTERIORS.length).toBeGreaterThanOrEqual(need.length);
  });
});

describe("generateInterior", () => {
  it("paints a 480×224 room for every type, with a left door, and a clerk counter where it belongs", () => {
    for (const type of ROOM_TYPES) {
      const g = generateInterior({ type, seed: ROOM_INFO[type].seed });
      expect(g.wall.width).toBe(480);
      expect(g.wall.height).toBe(224);
      expect(g.wallNight.width).toBe(480);
      // enough paint (not a blank canvas)
      let painted = 0;
      for (let i = 3; i < g.wall.data.length; i += 4) if (g.wall.data[i]! > 8) painted++;
      expect(painted, type).toBeGreaterThan(480 * 224 * 0.9);
      // doorway on the left shows the street outside (not the wall colour)
      const doorX = g.doc.exit.x + 8;
      const doorY = (g.doc.exit.top ?? 130) + 4;
      const sky = g.wall.data[((doorY * 480 + doorX) * 4)]!;
      expect(g.doc.exit.side).toBe("left");
      expect(g.doc.exit.w).toBeGreaterThan(20);
      expect(sky, `${type} doorway`).toBeGreaterThan(80);
      if (ROOM_INFO[type].hasCounter) {
        expect(g.counter, type).toBeTruthy();
        expect(g.doc.counter, type).toBeTruthy();
        expect(g.doc.counter!.seller.y).toBe(224);
        expect(g.doc.counter!.seller.x).toBeGreaterThan(g.doc.counter!.x);
        expect(g.doc.counter!.x).toBeGreaterThan(g.doc.exit.x + g.doc.exit.w);
      } else {
        expect(g.counter, type).toBeUndefined();
        expect(g.doc.counter, type).toBeUndefined();
      }
      expect(g.doc.part).toBe(`prop_int_${type}`);
      expect(g.doc.id).toBe(sceneIdFor(type));
      expect(g.doc.furniture.length, type).toBeGreaterThanOrEqual(5);
      // DSK-10: a front floor apron continues the floor below the feet line (no street bricks)
      expect(g.floor, type).toBeTruthy();
      expect(g.floor!.width).toBe(480);
      expect(g.floor!.height).toBe(48);
      expect(g.doc.floorPart).toBe(`prop_int_${type}_floor`);
      let opaque = 0;
      for (let i = 3; i < g.floor!.data.length; i += 4) if (g.floor!.data[i]! === 255) opaque++;
      expect(opaque, type).toBe(480 * 48);
    }
  });

  it("stands furniture on the floor plane and keeps the door at character scale", () => {
    for (const type of ROOM_TYPES) {
      const g = generateInterior({ type, seed: ROOM_INFO[type].seed });
      const door = g.doc.exit;
      // a 48 px sprite is ~39 px tall: the doorway is a little taller, not three times taller
      expect(door.top, type).toBeTruthy();
      expect(196 - door.top!, type).toBeGreaterThanOrEqual(44);
      expect(196 - door.top!, type).toBeLessThanOrEqual(64);
      for (const f of g.doc.furniture) {
        expect(f.y + f.h, `${type} ${f.id}`).toBeLessThanOrEqual(232);
        expect(f.y, `${type} ${f.id}`).toBeGreaterThanOrEqual(84);
      }
      // the floor right in front of the back wall is floor, not wall
      const px = (x: number, y: number) => Array.from(g.wall.data.subarray((y * 480 + x) * 4, (y * 480 + x) * 4 + 3));
      expect(px(240, 60)).not.toEqual(px(240, 210));
    }
  });

  it("is deterministic for a seed and varies when the seed changes", () => {
    const a = generateInterior({ type: "noodle", seed: 4 });
    const b = generateInterior({ type: "noodle", seed: 4 });
    const c = generateInterior({ type: "noodle", seed: 9 });
    expect(sha(a.wall.data)).toBe(sha(b.wall.data));
    expect(sha(a.wall.data)).not.toBe(sha(c.wall.data));
    expect(sha(a.wallNight.data)).not.toBe(sha(a.wall.data));
  });

  it("marks roti as halal and houses as not shops", () => {
    const roti = generateInterior({ type: "roti", seed: 1 });
    expect(roti.doc.halal).toBe(true);
    expect(roti.doc.kind).toBe("shop");
    const house = generateInterior({ type: "house_thai", seed: 1 });
    expect(house.doc.kind).toBe("house");
    expect(house.doc.halal).toBeUndefined();
    expect(generateInterior({ type: "hospital", seed: 1 }).doc.kind).toBe("civic");
  });
});

describe("export", () => {
  it("writes Easy Scene parts, scene JSON, pixi and godot files", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "easyinterior-"));
    try {
      const g = generateInterior({ type: "cafe", seed: 1 });
      const written = await writeAll(dir, g, ["png", "parts", "scene", "pixi", "godot"]);
      const part = JSON.parse(await readFile(path.join(dir, "parts/props/prop_int_cafe/part.json"), "utf8"));
      expect(part.id).toBe("prop_int_cafe");
      expect(part.width).toBe(480);
      expect(part.defaultLayer).toBe("back");
      const counter = JSON.parse(await readFile(path.join(dir, "parts/props/prop_int_cafe_counter/part.json"), "utf8"));
      expect(counter.shop.seller.y).toBe(counter.height);
      expect(counter.defaultLayer).toBe("front");
      const apron = JSON.parse(await readFile(path.join(dir, "parts/props/prop_int_cafe_floor/part.json"), "utf8"));
      expect(apron.defaultLayer).toBe("front");
      expect(apron.width).toBe(480);
      expect(apron.height).toBe(48);
      const scene = JSON.parse(await readFile(path.join(dir, "scenes/int_cafe.json"), "utf8"));
      expect(scene.props.find((p: { part: string }) => p.part === "prop_int_cafe_floor")).toEqual({ part: "prop_int_cafe_floor", x: 0, y: 272 });
      expect(scene.format).toBe("easyscene/1");
      expect(scene.exits[0].side).toBe("left");
      expect(scene.doors[0].kind).toBe("exit");
      expect(scene.interior.type).toBe("cafe");
      const pixi = JSON.parse(await readFile(path.join(written.pixi!, "int_cafe.pixi.json"), "utf8"));
      expect(pixi.format).toBe("easyscene-pixi/1");
      expect(pixi.night).toBe("int_cafe_night.pixi.json");
      expect(pixi.props.some((p: { shop?: unknown }) => p.shop)).toBe(true);
      const ap = pixi.props.find((p: { part: string }) => p.part === "prop_int_cafe_floor");
      expect(ap.layer).toBe("front");
      expect(ap.y).toBe(224);
      expect(pixi.props.findIndex((p: { part: string }) => p.part === "prop_int_cafe_floor")).toBeLessThan(pixi.props.findIndex((p: { shop?: unknown }) => p.shop));
      const night = JSON.parse(await readFile(path.join(written.pixi!, "int_cafe_night.pixi.json"), "utf8"));
      expect(night.lighting).toBe("night");
      const tscn = await readFile(path.join(written.godot!, "int_cafe.tscn"), "utf8");
      expect(tscn).toContain("[gd_scene");
      expect(tscn).toContain("seller_x");
      // PNG is a real PNG
      const png = await readFile(path.join(dir, "int_cafe.png"));
      expect(png.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
      expect(encodePng(g.wall).length).toBeGreaterThan(100);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

function meanAbsDiff(a: Uint8Array, b: Uint8Array): number {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += Math.abs(a[i]! - b[i]!);
  return s / n;
}

describe("seed variety", () => {
  it("paints clearly different rooms for seeds 1, 2, 7 and 13 of the same type", () => {
    for (const type of ["noodle", "hospital", "house_thai", "bank"] as const) {
      const rooms = DEFAULT_SEEDS.map((seed) => generateInterior({ type, seed }));
      for (let i = 0; i < rooms.length; i++) {
        for (let j = i + 1; j < rooms.length; j++) {
          const d = meanAbsDiff(rooms[i]!.wall.data, rooms[j]!.wall.data);
          expect(d, `${type} seed ${DEFAULT_SEEDS[i]} vs ${DEFAULT_SEEDS[j]}`).toBeGreaterThan(6);
        }
      }
    }
  });

  it("varies house room kind across the default seeds (living, kitchen, bedroom)", () => {
    const kinds = DEFAULT_SEEDS.map((seed) => houseRoomKind("house_thai", seed));
    expect(new Set(kinds).size).toBeGreaterThanOrEqual(3);
    expect(kinds).toContain("living");
    expect(kinds).toContain("kitchen");
    expect(kinds).toContain("bedroom");
    const c = generateInterior({ type: "house_chinese", seed: 1 });
    expect(c.doc.furniture.some((p) => p.id === "photo")).toBe(true);
    expect(c.doc.furniture.some((p) => p.id === "altar" || p.id === "shrine")).toBe(false);
  });

  it("puts the hospital set-pieces in the room", () => {
    const g = generateInterior({ type: "hospital", seed: 1 });
    const ids = new Set(g.doc.furniture.map((p) => p.id));
    for (const id of ["bench", "bed", "privacy", "medicine", "poster"]) {
      expect(ids.has(id), id).toBe(true);
    }
  });
});

describe("DSK-11 rooms (rental, hotel, hotel_room, school, university) on the DSK-10 format", () => {
  it("generate deterministic rooms with a floor apron, counters where staffed and catalog doors", async () => {
    const { generateInterior } = await import("../src/lib/generate.js");
    const { interiorOf } = await import("../src/shared/catalog.js");
    for (const type of ["rental", "hotel", "hotel_room", "school", "university"] as const) {
      for (const seed of [1, 2, 7, 13]) {
        const a = generateInterior({ type, seed });
        const b = generateInterior({ type, seed });
        expect(Buffer.from(a.wall.data).equals(Buffer.from(b.wall.data))).toBe(true);
        expect(a.doc.floorPart).toBe(`prop_int_${type}_floor`);
        expect(a.floor?.width).toBe(480);
        expect(Boolean(a.doc.counter)).toBe(type === "hotel" || type === "school" || type === "university");
        expect(a.doc.furniture.length).toBeGreaterThan(4);
      }
    }
    const ids = (type: "school" | "university" | "hotel" | "rental", seed: number) => generateInterior({ type, seed }).doc.furniture.map((f) => f.id);
    for (const seed of [1, 2, 7, 13]) {
      expect(ids("school", seed)).toContain("blackboard");
      expect(ids("school", seed)).toContain("schooldesk");
      expect(ids("university", seed)).toContain("projscreen");
      expect(ids("hotel", seed)).toContain("keyrack");
      expect(ids("rental", seed)).toContain("bed");
    }
    expect(interiorOf("prop_bld_hotel")?.scene).toBe("int_hotel");
    expect(interiorOf("prop_bld_rental_row")?.kind).toBe("house");
  });
});
