#!/usr/bin/env node
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = path.join(root, "dist/cli.js");
const dir = await mkdtemp(path.join(tmpdir(), "easyinterior-smoke-"));
const run = (args) => {
  const r = spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
  if (r.status !== 0) {
    console.error(r.stdout, r.stderr);
    throw new Error(`cli failed: ${args.join(" ")}`);
  }
  return r.stdout;
};
try {
  if (!run(["types"]).includes("noodle")) throw new Error("types");
  if (!run(["catalog"]).includes("prop_bld_hospital")) throw new Error("catalog");
  run(["generate", "--type", "police", "--seed", "2", "--export", "png,scene,parts,pixi", "--out", dir]);
  const scene = JSON.parse(await readFile(path.join(dir, "scenes/int_police_s2.json"), "utf8"));
  if (scene.interior.seed !== 2) throw new Error("seed");
  console.log("smoke:cli ok");
} finally {
  await rm(dir, { recursive: true, force: true });
}
