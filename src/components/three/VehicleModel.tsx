import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { bodyOf } from "../../data/catalog";
import { assetUrl } from "../../lib/assets";
import type { Vehicle, VehicleModelRef } from "../../types";
import { MM } from "./interaction";

const ROTATION: Record<VehicleModelRef["front"], number> = { "-x": 0, "+x": Math.PI, "+z": -Math.PI / 2, "-z": Math.PI / 2 };

/** Shared by all materials of one model; positions are in cargo coordinates (metres). */
interface CutUniforms {
  uBxInv: { value: THREE.Matrix4 };
  uBxCargo: { value: THREE.Vector3 };
  /** Sides currently facing the camera that are cut open: right, left, roof, rear. */
  uBxCut: { value: THREE.Vector4 };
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
// Everything inside the cargo space (seats, partition, interior trim) is removed because the conversion replaces it.
// In cutaway mode the body sides facing the camera are opened above the floor so the far walls stay visible.
const FRAGMENT_HEAD = /* glsl */ `
uniform vec3 uBxCargo;
uniform vec4 uBxCut;
varying vec3 vBxPos;
`;
const FRAGMENT_BODY = /* glsl */ `
{
  vec3 p = vBxPos;
  if (all(greaterThan(p, vec3(0.02, -0.04, 0.02))) && all(lessThan(p, uBxCargo - vec3(0.02)))) discard;
  if (p.x > -0.02 && p.y > 0.05) {
    if (uBxCut.x > 0.5 && p.z > uBxCargo.z - 0.02) discard;
    if (uBxCut.y > 0.5 && p.z < 0.02) discard;
    if (uBxCut.z > 0.5 && p.y > uBxCargo.y - 0.02) discard;
    if (uBxCut.w > 0.5 && p.x > uBxCargo.x - 0.02) discard;
  }
}
`;

function withCargoCut<M extends THREE.Material>(m: M, uniforms: CutUniforms): M {
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>\n${VERTEX_BODY}`);
    shader.fragmentShader = FRAGMENT_HEAD + shader.fragmentShader.replace("void main() {", `void main() {\n${FRAGMENT_BODY}`);
  };
  m.customProgramCacheKey = () => "bx-cargo-cut";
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

interface Props {
  vehicle: Vehicle;
  model: VehicleModelRef;
  cutaway: boolean;
}

/**
 * Real vehicle model (GLB), scaled to the manufacturer's dimensions and placed so the front bumper, ground and
 * centre line match the body data. The cargo interior of the model is emptied, and in cutaway mode the sides
 * facing the camera are opened so the user looks into the real van.
 */
export function VehicleModel({ vehicle: v, model, cutaway }: Props) {
  const { scene } = useGLTF(assetUrl(model.src));
  const b = bodyOf(v);
  const L = v.lengthMm * MM;
  const W = v.widthMm * MM;
  const H = v.heightMm * MM;

  const uniforms = useMemo<CutUniforms>(
    () => ({ uBxInv: { value: new THREE.Matrix4() }, uBxCargo: { value: new THREE.Vector3() }, uBxCut: { value: new THREE.Vector4() } }),
    [],
  );
  uniforms.uBxCargo.value.set(L, H, W);

  const { solid, transform } = useMemo(() => {
    const solid = scene.clone(true);
    const materials = new Map<THREE.Material, THREE.Material>();
    const rules = (model.paint ?? []).map(([pattern, colour]) => ({ re: new RegExp(pattern, "i"), material: withCargoCut(paintMaterial(colour), uniforms) }));
    solid.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.raycast = () => null;
      const name = `${o.parent?.name ?? ""}/${o.name}/${(o.material as THREE.Material).name ?? ""}`;
      const rule = rules.find((r) => r.re.test(name));
      if (rule) {
        o.material = rule.material;
        return;
      }
      const swap = (m: THREE.Material) => {
        let c = materials.get(m);
        if (!c) {
          c = withCargoCut(m.clone(), uniforms);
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
    const sx = ((b.lengthMm + (model.overhangMm ?? 0)) * MM) / size.x;
    const sy = model.fit === "box" ? (b.heightMm * MM) / size.y : sx;
    const scale = new THREE.Vector3(sx, sy, (sx + sy) / 2);
    const center = box.getCenter(new THREE.Vector3());
    const transform = {
      rotationY: ROTATION[model.front],
      scale,
      position: new THREE.Vector3(-b.cabMm * MM - box.min.x * scale.x, -b.floorMm * MM - box.min.y * scale.y, W / 2 - center.z * scale.z),
    };
    return { solid, transform };
  }, [scene, uniforms, model.front, model.fit, model.overhangMm, model.paint, b.lengthMm, b.heightMm, b.cabMm, b.floorMm, W]);

  const root = useRef<THREE.Group>(null);
  const cam = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const g = root.current;
    if (!g) return;
    uniforms.uBxInv.value.copy(g.matrixWorld).invert();
    cam.copy(camera.position).applyMatrix4(uniforms.uBxInv.value);
    const on = cutaway ? 1 : 0;
    uniforms.uBxCut.value.set(on * +(cam.z > W), on * +(cam.z < 0), on * +(cam.y > H), on * +(cam.x > L));
  });

  const xf = -b.cabMm * MM;
  const xr = (b.lengthMm - b.cabMm) * MM;
  return (
    <group ref={root}>
      <group position={transform.position} scale={transform.scale}>
        <group rotation={[0, transform.rotationY, 0]}>
          <primitive object={solid} />
        </group>
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(xr + xf) / 2, -b.floorMm * MM - 0.001, W / 2]} raycast={() => null}>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#1e2025" roughness={0.95} />
      </mesh>
      <ContactShadows position={[(xr + xf) / 2, -b.floorMm * MM + 0.002, W / 2]} scale={[xr - xf + 2, b.widthMm * MM + 2]} opacity={0.55} blur={2.4} far={2} resolution={512} />
    </group>
  );
}
