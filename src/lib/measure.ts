import { GRID } from "../data/catalog";
import type { Box, Vehicle } from "../types";
import { arches, blockOf, gridSize } from "./grid";

export interface Aisle {
  /** Free floor rectangle in cells. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Gangbreite (across), freie Länge (along) and Stehhöhe above the free floor, in mm. */
  widthMm: number;
  lengthMm: number;
  headroomMm: number;
}

/**
 * The aisle is the largest free floor rectangle (no box, no wheel arch). Where it reaches a wall the real cargo
 * size counts, not the 20 cm grid, so a free floor reports the manufacturer's length and width.
 */
export function measureAisle(v: Vehicle, boxes: Box[]): Aisle | null {
  const { nx, nz } = gridSize(v);
  const blocks = boxes.map(blockOf);
  const blocked = Array.from({ length: nx }, () => new Array<boolean>(nz).fill(false));
  for (const b of blocks)
    if (b.y === 0) for (let x = b.x; x < b.x + b.dx; x++) for (let z = b.z; z < b.z + b.dz; z++) if (x < nx && z < nz) blocked[x][z] = true;
  for (const a of arches(v))
    for (let x = 0; x < nx; x++)
      for (let z = 0; z < nz; z++) if (x * GRID < a.x1 && (x + 1) * GRID > a.x0 && z * GRID < a.z1 && (z + 1) * GRID > a.z0) blocked[x][z] = true;

  let best: { x0: number; x1: number; z0: number; z1: number; area: number } | null = null;
  for (let x0 = 0; x0 < nx; x0++)
    for (let z0 = 0; z0 < nz; z0++) {
      if (blocked[x0][z0]) continue;
      let zMax = nz;
      for (let x1 = x0 + 1; x1 <= nx; x1++) {
        let z = z0;
        while (z < zMax && !blocked[x1 - 1][z]) z++;
        zMax = z;
        if (zMax <= z0) break;
        const area = (x1 - x0) * (zMax - z0);
        if (!best || area > best.area || (area === best.area && x1 - x0 > best.x1 - best.x0)) best = { x0, x1, z0, z1: zMax, area };
      }
    }
  if (!best) return null;
  const r = best;

  // Obstacles on the floor in mm; the arches are not on the grid, so their real edges count.
  const obstacles = [
    ...blocks.filter((b) => b.y === 0).map((b) => ({ x0: b.x * GRID, x1: (b.x + b.dx) * GRID, z0: b.z * GRID, z1: (b.z + b.dz) * GRID })),
    ...arches(v).map((a) => ({ x0: a.x0, x1: a.x1, z0: a.z0, z1: a.z1 })),
  ];
  const [rx0, rx1, rz0, rz1] = [r.x0 * GRID, r.x1 * GRID, r.z0 * GRID, r.z1 * GRID];
  const inX = obstacles.filter((o) => o.x0 < rx1 && o.x1 > rx0);
  const inZ = obstacles.filter((o) => o.z0 < rz1 && o.z1 > rz0);
  const zLo = Math.max(0, ...inX.filter((o) => o.z1 <= rz0).map((o) => o.z1));
  const zHi = Math.min(v.widthMm, ...inX.filter((o) => o.z0 >= rz1).map((o) => o.z0));
  const xLo = Math.max(0, ...inZ.filter((o) => o.x1 <= rx0).map((o) => o.x1));
  const xHi = Math.min(v.lengthMm, ...inZ.filter((o) => o.x0 >= rx1).map((o) => o.x0));

  let headroomMm = v.heightMm;
  for (const b of blocks) if (b.x < r.x1 && b.x + b.dx > r.x0 && b.z < r.z1 && b.z + b.dz > r.z0) headroomMm = Math.min(headroomMm, b.y * GRID);
  return { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, widthMm: zHi - zLo, lengthMm: xHi - xLo, headroomMm };
}
