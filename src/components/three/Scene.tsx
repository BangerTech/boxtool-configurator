import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { COLORS, GRID, bodyOf, colorHex as boxColorHex } from "../../data/catalog";
import { blockOf, validateAll } from "../../lib/grid";
import { useStore, vehicleOf } from "../../store";
import type { Box, Vehicle } from "../../types";
import { BoxModule } from "./BoxModule";
import { CargoSpace } from "./CargoSpace";
import { DragController } from "./DragController";
import { Knuckles } from "./Knuckles";
import { MM, beginDrag, drag, ghostAt, useInteraction } from "./interaction";
import { sceneCanvas, scenePreview } from "./sceneCanvas";
import { previewOf } from "../../lib/cloud";
import { VehicleBody } from "./VehicleBody";
import { VehicleModel } from "./VehicleModel";
import { Measures } from "./Measures";
import { LOCALE } from "../../i18n";
import { useT } from "../../i18n/useT";
import { measureAisle } from "../../lib/measure";

const FOV = 35;
type View = "angle" | "top" | "side" | "rear" | "outside";
const VIEWS: View[] = ["angle", "top", "side", "rear", "outside"];

/** Camera position and look-at point per view, in scene coordinates (cargo space centred at the origin). */
function viewOf(view: View, v: Vehicle): { position: THREE.Vector3; target: THREE.Vector3 } {
  const b = bodyOf(v);
  const L = v.lengthMm * MM;
  const W = v.widthMm * MM;
  const H = v.heightMm * MM;
  const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const dist = (Math.max((L + b.lengthMm * MM) / 2, W * 1.3, H) * 0.62) / tan;
  const cargo = new THREE.Vector3(0, H * 0.35, 0);
  // A slight tilt towards +z fixes the orbit azimuth, so the vehicle lies horizontally with the cab on the left.
  if (view === "top") return { position: new THREE.Vector3(0, dist * 1.05, dist * 0.03), target: cargo };
  if (view === "side") {
    const cx = ((b.lengthMm - 2 * b.cabMm) / 2) * MM - L / 2;
    const d = (b.lengthMm * MM * 0.45) / tan;
    return { position: new THREE.Vector3(cx, H / 2 + d * 0.08, d), target: new THREE.Vector3(cx, H * 0.4, 0) };
  }
  if (view === "rear") return { position: new THREE.Vector3(dist * 0.8, H / 2 + dist * 0.12, 0), target: cargo };
  if (view === "outside") {
    const cx = ((-b.cabMm + (b.lengthMm - b.cabMm)) / 2) * MM - L / 2;
    const d = ((b.lengthMm * MM) * 0.62) / tan;
    return {
      position: new THREE.Vector3(cx - d * 0.62, H * 0.45 + d * 0.12, -d * 0.62),
      target: new THREE.Vector3(cx, (b.heightMm / 2 - b.floorMm) * MM, 0),
    };
  }
  return { position: new THREE.Vector3(dist * 0.5, H / 2 + dist * 0.55, dist * 0.72), target: cargo };
}

/**
 * 3D editor; with `review` the same view without editing plus the dimension overlay, with `preview` a read-only
 * turntable of the given boxes (template step).
 */
export default function Scene({ preview, review }: { preview?: Box[]; review?: boolean }) {
  const state = useStore();
  const t = useT();
  const { selectedId, tool, color } = state;
  const boxes = preview ?? state.boxes;
  const interactive = !preview;
  const editable = interactive && !review;
  const aisle = useMemo(() => (review && state.showMeasures ? measureAisle(vehicleOf(state), boxes) : null), [review, state.showMeasures, state.vehicleId, state.custom, boxes]);
  const mm = (n: number) => `${n.toLocaleString(LOCALE[state.lang])} mm`;

  useEffect(() => {
    if (!interactive) return;
    return () => {
      scenePreview.current = previewOf(sceneCanvas.current) ?? scenePreview.current;
      sceneCanvas.current = null;
    };
  }, [interactive]);
  const vehicle = vehicleOf(state);
  const colorHex = COLORS.find((c) => c.id === color)?.hex ?? COLORS[0].hex;
  const invalid = useMemo(() => (editable ? validateAll(vehicle, boxes) : new Map()), [editable, vehicle, boxes]);
  const dragId = useInteraction((s) => s.dragId);
  const [view, setView] = useState<View>("angle");
  const [viewTick, setViewTick] = useState(0);
  const lastPoint = useRef<{ x: number; z: number } | null>(null);
  const L = vehicle.lengthMm;
  const W = vehicle.widthMm;
  const visibleBoxes = useMemo(() => boxes.filter((b) => b.id !== dragId), [boxes, dragId]);

  const updateToolGhost = (p: { x: number; z: number } | null) => {
    lastPoint.current = p;
    const s = useStore.getState();
    if (!s.tool || !p || drag.current) return;
    useInteraction.setState({ ghost: ghostAt(vehicle, s.boxes.map(blockOf), s.tool, s.toolRot, p.x, p.z) });
  };

  useEffect(() => {
    if (!editable) return;
    if (tool) updateToolGhost(lastPoint.current);
    else if (!drag.current) useInteraction.setState({ ghost: null });
  }, [editable, tool, state.toolRot, state.boxes]);

  /** Floor point (mm) under the pointer; on a box side face it moves half a cell outwards so the ghost goes next to the box. */
  const pointOf = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    let x = e.point.x / MM + L / 2;
    let z = e.point.z / MM + W / 2;
    const n = e.face?.normal;
    if (n && Math.abs(n.y) < 0.5) {
      x += n.x * (GRID / 2);
      z += n.z * (GRID / 2);
    }
    return { x, z };
  };

  const onToolMove = (e: ThreeEvent<PointerEvent>) => {
    if (!useStore.getState().tool) return;
    e.stopPropagation();
    updateToolGhost(pointOf(e));
  };

  const onToolClick = (e: ThreeEvent<MouseEvent>) => {
    const s = useStore.getState();
    if (!s.tool) {
      if (e.object.name === "box") e.stopPropagation();
      else s.select(null);
      return;
    }
    e.stopPropagation();
    if (e.delta > 5) return;
    updateToolGhost(pointOf(e));
    const g = useInteraction.getState().ghost;
    if (g?.valid) s.addBox(s.tool, g.x, g.z, s.toolRot);
    else s.sayKey("notice.noRoomHere");
  };

  const initial = viewOf("angle", vehicle);
  const start = interactive ? initial.position : initial.position.clone().sub(initial.target).multiplyScalar(0.72).add(initial.target);

  return (
    <div
      className="relative h-full w-full"
      onPointerLeave={() => {
        if (editable && !drag.current) useInteraction.setState({ ghost: null });
      }}
    >
      {interactive && (
        <div className="bx-no-print absolute left-1/2 top-3 z-20 flex -translate-x-1/2 gap-1 rounded-md bg-[#2a2c33]/90 p-1 text-xs backdrop-blur">
          {VIEWS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setView(id);
                setViewTick((t) => t + 1);
              }}
              className={`rounded px-2.5 py-1.5 sm:px-3 ${view === id ? "bg-white/10 text-white" : "text-neutral-400 hover:text-white"}`}
            >
              {t(`view.${id}`)}
            </button>
          ))}
        </div>
      )}

      <Canvas
        key={vehicle.id + vehicle.lengthMm}
        dpr={[1, 2]}
        camera={{ position: [start.x, start.y, start.z], fov: FOV, near: 0.05, far: 120 }}
        gl={{ antialias: true, preserveDrawingBuffer: interactive }}
        onCreated={({ gl }) => {
          gl.localClippingEnabled = true;
          if (interactive) sceneCanvas.current = gl.domElement;
        }}
        onPointerMissed={() => editable && !useStore.getState().tool && useStore.getState().select(null)}
      >
        <color attach="background" args={["#1c1d22"]} />
        <ambientLight intensity={0.5} />
        <directionalLight position={[4, 7, 5]} intensity={1.1} />
        <directionalLight position={[-5, 4, -3]} intensity={0.35} />
        <Environment resolution={256}>
          <Lightformer form="rect" intensity={1.8} position={[0, 7, 2]} scale={[12, 5, 1]} />
          <Lightformer form="rect" intensity={0.9} position={[-8, 2, 3]} scale={[5, 6, 1]} />
          <Lightformer form="rect" intensity={0.6} position={[8, 2, -3]} scale={[5, 6, 1]} />
        </Environment>

        <group position={[(-L / 2) * MM, 0, (-W / 2) * MM]}>
          {vehicle.model ? (
            <ModelBoundary key={vehicle.model.src} fallback={<VehicleBody vehicle={vehicle} cutaway={view !== "outside"} />}>
              <Suspense fallback={<VehicleBody vehicle={vehicle} cutaway={view !== "outside"} />}>
                <VehicleModel vehicle={vehicle} model={vehicle.model} cutaway={view !== "outside"} />
              </Suspense>
            </ModelBoundary>
          ) : (
            <VehicleBody vehicle={vehicle} cutaway={view !== "outside"} />
          )}
          <CargoSpace vehicle={vehicle} walls={!vehicle.model && view !== "outside"} onFloorMove={editable ? onToolMove : undefined} onFloorClick={editable ? onToolClick : undefined} />
          {visibleBoxes.map((b) => (
            <BoxModule
              key={b.id}
              box={b}
              colorHex={b.color ? boxColorHex(b.color) : colorHex}
              selected={editable && b.id === selectedId}
              invalid={invalid.has(b.id)}
              onPointerMove={editable ? onToolMove : undefined}
              onClick={editable ? onToolClick : undefined}
              onPointerDown={
                editable
                  ? (e) => {
                      const s = useStore.getState();
                      if (s.tool || e.button !== 0) return;
                      e.stopPropagation();
                      s.select(b.id);
                      beginDrag(b, s.boxes, vehicle, e.ray, e.nativeEvent.clientX, e.nativeEvent.clientY);
                      if (orbit.current) orbit.current.enabled = false;
                    }
                  : undefined
              }
            />
          ))}
          <Knuckles boxes={visibleBoxes} colorHex={colorHex} />
          {editable && <DragController vehicle={vehicle} />}
          {aisle && <Measures aisle={aisle} labels={{ width: t("measure.width", { mm: mm(aisle.widthMm) }), length: t("measure.length", { mm: mm(aisle.lengthMm) }), headroom: t("measure.headroom", { mm: mm(aisle.headroomMm) }) }} />}
        </group>

        <CameraRig view={view} tick={viewTick} vehicle={vehicle} turntable={!interactive} />
      </Canvas>

      {editable && tool && (
        <div className="bx-no-print pointer-events-none absolute bottom-3 left-1/2 max-w-[90%] -translate-x-1/2 rounded-md bg-[#2a2c33]/90 px-3 py-1.5 text-center text-xs text-neutral-300">
          {t("editor.toolHint")}
        </div>
      )}
    </div>
  );
}

/** Falls back to the procedural body when a vehicle model is missing or broken. */
class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn("[boxxtool] vehicle model failed to load", error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Orbit controls of the editor, shared with the box handlers so dragging a box does not rotate the camera. */
const orbit: { current: OrbitControlsImpl | null } = { current: null };

function CameraRig({ view, tick, vehicle, turntable }: { view: View; tick: number; vehicle: Vehicle; turntable: boolean }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera);
  const goal = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const initialTarget = useMemo(() => viewOf("angle", vehicle).target, [vehicle]);

  useEffect(() => {
    if (!turntable) orbit.current = controls.current;
  });

  useEffect(() => {
    if (tick === 0) return;
    goal.current = viewOf(view, vehicle);
  }, [tick, view, vehicle]);

  useFrame(() => {
    const c = controls.current;
    if (!goal.current || !c) return;
    camera.position.lerp(goal.current.position, 0.14);
    c.target.lerp(goal.current.target, 0.14);
    c.update();
    if (camera.position.distanceTo(goal.current.position) < 0.002) goal.current = null;
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={initialTarget}
      enableDamping
      enableZoom={!turntable}
      autoRotate={turntable}
      autoRotateSpeed={0.8}
      minDistance={0.8}
      maxDistance={viewOf("top", vehicle).position.y * 2}
      maxPolarAngle={Math.PI * 0.49}
      onStart={() => (goal.current = null)}
    />
  );
}
