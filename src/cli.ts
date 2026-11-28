#!/usr/bin/env node
/**
 * Easy Interior CLI: generate a decorated side-view room from a type + seed,
 * and export Easy Scene parts, a scene JSON, PixiJS and Godot files.
 *
 *   easyinterior types
 *   easyinterior catalog
 *   easyinterior generate --type noodle --seed 1 --night --export png,pixi,godot,scene,parts --out <dir>
 *   easyinterior generate-all --seeds 1,2,7 --export png,pixi --out <dir>
 *   easyinterior init --workspace <dir>
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import { BUILDING_INTERIORS, RESERVED_INTERIOR_PARTS, ROOM_INFO, interiorOf, isRoomType, sceneIdFor } from "./shared/catalog.js";
import { ROOM_TYPES, type RoomType } from "./shared/types.js";
import { DEFAULT_SEEDS, generateInterior } from "./lib/generate.js";
import { composePreview, contactSheet, writeAll, type ExportPreset } from "./lib/export.js";
import { writePng } from "./lib/png.js";

const VERSION = "0.1.0";

function parseExports(s?: string): ExportPreset[] {
  if (!s || s === "all") return ["png", "parts", "scene", "pixi", "godot"];
  const ok: ExportPreset[] = ["png", "parts", "scene", "pixi", "godot"];
  return s.split(",").map((x) => x.trim()).filter((x): x is ExportPreset => (ok as string[]).includes(x));
}

function parseSeeds(s?: string): number[] {
  if (!s) return [...DEFAULT_SEEDS];
  return s.split(",").map((x) => Number(x.trim())).filter((n) => Number.isFinite(n));
}

const program = new Command();
program.name("easyinterior").description("Procedural side-view interiors from a room type and seed").version(VERSION);

program
  .command("types")
  .description("List room types")
  .option("--json", "Machine-readable")
  .action((opts: { json?: boolean }) => {
    const rows = ROOM_TYPES.map((t) => {
      const i = ROOM_INFO[t];
      return { type: t, kind: i.kind, name: i.name, hasCounter: i.hasCounter, halal: Boolean(i.halal), defaultSeed: i.seed, scene: sceneIdFor(t) };
    });
    if (opts.json) console.log(JSON.stringify({ types: rows }, null, 2));
    else {
      console.log("type            kind    counter  halal  default  scene              name");
      for (const r of rows) {
        console.log(
          `${r.type.padEnd(16)}${r.kind.padEnd(8)}${r.hasCounter ? "yes     " : "no      "}${r.halal ? "yes   " : "no     "}${String(r.defaultSeed).padEnd(9)}${r.scene.padEnd(19)}${r.name.th} / ${r.name.en}`,
        );
      }
    }
  });

program
  .command("catalog")
  .description("Show the building → interior map (Easy Scene / Easy Kit defaults)")
  .option("--json", "Machine-readable")
  .option("--building <id>", "Look up one building part id")
  .action((opts: { json?: boolean; building?: string }) => {
    const rows = opts.building ? [interiorOf(opts.building)].filter(Boolean) : BUILDING_INTERIORS;
    if (!rows.length) {
      console.error(opts.building ? `No interior mapped for ${opts.building}` : "catalog empty");
      process.exitCode = 1;
      return;
    }
    if (opts.json) console.log(JSON.stringify({ buildings: rows }, null, 2));
    else for (const b of rows) {
      console.log(`${b!.building.padEnd(32)} → ${b!.scene.padEnd(22)} type=${b!.type} seed=${b!.seed}${b!.halal ? " halal" : ""}  ${b!.sign}`);
    }
  });

program
  .command("generate")
  .description("Generate one interior from a room type and seed")
  .requiredOption("--type <type>", `Room type (${ROOM_TYPES.join(", ")})`)
  .option("--seed <n>", "Seed (default: the type's catalog seed)", (v) => Number(v))
  .option("--id <slug>", "Override scene / file id")
  .option("--name-th <text>", "Thai display name")
  .option("--name-en <text>", "English display name")
  .option("--door <side>", "Door side: left|right", "left")
  .option("--hue <deg>", "Extra hue shift in degrees", (v) => Number(v))
  .option("--halal", "Mark the room as a halal shop")
  .option("--night", "Also write night art (always on for pixi/godot/parts)")
  .option("--export <list>", "png,parts,scene,pixi,godot or all", "all")
  .option("--out <dir>", "Output directory", ".")
  .action(async (opts: Record<string, unknown>) => {
    const type = String(opts.type);
    if (!isRoomType(type)) {
      console.error(`Unknown room type "${type}". Try: easyinterior types`);
      process.exit(1);
    }
    const seed = Number.isFinite(opts.seed as number) ? (opts.seed as number) : ROOM_INFO[type].seed;
    const name = opts.nameTh || opts.nameEn ? { th: String(opts.nameTh ?? ROOM_INFO[type].name.th), en: String(opts.nameEn ?? ROOM_INFO[type].name.en) } : undefined;
    const g = generateInterior({
      type,
      seed,
      id: opts.id as string | undefined,
      name,
      door: opts.door === "right" ? "right" : "left",
      hue: typeof opts.hue === "number" && Number.isFinite(opts.hue) ? opts.hue : undefined,
      halal: opts.halal ? true : undefined,
    });
    const out = path.resolve(String(opts.out));
    const written = await writeAll(out, g, parseExports(String(opts.export)));
    console.log(`Generated ${g.doc.id} (${g.doc.name.th} / ${g.doc.name.en}) seed=${g.doc.seed}${g.doc.halal ? " halal" : ""}`);
    console.log(`  door ${g.doc.exit.side} x=${g.doc.exit.x} w=${g.doc.exit.w}${g.doc.counter ? `  counter @${g.doc.counter.x} seller=${g.doc.counter.seller.x},${g.doc.counter.seller.y}` : ""}`);
    for (const [k, v] of Object.entries(written)) console.log(`  ${k}: ${v}`);
  });

program
  .command("generate-all")
  .description("Generate every room type (optionally several seeds) and a contact sheet")
  .option("--types <list>", "Comma-separated room types (default: all)")
  .option("--seeds <list>", `Seeds (default: ${DEFAULT_SEEDS.join(",")})`)
  .option("--canonical", "Only the catalog default seed for each type")
  .option("--export <list>", "png,parts,scene,pixi,godot or all", "png,parts,scene,pixi")
  .option("--out <dir>", "Output directory", "./interiors")
  .option("--sheet", "Write a contact sheet of all day (+ a night strip)", true)
  .option("--no-sheet", "Skip the contact sheet")
  .action(async (opts: Record<string, unknown>) => {
    const types = opts.types
      ? String(opts.types).split(",").map((s) => s.trim()).filter(isRoomType)
      : [...ROOM_TYPES];
    if (!types.length) {
      console.error("No valid room types");
      process.exit(1);
    }
    const seeds = opts.canonical ? undefined : parseSeeds(opts.seeds as string | undefined);
    const out = path.resolve(String(opts.out));
    await mkdir(out, { recursive: true });
    const dayImgs = [];
    const nightImgs = [];
    const presets = parseExports(String(opts.export));
    for (const type of types) {
      const list = seeds ?? [ROOM_INFO[type].seed];
      for (const seed of list) {
        const g = generateInterior({ type, seed });
        const dest = path.join(out, g.doc.id);
        await writeAll(dest, g, presets);
        dayImgs.push(composePreview(g, false));
        if (seed === list[0]) nightImgs.push(composePreview(g, true));
        console.log(`  ${g.doc.id}`);
      }
    }
    if (opts.sheet !== false && dayImgs.length) {
      const cols = Math.min(types.length, 6);
      await writePng(path.join(out, "contact_day.png"), contactSheet(dayImgs, cols));
      await writePng(path.join(out, "contact_night.png"), contactSheet(nightImgs, Math.min(nightImgs.length, 6)));
      console.log(`contact sheets: ${path.join(out, "contact_day.png")}  ${path.join(out, "contact_night.png")}`);
    }
    console.log(`Wrote ${types.length} types × ${seeds?.length ?? 1} seed(s) under ${out}`);
  });

program
  .command("init")
  .description("Write the canonical interiors (default seed per type) into an Easy Scene workspace")
  .option("--workspace <dir>", "Easy Scene workspace root (parts/ + scenes/)")
  .option("--out <dir>", "Alias for --workspace")
  .action(async (opts: { workspace?: string; out?: string }) => {
    const root = path.resolve(opts.workspace || opts.out || ".");
    await mkdir(root, { recursive: true });
    const reserved = new Set<string>(RESERVED_INTERIOR_PARTS);
    for (const type of ROOM_TYPES) {
      if (type === "grocery") {
        console.log("  skip grocery (Easy Scene already ships shop_interior / prop_int_grocery)");
        continue;
      }
      const g = generateInterior({ type, seed: ROOM_INFO[type].seed });
      if (reserved.has(g.doc.part) || (g.doc.counterPart && reserved.has(g.doc.counterPart))) {
        console.log(`  skip ${g.doc.part} (reserved Easy Scene part)`);
        continue;
      }
      await writeAll(root, g, ["parts", "scene", "png"]);
      console.log(`  ${g.doc.part}  ${g.doc.id}`);
    }
    await writeFile(
      path.join(root, "easyinterior.catalog.json"),
      JSON.stringify({ format: "easyinterior-catalog/1", buildings: BUILDING_INTERIORS }, null, 2) + "\n",
    );
    console.log(`Initialized interiors in ${root}`);
  });

program
  .command("info")
  .description("Tool name, version and room counts")
  .action(() => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    console.log(JSON.stringify({ name: "easyinterior", version: VERSION, types: ROOM_TYPES.length, buildings: BUILDING_INTERIORS.length, home: path.resolve(here, "..") }, null, 2));
  });

program.parseAsync(process.argv);
