import { create } from "zustand";
import { persist } from "zustand/middleware";
import { customVehicle, getVehicle } from "./data/catalog";
import { blockOf, dims, dropHeight, problemOf, PROBLEM_TEXT, clampToFloor, settle } from "./lib/grid";
import { applyPresets, getPreset, type PresetId } from "./presets";
import { newId } from "./presets/fill";
import type { SharedState } from "./lib/share";
import type { Box, ColorId, Rotation, Vehicle } from "./types";

export type Step = 1 | 2 | 3;
type BoxPatch = Partial<Pick<Box, "closed" | "frontOpen" | "decor">>;

interface Store {
  step: Step;
  vehicleId: string;
  custom: Vehicle | null;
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

  setStep(step: Step): void;
  setPreferSet(v: boolean): void;
  setVehicle(id: string): void;
  setCustom(lengthMm: number, widthMm: number, heightMm: number, wheelWidthMm?: number): void;
  togglePreset(id: PresetId): void;
  clearPresets(): void;
  applySelection(): void;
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
  loadShared(s: SharedState): void;
  say(text: string | null): void;
}

export const vehicleOf = (s: Pick<Store, "vehicleId" | "custom">) => getVehicle(s.vehicleId, s.custom);
export const keyOf = (s: Pick<Store, "vehicleId" | "custom" | "presets">) =>
  `${s.vehicleId}:${s.custom ? `${s.custom.lengthMm}x${s.custom.widthMm}x${s.custom.heightMm}` : ""}|${[...s.presets].sort().join(",")}`;

export const useStore = create<Store>()(
  persist(
    (set, get) => {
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
        if (problem) return `Box ${PROBLEM_TEXT[problem]}.`;
        return settle(v, [...settled, { ...box, y }]);
      };

      return {
        step: 1,
        vehicleId: "mercedes-sprinter-l2h2",
        custom: null,
        presets: [],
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

        setStep: (step) => set({ step, tool: null }),
        setPreferSet: (preferSet) => set({ preferSet }),
        setVehicle: (vehicleId) => set({ vehicleId }),
        setCustom(l, w, h, wheel) {
          set({ vehicleId: "custom", custom: customVehicle(l, w, h, wheel) });
        },
        togglePreset(id) {
          const { presets } = get();
          set({ presets: presets.includes(id) ? presets.filter((p) => p !== id) : [...presets, id] });
        },
        clearPresets: () => set({ presets: [] }),

        applySelection() {
          const s = get();
          const key = keyOf(s);
          if (key === s.appliedKey) {
            // Same vehicle and modules: keep manual edits.
            set({ step: 3 });
            return;
          }
          const v = vehicleOf(s);
          const { boxes, failed } = applyPresets(v, s.presets);
          commit(boxes, {
            step: 3,
            appliedKey: key,
            selectedId: null,
            tool: null,
            notice: failed.length ? `Passt nicht in dieses Fahrzeug: ${failed.map((f) => getPreset(f).label).join(", ")}` : null,
          });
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
          if (typeof result === "string") set({ notice: `Drehen nicht möglich: ${result}` });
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

        loadShared(s) {
          const next = { vehicleId: s.vehicleId, custom: s.custom, presets: s.presets };
          commit(s.boxes, { ...next, color: s.color, step: 3, appliedKey: keyOf(next), selectedId: null, tool: null, notice: "Geteilte Konfiguration geladen." });
        },
        say: (notice) => set({ notice }),
      };
    },
    {
      name: "boxxtool-configurator",
      version: 1,
      partialize: (s) => ({
        step: s.step,
        vehicleId: s.vehicleId,
        custom: s.custom,
        presets: s.presets,
        color: s.color,
        boxes: s.boxes,
        appliedKey: s.appliedKey,
        preferSet: s.preferSet,
      }),
    },
  ),
);
