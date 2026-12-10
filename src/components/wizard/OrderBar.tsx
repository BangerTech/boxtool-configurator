import type { ReactNode } from "react";
import { useT } from "../../i18n/useT";
import { useStore } from "../../store";
import { useOrder } from "../editor/useOrder";
import { ChevronIcon } from "../icons";

/** Bottom bar of the build and review steps: counts, live total, actions. */
export function OrderBar({ back, next, children }: { back?: { label: string; onClick: () => void }; next: { label: string; onClick: () => void }; children?: ReactNode }) {
  const t = useT();
  const order = useOrder();
  const boxes = useStore((s) => s.boxes.length);
  return (
    <div className="bx-no-print flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/5 bg-[#1f2025] px-4 py-3">
      <div className="min-w-0 basis-full text-xs text-neutral-400 sm:basis-0 sm:flex-1">
        {t("bar.counts", { boxes, panels: order.parts.panelTotal, connectors: order.parts.connectors })}
        {order.useSet && (
          <span className="ml-2 inline-block rounded bg-accent/15 px-1.5 py-0.5 text-accent">{t("bar.withSet", { set: order.article(order.offer!.role)?.title ?? order.offer!.set.label })}</span>
        )}
      </div>
      <div className="mr-auto text-left sm:mr-0 sm:text-right">
        <div className="text-lg font-semibold tabular-nums text-white">{order.fmt(order.total)}</div>
        <div className="text-[11px] text-neutral-500">{order.status === "fallback" ? t("bar.snapshotPrices") : t("bar.vat")}</div>
      </div>
      {children}
      {back && (
        <button type="button" onClick={back.onClick} className="rounded-md px-3 py-2 text-sm text-neutral-300 hover:bg-white/5 hover:text-white">
          {back.label}
        </button>
      )}
      <button type="button" onClick={next.onClick} className="flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-[#0f1f1e] hover:bg-accent-strong">
        {next.label}
        <ChevronIcon />
      </button>
    </div>
  );
}
