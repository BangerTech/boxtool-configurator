import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { GRID } from "../../data/catalog";
import { blockOf } from "../../lib/grid";
import type { Box } from "../../types";
import { MM } from "./interaction";

/** Hinge knuckles per 20 cm edge segment, as positioned on the panels (fractions of the segment). */
const KNUCKLES = [0.17, 0.5, 0.83];
const geometry = new THREE.CylinderGeometry(7 * MM, 7 * MM, 26 * MM, 12);
const AXIS_ROT = { x: new THREE.Euler(0, 0, Math.PI / 2), y: new THREE.Euler(0, 0, 0), z: new THREE.Euler(Math.PI / 2, 0, 0) };

/**
 * The hinge knuckles that join neighbouring panels and run along every box edge. Drawn as one instanced mesh;
 * edges shared by two boxes are only drawn once.
 */
export function Knuckles({ boxes, colorHex }: { boxes: Box[]; colorHex: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const material = useMemo(() => {
    const c = new THREE.Color(colorHex);
    c.offsetHSL(0, 0, 0.04);
    return new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.02 });
  }, [colorHex]);

  const matrices = useMemo(() => {
    const seen = new Set<string>();
    const out: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3(1, 1, 1);
    const addEdge = (axis: "x" | "y" | "z", x: number, y: number, z: number, cells: number) => {
      for (let i = 0; i < cells; i++) {
        const key = `${axis}${x + (axis === "x" ? i : 0)}|${y + (axis === "y" ? i : 0)}|${z + (axis === "z" ? i : 0)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        q.setFromEuler(AXIS_ROT[axis]);
        for (const f of KNUCKLES) {
          const p = new THREE.Vector3(x * GRID * MM, y * GRID * MM, z * GRID * MM);
          p[axis] += (i + f) * GRID * MM;
          out.push(new THREE.Matrix4().compose(p, q, s));
        }
      }
    };
    for (const box of boxes) {
      const { x, y, z, dx, dy, dz } = blockOf(box);
      for (const yy of [y, y + dy]) for (const zz of [z, z + dz]) addEdge("x", x, yy, zz, dx);
      for (const xx of [x, x + dx]) for (const zz of [z, z + dz]) addEdge("y", xx, y, zz, dy);
      for (const xx of [x, x + dx]) for (const yy of [y, y + dy]) addEdge("z", xx, yy, z, dz);
    }
    return out;
  }, [boxes]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices]);

  if (!matrices.length) return null;
  return <instancedMesh key={matrices.length} ref={ref} args={[geometry, material, matrices.length]} raycast={() => null} />;
}
