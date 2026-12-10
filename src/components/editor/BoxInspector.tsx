import type { ReactNode } from "react";
import { GRID, getModule } from "../../data/catalog";
import { useT } from "../../i18n/useT";
import { decorKindsFor } from "../../lib/bom";
import { blockOf, validateAll } from "../../lib/grid";
import { useStore, vehicleOf } from "../../store";
import { RotateIcon, TrashIcon } from "../icons";
import { ModuleIcon } from "./Palette";

export function BoxInspector({ id }: { id: string }) {
  const t = useT();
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
          <h3 className="font-semibold text-white">{t("palette.box", { dims: `${m.w * 20} × ${m.h * 20} × ${m.d * 20}` })}</h3>
          <p className="text-xs text-neutral-400">{t("inspector.position", { x: cm(b.x), z: cm(b.z), y: cm(b.y), side: t(`side.${box.rot}`) })}</p>
        </div>
        <button type="button" onClick={() => select(null)} className="rounded px-2 py-1 text-xs text-neutral-400 hover:bg-white/5 hover:text-white">
          {t("common.done")}
        </button>
      </div>

      {problem && <p className="rounded-md bg-red-500/10 px-3 py-2 text-xs text-red-300">{t("inspector.problem", { problem: t(`problem.${problem}`) })}</p>}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => rotateBox(box.id)} className="flex items-center justify-center gap-2 rounded-md bg-white/5 py-2 text-xs text-neutral-200 hover:bg-white/10">
          <RotateIcon /> {t("inspector.rotate")}
        </button>
        <button type="button" onClick={() => removeBox(box.id)} className="flex items-center justify-center gap-2 rounded-md bg-white/5 py-2 text-xs text-neutral-200 hover:bg-red-500/20 hover:text-red-200">
          <TrashIcon /> {t("inspector.remove")}
        </button>
      </div>

      <Group label={t("inspector.top")}>
        <Toggle active={!box.closed} onClick={() => updateBox(box.id, { closed: false })}>
          {t("inspector.perforated")}
        </Toggle>
        <Toggle active={box.closed} onClick={() => updateBox(box.id, { closed: true })}>
          {t("inspector.closed")}
        </Toggle>
      </Group>
      <Group label={t("inspector.front")}>
        <Toggle active={box.frontOpen} onClick={() => updateBox(box.id, { frontOpen: true })}>
          {t("inspector.open")}
        </Toggle>
        <Toggle active={!box.frontOpen} onClick={() => updateBox(box.id, { frontOpen: false })}>
          {t("inspector.withPanel")}
        </Toggle>
      </Group>
      <Group label={t("inspector.decor")}>
        {decorKindsFor(box.module).map((d) => (
          <Toggle key={d} active={box.decor === d} onClick={() => updateBox(box.id, { decor: d })}>
            {t(`decor.${d}`)}
          </Toggle>
        ))}
      </Group>
      <p className="text-xs text-neutral-500">{t("inspector.hint")}</p>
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
