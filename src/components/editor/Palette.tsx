import { COLORS, catalog } from "../../data/catalog";
import { useStore } from "../../store";
import type { BoxModule } from "../../types";
import { RotateIcon, TrashIcon } from "../icons";

/** Small isometric drawing of a module (width x height x depth in cells). */
export function ModuleIcon({ m, className = "h-10 w-12" }: { m: BoxModule; className?: string }) {
  const s = 9;
  const ax = 0.87;
  const w = m.w * s;
  const h = m.h * s;
  const d = m.d * s;
  const p = (x: number, y: number, z: number) => `${(x - z) * ax + 2 * s},${(x + z) * 0.5 - y + 2.6 * s}`;
  return (
    <svg viewBox={`0 0 ${4 * s} ${4 * s}`} className={className} aria-hidden>
      <polygon points={`${p(0, h, 0)} ${p(w, h, 0)} ${p(w, h, d)} ${p(0, h, d)}`} fill="#5c6068" />
      <polygon points={`${p(0, 0, d)} ${p(w, 0, d)} ${p(w, h, d)} ${p(0, h, d)}`} fill="#2bb3ad" fillOpacity={0.75} />
      <polygon points={`${p(w, 0, 0)} ${p(w, 0, d)} ${p(w, h, d)} ${p(w, h, 0)}`} fill="#454850" />
    </svg>
  );
}

export function Palette() {
  const { tool, toolRot, color, boxes } = useStore();
  const { setTool, rotateTool, setColor, clear } = useStore.getState();

  return (
    <div className="space-y-5 p-4">
      <section>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">Boxen platzieren</h3>
        <p className="mt-1 text-xs text-neutral-500">Box wählen, dann in den Laderaum klicken. Maße Breite × Höhe × Tiefe in cm.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {catalog.modules.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTool(tool === m.id ? null : m.id)}
              aria-pressed={tool === m.id}
              className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-[11px] transition ${
                tool === m.id ? "border-accent bg-accent/15 text-white" : "border-white/10 bg-[#25272d] text-neutral-300 hover:border-white/25"
              }`}
            >
              <ModuleIcon m={m} />
              {m.w * 20} × {m.h * 20} × {m.d * 20}
            </button>
          ))}
        </div>
        {tool && (
          <button type="button" onClick={rotateTool} className="mt-2 flex w-full items-center justify-center gap-2 rounded-md bg-white/5 py-2 text-xs text-neutral-200 hover:bg-white/10">
            <RotateIcon /> Öffnung drehen ({["Schiebetür", "Heck", "linke Wand", "Fahrerhaus"][toolRot]}) · R
          </button>
        )}
      </section>

      <section>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">Paneelfarbe</h3>
        <div className="mt-2 flex gap-2">
          {COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setColor(c.id)}
              aria-pressed={color === c.id}
              title={c.inSets ? c.label : `${c.label} (nicht als Outdoor-Set erhältlich)`}
              className={`flex flex-1 flex-col items-center gap-1 rounded-lg border py-2 text-[11px] ${
                color === c.id ? "border-accent text-white" : "border-white/10 text-neutral-400 hover:border-white/25"
              }`}
            >
              <span className="h-5 w-5 rounded-full border border-white/20" style={{ background: c.hex }} />
              {c.label}
            </button>
          ))}
        </div>
      </section>

      {boxes.length > 0 && (
        <button
          type="button"
          onClick={() => window.confirm("Alle Boxen entfernen?") && clear()}
          className="flex w-full items-center justify-center gap-2 rounded-md py-2 text-xs text-neutral-400 hover:bg-white/5 hover:text-red-300"
        >
          <TrashIcon /> Alle Boxen entfernen
        </button>
      )}
    </div>
  );
}
