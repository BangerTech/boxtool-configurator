import { create } from "zustand";
import { persist } from "zustand/middleware";
import { customVehicle, getVehicle } from "./data/catalog";
import { detectLang, translate, type Key, type Lang, type Vars } from "./i18n";
import { blockOf, dims, dropHeight, problemOf, clampToFloor, gridSize, settle } from "./lib/grid";
import { track } from "./lib/track";
import { applyPresets, getPreset, type PresetId } from "./presets";
import { newId } from "./presets/fill";
import type { SharedState } from "./lib/share";
import type { Box, ColorId, Rotation, Vehicle } from "./types";

/** Fahrzeug, Vorlage, Bauen, Prüfen, Teilen, Kaufen. */
export type Step = 1 | 2 | 3 | 4 | 5 | 6;
/** Starting point chosen in step 2: complete build matching the outdoor set, single assemblies, or an empty cargo space. */
export type Template = "complete" | "groups" | "empty";
type BoxPatch = Partial<Pick<Box, "closed" | "frontOpen" | "decor">>;

/** Server copy of the configuration (fixed short link). */
export interface CloudRef {
  id: string;
  /** Serialised state last written, to skip saves without changes. */
  saved: string | null;
}

interface Store {
  step: Step;
  lang: Lang;
  vehicleId: string;
  custom: Vehicle | null;
  template: Template;
  presets: PresetId[];
  color: ColorId;
  boxes: Box[];
  /** Vehicle + presets the current boxes were generated from; regenerate only when this changes. */
  appliedKey: string | null;
  selectedId: string | null;
  /** Module chosen in the palette; the next click on the floor places it. */
  tool: string | null;
  toolRot: Rotation;
  past: Box[][];
  future: Box[][];
  notice: string | null;
  /** Use the recommended outdoor set in the order when it is cheaper. */
  preferSet: boolean;
  /** Accessory roles the customer deselected in the buy step. */
  skipped: string[];
  /** Dimension overlay in the review step. */
  showMeasures: boolean;
  cloud: CloudRef | null;

  setStep(step: Step): void;
  setLang(lang: Lang): void;
  setPreferSet(v: boolean): void;
  setVehicle(id: string): void;
  setCustom(lengthMm: number, widthMm: number, heightMm: number, wheelWidthMm?: number): void;
  setTemplate(t: Template): void;
  togglePreset(id: PresetId): void;
  applySelection(): void;
  insertPreset(id: PresetId): void;
  setColor(color: ColorId): void;
  select(id: string | null): void;
  setTool(module: string | null): void;
  rotateTool(): void;
  addBox(module: string, x: number, z: number, rot: Rotation): boolean;
  moveBox(id: string, x: number, z: number): boolean;
  rotateBox(id: string): void;
  nudge(id: string, dx: number, dz: number): void;
  updateBox(id: string, patch: BoxPatch): void;
  updateAll(patch: BoxPatch): void;
  removeBox(id: string): void;
  clear(): void;
  undo(): void;
  redo(): void;
  toggleAccessory(role: string): void;
  setShowMeasures(v: boolean): void;
  setCloud(cloud: CloudRef | null): void;
  loadShared(s: SharedState, cloud?: CloudRef | null): void;
  say(text: string | null): void;
  sayKey(key: Key, vars?: Vars): void;
}

export const vehicleOf = (s: Pick<Store, "vehicleId" | "custom">) => getVehicle(s.vehicleId, s.custom);
export const keyOf = (s: Pick<Store, "vehicleId" | "custom" | "presets">) =>
  `${s.vehicleId}:${s.custom ? `${s.custom.lengthMm}x${s.custom.widthMm}x${s.custom.heightMm}` : ""}|${[...s.presets].sort().join(",")}`;

/** Assemblies of the complete build per vehicle class (the boxxtool proposals behind the outdoor sets). */
export function completeBuild(v: Vehicle): PresetId[] {
  if (v.category === "hochdachkombi") return ["bed", "table"];
  const all: PresetId[] = ["bed", "kitchen", "highboard", "sideboard"];
  for (let n = all.length; n > 0; n--) {
    const pick = all.slice(0, n);
    if (!applyPresets(v, pick).failed.length) return pick;
  }
  return [];
}

export const useStore = create<Store>()(
  persist(
    (set, get) => {
      const t = (key: Key, vars?: Vars) => translate(get().lang, key, vars);
      const commit = (boxes: Box[], extra: Partial<Store> = {}) => {
        const { boxes: prev, past } = get();
        set({ boxes, past: [...past.slice(-79), prev], future: [], ...extra });
      };

      /** Places `box` at its gravity height among the other boxes, or explains why it does not fit. */
      const tryPlace = (others: Box[], box: Box): Box[] | string => {
        const v = vehicleOf(get());
        const settled = settle(v, others);
        const blocks = settled.map(blockOf);
        const block = blockOf(box);
        const y = dropHeight(v, blocks, block);
        const problem = problemOf(v, blocks, { ...block, y });
        if (problem) return t("notice.boxProblem", { problem: t(`problem.${problem}`) });
        return settle(v, [...settled, { ...box, y }]);
      };

      return {
        step: 1,
        lang: detectLang(),
        vehicleId: "vw-t61-kr",
        custom: null,
        template: "complete",
        presets: completeBuild(getVehicle("vw-t61-kr")),
        color: "anthrazit",
        boxes: [],
        appliedKey: null,
        selectedId: null,
        tool: null,
        toolRot: 0,
        past: [],
        future: [],
        notice: null,
        preferSet: true,
        skipped: [],
        showMeasures: true,
        cloud: null,

        setStep(step) {
          const s = get();
          if (s.step === 1 && step > 1) {
            const v = vehicleOf(s);
            if (v.id === "custom") track("fahrzeug_eigene_masse", { laenge_mm: v.lengthMm, breite_mm: v.widthMm, hoehe_mm: v.heightMm });
            else track("fahrzeug_gewaehlt", { fahrzeug: v.id });
          }
          set({ step, tool: null, selectedId: null });
        },
        setLang: (lang) => set({ lang }),
        setPreferSet: (preferSet) => set({ preferSet }),
        setVehicle: (vehicleId) => set({ vehicleId, presets: get().template === "complete" ? completeBuild(getVehicle(vehicleId)) : get().presets }),
        setCustom(l, w, h, wheel) {
          const custom = customVehicle(l, w, h, wheel);
          set({ vehicleId: "custom", custom, presets: get().template === "complete" ? completeBuild(custom) : get().presets });
        },
        setTemplate(template) {
          const v = vehicleOf(get());
          set({ template, presets: template === "complete" ? completeBuild(v) : template === "empty" ? [] : get().presets.length ? get().presets : ["bed"] });
        },
        togglePreset(id) {
          const { presets } = get();
          set({ template: "groups", presets: presets.includes(id) ? presets.filter((p) => p !== id) : [...presets, id] });
        },

        applySelection() {
          const s = get();
          const key = keyOf(s);
          if (key === s.appliedKey) {
            // Same vehicle and template: keep manual edits.
            set({ step: 3 });
            return;
          }
          const v = vehicleOf(s);
          const { boxes, failed } = applyPresets(v, s.presets);
          if (s.presets.length) track("vorlage_geladen", { vorlage: s.template === "complete" ? `komplett-${v.setId}` : s.presets.join("+"), fahrzeug: v.id });
          commit(boxes, {
            step: 3,
            appliedKey: key,
            selectedId: null,
            tool: null,
            notice: failed.length ? t("notice.presetFailed", { list: failed.map((f) => t(`preset.${f}.label`)).join(", ") }) : null,
          });
        },

        insertPreset(id) {
          const s = get();
          const v = vehicleOf(s);
          const { nx, ny, nz } = gridSize(v);
          const added = getPreset(id).generate({ v, existing: s.boxes, selected: [id], nx, ny, nz });
          if (!added?.length) {
            set({ notice: t("notice.noRoomFor", { name: t(`preset.${id}.label`) }) });
            return;
          }
          track("vorlage_geladen", { vorlage: id, fahrzeug: v.id });
          commit(settle(v, [...s.boxes, ...added]), { notice: t("notice.inserted", { name: t(`preset.${id}.label`), n: added.length }), selectedId: null, tool: null });
        },

        setColor: (color) => set({ color }),
        select: (selectedId) => set({ selectedId, tool: selectedId ? null : get().tool }),
        setTool: (tool) => set({ tool, selectedId: null }),
        rotateTool: () => set({ toolRot: ((get().toolRot + 1) % 4) as Rotation }),

        addBox(module, x, z, rot) {
          const box: Box = { id: newId(), module, x, y: 0, z, rot, closed: false, frontOpen: true, decor: "none" };
          const result = tryPlace(get().boxes, box);
          if (typeof result === "string") {
            set({ notice: result });
            return false;
          }
          commit(result, { notice: null });
          return true;
        },

        moveBox(id, x, z) {
          const { boxes } = get();
          const box = boxes.find((b) => b.id === id);
          if (!box || (box.x === x && box.z === z)) return false;
          const result = tryPlace(
            boxes.filter((b) => b.id !== id),
            { ...box, x, z },
          );
          if (typeof result === "string") {
            set({ notice: result });
            return false;
          }
          commit(result, { notice: null });
          return true;
        },

        rotateBox(id) {
          const { boxes } = get();
          const box = boxes.find((b) => b.id === id);
          if (!box) return;
          const rot = ((box.rot + 1) % 4) as Rotation;
          const d = dims(box.module, rot);
          const pos = clampToFloor(vehicleOf(get()), box.x, box.z, d.dx, d.dz);
          const result = tryPlace(
            boxes.filter((b) => b.id !== id),
            { ...box, ...pos, rot },
          );
          if (typeof result === "string") set({ notice: t("notice.rotateFailed", { reason: result }) });
          else commit(result, { notice: null });
        },

        nudge(id, dx, dz) {
          const box = get().boxes.find((b) => b.id === id);
          if (box) get().moveBox(id, box.x + dx, box.z + dz);
        },

        updateBox(id, patch) {
          commit(get().boxes.map((b) => (b.id === id ? { ...b, ...patch } : b)));
        },
        updateAll(patch) {
          commit(get().boxes.map((b) => ({ ...b, ...patch })));
        },

        removeBox(id) {
          const { boxes, selectedId } = get();
          commit(
            settle(
              vehicleOf(get()),
              boxes.filter((b) => b.id !== id),
            ),
            { selectedId: selectedId === id ? null : selectedId },
          );
        },

        clear: () => commit([], { selectedId: null }),

        undo() {
          const { past, boxes, future } = get();
          if (!past.length) return;
          set({ boxes: past[past.length - 1], past: past.slice(0, -1), future: [boxes, ...future], selectedId: null });
        },
        redo() {
          const { past, boxes, future } = get();
          if (!future.length) return;
          set({ boxes: future[0], future: future.slice(1), past: [...past, boxes], selectedId: null });
        },

        toggleAccessory(role) {
          const { skipped } = get();
          set({ skipped: skipped.includes(role) ? skipped.filter((r) => r !== role) : [...skipped, role] });
        },
        setShowMeasures: (showMeasures) => set({ showMeasures }),
        setCloud: (cloud) => set({ cloud }),

        loadShared(s, cloud = null) {
          const next = { vehicleId: s.vehicleId, custom: s.custom, presets: s.presets };
          commit(s.boxes, {
            ...next,
            color: s.color,
            step: 3,
            appliedKey: keyOf(next),
            selectedId: null,
            tool: null,
            cloud,
            notice: t("notice.sharedLoaded"),
          });
        },
        say: (notice) => set({ notice }),
        sayKey: (key, vars) => set({ notice: t(key, vars) }),
      };
    },
    {
      name: "boxxtool-configurator",
      version: 2,
      migrate: (persisted) => {
        const s = persisted as Partial<Store> & { step?: number };
        // Version 1 had three steps (vehicle, modules, editor).
        return { ...s, step: s.step === 3 ? 3 : s.step === 2 ? 2 : 1 } as Store;
      },
      partialize: (s) => ({
        step: s.step,
        lang: s.lang,
        vehicleId: s.vehicleId,
        custom: s.custom,
        template: s.template,
        presets: s.presets,
        color: s.color,
        boxes: s.boxes,
        appliedKey: s.appliedKey,
        preferSet: s.preferSet,
        skipped: s.skipped,
        showMeasures: s.showMeasures,
        cloud: s.cloud,
      }),
    },
  ),
);
