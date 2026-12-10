import type { ReactNode } from "react";
import { COLORS, catalog } from "../../data/catalog";
import { useT } from "../../i18n/useT";
import { countParts, PANEL_TYPES, setRole } from "../../lib/bom";
import { PRESETS } from "../../presets";
import { useStore, vehicleOf } from "../../store";
import type { BoxModule, PanelType } from "../../types";
import { RotateIcon, TrashIcon } from "../icons";
import { useOrder } from "./useOrder";

function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.round(Math.min(255, f > 1 ? v + (255 - v) * (f - 1) : v * f));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

/** Hole centres along one panel side, evenly spread: 4 on a 20 cm side, 10 on a 40 cm side as on the real panels. */
const holes = (cells: number) => {
  const n = cells === 1 ? 4 : 10;
  const step = (cells - 0.3) / n;
  return Array.from({ length: n }, (_, i) => 0.15 + (i + 0.5) * step);
};

/**
 * Isometric drawing of a module in the panel colour, every side a perforated panel. The scale is the same for all
 * modules (fits the 40 cube), so sizes compare at a glance.
 */
export function ModuleIcon({ m, color, className = "h-12 w-12" }: { m: BoxModule; color?: string; className?: string }) {
  const base = color ?? COLORS[0].hex;
  const S = 9;
  const ax = 0.87 * S;
  const cx = ((m.w - m.d) * ax) / 2;
  const cy = ((m.w + m.d) * S * 0.5 - m.h * S) / 2;
  const P = (x: number, y: number, z: number) => [(x - z) * ax - cx, (x + z) * S * 0.5 - y * S - cy];
  const face = (o: number[], u: number[], v: number[], cu: number, cv: number, f: number) => (
    <g transform={`matrix(${u[0]} ${u[1]} ${v[0]} ${v[1]} ${o[0]} ${o[1]})`}>
      <rect width={cu} height={cv} fill={shade(base, f)} stroke={shade(base, f * 0.55)} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
      <rect x={0.07} y={0.07} width={cu - 0.14} height={cv - 0.14} fill="none" stroke={shade(base, 1.45 * f)} strokeOpacity={0.7} strokeWidth={0.7} vectorEffect="non-scaling-stroke" />
      {holes(cu).flatMap((a) => holes(cv).map((b) => <circle key={`${a}-${b}`} cx={a} cy={b} r={0.065} fill="#000" fillOpacity={0.6} />))}
    </g>
  );
  return (
    <svg viewBox="-17 -19.5 34 39" className={className} aria-hidden>
      {face(P(0, m.h, 0), [ax, S * 0.5], [-ax, S * 0.5], m.w, m.d, 1.25)}
      {face(P(0, m.h, m.d), [ax, S * 0.5], [0, S], m.w, m.h, 1)}
      {face(P(m.w, m.h, 0), [-ax, S * 0.5], [0, S], m.d, m.h, 0.72)}
    </svg>
  );
}

/** Panels of one closed box of this module. */
export function compositionOf(module: string) {
  const parts = countParts([{ id: "x", module, x: 0, y: 0, z: 0, rot: 0, closed: false, frontOpen: false, decor: "none" }]);
  return PANEL_TYPES.filter((p) => parts.panels[p] > 0).map((p) => ({ panel: p, n: parts.panels[p] }));
}

const dimsOf = (m: BoxModule) => `${m.w * 20} × ${m.h * 20} × ${m.d * 20}`;

const Heading = ({ children }: { children: ReactNode }) => (
  <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">{children}</h3>
);

export function Palette() {
  const t = useT();
  const { tool, toolRot, color, boxes, template, setDecor, vehicleId, custom } = useStore();
  const { setTool, rotateTool, setColor, clear, insertPreset, changeSetDecor } = useStore.getState();
  const complete = template === "complete";
  const setId = vehicleOf({ vehicleId, custom }).setId;
  const order = useOrder();
  const hex = COLORS.find((c) => c.id === color)?.hex;
  const packPrice = (p: PanelType) => order.article(`panel.${p}`)?.price ?? null;
  const packs = PANEL_TYPES.map((p) => {
    const price = packPrice(p);
    return t("palette.pack", { panel: p, n: catalog.panels[p].packSize, price: price != null ? order.fmt(price) : "–" });
  }).join(" · ");

  return (
    <div className="space-y-5 p-4">
      <section>
        <Heading>{t("palette.color")}</Heading>
        <div className="mt-2 flex gap-2">
          {COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setColor(c.id)}
              disabled={complete && !c.inSets}
              aria-pressed={color === c.id}
              title={c.inSets ? c.label : t("palette.notInSets", { color: c.label })}
              className={`flex flex-1 flex-col items-center gap-1 rounded-lg border py-2 text-[11px] disabled:cursor-not-allowed disabled:opacity-35 ${
                color === c.id ? "border-accent text-white" : "border-white/10 text-neutral-400 hover:border-white/25"
              }`}
            >
              <span className="h-5 w-5 rounded-full border border-white/20" style={{ background: c.hex }} />
              {c.label}
            </button>
          ))}
        </div>
        {complete && <p className="mt-1.5 text-[11px] text-neutral-500">{t("palette.setColors")}</p>}
      </section>

      {complete && (
        <section>
          <Heading>{t("template.setDecor")}</Heading>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {(["none", "diy", "oak"] as const).map((d) => {
              const price = order.article(setRole(setId, d))?.price;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => d !== setDecor && changeSetDecor(d)}
                  aria-pressed={setDecor === d}
                  className={`rounded-lg border px-2 py-1.5 text-xs ${
                    setDecor === d ? "border-accent bg-accent/15 text-white" : "border-white/10 text-neutral-300 hover:border-white/25"
                  }`}
                >
                  <div className="font-medium">{d === "none" ? t("template.setDecorNone") : t(`decor.${d}`)}</div>
                  {price != null && <div className="text-[11px] tabular-nums text-neutral-400">{order.fmt(price)}</div>}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-neutral-500">{t("palette.setDecorHint")}</p>
        </section>
      )}

      <section>
        <Heading>{t("palette.place")}</Heading>
        <p className="mt-1 text-xs text-neutral-500">{t("palette.placeHint")}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {catalog.modules.map((m) => {
            const comp = compositionOf(m.id);
            const prices = comp.map((c) => packPrice(c.panel));
            const price = prices.every((x) => x != null)
              ? comp.reduce((sum, c, i) => sum + (c.n * prices[i]!) / catalog.panels[c.panel].packSize, 0)
              : null;
            const active = tool === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setTool(active ? null : m.id)}
                aria-pressed={active}
                title={m.label}
                className={`flex flex-col items-center rounded-lg border px-2 pb-2 pt-1.5 text-center text-xs transition ${
                  active ? "border-accent bg-accent/15 text-white" : "border-white/10 bg-[#25272d] text-neutral-300 hover:border-white/25"
                }`}
              >
                <ModuleIcon m={m} color={hex} className="h-16 w-16" />
                <div className="mt-1 font-medium tabular-nums text-neutral-100">{dimsOf(m)}</div>
                <div className="text-[11px] text-neutral-500">{comp.map((c) => `${c.n} × ${c.panel}`).join(" + ")}</div>
                {price != null && <div className="text-[11px] tabular-nums text-neutral-400">{t("palette.approx", { price: order.fmt(price) })}</div>}
              </button>
            );
          })}
        </div>
        {tool && (
          <button type="button" onClick={rotateTool} className="mt-2 flex w-full items-center justify-center gap-2 rounded-md bg-white/5 py-2 text-xs text-neutral-200 hover:bg-white/10">
            <RotateIcon /> {t("palette.rotate", { side: t(`side.${toolRot}`) })}
          </button>
        )}
        <p className="mt-2 text-[11px] leading-relaxed text-neutral-500">{t("palette.packs", { packs })}</p>
      </section>

      <section>
        <Heading>{t("palette.groups")}</Heading>
        <p className="mt-1 text-xs text-neutral-500">{t("palette.groupsHint")}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" onClick={() => insertPreset(p.id)} className="rounded-md bg-white/5 px-2.5 py-1.5 text-xs text-neutral-200 hover:bg-white/10">
              + {t(`preset.${p.id}.label`)}
            </button>
          ))}
        </div>
      </section>

      {boxes.length > 0 && (
        <button
          type="button"
          onClick={() => window.confirm(t("palette.clearConfirm")) && clear()}
          className="flex w-full items-center justify-center gap-2 rounded-md py-2 text-xs text-neutral-400 hover:bg-white/5 hover:text-red-300"
        >
          <TrashIcon /> {t("palette.clear")}
        </button>
      )}
    </div>
  );
}
