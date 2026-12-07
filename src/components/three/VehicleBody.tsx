import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { bodyOf } from "../../data/catalog";
import type { Vehicle } from "../../types";
import { MM } from "./interaction";

const mat = {
  paint: new THREE.MeshPhysicalMaterial({ color: "#f2f3f4", roughness: 0.32, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12 }),
  ghost: new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }),
  outline: new THREE.LineBasicMaterial({ color: "#e9ecef", transparent: true, opacity: 0.55 }),
  glass: new THREE.MeshPhysicalMaterial({ color: "#1b2128", roughness: 0.05, metalness: 0.4, side: THREE.DoubleSide }),
  trim: new THREE.MeshStandardMaterial({ color: "#24272c", roughness: 0.75 }),
  grille: new THREE.MeshStandardMaterial({ color: "#16181b", roughness: 0.5, metalness: 0.3 }),
  light: new THREE.MeshPhysicalMaterial({ color: "#e8edf2", roughness: 0.05, metalness: 0.6, emissive: "#a9bccf", emissiveIntensity: 0.2 }),
  tail: new THREE.MeshStandardMaterial({ color: "#b3141b", roughness: 0.3, emissive: "#5a0508", emissiveIntensity: 0.4 }),
  tire: new THREE.MeshStandardMaterial({ color: "#1a1b1d", roughness: 0.9 }),
  rim: new THREE.MeshStandardMaterial({ color: "#b7bbc1", roughness: 0.35, metalness: 0.7 }),
  under: new THREE.MeshStandardMaterial({ color: "#2b2d31", roughness: 0.9 }),
  seam: new THREE.MeshBasicMaterial({ color: "#9a9ea4" }),
};

type Part = "cab" | "left" | "right" | "roof" | "rear";

interface Props {
  vehicle: Vehicle;
  /** Hide (ghost) the body parts between camera and cargo space so the interior stays visible. */
  cutaway: boolean;
}

/**
 * Exterior of the van around the cargo space (cargo coordinates: x from the bulkhead to the rear doors,
 * y up from the cargo floor, z from the left wall to the sliding-door side). Proportions come from the
 * manufacturer's exterior dimensions in catalog.json.
 */
export function VehicleBody({ vehicle: v, cutaway }: Props) {
  const b = bodyOf(v);
  const L = v.lengthMm * MM;
  const W = v.widthMm * MM;
  const H = v.heightMm * MM;
  const s = useMemo(() => {
    const floor = b.floorMm * MM;
    const y0 = -floor + 0.26;
    const r = (b.tireMm / 2) * MM;
    const rearAxle = (v.arch.startMm + v.arch.lengthMm / 2) * MM;
    return {
      floor,
      y0,
      r,
      wheelY: -floor + r,
      rArch: r + 0.05,
      xf: -b.cabMm * MM,
      xr: (b.lengthMm - b.cabMm) * MM,
      zL: W / 2 - (b.widthMm / 2) * MM,
      zR: W / 2 + (b.widthMm / 2) * MM,
      roofY: (b.heightMm - b.floorMm) * MM,
      cabRoofY: (b.cabRoofMm - b.floorMm) * MM,
      cowlY: (b.cowlMm - b.floorMm) * MM,
      bumperY: (b.bumperMm - b.floorMm) * MM,
      hood: b.hoodMm * MM,
      screen: b.screenMm * MM,
      rearAxle,
      frontAxle: rearAxle - b.wheelbaseMm * MM,
    };
  }, [b, v.arch, W]);

  const cabGeo = useMemo(() => {
    const { xf, y0, bumperY, cowlY, cabRoofY, roofY, hood, screen, frontAxle, wheelY, rArch } = s;
    const sh = new THREE.Shape();
    const xs = xf + hood + screen;
    sh.moveTo(xf + 0.06, y0);
    sh.lineTo(xf, y0 + 0.08);
    sh.lineTo(xf, bumperY - 0.05);
    sh.quadraticCurveTo(xf, bumperY + 0.07, xf + 0.14, bumperY + 0.1);
    sh.quadraticCurveTo(xf + hood * 0.6, cowlY - 0.02, xf + hood, cowlY);
    sh.lineTo(xs - 0.04, cabRoofY - 0.04);
    sh.quadraticCurveTo(xs, cabRoofY, xs + 0.12, cabRoofY);
    if (roofY - cabRoofY > 0.05) {
      const rise = roofY - cabRoofY;
      const end = Math.min(-0.05, xs + 0.12 + rise * 1.6);
      sh.quadraticCurveTo(xs + 0.12 + rise * 0.35, roofY, end, roofY);
      sh.lineTo(-0.01, roofY);
    } else sh.lineTo(-0.01, roofY);
    sh.lineTo(-0.01, y0);
    sh.lineTo(frontAxle + rArch, y0);
    sh.lineTo(frontAxle + rArch, wheelY);
    sh.absarc(frontAxle, wheelY, rArch, 0, Math.PI, false);
    sh.lineTo(frontAxle - rArch, y0);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: s.zR - s.zL - 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4, curveSegments: 16 });
    g.translate(0, 0, s.zL + 0.03);
    return g;
  }, [s]);

  /** Side wall of the cargo body with the rear wheel cut-out. */
  const sideGeo = useMemo(() => {
    const { xr, y0, roofY, rearAxle, wheelY, rArch } = s;
    const sh = new THREE.Shape();
    sh.moveTo(-0.01, y0);
    sh.lineTo(rearAxle - rArch, y0);
    sh.lineTo(rearAxle - rArch, wheelY);
    sh.absarc(rearAxle, wheelY, rArch, Math.PI, 0, true);
    sh.lineTo(rearAxle + rArch, y0);
    sh.lineTo(xr - 0.06, y0);
    sh.quadraticCurveTo(xr, y0, xr, y0 + 0.06);
    sh.lineTo(xr, roofY - 0.12);
    sh.quadraticCurveTo(xr, roofY, xr - 0.12, roofY);
    sh.lineTo(-0.01, roofY);
    sh.closePath();
    const depth = Math.max(0.02, -s.zL - 0.02);
    return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 16 });
  }, [s]);

  const windscreen = useMemo(() => {
    const { xf, hood, screen, cowlY, cabRoofY, zL, zR } = s;
    const d = new THREE.Vector2(screen, cabRoofY - cowlY).normalize();
    const n = new THREE.Vector2(-d.y, d.x).multiplyScalar(0.035);
    const x0 = xf + hood + 0.04 + n.x;
    const y0 = cowlY + 0.04 + n.y;
    const x1 = xf + hood + screen - 0.05 + n.x;
    const y1 = cabRoofY - 0.06 + n.y;
    const za = zL + 0.12;
    const zb = zR - 0.12;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y0, za, x0, y0, zb, x1, y1, zb, x1, y1, za], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    return g;
  }, [s]);

  const sideWindow = useMemo(() => {
    const { xf, hood, screen, cowlY, cabRoofY } = s;
    const belt = cowlY + 0.08;
    const top = cabRoofY - 0.1;
    const xAt = (y: number) => xf + hood + (screen * (y - cowlY)) / (cabRoofY - cowlY);
    const back = Math.min(-0.12, xf + hood + screen + 0.7);
    const sh = new THREE.Shape();
    sh.moveTo(xAt(belt) + 0.12, belt);
    sh.lineTo(xAt(top) + 0.06, top);
    sh.lineTo(back, top);
    sh.lineTo(back, belt);
    sh.closePath();
    return new THREE.ShapeGeometry(sh);
  }, [s]);

  const roofGeo = useMemo(() => new THREE.BoxGeometry(s.xr + 0.01, s.roofY - H - 0.006, W + 0.04), [s, H, W]);
  const rearGeo = useMemo(() => new THREE.BoxGeometry(s.xr - L - 0.006, s.roofY - s.y0 - 0.02, W + 0.04), [s, L, W]);

  const parts = useRef<Partial<Record<Part, THREE.Group | null>>>({});
  const local = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const root = parts.current.cab?.parent;
    if (!root) return;
    local.copy(camera.position);
    root.worldToLocal(local);
    const near: Record<Part, boolean> = {
      cab: local.x < s.xf,
      left: local.z < s.zL,
      right: local.z > s.zR,
      roof: local.y > s.roofY,
      rear: local.x > s.xr,
    };
    for (const [part, group] of Object.entries(parts.current) as [Part, THREE.Group | null][]) {
      if (!group) continue;
      const ghost = cutaway && near[part];
      if (group.userData.ghost === ghost) continue;
      group.userData.ghost = ghost;
      group.traverse((o) => {
        if (o.userData.outline) o.visible = ghost;
        else if (o.userData.paint) (o as THREE.Mesh).material = ghost ? mat.ghost : o.userData.paint;
        else if (o instanceof THREE.Mesh) o.visible = !ghost;
      });
    }
  });

  const { xf, xr, zL, zR, y0, roofY, bumperY, cowlY, hood, frontAxle, rearAxle, wheelY, r } = s;
  const cabDoor = Math.min(-0.1, xf + hood + s.screen + 0.72);
  const doorW = Math.min(1.3, L * 0.42);
  const doorTop = Math.min(roofY - 0.18, H + 0.05);

  return (
    <group>
      <group ref={(g) => void (parts.current.cab = g)}>
        <Panel geometry={cabGeo} />
        <mesh geometry={windscreen} material={mat.glass} raycast={() => null} />
        <mesh geometry={sideWindow} material={mat.glass} position={[0, 0, zL - 0.004]} raycast={() => null} />
        <mesh geometry={sideWindow} material={mat.glass} position={[0, 0, zR + 0.004]} raycast={() => null} />
        <RoundedBox args={[0.04, 0.3, (zR - zL) * 0.46]} radius={0.015} material={mat.grille} position={[xf - 0.035, bumperY - 0.15, W / 2]} raycast={() => null} />
        {[-0.07, 0, 0.07].map((dy) => (
          <mesh key={dy} material={mat.trim} position={[xf - 0.056, bumperY - 0.15 + dy, W / 2]} raycast={() => null}>
            <boxGeometry args={[0.01, 0.012, (zR - zL) * 0.43]} />
          </mesh>
        ))}
        <RoundedBox args={[0.14, 0.2, zR - zL + 0.02]} radius={0.04} material={mat.trim} position={[xf + 0.02, y0 + 0.1, W / 2]} raycast={() => null} />
        {[zL + 0.26, zR - 0.26].map((z) => (
          <RoundedBox key={z} args={[0.1, 0.09, 0.36]} radius={0.03} material={mat.light} position={[xf + 0.02, bumperY + 0.01, z]} raycast={() => null} />
        ))}
        {[zL - 0.031, zR + 0.031].map((z) => (
          <group key={z}>
            <mesh material={mat.seam} position={[cabDoor, (y0 + cowlY + 0.5) / 2 + 0.05, z]} raycast={() => null}>
              <boxGeometry args={[0.006, cowlY + 0.4 - y0, 0.004]} />
            </mesh>
            <mesh material={mat.trim} position={[cabDoor - 0.12, cowlY - 0.02, z + Math.sign(z - W / 2) * 0.006]} raycast={() => null}>
              <boxGeometry args={[0.13, 0.03, 0.012]} />
            </mesh>
          </group>
        ))}
        {[
          [zL - 0.11, -1],
          [zR + 0.11, 1],
        ].map(([z, side]) => (
          <group key={z} position={[xf + hood + 0.18, cowlY + 0.2, z]}>
            <mesh material={mat.trim} raycast={() => null}>
              <boxGeometry args={[0.1, 0.24, 0.05]} />
            </mesh>
            <mesh material={mat.trim} position={[0, -0.1, -side * 0.06]} raycast={() => null}>
              <boxGeometry args={[0.04, 0.03, 0.1]} />
            </mesh>
          </group>
        ))}
      </group>

      <group ref={(g) => void (parts.current.left = g)}>
        <Panel geometry={sideGeo} position={[0, 0, zL]} />
      </group>

      <group ref={(g) => void (parts.current.right = g)}>
        <Panel geometry={sideGeo} position={[0, 0, W + 0.02]} />
        <SeamRect x0={0.12} x1={0.12 + doorW} y0={y0 + 0.08} y1={doorTop} z={zR + 0.012} />
        <mesh material={mat.trim} position={[0.12 + doorW - 0.12, (y0 + doorTop) / 2 + 0.1, zR + 0.02]} raycast={() => null}>
          <boxGeometry args={[0.14, 0.035, 0.02]} />
        </mesh>
      </group>

      <group ref={(g) => void (parts.current.roof = g)}>
        <Panel geometry={roofGeo} position={[(xr - 0.01) / 2, (roofY + H + 0.006) / 2, W / 2]} />
      </group>

      <group ref={(g) => void (parts.current.rear = g)}>
        <Panel geometry={rearGeo} position={[(xr + L + 0.006) / 2, (roofY + y0) / 2, W / 2]} />
        <mesh material={mat.seam} position={[xr + 0.002, (y0 + roofY) / 2, W / 2]} raycast={() => null}>
          <boxGeometry args={[0.004, roofY - y0 - 0.2, 0.006]} />
        </mesh>
        {[zL + 0.06, zR - 0.06].map((z) => (
          <mesh key={z} material={mat.tail} position={[xr - 0.01, y0 + 0.55, z]} raycast={() => null}>
            <boxGeometry args={[0.04, 0.5, 0.12]} />
          </mesh>
        ))}
        <mesh material={mat.trim} position={[xr, y0 + 0.06, W / 2]} raycast={() => null}>
          <boxGeometry args={[0.1, 0.16, zR - zL - 0.04]} />
        </mesh>
      </group>

      <mesh material={mat.under} position={[L / 2, -0.025, W / 2]} raycast={() => null}>
        <boxGeometry args={[L, 0.045, W]} />
      </mesh>
      <mesh material={mat.under} position={[(xr + xf) / 2, (y0 - 0.05) / 2, W / 2]} raycast={() => null}>
        <boxGeometry args={[xr - xf - 0.4, -y0 - 0.05, W - 0.5]} />
      </mesh>

      {[frontAxle, rearAxle].flatMap((x) =>
        [zL + 0.13, zR - 0.13].map((z) => <Wheel key={`${x}-${z}`} position={[x, wheelY, z]} r={r} outward={z > W / 2 ? 1 : -1} />),
      )}

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(xr + xf) / 2, -s.floor - 0.001, W / 2]} raycast={() => null}>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#1e2025" roughness={0.95} />
      </mesh>
      <ContactShadows position={[(xr + xf) / 2, -s.floor + 0.002, W / 2]} scale={[xr - xf + 2, zR - zL + 2]} opacity={0.55} blur={2.4} far={2} resolution={512} />
    </group>
  );
}

/** Painted body panel; when cut away it is drawn as a faint glass shell with its outline so the van shape stays readable. */
function Panel({ geometry, position }: { geometry: THREE.BufferGeometry; position?: [number, number, number] }) {
  const edges = useMemo(() => new THREE.EdgesGeometry(geometry, 28), [geometry]);
  return (
    <group position={position}>
      <mesh geometry={geometry} material={mat.paint} userData={{ paint: mat.paint }} raycast={() => null} />
      <lineSegments geometry={edges} material={mat.outline} userData={{ outline: true }} visible={false} raycast={() => null} />
    </group>
  );
}

function Wheel({ position, r, outward }: { position: [number, number, number]; r: number; outward: number }) {
  return (
    <group position={position} rotation={[Math.PI / 2, 0, 0]}>
      <mesh material={mat.tire} raycast={() => null}>
        <cylinderGeometry args={[r, r, 0.22, 40]} />
      </mesh>
      <mesh material={mat.rim} position={[0, outward * 0.006, 0]} raycast={() => null}>
        <cylinderGeometry args={[r * 0.6, r * 0.6, 0.225, 32]} />
      </mesh>
      <mesh material={mat.trim} position={[0, outward * 0.012, 0]} raycast={() => null}>
        <cylinderGeometry args={[r * 0.17, r * 0.17, 0.225, 20]} />
      </mesh>
    </group>
  );
}

/** Thin panel gap of a door on the right side. */
function SeamRect({ x0, x1, y0, y1, z }: { x0: number; x1: number; y0: number; y1: number; z: number }) {
  const t = 0.006;
  return (
    <group>
      <mesh material={mat.seam} position={[(x0 + x1) / 2, y1, z]} raycast={() => null}>
        <boxGeometry args={[x1 - x0, t, t]} />
      </mesh>
      <mesh material={mat.seam} position={[(x0 + x1) / 2, y0, z]} raycast={() => null}>
        <boxGeometry args={[x1 - x0, t, t]} />
      </mesh>
      <mesh material={mat.seam} position={[x0, (y0 + y1) / 2, z]} raycast={() => null}>
        <boxGeometry args={[t, y1 - y0, t]} />
      </mesh>
      <mesh material={mat.seam} position={[x1, (y0 + y1) / 2, z]} raycast={() => null}>
        <boxGeometry args={[t, y1 - y0, t]} />
      </mesh>
    </group>
  );
}
