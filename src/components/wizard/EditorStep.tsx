import { Suspense, lazy, useEffect, useState } from "react";
import { useStore } from "../../store";
import { Palette } from "../editor/Palette";
import { BoxInspector } from "../editor/BoxInspector";
import { BomPanel, SummaryBar } from "../editor/BomPanel";

const Scene = lazy(() => import("../three/Scene"));

/** True if the key event comes from a form field (also inside a Shadow DOM, where e.target is retargeted). */
function fromInput(e: KeyboardEvent) {
  const el = e.composedPath()[0] as HTMLElement | undefined;
  return !!el?.closest?.("input,select,textarea,[contenteditable]");
}

export function EditorStep() {
  const selectedId = useStore((s) => s.selectedId);
  const [bomOpen, setBomOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (fromInput(e)) return;
      const s = useStore.getState();
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === "z") {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if ((e.ctrlKey || e.metaKey) && key === "y") {
        e.preventDefault();
        s.redo();
      } else if (key === "r" && !e.ctrlKey && !e.metaKey) {
        if (s.tool) s.rotateTool();
        else if (s.selectedId) s.rotateBox(s.selectedId);
      } else if ((e.key === "Delete" || e.key === "Backspace") && s.selectedId) {
        e.preventDefault();
        s.removeBox(s.selectedId);
      } else if (e.key === "Escape") {
        s.setTool(null);
        s.select(null);
      } else if (s.selectedId && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const [dx, dz] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
        s.nudge(s.selectedId, dx, dz);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
      <aside className="bx-no-print order-2 shrink-0 border-t border-white/5 bg-[#1f2025] md:order-1 md:w-[300px] md:overflow-y-auto md:border-r md:border-t-0">
        {selectedId ? <BoxInspector id={selectedId} /> : <Palette />}
      </aside>

      <section className="order-1 flex min-w-0 flex-col md:order-2 md:min-h-0 md:flex-1">
        <div className="relative m-3 h-[58vh] shrink-0 overflow-hidden rounded-lg bg-[#232429] md:h-auto md:min-h-0 md:flex-1">
          <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-neutral-500">3D-Ansicht wird geladen …</div>}>
            <Scene />
          </Suspense>
        </div>
        <SummaryBar open={bomOpen} onToggle={() => setBomOpen((o) => !o)} />
      </section>

      {bomOpen && (
        <aside className="order-3 shrink-0 border-t border-white/5 bg-[#1f2025] md:w-[380px] md:border-l md:border-t-0">
          <BomPanel />
        </aside>
      )}
    </div>
  );
}
