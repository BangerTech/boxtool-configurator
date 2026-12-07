import { Suspense, lazy, useMemo } from "react";
import { countParts } from "../../lib/bom";
import { applyPresets, getPreset, PRESETS, presetFits, proposalFor } from "../../presets";
import { keyOf, useStore, vehicleOf } from "../../store";
import { Badge, Card } from "./VehicleStep";

const Scene = lazy(() => import("../three/Scene"));
import { StepFooter } from "./StepFooter";

export function ModuleStep() {
  const state = useStore();
  const { presets } = state;
  const { togglePreset, clearPresets, applySelection, setStep } = useStore.getState();
  const vehicle = vehicleOf(state);
  const preview = useMemo(() => applyPresets(vehicle, presets), [vehicle, presets]);
  const parts = useMemo(() => countParts(preview.boxes), [preview]);

  const next = () => {
    const s = useStore.getState();
    const replaces = s.appliedKey != null && keyOf(s) !== s.appliedKey && s.boxes.length > 0 && s.past.length > 0;
    if (replaces && !window.confirm("Deine bisherige Anordnung wird durch die gewählten Module ersetzt. Fortfahren?")) return;
    applySelection();
  };

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[1fr_360px]">
          <div>
            <h2 className="text-xl font-semibold text-white">Was möchtest du bauen?</h2>
            <p className="mt-1 text-sm text-neutral-400">
              Vorkonfigurierte Module nach den boxxtool-Vorschlägen für {vehicle.name}. Mehrere Module lassen sich kombinieren, im nächsten Schritt
              verschiebst du jede Box frei.
            </p>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {PRESETS.map((p) => {
                const selected = presets.includes(p.id);
                const fits = selected || presetFits(vehicle, p.id, presets);
                const ref = proposalFor(p.id, vehicle.category);
                return (
                  <Card key={p.id} selected={selected} disabled={!fits} onClick={() => togglePreset(p.id)}>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-white">{p.label}</h3>
                      {selected ? <Badge>Ausgewählt</Badge> : !fits ? <Badge>Kein Platz</Badge> : null}
                    </div>
                    <p className="mt-1 text-sm text-neutral-400">{p.description}</p>
                    {ref && (
                      <p className="mt-3 text-xs text-neutral-500">
                        boxxtool-Vorschlag: {ref.panels} Paneele, {ref.connectors} Verbinder
                      </p>
                    )}
                  </Card>
                );
              })}
              <Card selected={presets.length === 0} onClick={clearPresets}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-white">Frei gestalten</h3>
                  {presets.length === 0 && <Badge>Ausgewählt</Badge>}
                </div>
                <p className="mt-1 text-sm text-neutral-400">Leerer Laderaum: Boxen selbst aus der Palette platzieren.</p>
              </Card>
            </div>
          </div>

          <aside className="lg:sticky lg:top-0 lg:self-start">
            <div className="rounded-xl border border-white/10 bg-[#23252b] p-4">
              <h3 className="text-sm font-semibold text-white">Vorschau</h3>
              <p className="text-xs text-neutral-500">
                {vehicle.name} · {vehicle.variant}
              </p>
              <div className="mt-3 aspect-[4/3] overflow-hidden rounded-lg bg-[#1c1d22]">
                <Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-neutral-500">3D-Vorschau wird geladen …</div>}>
                  <Scene preview={preview.boxes} />
                </Suspense>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <Stat label="Boxen" value={preview.boxes.length} />
                <Stat label="Paneele" value={parts.panelTotal} />
                <Stat label="Verbinder" value={parts.connectors} />
              </dl>
              {preview.failed.length > 0 && (
                <p className="mt-3 text-xs text-amber-400">Passt nicht: {preview.failed.map((f) => getPreset(f).label).join(", ")}</p>
              )}
            </div>
            <div className="mt-4 space-y-2 rounded-xl border border-white/10 bg-[#23252b] p-4 text-xs text-neutral-400">
              <p>
                <span className="font-medium text-neutral-200">Befestigung:</span> Die Möbel müssen an geeigneten Punkten im Fahrzeug fixiert werden
                (Airline-Schiene, Zurrpunkte).
              </p>
              <p>
                <span className="font-medium text-neutral-200">Kochen und Sanitär:</span> boxxtool empfiehlt{" "}
                <a href="https://boxio.de/discount/boxxtool10" target="_blank" rel="noopener noreferrer" className="text-accent underline">
                  BOXIO
                </a>{" "}
                (10 % Rabatt über den boxxtool-Link).
              </p>
            </div>
          </aside>
        </div>
      </div>
      <StepFooter
        back={{ label: "Zurück", onClick: () => setStep(1) }}
        next={{ label: presets.length ? "Übernehmen und gestalten" : "Leeren Laderaum gestalten", onClick: next }}
      />
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-white/5 py-2">
      <dt className="text-neutral-500">{label}</dt>
      <dd className="text-base font-semibold tabular-nums text-white">{value}</dd>
    </div>
  );
}
