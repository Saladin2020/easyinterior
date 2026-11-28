/**
 * Easy Interior MCP server (stdio by default; optional Streamable HTTP).
 *
 *   npx tsx src/mcp/server.ts
 *   npx tsx src/mcp/server.ts --http --port 8999
 */
import { createServer } from "node:http";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { BUILDING_INTERIORS, ROOM_INFO, interiorOf, isRoomType, sceneIdFor } from "../shared/catalog.js";
import { ROOM_TYPES } from "../shared/types.js";
import { generateInterior } from "../lib/generate.js";
import { writeAll, type ExportPreset } from "../lib/export.js";

const VERSION = "0.1.0";

function text(obj: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(obj, null, 2) }] };
}

function parseArgs(argv: string[]): { http: boolean; port: number; host: string } {
  const out = { http: false, port: 8999, host: "127.0.0.1" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--http") out.http = true;
    else if (a === "--port") out.port = Number(argv[++i]);
    else if (a === "--host") out.host = String(argv[++i]);
  }
  return out;
}

export function createEasyInteriorMcp(): McpServer {
  const server = new McpServer({ name: "easyinterior", version: VERSION });

  server.registerTool("list_types", {
    title: "List room types",
    description: "List Easy Interior room types (houses, shops, civic) with default names, seeds and whether they have a clerk counter.",
    inputSchema: {},
  }, async () => text({
    types: ROOM_TYPES.map((t) => {
      const i = ROOM_INFO[t];
      return { type: t, kind: i.kind, name: i.name, hasCounter: i.hasCounter, halal: Boolean(i.halal), defaultSeed: i.seed, scene: sceneIdFor(t), part: `prop_int_${t}` };
    }),
    note: "Generate with generate_interior. Same type + seed is always the same room. Religious buildings are not generated.",
  }));

  server.registerTool("catalog", {
    title: "Building interiors",
    description: "The building-part → interior map that Easy Scene and Easy Kit use for walk-in doors. Optionally look up one building id.",
    inputSchema: { building: z.string().optional().describe("Easy Scene building part id, e.g. prop_bld_noodle_shop") },
  }, async ({ building }) => {
    if (building) {
      const row = interiorOf(building);
      return text(row ?? { error: `No interior mapped for ${building}` });
    }
    return text({ buildings: BUILDING_INTERIORS });
  });

  server.registerTool("generate_interior", {
    title: "Generate an interior",
    description: "Procedurally generate a decorated side-view room from a room type and seed, and write Easy Scene parts, a scene JSON, and optional Pixi / Godot exports.",
    inputSchema: {
      type: z.enum(ROOM_TYPES).describe("Room type"),
      seed: z.number().int().optional().describe("Seed; default is the catalog seed for the type"),
      id: z.string().optional(),
      door: z.enum(["left", "right"]).optional(),
      hue: z.number().optional(),
      halal: z.boolean().optional(),
      export: z.string().optional().describe("Comma list: png,parts,scene,pixi,godot or all (default all)"),
      dir: z.string().describe("Absolute output directory"),
    },
  }, async (p) => {
    if (!isRoomType(p.type)) return text({ error: `unknown type ${p.type}` });
    const seed = p.seed ?? ROOM_INFO[p.type].seed;
    const g = generateInterior({ type: p.type, seed, id: p.id, door: p.door, hue: p.hue, halal: p.halal });
    const presets = (!p.export || p.export === "all"
      ? ["png", "parts", "scene", "pixi", "godot"]
      : p.export.split(",").map((s) => s.trim())) as ExportPreset[];
    const written = await writeAll(path.resolve(p.dir), g, presets);
    return text({ id: g.doc.id, type: g.doc.type, seed: g.doc.seed, name: g.doc.name, exit: g.doc.exit, counter: g.doc.counter, halal: g.doc.halal ?? false, written });
  });

  return server;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const server = createEasyInteriorMcp();
  if (args.http) {
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await server.connect(transport);
    const http = createServer(async (req, res) => {
      if (req.url === "/mcp" || req.url?.startsWith("/mcp?")) {
        await transport.handleRequest(req, res);
        return;
      }
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ name: "easyinterior", transport: "streamable-http", endpoint: `http://${args.host}:${args.port}/mcp` }));
    });
    http.listen(args.port, args.host, () => {
      console.error(`easyinterior MCP http://${args.host}:${args.port}/mcp`);
    });
  } else {
    const transport = new StdioServerTransport();
    await server.connect(transport);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
