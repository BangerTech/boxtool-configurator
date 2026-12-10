import { catalog, getModule, GRID } from "../data/catalog";
import { countParts, decorFacesOf, decorSize, faceDecorSize, PANEL_TYPES } from "../lib/bom";
import { arches, blockOf, gridSize, problemOf, type Block } from "../lib/grid";
import type { Box, DecorSize, OutdoorSet, Rotation, SetDecor, SetId, Vehicle } from "../types";
import { newId } from "./fill";

export function setOf(v: Vehicle): OutdoorSet {
  return catalog.sets.find((s) => s.id === v.setId) ?? catalog.sets[0];
}

/** True if the outdoor set alone covers the boxes: perforated panels, connectors, no closed tops. */
export function fitsSet(set: OutdoorSet, boxes: Box[]) {
  const p = countParts(boxes);
  return (
    PANEL_TYPES.every((t) => p.panels[t] <= set.panels[t] && p.panels[`${t}C`] === 0) &&
    p.connectors <= set.connectorSets * catalog.connectorSetSize
  );
}

/** Part of the applied-template key: bump on every layout change so saved builds of the old layout get rebuilt. */
export const SET_LAYOUT_VERSION = 7;

/**
 * Per set, after the example pictures in the shop: bed rows of 40 cubes (`cols` across, plus a 20 cm column of
 * 40 × 40 × 20 boxes on the aisle side if `narrow`) and 20 cm rows towards the cab. With `corner`, the front end of
 * the narrow column is a cube reaching 20 cm into the aisle, with one upright 20 × 40 × 20 box between it and the
 * bed. The M kitchen stands in front of the bed
 * on the aisle side (cube, flat 40 box on top, 40 × 20 × 20 box on top of that); the L kitchens stand behind the
 * driver seat.
 */
const LAYOUT: Record<SetId, { cols: number; narrow: boolean; corner: boolean; cubeRows: number; thinRows: number; kitchen: string[] }> = {
  S: { cols: 2, narrow: true, corner: true, cubeRows: 4, thinRows: 1, kitchen: [] },
  M: { cols: 2, narrow: true, corner: false, cubeRows: 4, thinRows: 1, kitchen: ["c40", "b44f", "b42"] },
  L: { cols: 3, narrow: false, corner: false, cubeRows: 6, thinRows: 0, kitchen: [] },
};

/** Widest run of cells across the van not blocked by a wheel arch at floor level between x0 and x1. */
function freeAcross(v: Vehicle, x0: number, x1: number) {
  const { nz } = gridSize(v);
  const blocked = new Set<number>();
  for (const a of arches(v)) {
    if (a.x1 <= x0 * GRID || a.x0 >= x1 * GRID) continue;
    for (let z = Math.floor(a.z0 / GRID); z < Math.ceil(a.z1 / GRID); z++) blocked.add(z);
  }
  let best = { z: 0, dz: 0 };
  for (let z = 0; z < nz; z++) {
    let dz = 0;
    while (z + dz < nz && !blocked.has(z + dz)) dz++;
    if (dz > best.dz) best = { z, dz };
    z += dz;
  }
  return best;
}

/**
 * Complete build of the outdoor set of the vehicle class, as in the shop pictures: closed boxes, the bed against
 * the rear doors, the kitchen stack behind the driver seat, with the L-Set a highboard and a lowboard on the
 * sliding-door side. Every box is built from the set contents only, so the order is exactly the set; the decor
 * variant puts its decor elements on the visible fronts.
 */
export function setBuild(v: Vehicle, decor: SetDecor): Box[] {
  const set = setOf(v);
  const layout = LAYOUT[set.id];
  const { nx, ny } = gridSize(v);
  const boxes: Box[] = [];
  const put = (module: string, x: number, y: number, z: number, rot: Rotation) => {
    const box: Box = { id: newId(), module, x, y, z, rot, closed: false, frontOpen: false, decor: "none" };
    if (problemOf(v, boxes.map(blockOf), blockOf(box)) !== null || !fitsSet(set, [...boxes, box])) return false;
    boxes.push(box);
    return true;
  };

  if (set.id === "L") {
    buildL(v, put);
    return decor === "none" ? boxes : withSetDecor(v, boxes, set, decor);
  }

  // Bed: 40 cubes from the rear doors towards the cab, then the 20 cm rows; with a kitchen 40 cm stay free for it.
  const reserve = layout.kitchen.length ? 2 : 0;
  const cubeRows = Math.max(0, Math.min(layout.cubeRows, Math.floor((nx - reserve - layout.thinRows) / 2)));
  const thinRows = Math.max(0, Math.min(layout.thinRows, nx - reserve - 2 * cubeRows));
  const bedX = nx - 2 * cubeRows - thinRows;
  // All rows end on the same driver-side line; rows next to a wheel arch lose the columns the arch takes.
  const edge = Math.min(...Array.from({ length: nx - bedX }, (_, i) => freeAcross(v, bedX + i, bedX + i + 1)).map((a) => a.z + a.dz));
  const narrowZ = edge - 2 * layout.cols - 1;
  const row = (module: string, side: string, x: number, dx: number, rot: Rotation) => {
    const from = freeAcross(v, x, x + dx).z;
    const cols = Math.min(layout.cols, Math.floor((edge - from) / 2));
    for (let c = 0; c < cols; c++) put(module, x, 0, edge - 2 * (cols - c), rot);
    if (!side || !layout.narrow || cols < layout.cols || narrowZ < from) return;
    put(side, x, 0, narrowZ, 2);
  };
  const corner = layout.corner && cubeRows > 0 && thinRows > 0 && narrowZ >= 1;
  for (let r = 0; r < cubeRows; r++) row("c40", corner && r === cubeRows - 1 ? "" : "b44s", nx - 2 - 2 * r, 2, 1);
  for (let t = 0; t < thinRows; t++) row("b44s", corner && t === 0 ? "" : "b24", bedX + t, 1, 3);
  if (corner) {
    if (put("c40", bedX, 0, narrowZ - 1, 2)) put("b24", bedX + 2, 0, narrowZ, 2);
    else if (put("c40", bedX + 1, 0, narrowZ - 1, 2)) put("b24", bedX, 0, narrowZ, 2);
    else {
      put("b24", bedX, 0, narrowZ, 2);
      put("b44s", bedX + 1, 0, narrowZ, 2);
    }
  }

  // M kitchen in front of the bed's narrow column, fronts towards the aisle.
  if (bedX >= 2 && narrowZ >= 1) {
    let y = 0;
    for (const module of layout.kitchen) {
      const { h } = getModule(module);
      if (y + h > ny || !put(module, bedX - 2, y, narrowZ - 1, 2)) break;
      y += h;
    }
  }

  return decor === "none" ? boxes : withSetDecor(v, boxes, set, decor);
}

type Put = (module: string, x: number, y: number, z: number, rot: Rotation) => boolean;

/**
 * L-Set after the shop picture: bed of 40 cubes, 3 across and 5 rows long, against the rear doors and the
 * driver side; where the wheel arch takes a cube, a 40 × 40 × 20 box fills the free 20 cm in front of or behind
 * it. Kitchen against the bulkhead, fronts towards the rear doors: two columns of two cubes with flat 40 boxes on
 * top and a 40 × 20 × 20 wall cabinet next to them. Sideboard on the sliding-door wheel arch: a standing 20 × 40 × 20 box and three
 * 40 × 40 × 20 boxes. Highboard: three 40 × 20 × 20 boxes hanging high on the driver side above the bed.
 */
function buildL(v: Vehicle, put: Put) {
  const { nx, ny, nz } = gridSize(v);
  const rows = Math.min(5, Math.floor((nx - 2) / 2));
  const bedZ = nz - 6;
  for (let r = 0; r < rows; r++) {
    const x = nx - 2 - 2 * r;
    for (let c = 0; c < 3; c++) {
      const z = bedZ + 2 * c;
      if (put("c40", x, 0, z, 1)) continue;
      if (!put("b44s", x + 1, 0, z, 1)) put("b44s", x, 0, z, 3);
    }
  }

  const kz = Math.max(0, bedZ - 1);
  for (const z of [kz, kz + 2]) {
    let y = 0;
    for (const module of ["c40", "c40", "b44f"]) {
      const { h } = getModule(module);
      if (y + h > ny || !put(module, 0, y, z, 1)) break;
      y += h;
    }
  }
  if (kz > 0) put("b42", 0, 4, kz - 1, 2);

  const arch = arches(v).find((a) => a.z0 === 0);
  const ax = arch ? Math.floor(arch.x0 / GRID) : Math.max(2, nx - 2 * rows);
  const ay = arch ? Math.ceil(arch.h / GRID) : 0;
  put("b24", ax, ay, 0, 0);
  for (let i = 0; i < 3; i++) put("b44s", ax + 1 + 2 * i, ay, 0, 0);

  for (let i = 0; i < 3; i++) put("b42", nx - 2 - 2 * i, ny - 2, nz - 1, 2);
}

/** Switches an existing build to another set variant: removes all decor, then puts the variant's decor on visible faces. */
export function redecorate(v: Vehicle, boxes: Box[], decor: SetDecor): Box[] {
  const plain = boxes.map((b) => (b.decor === "none" && !b.decorFaces ? b : { ...b, decor: "none" as const, decorFaces: undefined }));
  return decor === "none" ? plain : withSetDecor(v, plain, setOf(v), decor);
}

/**
 * Puts the decor elements of the set variant on visible faces. A face is visible when it looks out of the rear
 * doors or the sliding door, or onto at least 40 cm of free floor; 20 cm gaps to a wall do not count. Fronts
 * come first (cubes with a covered front are turned towards a free side), then side faces such as the rear end
 * of the bed's narrow column take what is left of the set's elements.
 */
function withSetDecor(v: Vehicle, boxes: Box[], set: OutdoorSet, decor: "oak" | "diy"): Box[] {
  const { nx, nz } = gridSize(v);
  const blocks = boxes.map(blockOf);
  const archBlocks: Block[] = arches(v).map((a) => {
    const [x, z] = [Math.floor(a.x0 / GRID), Math.floor(a.z0 / GRID)];
    return { x, z, y: 0, dx: Math.ceil(a.x1 / GRID) - x, dz: Math.ceil(a.z1 / GRID) - z, dy: Math.ceil(a.h / GRID) };
  });
  const hits = (list: Block[], s: Block) =>
    list.some((o) => o.x < s.x + s.dx && s.x < o.x + o.dx && o.y < s.y + s.dy && s.y < o.y + o.dy && o.z < s.z + s.dz && s.z < o.z + o.dz);
  // A wheel arch right against a face hides it; further away the face is seen above it, but it is no free floor.
  const visible = (b: Box, dir: Rotation) => {
    const k = blockOf(b);
    let free = 0;
    for (let step = 1; ; step++) {
      const s: Block = [
        { ...k, z: k.z + k.dz + step - 1, dz: 1 },
        { ...k, x: k.x + k.dx + step - 1, dx: 1 },
        { ...k, z: k.z - step, dz: 1 },
        { ...k, x: k.x - step, dx: 1 },
      ][dir];
      if (s.x >= nx) return true;
      if (s.z < 0) return step > 1;
      if (s.x < 0 || s.z >= nz || hits(blocks, s)) return free >= 2;
      if (!hits(archBlocks, s)) free++;
      else if (step === 1) return false;
    }
  };
  const left: Record<DecorSize, number> = { ...set.decor };
  // Rear doors and aisle first: fronts towards them, then the other fronts, then side faces in the same order.
  const outward = (d: Rotation) => d === 1 || d === 2;
  const fronts = (list: Box[], ok: (d: Rotation) => boolean) =>
    list.map((b) => {
      const size = decorSize(b.module);
      if (b.decor !== "none" || left[size] <= 0) return b;
      const square = blockOf(b).dx === blockOf(b).dz;
      const rot = visible(b, b.rot) && ok(b.rot) ? b.rot : square ? ([2, 1, 0, 3] as Rotation[]).find((r) => ok(r) && visible(b, r)) : undefined;
      if (rot === undefined) return b;
      left[size]--;
      return { ...b, rot, decor };
    });
  const sides = (list: Box[], ok: (d: Rotation) => boolean) =>
    list.map((b) => {
      const faces = decorFacesOf(b);
      for (const dir of [1, 2, 0, 3] as Rotation[]) {
        const size = faceDecorSize(b, dir);
        if (!ok(dir) || faces.includes(dir) || left[size] <= 0 || !visible(b, dir)) continue;
        left[size]--;
        faces.push(dir);
      }
      if (faces.length === decorFacesOf(b).length) return b;
      return { ...b, decor, decorFaces: faces };
    });
  const all = () => true;
  return sides(sides(fronts(fronts(boxes, outward), all), outward), all);
}
