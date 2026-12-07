import { useEffect } from "react";
import { useStore, type Step } from "./store";
import { useShop } from "./commerce/shopStore";
import type { ShopConfig } from "./commerce/types";
import { customVehicle } from "./data/catalog";
import { decodeShare, readShareFromLocation } from "./lib/share";
import { VehicleStep } from "./components/wizard/VehicleStep";
import { ModuleStep } from "./components/wizard/ModuleStep";
import { EditorStep } from "./components/wizard/EditorStep";
import { CheckIcon, RedoIcon, UndoIcon } from "./components/icons";

const STEPS: { id: Step; label: string }[] = [
  { id: 1, label: "Fahrzeug" },
  { id: 2, label: "Module" },
  { id: 3, label: "Gestalten" },
];

export default function App({ config }: { config: ShopConfig }) {
  const step = useStore((s) => s.step);
  const notice = useStore((s) => s.notice);

  useEffect(() => {
    useShop.getState().init(config);
  }, [config]);

  useEffect(() => {
    const code = readShareFromLocation();
    const shared = code ? decodeShare(code, customVehicle) : null;
    if (shared) useStore.getState().loadShared(shared);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => useStore.getState().say(null), 4500);
    return () => clearTimeout(t);
  }, [notice]);

  return (
    <div className="bx-root relative flex h-full min-h-[600px] flex-col bg-[#1c1d22] text-neutral-200">
      <Header step={step} />
      <div className="flex min-h-0 flex-1 flex-col">
        {step === 1 && <VehicleStep />}
        {step === 2 && <ModuleStep />}
        {step === 3 && <EditorStep />}
      </div>
      {notice && (
        <div
          className="absolute bottom-24 left-1/2 z-50 max-w-[90%] -translate-x-1/2 rounded-md bg-[#33353d] px-4 py-2 text-sm text-white shadow-lg"
          onClick={() => useStore.getState().say(null)}
          role="status"
        >
          {notice}
        </div>
      )}
    </div>
  );
}

function Header({ step }: { step: Step }) {
  const { past, future, appliedKey } = useStore();
  const { setStep, undo, redo } = useStore.getState();
  const reachable = (s: Step) => s <= 2 || appliedKey != null;

  return (
    <header className="bx-no-print relative flex h-14 shrink-0 items-center justify-center border-b border-white/5 px-3">
      <div className="absolute left-4 hidden items-baseline gap-2 sm:flex">
        <span className="text-base font-bold tracking-tight text-white">boxxtool</span>
        <span className="text-xs text-neutral-400">Camper Configurator</span>
      </div>
      <nav className="flex items-center gap-1 sm:gap-2" aria-label="Schritte">
        {STEPS.map((s, i) => {
          const done = s.id < step;
          const active = s.id === step;
          return (
            <div key={s.id} className="flex items-center gap-1 sm:gap-2">
              {i > 0 && <div className={`h-px w-4 sm:w-8 ${done || active ? "bg-accent" : "bg-white/10"}`} />}
              <button
                type="button"
                disabled={!reachable(s.id)}
                onClick={() => setStep(s.id)}
                aria-current={active ? "step" : undefined}
                className={`flex items-center gap-2 rounded-full px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-40 ${
                  active ? "bg-accent/15 text-white" : "text-neutral-400 hover:text-white"
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                    active ? "bg-accent text-[#10201f]" : done ? "bg-accent/30 text-white" : "bg-white/10"
                  }`}
                >
                  {done ? <CheckIcon className="h-3 w-3" /> : s.id}
                </span>
                <span className="hidden sm:inline">{s.label}</span>
              </button>
            </div>
          );
        })}
      </nav>
      {step === 3 && (
        <div className="absolute right-3 flex gap-1">
          <button className="rounded p-2 text-neutral-400 hover:bg-white/5 hover:text-white disabled:opacity-30" onClick={undo} disabled={!past.length} title="Rückgängig (Strg+Z)">
            <UndoIcon />
          </button>
          <button className="rounded p-2 text-neutral-400 hover:bg-white/5 hover:text-white disabled:opacity-30" onClick={redo} disabled={!future.length} title="Wiederholen (Strg+Y)">
            <RedoIcon />
          </button>
        </div>
      )}
    </header>
  );
}
