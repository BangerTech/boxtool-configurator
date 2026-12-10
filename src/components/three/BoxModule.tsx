import { useMemo } from "react";
import { Edges } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { GRID } from "../../data/catalog";
import { decorFacesOf } from "../../lib/bom";
import { blockOf, type Block } from "../../lib/grid";
import type { Box } from "../../types";
import { MM } from "./interaction";
import { decorMaterial, hiddenMaterial, panelMaterial } from "./textures";

const GAP = 3;
/** BoxGeometry face order: +x, -x, +y, -y, +z, -z. Front face per rotation (0: +z, 1: +x, 2: -z, 3: -x). */
const FRONT_FACE = [4, 0, 5, 1];
const TOP_FACE = 2;

export function faceSizes(b: Block): [number, number][] {
  return [
    [b.dz, b.dy],
    [b.dz, b.dy],
    [b.dx, b.dz],
    [b.dx, b.dz],
    [b.dx, b.dy],
    [b.dx, b.dy],
  ];
}

export function blockCenter(b: Block): [number, number, number] {
  return [(b.x + b.dx / 2) * GRID * MM, (b.y + b.dy / 2) * GRID * MM, (b.z + b.dz / 2) * GRID * MM];
}

export function blockSize(b: Block, gap = GAP): [number, number, number] {
  return [(b.dx * GRID - gap) * MM, (b.dy * GRID - gap) * MM, (b.dz * GRID - gap) * MM];
}

interface Props {
  box: Box;
  colorHex: string;
  selected: boolean;
  invalid: boolean;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerMove?: (e: ThreeEvent<PointerEvent>) => void;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
}

export function BoxModule({ box, colorHex, selected, invalid, onPointerDown, onPointerMove, onClick }: Props) {
  const block = blockOf(box);
  const decorFaces = decorFacesOf(box).join();
  const materials = useMemo(() => {
    const front = FRONT_FACE[box.rot];
    const decorated = decorFacesOf(box).map((d) => FRONT_FACE[d]);
    return faceSizes(block).map(([u, v], i): THREE.Material => {
      if (box.decor !== "none" && decorated.includes(i)) return decorMaterial(box.decor, u, v);
      if (i === front && box.frontOpen) return hiddenMaterial;
      return panelMaterial(colorHex, box.closed && i === TOP_FACE, u, v);
    });
  }, [box.rot, box.decor, decorFaces, box.frontOpen, box.closed, box.module, colorHex]);

  return (
    <mesh
      name="box"
      userData={{ boxId: box.id }}
      position={blockCenter(block)}
      material={materials}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onClick={onClick}
    >
      <boxGeometry args={blockSize(block)} />
      {(selected || invalid) && <Edges color={invalid ? "#ff5a5a" : "#2bb3ad"} lineWidth={2} scale={1.004} />}
    </mesh>
  );
}

const ghostMaterials = {
  valid: new THREE.MeshBasicMaterial({ color: "#2bb3ad", transparent: true, opacity: 0.28, depthWrite: false }),
  validFront: new THREE.MeshBasicMaterial({ color: "#2bb3ad", transparent: true, opacity: 0.65, depthWrite: false }),
  invalid: new THREE.MeshBasicMaterial({ color: "#ff5a5a", transparent: true, opacity: 0.3, depthWrite: false }),
  invalidFront: new THREE.MeshBasicMaterial({ color: "#ff5a5a", transparent: true, opacity: 0.65, depthWrite: false }),
};

/** Placement / drag preview; the front face is drawn stronger so the opening direction is visible. */
export function GhostBox({ block, rot, valid }: { block: Block; rot: Box["rot"]; valid: boolean }) {
  const materials = useMemo(() => {
    const base = valid ? ghostMaterials.valid : ghostMaterials.invalid;
    const front = valid ? ghostMaterials.validFront : ghostMaterials.invalidFront;
    return [0, 1, 2, 3, 4, 5].map((i) => (i === FRONT_FACE[rot] ? front : base));
  }, [rot, valid]);
  return (
    <mesh position={blockCenter(block)} material={materials} raycast={() => null} renderOrder={10}>
      <boxGeometry args={blockSize(block, 0)} />
      <Edges color={valid ? "#2bb3ad" : "#ff5a5a"} />
    </mesh>
  );
}
