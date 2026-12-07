import { catalog } from "../data/catalog";
import { gridSize } from "../lib/grid";
import type { Box, Vehicle } from "../types";
import { fillRegion } from "./fill";

export type PresetId = "bed" | "kitchen" | "highboard" | "sideboard" | "table";

interface Context {
  v: Vehicle;
  existing: Box[];
  selected: PresetId[];
  nx: number;
  ny: number;
  nz: number;
}

export interface Preset {
  id: PresetId;
  label: string;
  description: string;
  /** Returns null when the module does not fit this vehicle. */
  generate(ctx: Context): Box[] | null;
}

/** Bed length in cells: 2.0 m in transporters, 1.8 m in small buses, whatever is left in high-roof combis. */
export function bedLength(nx: number) {
  if (nx >= 15) return 10;
  if (nx >= 12) return 9;
  return Math.max(0, nx - 2);
}

function freeLength(ctx: Context) {
  return ctx.nx - (ctx.selected.includes("bed") ? bedLength(ctx.nx) : 0);
}

export const PRESETS: Preset[] = [
  {
    id: "bed",
    label: "Bett",
    description: "Liegefläche im Heck mit Stauraum-Boxen darunter, von den Hecktüren zugänglich.",
    generate(ctx) {
      const len = bedLength(ctx.nx);
      if (len < 8) return null;
      const h = ctx.ny >= 9 ? 4 : ctx.ny >= 7 ? 3 : 2;
      // Large cubes below, flat 20 cm compartments in the top layer(s) under the mattress.
      return fillRegion(
        ctx.v,
        ctx.existing,
        { x: ctx.nx - len, y: 0, z: 0, dx: len, dy: h, dz: ctx.nz },
        { modules: (y) => (y + 2 <= h - 1 ? ["c40", "b44f", "b42", "c20"] : ["b44f", "b42", "c20"]), rot: 1, topClosed: true },
      );
    },
  },
  {
    id: "kitchen",
    label: "Küche",
    description: "Küchenzeile an der linken Wand, 80 cm hoch: Unterschränke mit Eiche-Fronten, darüber Schubfächer, geschlossene Arbeitsfläche.",
    generate(ctx) {
      const len = Math.min(6, freeLength(ctx));
      if (len < 3 || ctx.ny < 5) return null;
      const region = { x: 0, y: 0, z: 0, dx: len, dy: 4, dz: 2 };
      const cabinets = fillRegion(ctx.v, ctx.existing, { ...region, dy: 2 }, { modules: ["c40", "b44s", "b42", "c20"], rot: 0, decor: "oak" });
      const existing = [...ctx.existing, ...cabinets];
      const drawers = fillRegion(ctx.v, existing, { ...region, y: 2, dy: 2 }, { modules: (y) => (y === 0 ? ["b42", "c20"] : ["c20"]), rot: 0, topClosed: true });
      return [...cabinets, ...drawers];
    },
  },
  {
    id: "highboard",
    label: "Highboard",
    description: "Hoher Schrank vorne rechts für Kleidung und Vorräte.",
    generate(ctx) {
      const h = Math.min(8, ctx.ny - 1);
      if (freeLength(ctx) < 2 || h < 5) return null;
      return fillRegion(
        ctx.v,
        ctx.existing,
        { x: 0, y: 0, z: ctx.nz - 2, dx: 2, dy: h, dz: 2 },
        { modules: ["b44s", "b42", "c20"], rot: 2, decor: "oak" },
      );
    },
  },
  {
    id: "sideboard",
    label: "Sideboard",
    description: "Niedriges Regal an der rechten Wand, 40 cm hoch, Oberseite als Ablage.",
    generate(ctx) {
      const start = ctx.selected.includes("highboard") ? 2 : 0;
      const len = Math.min(4, freeLength(ctx) - start);
      if (len < 2) return null;
      return fillRegion(
        ctx.v,
        ctx.existing,
        { x: start, y: 0, z: ctx.nz - 2, dx: len, dy: 2, dz: 2 },
        { modules: ["b42", "c20"], rot: 2, topClosed: true },
      );
    },
  },
  {
    id: "table",
    label: "Tisch",
    description: "Kompakter Tischblock vorne mittig, 60 cm hoch, mit geschlossener Tischfläche.",
    generate(ctx) {
      if (freeLength(ctx) < 2) return null;
      const z = Math.floor(ctx.nz / 2) - 1;
      return fillRegion(
        ctx.v,
        ctx.existing,
        { x: 0, y: 0, z, dx: 2, dy: 3, dz: 2 },
        { modules: ["b42", "c20"], rot: 1, topClosed: true },
      );
    },
  },
];

export function getPreset(id: PresetId) {
  return PRESETS.find((p) => p.id === id)!;
}

/** Generates all selected presets in a fixed order so combinations are deterministic. */
export function applyPresets(v: Vehicle, selected: PresetId[]) {
  const { nx, ny, nz } = gridSize(v);
  let boxes: Box[] = [];
  const failed: PresetId[] = [];
  for (const p of PRESETS) {
    if (!selected.includes(p.id)) continue;
    const added = p.generate({ v, existing: boxes, selected, nx, ny, nz });
    if (!added?.length) failed.push(p.id);
    else boxes = [...boxes, ...added];
  }
  return { boxes, failed };
}

/** Whether a preset can be added to the current selection (fits and leaves room for the others). */
export function presetFits(v: Vehicle, id: PresetId, selected: PresetId[]) {
  const next = selected.includes(id) ? selected : [...selected, id];
  return !applyPresets(v, next).failed.length;
}

export function proposalFor(module: PresetId, category: Vehicle["category"]) {
  const cat = category === "custom" ? "transporter" : category;
  return catalog.proposals.find((p) => p.module === module && p.category === cat) ?? catalog.proposals.find((p) => p.module === module) ?? null;
}
