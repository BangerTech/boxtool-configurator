import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GRID } from "../../data/catalog";
import { useStore } from "../../store";
import type { Vehicle } from "../../types";
import { GhostBox } from "./BoxModule";
import { drag, floorPointMm, ghostAtCell, useInteraction } from "./interaction";

const DRAG_THRESHOLD_PX = 4;

/** Moves an existing box with the pointer (window listeners, so leaving the canvas mid-drag is fine) and draws the ghost. */
export function DragController({ vehicle }: { vehicle: Vehicle }) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const ghost = useInteraction((s) => s.ghost);

  useEffect(() => {
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const onMove = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      if (!d.active) {
        if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < DRAG_THRESHOLD_PX) return;
        d.active = true;
        useInteraction.setState({ dragId: d.id });
        gl.domElement.style.cursor = "grabbing";
      }
      const rect = gl.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const p = floorPointMm(raycaster.ray, vehicle);
      const box = useStore.getState().boxes.find((b) => b.id === d.id);
      if (!p || !box) return;
      const cellX = Math.round((p.x - d.offX) / GRID);
      const cellZ = Math.round((p.z - d.offZ) / GRID);
      useInteraction.setState({ ghost: ghostAtCell(vehicle, d.others, box.module, box.rot, cellX, cellZ) });
    };

    const onUp = () => {
      const d = drag.current;
      if (!d) return;
      const g = useInteraction.getState().ghost;
      if (d.active && g) {
        if (g.valid) useStore.getState().moveBox(d.id, g.x, g.z);
        else useStore.getState().say("Hier ist kein Platz für die Box.");
      }
      drag.current = null;
      useInteraction.setState({ ghost: null, dragId: null });
      if (controls) controls.enabled = true;
      gl.domElement.style.cursor = "";
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [camera, gl, controls, vehicle]);

  return ghost ? <GhostBox block={ghost} rot={ghost.rot} valid={ghost.valid} /> : null;
}
