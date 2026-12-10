import type { ReactNode } from "react";
import { catalog, S20_COLORS } from "../../data/catalog";
import type { T } from "../../i18n";
import { useT } from "../../i18n/useT";
import type { OrderLine } from "../../lib/bom";
import type { OutdoorSet } from "../../types";
import { useStore } from "../../store";
import { thumb, useShop } from "../../commerce/shopStore";
import { useOrder, type Order } from "./useOrder";

const SIZE_CM: Record<string, string> = { "1x1": "20 × 20 cm", "1x2": "20 × 40 cm", "2x2": "40 × 40 cm" };

/** Second line of an order row: what the article covers in this configuration. */
export function lineDetail(l: OrderLine, order: Order, t: T) {
  const [kind, a, b] = l.role.split(".");
  if (kind === "panel" || kind === "special") {
    const part = a;
    const color = l.color ? `${S20_COLORS.find((c) => c.id === l.color)?.label ?? l.color} · ` : "";
    const need = `${color}${t("bom.need", { n: l.need ?? 0, part })}`;
    return l.leftover ? `${need} · ${t("bom.leftover", { n: l.leftover })}` : need;
  }
  if (kind === "connectorSet") return t("bom.connectors", { n: l.need ?? 0 });
  if (kind === "grips") return t("bom.grips", { n: l.need ?? 0 });
  if (kind === "decor") return t("bom.decorFront", { size: SIZE_CM[b] ?? b });
  if (kind === "set") {
    const set = catalog.sets.find((s) => s.id === a);
    return set ? setContentsText(set, b === "oak" || b === "diy", t) : "";
  }
  return "";
}

/** Contents of an outdoor set as listed in the shop ("Lieferumfang"). */
export function setContentsText(set: OutdoorSet, withDecor: boolean, t: T) {
  const contents = t("bom.setContents", {
    s20: set.panels.S20,
    r2040: set.panels.R2040,
    s40: set.panels.S40,
    sets: set.connectorSets,
    connectors: set.connectorSets * catalog.connectorSetSize,
  });
  if (!withDecor) return contents;
  const decor = (["1x1", "1x2", "2x2"] as const)
    .filter((s) => set.decor[s] > 0)
    .map((s) => t("bom.setDecorSize", { n: set.decor[s], size: DECOR_SIZE_NO[s] }))
    .join(", ");
  return `${contents} · ${t("bom.setDecor", { list: decor })}`;
}

const DECOR_SIZE_NO = { "1x1": 1, "1x2": 2, "2x2": 3 } as const;

/** One shop article: image, shop title (links to the product), detail, quantity and prices. */
export function ArticleRow({ line, order, control }: { line: OrderLine; order: Order; control?: ReactNode }) {
  const t = useT();
  const a = order.article(line.role, line.color);
  return (
    <li className="flex items-center gap-3 py-2.5 text-sm">
      {control}
      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-md bg-white">
        {a?.image && <img src={thumb(a.image, 120)} alt="" loading="lazy" className="h-full w-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <a href={a?.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 text-neutral-100 hover:text-accent">
          {a?.title ?? line.role}
        </a>
        <div className="text-xs text-neutral-500">{lineDetail(line, order, t)}</div>
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <div className="text-xs text-neutral-400">{line.qty} ×</div>
        {line.unitPrice == null ? (
          <span className="text-xs text-amber-400">{t("bom.unavailable")}</span>
        ) : (
          <>
            <div className="text-neutral-100">{order.fmt(line.unitPrice * line.qty)}</div>
            {a?.compareAtPrice != null && <div className="text-[11px] text-neutral-500 line-through">{order.fmt(a.compareAtPrice * line.qty)}</div>}
          </>
        )}
      </div>
    </li>
  );
}

export function PanelCounts({ order }: { order: Order }) {
  return (
    <dl className="grid grid-cols-3 gap-2 text-center text-xs">
      {(["S20", "R2040", "S40"] as const).map((p) => (
        <div key={p} className="rounded-md bg-white/5 py-2">
          <dt className="text-neutral-500">{p}</dt>
          <dd className="text-sm font-semibold tabular-nums text-white">
            {order.parts.panels[p]}
            {order.parts.panels[`${p}C`] > 0 && <span className="text-neutral-400"> + {order.parts.panels[`${p}C`]}C</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function SetOfferBox({ order }: { order: Order }) {
  const t = useT();
  const preferSet = useStore((s) => s.preferSet);
  if (!order.offer) return null;
  const title = order.article(order.offer.role)?.title ?? order.offer.set.label;
  return (
    <div className="rounded-lg border border-accent/40 bg-accent/10 p-3 text-xs">
      <div className="font-medium text-white">{t(order.offer.cheaper ? "bom.setCheaper" : "bom.setChosen", { set: title })}</div>
      <p className="mt-1 text-neutral-300">
        {t(order.offer.lines.length === 1 ? "bom.setOnly" : "bom.setCompare", { set: order.fmt(order.offer.total), single: order.fmt(order.singleTotal) })}
      </p>
      <label className="mt-2 flex items-center gap-2 text-neutral-200">
        <input type="checkbox" checked={preferSet} onChange={(e) => useStore.getState().setPreferSet(e.target.checked)} className="accent-[#2bb3ad]" />
        {t("bom.useSet")}
      </label>
    </div>
  );
}

export function PriceSource() {
  const t = useT();
  const shop = useShop();
  return (
    <p className="text-xs text-neutral-600">
      {shop.status === "live" ? t("shop.live", { shop: shop.config.shopDomain }) : shop.status === "fallback" ? t("shop.snapshot", { date: shop.snapshotDate }) : t("shop.loading")}
    </p>
  );
}

/** Parts list of the current configuration, as side panel in the build step and in the review step. */
export function BomPanel({ onClose }: { onClose?: () => void }) {
  const t = useT();
  const order = useOrder();
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
        <h3 className="text-sm font-semibold text-white">{t("bom.title")}</h3>
        {onClose && (
          <button type="button" onClick={onClose} className="rounded px-2 py-1 text-xs text-neutral-400 hover:bg-white/5 hover:text-white">
            {t("common.close")}
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <PanelCounts order={order} />
        <SetOfferBox order={order} />
        <ul className="divide-y divide-white/5">
          {order.all.map((l) => (
            <ArticleRow key={`${l.role}-${l.color ?? ""}`} line={l} order={order} />
          ))}
          {order.all.length === 0 && <li className="py-6 text-center text-sm text-neutral-500">{t("bom.empty")}</li>}
        </ul>
        {order.unavailable.length > 0 && <p className="text-xs text-amber-400">{t("bom.unavailableNote")}</p>}
        <p className="text-xs text-neutral-500">{t("bom.estimateNote", { n: order.parts.connectors })}</p>
        <PriceSource />
      </div>
    </div>
  );
}
