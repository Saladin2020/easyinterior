import { ROOM_TYPES, type BuildingInterior, type InteriorKind, type RoomType } from "./types.js";

export interface RoomInfo {
  type: RoomType;
  kind: InteriorKind;
  /** Default canonical seed used by the building map and `generate-all`. */
  seed: number;
  name: { th: string; en: string };
  /** Thai sign key (easyscene / local subset), when the room has a wall board. */
  signKey?: string;
  halal?: boolean;
  /** Has a seller / clerk counter. Houses are false. */
  hasCounter: boolean;
  tags: string[];
  /** Wall recolor base (hex). */
  wall: string;
  /** Default counter size. */
  counter?: { w: number; h: number };
}

export const ROOM_INFO: Record<RoomType, RoomInfo> = {
  grocery: { type: "grocery", kind: "shop", seed: 1, name: { th: "ร้านโชห่วย", en: "General store" }, signKey: "grocery", hasCounter: true, tags: ["shop", "grocery"], wall: "#e8d6a8", counter: { w: 176, h: 26 } },
  noodle: { type: "noodle", kind: "shop", seed: 1, name: { th: "ร้านก๋วยเตี๋ยว", en: "Noodle shop" }, signKey: "noodle", hasCounter: true, tags: ["shop", "food", "noodle"], wall: "#f0d2b0", counter: { w: 168, h: 28 } },
  roti: { type: "roti", kind: "shop", seed: 1, name: { th: "ร้านน้ำชาโรตี", en: "Roti tea shop" }, signKey: "teashop", halal: true, hasCounter: true, tags: ["shop", "food", "roti", "halal", "muslim"], wall: "#e8dcc0", counter: { w: 168, h: 28 } },
  cafe: { type: "cafe", kind: "shop", seed: 1, name: { th: "ร้านกาแฟ", en: "Cafe" }, signKey: "coffee", hasCounter: true, tags: ["shop", "cafe", "coffee"], wall: "#e6d4c4", counter: { w: 160, h: 28 } },
  gold: { type: "gold", kind: "shop", seed: 1, name: { th: "ร้านทอง", en: "Gold shop" }, signKey: "gold", hasCounter: true, tags: ["shop", "gold"], wall: "#c45a4a", counter: { w: 184, h: 28 } },
  clothes: { type: "clothes", kind: "shop", seed: 1, name: { th: "ร้านเสื้อผ้า", en: "Clothes shop" }, signKey: "clothes", hasCounter: true, tags: ["shop", "clothes"], wall: "#e8dce8", counter: { w: 152, h: 26 } },
  stationery: { type: "stationery", kind: "shop", seed: 1, name: { th: "ร้านเครื่องเขียน", en: "Stationery shop" }, signKey: "stationery", hasCounter: true, tags: ["shop", "stationery"], wall: "#dce6dc", counter: { w: 152, h: 26 } },
  house_thai: { type: "house_thai", kind: "house", seed: 1, name: { th: "เรือนไม้ไทย", en: "Thai wooden stilt house" }, hasCounter: false, tags: ["house", "thai", "stilt"], wall: "#d8c4a0" },
  house_modern: { type: "house_modern", kind: "house", seed: 1, name: { th: "บ้านสมัยใหม่", en: "Modern house" }, hasCounter: false, tags: ["house", "modern"], wall: "#e4e0d8" },
  house_teal: { type: "house_teal", kind: "house", seed: 1, name: { th: "บ้านไม้สีเขียวน้ำทะเล", en: "Teal stilt house" }, hasCounter: false, tags: ["house", "kampung", "stilt", "teal"], wall: "#7aa8a0" },
  house_kampung: { type: "house_kampung", kind: "house", seed: 1, name: { th: "บ้านกำปง", en: "Kampung house" }, hasCounter: false, tags: ["house", "kampung"], wall: "#e6d2b0" },
  house_chinese: { type: "house_chinese", kind: "house", seed: 1, name: { th: "ห้องนั่งเล่นตึกแถว", en: "Shophouse living room" }, hasCounter: false, tags: ["house", "chinese", "living-room"], wall: "#e8d0b8" },
  hospital: { type: "hospital", kind: "civic", seed: 1, name: { th: "โรงพยาบาล", en: "Hospital" }, signKey: "hospital", hasCounter: true, tags: ["civic", "hospital"], wall: "#e8eef0", counter: { w: 176, h: 28 } },
  police: { type: "police", kind: "civic", seed: 1, name: { th: "สถานีตำรวจ", en: "Police station" }, signKey: "police", hasCounter: true, tags: ["civic", "police"], wall: "#dce4ec", counter: { w: 168, h: 28 } },
  post: { type: "post", kind: "civic", seed: 1, name: { th: "ไปรษณีย์", en: "Post office" }, signKey: "post", hasCounter: true, tags: ["civic", "post"], wall: "#efe6d2", counter: { w: 168, h: 28 } },
  bank: { type: "bank", kind: "civic", seed: 1, name: { th: "ธนาคาร", en: "Bank" }, signKey: "bank", hasCounter: true, tags: ["civic", "bank"], wall: "#e8eadc", counter: { w: 176, h: 30 } },
  office: { type: "office", kind: "civic", seed: 1, name: { th: "สำนักงาน", en: "Company office" }, signKey: "company", hasCounter: true, tags: ["civic", "office"], wall: "#e4e0d6", counter: { w: 144, h: 26 } },
  rental: { type: "rental", kind: "house", seed: 1, name: { th: "ห้องเช่า", en: "Rental room" }, hasCounter: false, tags: ["house", "rental", "dsk11"], wall: "#dce8dc" },
  hotel: { type: "hotel", kind: "civic", seed: 1, name: { th: "ล็อบบี้โรงแรม", en: "Hotel lobby" }, signKey: "hotel", hasCounter: true, tags: ["civic", "hotel", "stay", "dsk11"], wall: "#efe2c4", counter: { w: 160, h: 30 } },
  hotel_room: { type: "hotel_room", kind: "house", seed: 1, name: { th: "ห้องพักโรงแรม", en: "Hotel room" }, hasCounter: false, tags: ["house", "hotel", "stay", "bedroom", "dsk11"], wall: "#e8dccc" },
  school: { type: "school", kind: "civic", seed: 1, name: { th: "ห้องเรียน", en: "Classroom" }, signKey: "school", hasCounter: true, tags: ["civic", "school", "dsk11"], wall: "#f0e6c4", counter: { w: 96, h: 30 } },
  university: { type: "university", kind: "civic", seed: 1, name: { th: "ห้องบรรยาย", en: "Lecture hall" }, signKey: "university", hasCounter: true, tags: ["civic", "university", "dsk11"], wall: "#e4dccb", counter: { w: 72, h: 32 } },
  district: { type: "district", kind: "civic", seed: 1, name: { th: "ที่ว่าการอำเภอ", en: "District office" }, signKey: "district", hasCounter: true, tags: ["civic", "district"], wall: "#e8e4d8", counter: { w: 184, h: 28 } },
};

export function isRoomType(v: string): v is RoomType {
  return (ROOM_TYPES as readonly string[]).includes(v);
}

export function partIdFor(type: RoomType): string {
  return `prop_int_${type}`;
}

export function counterPartIdFor(type: RoomType): string | undefined {
  return ROOM_INFO[type].hasCounter ? `prop_int_${type}_counter` : undefined;
}

export function sceneIdFor(type: RoomType, seed = ROOM_INFO[type].seed): string {
  return seed === ROOM_INFO[type].seed ? `int_${type}` : `int_${type}_s${seed}`;
}

function entry(building: string, type: RoomType, extra?: Partial<BuildingInterior>): BuildingInterior {
  const info = ROOM_INFO[type];
  return {
    building,
    scene: sceneIdFor(type),
    type,
    seed: info.seed,
    part: partIdFor(type),
    counter: counterPartIdFor(type),
    kind: info.kind,
    ...(info.halal ? { halal: true } : {}),
    sign: info.name.th,
    ...extra,
  };
}

/**
 * Canonical map from an Easy Scene street building to a generated interior.
 * Games (and Easy Kit) get walk-in doors for free from this table.
 * Stalls (fruit, halal, market, flea) stay walk-up counters — they have no door.
 * Religious buildings (wat, mosque, shrine) are intentionally omitted.
 */
export const BUILDING_INTERIORS: BuildingInterior[] = [
  entry("prop_bld_shophouse_grocery", "grocery", { scene: "shop_interior", part: "prop_int_grocery", counter: "prop_int_grocery_counter" }),
  entry("prop_bld_mini_mart", "grocery", { scene: "shop_interior", part: "prop_int_grocery", counter: "prop_int_grocery_counter", sign: "มินิมาร์ท" }),
  entry("prop_bld_noodle_shop", "noodle"),
  entry("prop_bld_roti_teashop", "roti"),
  entry("prop_bld_shophouse_2f", "cafe"),
  entry("prop_bld_shophouse_3f_gold", "gold"),
  entry("prop_bld_shophouse_clothes", "clothes"),
  entry("prop_bld_shophouse_stationery", "stationery"),
  entry("prop_bld_house_thai_wood", "house_thai"),
  entry("prop_bld_thai_house", "house_thai", { seed: 3, scene: "int_house_thai_s3" }),
  entry("prop_bld_house_modern", "house_modern"),
  entry("prop_bld_malay_house", "house_teal"),
  entry("prop_bld_house_kampung", "house_kampung"),
  entry("prop_bld_shophouse_chinese", "house_chinese"),
  entry("prop_bld_hospital", "hospital"),
  entry("prop_bld_police", "police"),
  entry("prop_bld_post_office", "post"),
  entry("prop_bld_bank", "bank"),
  entry("prop_bld_district_office", "district"),
  entry("prop_bld_company_office", "office"),
  // DSK-11 stays + schools (hotel_room is reached from the hotel lobby, not from the street)
  entry("prop_bld_rental_row", "rental", { sign: "บ้านเช่า" }),
  entry("prop_bld_hotel", "hotel", { sign: "โรงแรม" }),
  entry("prop_bld_school", "school", { sign: "โรงเรียน" }),
  entry("prop_bld_university", "university", { sign: "มหาวิทยาลัย" }),
];

const BY_BUILDING = new Map(BUILDING_INTERIORS.map((b) => [b.building, b]));

export function interiorOf(building: string): BuildingInterior | undefined {
  return BY_BUILDING.get(building);
}

export const DEFAULT_SIZE = { width: 480, height: 224 } as const;
export const TILE = 16;
export const VIEWPORT = { width: 480, height: 270 } as const;
/** Ground tiles under the 224 px wall (matches Easy Scene interior scenes). */
export const GROUND_TILES = 3;

/** Parts / scenes already shipped by Easy Scene (hand-painted town-life interiors). `init` will not overwrite them. */
export const RESERVED_INTERIOR_PARTS = [
  "prop_int_grocery",
  "prop_int_grocery_counter",
  "prop_int_station",
  "prop_int_station_counter",
  "prop_int_airport",
  "prop_int_airport_counter",
  "prop_platform_canopy",
] as const;

export const RESERVED_INTERIOR_SCENES = ["shop_interior", "station_hall", "station_platform", "airport_terminal", "airport_apron"] as const;
