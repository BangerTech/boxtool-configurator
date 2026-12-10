import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { bodyOf } from "../../data/catalog";
import { assetUrl } from "../../lib/assets";
import type { Vehicle, VehicleModelRef } from "../../types";
import { BODY_COLOR } from "./CargoSpace";
import { MM } from "./interaction";

const ROTATION: Record<VehicleModelRef["front"], number> = { "-x": 0, "+x": Math.PI, "+z": -Math.PI / 2, "-z": Math.PI / 2 };

/** Openings: side wall facing the camera, rear, roof. */
const OPENINGS = 3;
/** Depth of the side opening from the nominal wall inwards; the real walls lean in towards the roof. */
const SHELL = 0.3;
const FAR = 100;
/** Camera elevation above which the roof opens as well. */
const ROOF_ELEVATION = THREE.MathUtils.degToRad(30);
/** Faces meeting at more than this angle keep a hard edge when normals are rebuilt. */
const CREASE = THREE.MathUtils.degToRad(30);
const floorEdge = [
  new THREE.MeshStandardMaterial({ color: BODY_COLOR, roughness: 0.55 }),
  new THREE.MeshStandardMaterial({ color: "#7d838b", roughness: 0.9 }),
];
/** Box faces: +x, -x, +y, -y, +z, -z; the top continues the cargo floor up to the walls. */
const FLOOR_EDGE = [floorEdge[0], floorEdge[0], floorEdge[1], floorEdge[0], floorEdge[0], floorEdge[0]];

/** Shared by all materials of one model; positions are in cargo coordinates (metres). */
interface CutUniforms {
  uBxInv: { value: THREE.Matrix4 };
  /** Each opening is a box cut out of the model; min.x > max.x closes it. */
  uBxMin: { value: THREE.Vector3[] };
  uBxMax: { value: THREE.Vector3[] };
  /** Cargo volume; materials matched by `clearCargo` (rear seats, trim) never show inside it. */
  uClrMin: { value: THREE.Vector3 };
  uClrMax: { value: THREE.Vector3 };
}

const VERTEX_HEAD = /* glsl */ `
uniform mat4 uBxInv;
varying vec3 vBxPos;
`;
const VERTEX_BODY = /* glsl */ `
vec4 bxPos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
bxPos = instanceMatrix * bxPos;
#endif
vBxPos = (uBxInv * modelMatrix * bxPos).xyz;
`;
const FRAGMENT_HEAD = /* glsl */ `
uniform vec3 uBxMin[${OPENINGS}];
uniform vec3 uBxMax[${OPENINGS}];
uniform vec3 uClrMin;
uniform vec3 uClrMax;
varying vec3 vBxPos;
`;
const FRAGMENT_CUT = /* glsl */ `
for (int i = 0; i < ${OPENINGS}; i++) {
  if (all(greaterThan(vBxPos, uBxMin[i])) && all(lessThan(vBxPos, uBxMax[i]))) discard;
}
`;
const FRAGMENT_CLEAR = /* glsl */ `
if (all(greaterThan(vBxPos, uClrMin)) && all(lessThan(vBxPos, uClrMax))) discard;
`;

/** Double-sided so the inside of the walls is visible through the opening (and flipped triangles don't leave holes). */
function withCargoCut<M extends THREE.Material>(m: M, uniforms: CutUniforms, clear = false): M {
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>\n${VERTEX_BODY}`);
    shader.fragmentShader = FRAGMENT_HEAD + shader.fragmentShader.replace("void main() {", `void main() {\n${FRAGMENT_CUT}${clear ? FRAGMENT_CLEAR : ""}`);
  };
  m.customProgramCacheKey = () => (clear ? "bx-cargo-openings-clear" : "bx-cargo-openings");
  return m;
}

function paintMaterial(colour: string): THREE.Material {
  return colour === "paint"
    ? new THREE.MeshPhysicalMaterial({
        color: "#f1f2f3",
        roughness: 0.3,
        metalness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.1,
        // Body shells often overlap trim parts coplanar; pushing the paint back lets the trim win instead of flickering.
        polygonOffset: true,
        polygonOffsetFactor: 2,
        polygonOffsetUnits: 4,
      })
    : colour === "glass"
      ? new THREE.MeshPhysicalMaterial({ color: "#14191f", roughness: 0.04, metalness: 0.5, transparent: true, opacity: 0.85 })
      : colour === "chrome"
        ? new THREE.MeshStandardMaterial({ color: "#d9dde2", roughness: 0.12, metalness: 1 })
        : new THREE.MeshStandardMaterial({ color: colour, roughness: 0.6 });
}

/**
 * Flat-face friendly normals: each corner averages the area-weighted normals of the faces around it that meet at less
 * than `crease`. Large flat panels built from long thin triangles then shade flat instead of showing diagonal bands.
 */
function creasedNormals(source: THREE.BufferGeometry, crease: number) {
  const g = source.index ? source.toNonIndexed() : source.clone();
  const pos = g.attributes.position;
  const faces = pos.count / 3;
  const cross = new Float32Array(faces * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const around = new Map<string, number[]>();
  const key = (i: number) => `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
  for (let f = 0; f < faces; f++) {
    a.fromBufferAttribute(pos, 3 * f);
    b.fromBufferAttribute(pos, 3 * f + 1).sub(a);
    c.fromBufferAttribute(pos, 3 * f + 2).sub(a);
    b.cross(c).toArray(cross, 3 * f);
    for (let k = 0; k < 3; k++) {
      const id = key(3 * f + k);
      const list = around.get(id);
      if (list) list.push(f);
      else around.set(id, [f]);
    }
  }
  const unit = new Float32Array(cross.length);
  for (let f = 0; f < faces; f++) a.fromArray(cross, 3 * f).normalize().toArray(unit, 3 * f);
  const cos = Math.cos(crease);
  const normals = new Float32Array(pos.count * 3);
  const nf = new THREE.Vector3();
  const ng = new THREE.Vector3();
  const sum = new THREE.Vector3();
  for (let f = 0; f < faces; f++) {
    nf.fromArray(unit, 3 * f);
    for (let k = 0; k < 3; k++) {
      sum.set(0, 0, 0);
      for (const o of around.get(key(3 * f + k))!) {
        if (ng.fromArray(unit, 3 * o).dot(nf) >= cos) sum.add(ng.fromArray(cross, 3 * o));
      }
      (sum.lengthSq() > 0 ? sum.normalize() : sum.copy(nf)).toArray(normals, 3 * (3 * f + k));
    }
  }
  g.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  g.deleteAttribute("tangent");
  return g;
}

/** Floor of the model below the cargo floor and the inner walls at that height, in cargo coordinates. */
interface FloorFit {
  y: number;
  z0: number;
  z1: number;
}

function measureFloor(root: THREE.Object3D, L: number, W: number): FloorFit | null {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => o instanceof THREE.Mesh && meshes.push(o));
  const rc = new THREE.Raycaster();
  const cast = (from: THREE.Vector3, dir: THREE.Vector3) => {
    rc.set(from, dir);
    rc.far = 3;
    const hits: THREE.Intersection[] = [];
    for (const m of meshes) THREE.Mesh.prototype.raycast.call(m, rc, hits);
    return hits.length ? Math.min(...hits.map((h) => h.distance)) : null;
  };
  const ys = [0.25, 0.5, 0.75].map((f) => cast(new THREE.Vector3(L * f, 0.3, W / 2), new THREE.Vector3(0, -1, 0)));
  const drop = Math.min(...ys.map((d) => d ?? Infinity));
  if (!Number.isFinite(drop) || drop <= 0.3) return null;
  const y = 0.3 - drop;
  // Just above the cargo floor and in front of the wheel arches, where nothing but the walls is in the way.
  const at = new THREE.Vector3(Math.min(0.4, L * 0.15), 0.03, W / 2);
  const left = cast(at, new THREE.Vector3(0, 0, -1));
  const right = cast(at, new THREE.Vector3(0, 0, 1));
  return { y, z0: left == null ? 0 : W / 2 - left + 0.005, z1: right == null ? W : W / 2 + right - 0.005 };
}

interface Props {
  vehicle: Vehicle;
  model: VehicleModelRef;
  cutaway: boolean;
}

/**
 * Real vehicle model (GLB), fitted to the manufacturer's cargo dimensions. In cutaway mode the rear doors are hidden
 * and rectangular openings are cut into the side wall facing the camera (and the roof from above); the model itself
 * stays untouched.
 */
export function VehicleModel({ vehicle: v, model, cutaway }: Props) {
  const { scene } = useGLTF(assetUrl(model.src));
  const b = bodyOf(v);
  const L = v.lengthMm * MM;
  const W = v.widthMm * MM;
  const H = v.heightMm * MM;

  const uniforms = useMemo<CutUniforms>(
    () => ({
      uBxInv: { value: new THREE.Matrix4() },
      uBxMin: { value: Array.from({ length: OPENINGS }, () => new THREE.Vector3(1, 0, 0)) },
      uBxMax: { value: Array.from({ length: OPENINGS }, () => new THREE.Vector3()) },
      uClrMin: { value: new THREE.Vector3(1, 0, 0) },
      uClrMax: { value: new THREE.Vector3() },
    }),
    [],
  );
  uniforms.uClrMin.value.set(0.05, 0.03, 0.04);
  uniforms.uClrMax.value.set(L - 0.02, H - 0.03, W - 0.04);

  const { solid, rearDoors, transform, floor } = useMemo(() => {
    const solid = scene.clone(true);
    const materials = new Map<THREE.Material, THREE.Material>();
    const rules = (model.paint ?? []).map(([pattern, colour]) => ({ re: new RegExp(pattern, "i"), material: withCargoCut(paintMaterial(colour), uniforms) }));
    const normals = model.normals ? new RegExp(model.normals, "i") : null;
    const doors = model.rearDoors ? new RegExp(model.rearDoors, "i") : null;
    const clear = model.clearCargo ? new RegExp(model.clearCargo, "i") : null;
    const rearDoors: THREE.Mesh[] = [];
    solid.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.raycast = () => null;
      const name = `${o.parent?.name ?? ""}/${o.name}/${(o.material as THREE.Material).name ?? ""}`;
      if (doors?.test(name)) rearDoors.push(o);
      if (normals?.test(name)) o.geometry = creasedNormals(o.geometry, CREASE);
      const rule = rules.find((r) => r.re.test(name));
      if (rule) {
        o.material = rule.material;
        return;
      }
      const swap = (m: THREE.Material) => {
        let c = materials.get(m);
        if (!c) {
          c = withCargoCut(m.clone(), uniforms, !!clear?.test(`${name}/${m.name ?? ""}`));
          materials.set(m, c);
        }
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });

    const pivot = new THREE.Group();
    pivot.rotation.y = ROTATION[model.front];
    pivot.add(scene.clone(true));
    pivot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(pivot, true);
    const size = box.getSize(new THREE.Vector3());
    const span = model.cargoSpan;
    // With a cargo span, the model's cargo opening (bulkhead to rear doors) is fitted to the cargo length instead
    // of fitting the overall length; free models are rarely proportioned exactly like the real variant.
    const sx = span ? L / ((span[1] - span[0]) * size.x) : (b.lengthMm * MM) / size.x;
    const sy = model.fit === "box" ? (b.heightMm * MM) / size.y : sx;
    const scale = new THREE.Vector3(sx, sy, (sx + sy) / 2);
    const center = box.getCenter(new THREE.Vector3());
    const front = span ? -span[0] * size.x * sx : -b.cabMm * MM;
    const transform = {
      rotationY: ROTATION[model.front],
      scale,
      position: new THREE.Vector3(front - box.min.x * sx, -b.floorMm * MM - box.min.y * sy, W / 2 - center.z * scale.z),
      front,
      rear: front + size.x * sx,
    };

    const probe = new THREE.Group();
    probe.position.copy(transform.position);
    probe.scale.copy(scale);
    const turn = new THREE.Group();
    turn.rotation.y = transform.rotationY;
    probe.add(turn);
    turn.add(solid);
    probe.updateMatrixWorld(true);
    const floor = measureFloor(probe, L, W);
    turn.remove(solid);
    return { solid, rearDoors, transform, floor };
  }, [scene, uniforms, model.front, model.fit, model.cargoSpan, model.normals, model.rearDoors, model.clearCargo, model.paint, b.lengthMm, b.heightMm, b.cabMm, b.floorMm, L, W]);

  const root = useRef<THREE.Group>(null);
  const cam = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const g = root.current;
    if (!g) return;
    uniforms.uBxInv.value.copy(g.matrixWorld).invert();
    cam.copy(camera.position).applyMatrix4(uniforms.uBxInv.value);
    const [side, rear, roof] = uniforms.uBxMin.value.map((min, i) => ({ min, max: uniforms.uBxMax.value[i] }));
    for (const o of [side, rear, roof]) {
      o.min.set(1, 0, 0);
      o.max.set(0, 0, 0);
    }
    for (const m of rearDoors) m.visible = !cutaway;
    if (!cutaway) return;

    // Rear: hidden door parts leave a clean frame; the box only removes what is left inside the door opening.
    if (rearDoors.length) {
      rear.min.set(L - 0.03, -0.02, 0.1);
      rear.max.set(FAR, H - 0.05, W - 0.1);
    } else {
      rear.min.set(L - SHELL, 0.01, 0.1);
      rear.max.set(FAR, H - 0.12, W - 0.1);
    }

    const dx = cam.x - L / 2;
    const dz = cam.z - W / 2;
    const elevation = Math.atan2(cam.y - H / 2, Math.hypot(dx, dz));
    if (elevation > ROOF_ELEVATION) {
      roof.min.set(0.02, H - 0.1, -FAR);
      roof.max.set(FAR, FAR, FAR);
    }
    // One rectangle from the bulkhead past the vehicle end, so no corner post is left between side and rear.
    if (Math.abs(dz) > W / 2 && elevation < THREE.MathUtils.degToRad(75)) {
      const right = dz > 0;
      side.min.set(0.02, 0, right ? W - SHELL : -FAR);
      side.max.set(FAR, H - 0.1, right ? FAR : SHELL);
    }
  });

  const { front: xf, rear: xr } = transform;
  return (
    <group ref={root}>
      <group position={transform.position} scale={transform.scale}>
        <group rotation={[0, transform.rotationY, 0]}>
          <primitive object={solid} />
        </group>
      </group>
      {floor && floor.y < -0.01 && (
        <mesh position={[L / 2, (floor.y - 0.001) / 2, (floor.z0 + floor.z1) / 2]} material={FLOOR_EDGE} raycast={() => null}>
          <boxGeometry args={[L, -floor.y - 0.001, floor.z1 - floor.z0]} />
        </mesh>
      )}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(xr + xf) / 2, -b.floorMm * MM - 0.001, W / 2]} raycast={() => null}>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#1e2025" roughness={0.95} />
      </mesh>
      <ContactShadows position={[(xr + xf) / 2, -b.floorMm * MM + 0.002, W / 2]} scale={[xr - xf + 2, b.widthMm * MM + 2]} opacity={0.55} blur={2.4} far={2} resolution={512} />
    </group>
  );
}
