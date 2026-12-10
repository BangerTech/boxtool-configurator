import { GRID, getModule } from "../data/catalog";
import type { Box, Rotation, Vehicle } from "../types";

/** Axis-aligned cell block: x along the vehicle (cab -> rear doors), y up, z across (left wall -> right wall). */
export interface Block {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
}

export type Problem = "outside" | "collision" | "arch" | "floating";

export function gridSize(v: Vehicle) {
  return {
    nx: Math.floor(v.lengthMm / GRID),
    ny: Math.floor(v.heightMm / GRID),
    nz: Math.floor(v.widthMm / GRID),
  };
}

export function dims(module: string, rot: Rotation) {
  const m = getModule(module);
  return rot % 2 === 0 ? { dx: m.w, dy: m.h, dz: m.d } : { dx: m.d, dy: m.h, dz: m.w };
}

export function blockOf(b: Pick<Box, "module" | "rot" | "x" | "y" | "z">): Block {
  return { x: b.x, y: b.y, z: b.z, ...dims(b.module, b.rot) };
}

/** Both wheel arches as mm boxes (x0..x1 along, z0..z1 across, height h); none when `arch.heightMm` is 0. */
export function arches(v: Vehicle) {
  const protrude = Math.max(0, (v.widthMm - v.wheelWidthMm) / 2);
  if (v.arch.heightMm <= 0 || protrude <= 0) return [];
  const x0 = v.arch.startMm;
  const x1 = v.arch.startMm + v.arch.lengthMm;
  return [
    { x0, x1, z0: 0, z1: protrude, h: v.arch.heightMm },
    { x0, x1, z0: v.widthMm - protrude, z1: v.widthMm, h: v.arch.heightMm },
  ];
}

const overlap = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1;

export function blocksOverlap(a: Block, b: Block) {
  return overlap(a.x, a.x + a.dx, b.x, b.x + b.dx) && overlap(a.y, a.y + a.dy, b.y, b.y + b.dy) && overlap(a.z, a.z + a.dz, b.z, b.z + b.dz);
}

function footprintOverlap(a: Block, b: Block) {
  return overlap(a.x, a.x + a.dx, b.x, b.x + b.dx) && overlap(a.z, a.z + a.dz, b.z, b.z + b.dz);
}

function archUnder(v: Vehicle, b: Block) {
  return arches(v).filter((a) => overlap(b.x * GRID, (b.x + b.dx) * GRID, a.x0, a.x1) && overlap(b.z * GRID, (b.z + b.dz) * GRID, a.z0, a.z1));
}

/** Lowest cell height a block can rest on: floor, the top of boxes below it, or on top of a wheel arch. */
export function restHeight(v: Vehicle, others: Block[], b: Block) {
  let y = 0;
  for (const a of archUnder(v, b)) y = Math.max(y, Math.ceil(a.h / GRID));
  for (const o of others) if (footprintOverlap(o, b) && o.y + o.dy <= b.y) y = Math.max(y, o.y + o.dy);
  return y;
}

/** Rest height ignoring the block's current y: the highest support anywhere under its footprint. */
export function dropHeight(v: Vehicle, others: Block[], b: Block) {
  let y = 0;
  for (const a of archUnder(v, b)) y = Math.max(y, Math.ceil(a.h / GRID));
  for (const o of others) if (footprintOverlap(o, b)) y = Math.max(y, o.y + o.dy);
  return y;
}

/** Touches the bulkhead or a side wall, so it can hang there (wall cabinet on airline rails) instead of resting. */
export function onWall(v: Vehicle, b: Block) {
  return b.x === 0 || b.z === 0 || b.z + b.dz === gridSize(v).nz;
}

export function problemOf(v: Vehicle, others: Block[], b: Block): Problem | null {
  const { nx, ny, nz } = gridSize(v);
  if (b.x < 0 || b.z < 0 || b.y < 0 || b.x + b.dx > nx || b.z + b.dz > nz || b.y + b.dy > ny) return "outside";
  if (others.some((o) => blocksOverlap(o, b))) return "collision";
  if (archUnder(v, b).some((a) => b.y * GRID < a.h)) return "arch";
  const rest = restHeight(v, others, b);
  if (b.y !== rest && !(b.y > rest && onWall(v, b))) return "floating";
  return null;
}

/** Clamp a footprint into the cargo floor. */
export function clampToFloor(v: Vehicle, x: number, z: number, dx: number, dz: number) {
  const { nx, nz } = gridSize(v);
  return {
    x: Math.max(0, Math.min(nx - dx, x)),
    z: Math.max(0, Math.min(nz - dz, z)),
  };
}

/** Grid cell for a block centred under a floor point in mm. */
export function snapToCell(v: Vehicle, mmX: number, mmZ: number, dx: number, dz: number) {
  return clampToFloor(v, Math.round(mmX / GRID - dx / 2), Math.round(mmZ / GRID - dz / 2), dx, dz);
}

/**
 * Applies gravity to all boxes: lower boxes settle first, every box drops onto the highest support under it;
 * boxes hanging on a wall stay where they are. Keeps ids and order stable.
 */
export function settle(v: Vehicle, boxes: Box[]): Box[] {
  const order = boxes.map((b, i) => ({ b, i })).sort((a, c) => a.b.y - c.b.y || a.i - c.i);
  const placed: Block[] = [];
  const result = [...boxes];
  for (const { b, i } of order) {
    const block = blockOf(b);
    const drop = dropHeight(v, placed, block);
    const y = b.y > drop && onWall(v, block) ? b.y : drop;
    placed.push({ ...block, y });
    result[i] = y === b.y ? b : { ...b, y };
  }
  return result;
}

/** Problems per box id for a whole arrangement. */
export function validateAll(v: Vehicle, boxes: Box[]) {
  const blocks = boxes.map(blockOf);
  const out = new Map<string, Problem>();
  boxes.forEach((b, i) => {
    const p = problemOf(
      v,
      blocks.filter((_, j) => j !== i),
      blocks[i],
    );
    if (p) out.set(b.id, p);
  });
  return out;
}
