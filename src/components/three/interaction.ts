import * as THREE from "three";
import { create } from "zustand";
import { GRID } from "../../data/catalog";
import { blockOf, clampToFloor, dims, dropHeight, problemOf, settle, snapToCell, type Block } from "../../lib/grid";
import type { Box, Rotation, Vehicle } from "../../types";

export const MM = 0.001;

export interface Ghost extends Block {
  rot: Rotation;
  valid: boolean;
}

interface DragState {
  id: string;
  startX: number;
  startY: number;
  /** Floor point minus box origin (mm), keeps the grab point under the cursor. */
  offX: number;
  offZ: number;
  active: boolean;
  others: Block[];
}

export const useInteraction = create<{ ghost: Ghost | null; dragId: string | null }>(() => ({ ghost: null, dragId: null }));
export const drag: { current: DragState | null } = { current: null };

const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/** World ray -> cargo floor point in mm (cargo origin = cab, left wall, floor). */
export function floorPointMm(ray: THREE.Ray, v: Vehicle) {
  const p = ray.intersectPlane(floorPlane, new THREE.Vector3());
  if (!p) return null;
  return { x: p.x / MM + v.lengthMm / 2, z: p.z / MM + v.widthMm / 2 };
}

/** Candidate placement with its origin at a grid cell (clamped to the floor), dropped onto whatever is below. */
export function ghostAtCell(v: Vehicle, others: Block[], module: string, rot: Rotation, cellX: number, cellZ: number): Ghost {
  const d = dims(module, rot);
  const { x, z } = clampToFloor(v, cellX, cellZ, d.dx, d.dz);
  const block = { x, y: 0, z, ...d };
  const y = dropHeight(v, others, block);
  return { ...block, y, rot, valid: problemOf(v, others, { ...block, y }) === null };
}

/** Candidate placement for a module whose footprint is centred at a cargo point (mm). */
export function ghostAt(v: Vehicle, others: Block[], module: string, rot: Rotation, xMm: number, zMm: number): Ghost {
  const d = dims(module, rot);
  const { x, z } = snapToCell(v, xMm, zMm, d.dx, d.dz);
  return ghostAtCell(v, others, module, rot, x, z);
}

export function beginDrag(box: Box, boxes: Box[], v: Vehicle, ray: THREE.Ray, clientX: number, clientY: number) {
  const p = floorPointMm(ray, v);
  const others = settle(
    v,
    boxes.filter((b) => b.id !== box.id),
  ).map(blockOf);
  drag.current = {
    id: box.id,
    startX: clientX,
    startY: clientY,
    offX: p ? p.x - box.x * GRID : 0,
    offZ: p ? p.z - box.z * GRID : 0,
    active: false,
    others,
  };
}
