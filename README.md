# Easy Interior

[![CI](https://github.com/Saladin2020/easyinterior/actions/workflows/ci.yml/badge.svg)](https://github.com/Saladin2020/easyinterior/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-2e2014?style=flat-square)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D20-3f7d52?style=flat-square)](https://nodejs.org)
[![Godot](https://img.shields.io/badge/Godot-4.3%2B-478cbf?style=flat-square&logo=godotengine&logoColor=white)](https://godotengine.org)
[![PixiJS](https://img.shields.io/badge/PixiJS-v8-e72264?style=flat-square)](https://pixijs.com)
[![MCP](https://img.shields.io/badge/MCP-server-c45c26?style=flat-square)](https://modelcontextprotocol.io)
[![Thai-ready](https://img.shields.io/badge/Thai-ready-f4ae3d?style=flat-square)](#rules)

Part of **[Easy Suite](https://github.com/Saladin2020?tab=repositories&q=easy-suite)**: Thai-friendly pixel-art game dev tools for Godot 4.3+ and PixiJS v8. Easy Scene and Easy Kit consume this tool's rooms.


Procedural **side-view room interiors** for Easy games. Give it a room type and a
seed and it paints a decorated room in the DSK-8 style (hue-shifted ramps,
own-colour outlines, textures, props): walls, floor, windows, lights, furniture
from a per-type library, a door/exit, a clerk counter with a seller spot where
it belongs, and a night version.

Easy Scene and Easy Kit consume the output (parts, `easyscene/1` scene JSON, a
building → interior catalog). Games can also load the PixiJS or Godot export
directly.

This tool **generates** interiors. It does not invent new building exteriors
(those stay in Easy Scene) and it does not place religious decoration.

## Room types

Shops: `grocery`, `noodle`, `roti` (halal), `cafe`, `gold`, `clothes`, `stationery`.

Houses: `house_thai` (wooden stilt), `house_modern`, `house_teal` (teal stilt /
Malay house), `house_kampung`, `house_chinese` (shophouse living room).

Civic: `hospital`, `police`, `post`, `bank`, `district`, `office`.

The same type + seed always produces the same room. Use several seeds when you
want variety (see `generate-all --seeds 1,2,7,13`).

## CLI

```bash
node dist/cli.js types
node dist/cli.js catalog
node dist/cli.js generate --type noodle --seed 1 --export all --out ./out
node dist/cli.js generate-all --seeds 1,2,7 --out ./out
node dist/cli.js init --workspace /abs/path/to/easyscene-workspace
```

`--export` is a comma list: `png,parts,scene,pixi,godot` (or `all`).

## MCP

`list_types`, `catalog`, `generate_interior`. Stdio or `--http --port 8999`.

## Catalog

`catalog` / `BUILDING_INTERIORS` maps Easy Scene street buildings
(`prop_bld_noodle_shop`, houses, hospital, …) to a default interior scene.
Stalls (fruit, halal, market, flea) stay walk-up counters. Wat, mosque and
shrine buildings are intentionally not mapped.

## Rules

- All pixel art is original and made from code.
- Thai signs use Sarabun Pixel glyphs (short shop words only).
- No religious decoration (no Quran or calligraphy, no shrine or altar, no monks).

## Easy Suite

- [Easy Scene](https://github.com/Saladin2020/easyscene) — side-view streets and buildings this tool paints the insides of
- [Easy Kit](https://github.com/Saladin2020/easykit) — one-command game scaffold; `easy doctor` lists Easy Interior when it is installed
- [Easy Sprite](https://github.com/Saladin2020/easysprite) · [Easy Tilemap](https://github.com/Saladin2020/easytilemap) · [Easy NPC](https://github.com/Saladin2020/easynpc) · [Easy FX](https://github.com/Saladin2020/easyfx) and the rest of the suite
