import { useMemo, type ReactNode } from "react";
import { Grid, Html } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { GRID } from "../../data/catalog";
import { arches, gridSize } from "../../lib/grid";
import type { Vehicle } from "../../types";
import { MM } from "./interaction";

const mat = {
  floor: new THREE.MeshStandardMaterial({ color: "#7d838b", roughness: 0.9 }),
  wall: new THREE.MeshStandardMaterial({ color: "#e6e7e8", roughness: 0.8 }),
  arch: new THREE.MeshStandardMaterial({ color: "#8e939a", roughness: 0.7 }),
};

interface Props {
  vehicle: Vehicle;
  labels?: boolean;
  /** Inner walls; only needed without a real vehicle model and outside the exterior view. */
  walls?: boolean;
  onFloorMove?: (e: ThreeEvent<PointerEvent>) => void;
  onFloorClick?: (e: ThreeEvent<MouseEvent>) => void;
}

/**
 * Cargo body seen from outside: walls only have their inner side, so the walls facing the camera are culled
 * and the interior stays visible from every angle (dollhouse view).
 */
export function CargoSpace({ vehicle: v, labels = true, walls = true, onFloorMove, onFloorClick }: Props) {
  const L = v.lengthMm * MM;
  const W = v.widthMm * MM;
  const H = v.heightMm * MM;
  const { nx, nz } = gridSize(v);
  const outline = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(L, H, W)), [L, H, W]);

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

      {arches(v).map((a, i) => {
        const len = (a.x1 - a.x0) * MM;
        const depth = (a.z1 - a.z0) * MM;
        return (
          <mesh
            key={i}
            position={[(a.x0 + a.x1) * 0.5 * MM, 0, (a.z0 + a.z1) * 0.5 * MM]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[len / 2, depth, a.h * MM]}
            material={mat.arch}
            raycast={() => null}
          >
            <cylinderGeometry args={[1, 1, 1, 24, 1, false, Math.PI / 2, Math.PI]} />
          </mesh>
        );
      })}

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

      {labels && (
        <>
          <Label position={[0.1, 0.02, W / 2]}>Fahrerhaus</Label>
          <Label position={[L - 0.1, 0.02, W / 2]}>Hecktüren</Label>
          <Label position={[L / 2, 0.02, W - 0.08]}>Schiebetür-Seite · {v.lengthMm.toLocaleString("de-DE")} mm</Label>
          <Label position={[L - 0.05, H / 2, W - 0.05]}>{v.heightMm.toLocaleString("de-DE")} mm</Label>
        </>
      )}
    </group>
  );
}

function Label({ position, children }: { position: [number, number, number]; children: ReactNode }) {
  return (
    <Html position={position} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
      <div className="whitespace-nowrap rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-neutral-200">{children}</div>
    </Html>
  );
}
