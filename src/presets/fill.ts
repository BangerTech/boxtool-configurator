import type { Box, DecorKind, Rotation, Vehicle } from "../types";
import { blockOf, dims, problemOf, type Block } from "../lib/grid";

let counter = 0;
export const newId = () => `b${Date.now().toString(36)}${(counter++).toString(36)}`;

export interface FillOptions {
  /** Module ids, largest first; a function picks them per layer (yRel = layer above the region floor). */
  modules: string[] | ((yRel: number) => string[]);
  rot: Rotation;
  frontOpen?: boolean;
  decor?: DecorKind;
  /** Use closed (C) panels for boxes in the top layer, e.g. as worktop or bed base. */
  topClosed?: boolean;
}

/**
 * Fills a cell region bottom-up with the largest modules that fit, skipping wheel arches and existing boxes.
 * Every placed box rests on the floor, an arch or a box below.
 */
export function fillRegion(v: Vehicle, existing: Box[], region: Block, opts: FillOptions): Box[] {
  const occupied: Block[] = existing.map(blockOf);
  const placed: Box[] = [];
  const top = region.y + region.dy;
  const rots: Rotation[] = [opts.rot, ((opts.rot + 1) % 4) as Rotation];

  for (let y = region.y; y < top; y++) {
    const modules = typeof opts.modules === "function" ? opts.modules(y - region.y) : opts.modules;
    for (let x = region.x; x < region.x + region.dx; x++) {
      for (let z = region.z; z < region.z + region.dz; z++) {
        if (occupied.some((o) => x >= o.x && x < o.x + o.dx && y >= o.y && y < o.y + o.dy && z >= o.z && z < o.z + o.dz)) continue;
        for (const module of modules) {
          const make = (rot: Rotation): Box => ({
            id: newId(),
            module,
            x,
            y,
            z,
            rot,
            closed: !!opts.topClosed && y + dims(module, rot).dy === top,
            frontOpen: opts.frontOpen ?? true,
            decor: opts.decor ?? "none",
          });
          const fit = rots.find((rot) => {
            const d = dims(module, rot);
            if (x + d.dx > region.x + region.dx || y + d.dy > top || z + d.dz > region.z + region.dz) return false;
            return problemOf(v, occupied, { x, y, z, ...d }) === null;
          });
          if (fit === undefined) continue;
          const box = make(fit);
          placed.push(box);
          occupied.push(blockOf(box));
          break;
        }
      }
    }
  }
  return placed;
}
