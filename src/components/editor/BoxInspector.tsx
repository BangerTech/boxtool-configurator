import type { ReactNode } from "react";
import { GRID, getModule } from "../../data/catalog";
import { blockOf, PROBLEM_TEXT, validateAll } from "../../lib/grid";
import { useStore, vehicleOf } from "../../store";
import type { DecorKind } from "../../types";
import { RotateIcon, TrashIcon } from "../icons";
import { ModuleIcon } from "./Palette";

const FRONT = ["Schiebetür-Seite", "Hecktüren", "linke Wand", "Fahrerhaus"];

export function BoxInspector({ id }: { id: string }) {
  const state = useStore();
  const box = state.boxes.find((b) => b.id === id);
  const { rotateBox, removeBox, updateBox, select } = useStore.getState();
  if (!box) return null;
  const m = getModule(box.module);
  const b = blockOf(box);
  const problem = validateAll(vehicleOf(state), state.boxes).get(box.id);
  const cm = (cells: number) => (cells * GRID) / 10;

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-start gap-3">
        <ModuleIcon m={m} className="h-12 w-14 shrink-0" />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-white">{m.label} cm</h3>
          <p className="text-xs text-neutral-400">
            Position {cm(b.x)} / {cm(b.z)} cm, Höhe {cm(b.y)} cm · Öffnung Richtung {FRONT[box.rot]}
          </p>
        </div>
        <button type="button" onClick={() => select(null)} className="rounded px-2 py-1 text-xs text-neutral-400 hover:bg-white/5 hover:text-white">
          Fertig
        </button>
      </div>

      {problem && <p className="rounded-md bg-red-500/10 px-3 py-2 text-xs text-red-300">Diese Box {PROBLEM_TEXT[problem]}.</p>}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => rotateBox(box.id)} className="flex items-center justify-center gap-2 rounded-md bg-white/5 py-2 text-xs text-neutral-200 hover:bg-white/10">
          <RotateIcon /> Drehen (R)
        </button>
        <button type="button" onClick={() => removeBox(box.id)} className="flex items-center justify-center gap-2 rounded-md bg-white/5 py-2 text-xs text-neutral-200 hover:bg-red-500/20 hover:text-red-200">
          <TrashIcon /> Entfernen (Entf)
        </button>
      </div>

      <Group label="Oberseite">
        <Toggle active={!box.closed} onClick={() => updateBox(box.id, { closed: false })}>
          Gelocht
        </Toggle>
        <Toggle active={box.closed} onClick={() => updateBox(box.id, { closed: true })}>
          Geschlossen (C-Paneel)
        </Toggle>
      </Group>
      <Group label="Front">
        <Toggle active={box.frontOpen} onClick={() => updateBox(box.id, { frontOpen: true })}>
          Offen
        </Toggle>
        <Toggle active={!box.frontOpen} onClick={() => updateBox(box.id, { frontOpen: false })}>
          Mit Paneel
        </Toggle>
      </Group>
      <Group label="Dekorelement auf der Front">
        {(["none", "oak", "diy"] as DecorKind[]).map((d) => (
          <Toggle key={d} active={box.decor === d} onClick={() => updateBox(box.id, { decor: d })}>
            {d === "none" ? "Keins" : d === "oak" ? "Eiche" : "DIY"}
          </Toggle>
        ))}
      </Group>
      <p className="text-xs text-neutral-500">Ziehen verschiebt die Box im Raster, Pfeiltasten schieben sie um 20 cm.</p>
    </div>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-xs text-neutral-400">{label}</div>
      <div className="flex gap-1 rounded-md bg-[#2a2c33] p-1">{children}</div>
    </div>
  );
}

function Toggle({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex-1 rounded px-2 py-1.5 text-xs ${active ? "bg-accent text-[#0f1f1e]" : "text-neutral-300 hover:text-white"}`}
    >
      {children}
    </button>
  );
}
