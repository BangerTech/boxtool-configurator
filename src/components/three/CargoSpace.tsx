import { useMemo } from "react";
import { Grid } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { GRID } from "../../data/catalog";
import { arches, gridSize } from "../../lib/grid";
import type { Vehicle } from "../../types";
import { MM } from "./interaction";

/** Painted inner body sheet of the real vehicle models (wheel arches, floor edge). */
export const BODY_COLOR = "#e4e6e8";

const mat = {
  floor: new THREE.MeshStandardMaterial({ color: "#7d838b", roughness: 0.9 }),
  wall: new THREE.MeshStandardMaterial({ color: "#e6e7e8", roughness: 0.8 }),
  arch: new THREE.MeshStandardMaterial({ color: "#8e939a", roughness: 0.7 }),
  body: new THREE.MeshStandardMaterial({ color: BODY_COLOR, roughness: 0.55 }),
};

/** Wheel arch housing as in a panel van: a box along the wall with rounded upper edges, extruded from the wall inwards. */
function archGeometry(len: number, h: number, depth: number) {
  const r = Math.min(h * 0.7, len * 0.3);
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0, h - r);
  s.quadraticCurveTo(0, h, r, h);
  s.lineTo(len - r, h);
  s.quadraticCurveTo(len, h, len, h - r);
  s.lineTo(len, 0);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 12 });
}

interface Props {
  vehicle: Vehicle;
  /** Inner walls; only needed without a real vehicle model and outside the exterior view. */
  walls?: boolean;
  onFloorMove?: (e: ThreeEvent<PointerEvent>) => void;
  onFloorClick?: (e: ThreeEvent<MouseEvent>) => void;
}

/**
 * Cargo body seen from outside: walls only have their inner side, so the walls facing the camera are culled
 * and the interior stays visible from every angle (dollhouse view).
 */
export function CargoSpace({ vehicle: v, walls = true, onFloorMove, onFloorClick }: Props) {
  const L = v.lengthMm * MM;
  const W = v.widthMm * MM;
  const H = v.heightMm * MM;
  const { nx, nz } = gridSize(v);
  const outline = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(L, H, W)), [L, H, W]);
  const archGeometries = useMemo(
    () =>
      arches(v).map((a) => {
        const len = (a.x1 - a.x0) * MM;
        // The bevel adds 15 mm all round; the arch keeps its nominal size and reaches into the wall instead.
        const depth = (a.z1 - a.z0) * MM + 0.05;
        const z = a.z0 === 0 ? -0.05 : a.z0 * MM;
        return { geometry: archGeometry(len - 0.03, a.h * MM - 0.015, depth - 0.03), position: new THREE.Vector3(a.x0 * MM + 0.015, 0, z + 0.015) };
      }),
    [v],
  );

  return (
    <group>
      <mesh position={[L / 2, 0, W / 2]} rotation={[-Math.PI / 2, 0, 0]} material={mat.floor} onPointerMove={onFloorMove} onClick={onFloorClick}>
        <planeGeometry args={[L, W]} />
      </mesh>
      {walls && (
        <>
          <mesh position={[L / 2, H, W / 2]} rotation={[Math.PI / 2, 0, 0]} material={mat.wall} raycast={() => null}>
            <planeGeometry args={[L, W]} />
          </mesh>
          <mesh position={[L / 2, H / 2, 0]} material={mat.wall} raycast={() => null}>
            <planeGeometry args={[L, H]} />
          </mesh>
          <mesh position={[L / 2, H / 2, W]} rotation={[0, Math.PI, 0]} material={mat.wall} raycast={() => null}>
            <planeGeometry args={[L, H]} />
          </mesh>
          <mesh position={[0, H / 2, W / 2]} rotation={[0, Math.PI / 2, 0]} material={mat.wall} raycast={() => null}>
            <planeGeometry args={[W, H]} />
          </mesh>
          <mesh position={[L, H / 2, W / 2]} rotation={[0, -Math.PI / 2, 0]} material={mat.wall} raycast={() => null}>
            <planeGeometry args={[W, H]} />
          </mesh>
          <lineSegments geometry={outline} position={[L / 2, H / 2, W / 2]} raycast={() => null}>
            <lineBasicMaterial color="#9aa0a8" transparent opacity={0.5} />
          </lineSegments>
        </>
      )}

      {archGeometries.map((a, i) => (
        <mesh key={i} geometry={a.geometry} position={a.position} material={v.model ? mat.body : mat.arch} raycast={() => null} />
      ))}

      <Grid
        position={[(nx * GRID * MM) / 2, 0.002, (nz * GRID * MM) / 2]}
        args={[nx * GRID * MM, nz * GRID * MM]}
        cellSize={GRID * MM}
        cellThickness={0.8}
        cellColor="#5d636c"
        sectionSize={GRID * MM * 5}
        sectionThickness={1.3}
        sectionColor="#2bb3ad"
        fadeDistance={40}
        raycast={() => null}
      />
    </group>
  );
}
