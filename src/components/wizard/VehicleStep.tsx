import { useState, type ReactNode } from "react";
import { catalog } from "../../data/catalog";
import { assetUrl } from "../../lib/assets";
import { gridSize } from "../../lib/grid";
import { useStore } from "../../store";
import type { Vehicle } from "../../types";
import { StepFooter } from "./StepFooter";

const CATEGORY: Record<Vehicle["category"], string> = {
  hochdachkombi: "Hochdachkombi",
  kleinbus: "Kleinbus",
  transporter: "Transporter",
  custom: "Eigene Maße",
};

export function VehicleStep() {
  const { vehicleId, custom } = useStore();
  const { setVehicle, setCustom, setStep } = useStore.getState();
  const [dims, setDims] = useState(() => ({
    l: custom?.lengthMm ?? 3000,
    w: custom?.widthMm ?? 1750,
    h: custom?.heightMm ?? 1800,
    wheel: custom?.wheelWidthMm ?? 1350,
  }));
  const valid = dims.l >= 1000 && dims.l <= 6000 && dims.w >= 800 && dims.w <= 2500 && dims.h >= 600 && dims.h <= 2600 && dims.wheel <= dims.w;
  const update = (key: keyof typeof dims, value: number) => {
    const next = { ...dims, [key]: value };
    setDims(next);
    if (next.l >= 1000 && next.w >= 800 && next.h >= 600 && next.wheel <= next.w) setCustom(next.l, next.w, next.h, next.wheel);
  };

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-xl font-semibold text-white">Welches Fahrzeug baust du aus?</h2>
          <p className="mt-1 text-sm text-neutral-400">
            Laderaum-Innenmaße nach Herstellerangaben. Das 20-cm-Raster entspricht den boxxtool-Paneelen.
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {catalog.vehicles.map((v) => (
              <Card key={v.id} selected={vehicleId === v.id} onClick={() => setVehicle(v.id)}>
                <VehicleInfo vehicle={v} />
              </Card>
            ))}

            <Card selected={vehicleId === "custom"} onClick={() => valid && setCustom(dims.l, dims.w, dims.h, dims.wheel)}>
              <VehiclePhoto src="vehicles/custom-van.jpg" alt="Kastenwagen mit eigenen Maßen" />
              <div className="mt-3 flex items-center justify-between gap-2">
                <h3 className="font-semibold text-white">Eigene Maße</h3>
                <Badge>Custom</Badge>
              </div>
              <p className="text-xs text-neutral-400">Laderaum selbst ausmessen und eintragen (mm).</p>
              <div className="mt-3 grid grid-cols-2 gap-2" onClick={(e) => e.stopPropagation()}>
                <NumberField label="Länge" value={dims.l} onChange={(v) => update("l", v)} />
                <NumberField label="Breite" value={dims.w} onChange={(v) => update("w", v)} />
                <NumberField label="Höhe" value={dims.h} onChange={(v) => update("h", v)} />
                <NumberField label="Zw. Radkästen" value={dims.wheel} onChange={(v) => update("wheel", v)} />
              </div>
              {!valid && <p className="mt-2 text-xs text-amber-400">Bitte realistische Maße eingeben.</p>}
            </Card>
          </div>
        </div>
      </div>
      <StepFooter
        hint="Die Lage der Radkästen ist ein Richtwert. Bitte vor dem Bestellen im eigenen Fahrzeug nachmessen."
        next={{ label: "Weiter zu den Modulen", onClick: () => setStep(2), disabled: vehicleId === "custom" && !valid }}
      />
    </>
  );
}

function VehicleInfo({ vehicle: v }: { vehicle: Vehicle }) {
  const { nx, nz, ny } = gridSize(v);
  return (
    <>
      <VehiclePhoto src={v.image ?? "vehicles/custom-van.jpg"} alt={`${v.name} ${v.variant}`} />
      <div className="mt-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-white">{v.name}</h3>
          <p className="text-xs text-neutral-400">{v.variant}</p>
        </div>
        <Badge>{CATEGORY[v.category]}</Badge>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        <Dim label="Länge" mm={v.lengthMm} />
        <Dim label="Breite" mm={v.widthMm} />
        <Dim label="Höhe" mm={v.heightMm} />
        <Dim label="Zw. Radkästen" mm={v.wheelWidthMm} />
      </dl>
      <p className="mt-3 text-xs text-neutral-500">
        Raster {nx} × {nz} × {ny} Felder · passend zum Outdoor {v.setId}-Set
      </p>
      {v.alsoFits.length > 0 && <p className="mt-1 text-xs text-neutral-500">Auch: {v.alsoFits.join(", ")}</p>}
    </>
  );
}

export function VehiclePhoto({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    <div className={`-mx-4 -mt-4 overflow-hidden rounded-t-xl bg-[#25272d] ${className}`}>
      <img src={assetUrl(src)} alt={alt} loading="lazy" className="aspect-[16/9] w-full object-cover" />
    </div>
  );
}

function Dim({ label, mm }: { label: string; mm: number }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-neutral-500">{label}</dt>
      <dd className="tabular-nums text-neutral-200">{mm.toLocaleString("de-DE")} mm</dd>
    </div>
  );
}

export function Card({ selected, onClick, disabled, children }: { selected: boolean; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-pressed={selected}
      aria-disabled={disabled}
      onClick={() => !disabled && onClick()}
      onKeyDown={(e) => {
        if (!disabled && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
          e.preventDefault();
          onClick();
        }
      }}
      className={`rounded-xl border p-4 text-left transition ${
        disabled
          ? "cursor-not-allowed border-white/5 bg-[#202127] opacity-45"
          : selected
            ? "cursor-pointer border-accent bg-accent/10 ring-1 ring-accent"
            : "cursor-pointer border-white/10 bg-[#23252b] hover:border-white/25"
      }`}
    >
      {children}
    </div>
  );
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-neutral-300">{children}</span>;
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] text-neutral-400">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        step={10}
        value={value}
        onChange={(e) => onChange(Math.round(Number(e.target.value) || 0))}
        className="w-full rounded-md bg-[#2a2c33] px-2 py-1.5 text-sm text-white tabular-nums outline-none focus:ring-1 focus:ring-accent"
      />
    </label>
  );
}