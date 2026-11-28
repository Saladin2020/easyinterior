/** Easy Interior document format and generation options. */

export const ROOM_TYPES = [
  "grocery",
  "noodle",
  "roti",
  "cafe",
  "gold",
  "clothes",
  "stationery",
  "house_thai",
  "house_modern",
  "house_teal",
  "house_kampung",
  "house_chinese",
  "hospital",
  "police",
  "post",
  "bank",
  "district",
  "office",
  // DSK-11 (definitions in src/lib/roomsDsk11.ts)
  "rental",
  "hotel",
  "hotel_room",
  "school",
  "university",
] as const;

export type RoomType = (typeof ROOM_TYPES)[number];

export type InteriorKind = "shop" | "house" | "civic";

export type DoorSide = "left" | "right";

export interface GenerateOptions {
  type: RoomType;
  seed: number;
  /** Scene / part id slug. Default `int_<type>` (and `_s<seed>` when seed is not the catalog default). */
  id?: string;
  name?: { th: string; en: string };
  /** Back-wall size. Defaults 480 × 224, matching Easy Scene interiors. */
  width?: number;
  height?: number;
  door?: DoorSide;
  /** Force or clear the halal flag (default comes from the room type). */
  halal?: boolean;
  /** Hue shift in degrees applied to the wall / wood palettes (on top of the seed wobble). */
  hue?: number;
}

export interface SellerSpot {
  /** Feet position, scene / prop-local px (counter: local; catalog / pixi export: scene). */
  x: number;
  y: number;
}

export interface DoorMeta {
  /** Left edge of the doorway opening, in scene px. */
  x: number;
  w: number;
  /** DSK-10: top of the doorway opening (scene px). Optional for older docs. */
  top?: number;
  side: DoorSide;
  kind: "exit";
}

export interface CounterMeta {
  /** Left edge of the front-layer counter, scene px. */
  x: number;
  /** Top of the counter sprite, scene px (baseline is the floor at `height`). */
  y: number;
  w: number;
  h: number;
  /** Feet of the clerk, scene px (on the floor line). */
  seller: SellerSpot;
  /** Rows from this y (prop-local) down are drawn in front of characters. */
  counterTop: number;
}

export interface PlacedProp {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  variant: number;
}

export interface InteriorShell {
  wall: string;
  floor: string;
  dado?: string;
  door: DoorMeta;
  windows: number;
  lights: number;
}

export interface InteriorDoc {
  format: "easyinterior/1";
  id: string;
  type: RoomType;
  kind: InteriorKind;
  seed: number;
  name: { th: string; en: string };
  size: { width: number; height: number };
  shell: InteriorShell;
  furniture: PlacedProp[];
  counter?: CounterMeta;
  exit: DoorMeta;
  tags: string[];
  halal?: boolean;
  /** Interior back-wall part id (Easy Scene). */
  part: string;
  /** Front-layer counter part id, when present. */
  counterPart?: string;
  /**
   * DSK-10: front-layer floor apron part id (`prop_int_<type>_floor`, width × 48),
   * placed with its bottom at `size.height + 48` so the floor continues in front of the
   * characters' feet. Optional: older docs / hand-made interiors do not have one.
   */
  floorPart?: string;
  /** For houses: which room this seed built. */
  roomKind?: "living" | "kitchen" | "bedroom";
}

/** How a street building maps to a generated interior. */
export interface BuildingInterior {
  /** Exterior Easy Scene building part id. */
  building: string;
  /** Default interior scene id (canonical seed). */
  scene: string;
  type: RoomType;
  seed: number;
  part: string;
  counter?: string;
  kind: InteriorKind;
  halal?: boolean;
  /** Thai toast / sign shown on entry. */
  sign: string;
}

export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Night-mark plane: 0 none, 1 window, 2 light, 3 warm interior, 4 street (doorway). */
export type NightKind = "window" | "light" | "interior" | "outside";
export const NIGHT_CODE: Record<NightKind, number> = {
  window: 1,
  light: 2,
  interior: 3,
  outside: 4,
};
