import { Html, Line } from "@react-three/drei";
import { GRID } from "../../data/catalog";
import type { Aisle } from "../../lib/measure";
import { MM } from "./interaction";

const COLOR = "#f2c14e";

function Label({ position, children }: { position: [number, number, number]; children: string }) {
  return (
    <Html position={position} center zIndexRange={[20, 10]} style={{ pointerEvents: "none" }}>
      <div className="whitespace-nowrap rounded-md bg-[#1c1d22]/90 px-2 py-1 text-[11px] font-medium text-[#f2c14e] shadow ring-1 ring-[#f2c14e]/50">{children}</div>
    </Html>
  );
}

/** Gangbreite, freie Länge and Stehhöhe drawn into the cargo space (cargo coordinates, metres). */
export function Measures({ aisle, labels }: { aisle: Aisle; labels: { width: string; length: string; headroom: string } }) {
  const y = 0.01;
  const x0 = aisle.x0 * GRID * MM;
  const x1 = aisle.x1 * GRID * MM;
  const z0 = aisle.z0 * GRID * MM;
  const z1 = aisle.z1 * GRID * MM;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const h = aisle.headroomMm * MM;
  const tick = 0.06;
  return (
    <group>
      <Line points={[[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [x0, y, z0]]} color={COLOR} lineWidth={1.5} dashed dashSize={0.06} gapSize={0.04} />
      <Line points={[[cx, y, z0], [cx, y, z1]]} color={COLOR} lineWidth={2.5} />
      <Line points={[[cx - tick, y, z0], [cx + tick, y, z0]]} color={COLOR} lineWidth={2.5} />
      <Line points={[[cx - tick, y, z1], [cx + tick, y, z1]]} color={COLOR} lineWidth={2.5} />
      <Label position={[cx, 0.06, cz - (z1 - z0) * 0.22]}>{labels.width}</Label>
      <Line points={[[x0, y, cz], [x1, y, cz]]} color={COLOR} lineWidth={2.5} />
      <Line points={[[x0, y, cz - tick], [x0, y, cz + tick]]} color={COLOR} lineWidth={2.5} />
      <Line points={[[x1, y, cz - tick], [x1, y, cz + tick]]} color={COLOR} lineWidth={2.5} />
      <Label position={[x0 + (x1 - x0) * 0.3, 0.06, cz]}>{labels.length}</Label>
      <Line points={[[cx, 0, cz], [cx, h, cz]]} color={COLOR} lineWidth={2.5} />
      <Line points={[[cx - tick, h, cz], [cx + tick, h, cz]]} color={COLOR} lineWidth={2.5} />
      <Label position={[cx, h * 0.6, cz]}>{labels.headroom}</Label>
    </group>
  );
}
