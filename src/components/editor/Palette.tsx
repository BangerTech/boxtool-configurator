import { useMemo } from "react";
import { thumb } from "../../commerce/shopStore";
import { COLORS, catalog } from "../../data/catalog";
import { useT } from "../../i18n/useT";
import { countParts, PANEL_TYPES } from "../../lib/bom";
import { PRESETS } from "../../presets";
import { useStore } from "../../store";
import type { BoxModule, PanelType } from "../../types";
import { RotateIcon, TrashIcon } from "../icons";
import { useOrder } from "./useOrder";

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

/** Panels of one closed box of this module. */
export function compositionOf(module: string) {
  const parts = countParts([{ id: "x", module, x: 0, y: 0, z: 0, rot: 0, closed: false, frontOpen: false, decor: "none" }]);
  return PANEL_TYPES.filter((p) => parts.panels[p] > 0).map((p) => ({ panel: p, n: parts.panels[p] }));
}

const dimsOf = (m: BoxModule) => `${m.w * 20} × ${m.h * 20} × ${m.d * 20}`;

export function Palette() {
  const t = useT();
  const { tool, toolRot, color, boxes } = useStore();
  const { setTool, rotateTool, setColor, clear, insertPreset } = useStore.getState();
  const order = useOrder();
  const packs = useMemo(
    () =>
      PANEL_TYPES.map((p) => {
        const info = catalog.panels[p];
        const article = order.article(`panel.${p}`);
        // Boxes made of this panel only: S20 -> 20 cube, S40 -> 40 cube.
        const cube = catalog.modules.find((m) => compositionOf(m.id).length === 1 && compositionOf(m.id)[0].panel === p);
        return { p, info, article, cube, boxes: cube ? info.packSize / 6 : null };
      }),
    [order],
  );
  const unitPrice = (p: PanelType) => {
    const a = order.article(`panel.${p}`);
    return a?.price != null ? a.price / catalog.panels[p].packSize : null;
  };

  return (
    <div className="space-y-5 p-4">
      <section>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">{t("palette.articles")}</h3>
        <div className="mt-2 space-y-2">
          {packs.map(({ p, article, cube, boxes: n }) => (
            <a
              key={p}
              href={article?.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#25272d] p-2 hover:border-white/25"
            >
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded bg-white">
                {article?.image && <img src={thumb(article.image, 120)} alt="" loading="lazy" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1 text-xs">
                <div className="truncate font-medium text-neutral-100">{article?.title ?? p}</div>
                <div className="text-neutral-500">{cube && n ? t("palette.yields", { n, dims: dimsOf(cube) }) : t("palette.sides")}</div>
              </div>
              <div className="shrink-0 text-right text-xs tabular-nums">
                {article?.price != null ? <div className="text-neutral-100">{order.fmt(article.price)}</div> : <div className="text-amber-400">–</div>}
                {article?.compareAtPrice != null && <div className="text-[11px] text-neutral-500 line-through">{order.fmt(article.compareAtPrice)}</div>}
              </div>
            </a>
          ))}
        </div>
      </section>

      <section>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">{t("palette.place")}</h3>
        <p className="mt-1 text-xs text-neutral-500">{t("palette.placeHint")}</p>
        <div className="mt-3 grid grid-cols-1 gap-2">
          {catalog.modules.map((m) => {
            const comp = compositionOf(m.id);
            const prices = comp.map((c) => unitPrice(c.panel));
            const price = prices.every((x) => x != null) ? comp.reduce((sum, c, i) => sum + c.n * prices[i]!, 0) : null;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setTool(tool === m.id ? null : m.id)}
                aria-pressed={tool === m.id}
                className={`flex items-center gap-3 rounded-lg border px-2 py-2 text-left text-xs transition ${
                  tool === m.id ? "border-accent bg-accent/15 text-white" : "border-white/10 bg-[#25272d] text-neutral-300 hover:border-white/25"
                }`}
              >
                <ModuleIcon m={m} />
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-neutral-100">{t("palette.box", { dims: dimsOf(m) })}</div>
                  <div className="text-neutral-500">{comp.map((c) => `${c.n} × ${c.panel}`).join(" + ")}</div>
                </div>
                {price != null && <div className="shrink-0 tabular-nums text-neutral-400">{t("palette.approx", { price: order.fmt(price) })}</div>}
              </button>
            );
          })}
        </div>
        {tool && (
          <button type="button" onClick={rotateTool} className="mt-2 flex w-full items-center justify-center gap-2 rounded-md bg-white/5 py-2 text-xs text-neutral-200 hover:bg-white/10">
            <RotateIcon /> {t("palette.rotate", { side: t(`side.${toolRot}`) })}
          </button>
        )}
        <p className="mt-2 text-[11px] text-neutral-500">{t("palette.shared")}</p>
      </section>

      <section>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">{t("palette.color")}</h3>
        <div className="mt-2 flex gap-2">
          {COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setColor(c.id)}
              aria-pressed={color === c.id}
              title={c.inSets ? c.label : t("palette.notInSets", { color: c.label })}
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

      <section>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">{t("palette.groups")}</h3>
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
