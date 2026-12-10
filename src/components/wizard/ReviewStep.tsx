import { Suspense, lazy, useMemo, useState } from "react";
import { COLORS } from "../../data/catalog";
import { LOCALE } from "../../i18n";
import { useT } from "../../i18n/useT";
import { measureAisle } from "../../lib/measure";
import { downloadPdf } from "../../lib/pdf";
import { track } from "../../lib/track";
import { useStore, vehicleOf } from "../../store";
import { ArticleRow, lineDetail, PanelCounts, PriceSource, SetOfferBox } from "../editor/BomPanel";
import { useOrder } from "../editor/useOrder";
import { PrintIcon, ShareIcon } from "../icons";
import { sceneCanvas } from "../three/sceneCanvas";
import { linkNow } from "../useCloud";
import { OrderBar } from "./OrderBar";

const Scene = lazy(() => import("../three/Scene"));

/** PDF download of the parts list, shared by the review and buy steps. */
export function usePdf() {
  const t = useT();
  const order = useOrder();
  const state = useStore();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const v = vehicleOf(state);
      let image: string | null = null;
      try {
        image = sceneCanvas.current?.toDataURL("image/jpeg", 0.85) ?? null;
      } catch {
        image = null;
      }
      const { url } = await linkNow();
      await downloadPdf({
        t,
        locale: LOCALE[state.lang],
        vehicle: v,
        colorLabel: COLORS.find((c) => c.id === state.color)?.label ?? state.color,
        boxCount: state.boxes.length,
        parts: order.parts,
        rows: order.lines.map((l) => ({
          qty: l.qty,
          title: order.article(l.role, l.color)?.title ?? l.role,
          detail: lineDetail(l, order, t),
          unit: l.unitPrice == null ? "–" : order.fmt(l.unitPrice),
          sum: l.unitPrice == null ? t("bom.unavailable") : order.fmt(l.unitPrice * l.qty),
        })),
        total: order.fmt(order.total),
        image,
        link: url,
        aisle: measureAisle(v, state.boxes),
      });
      track("stueckliste_pdf", { fahrzeug: v.id, positionen: order.lines.length, gesamtwert: Math.round(order.total * 100) / 100 });
    } finally {
      setBusy(false);
    }
  };
  return { run, busy };
}

/** Step 4: check the build with dimensions in the model, live total and the parts list as PDF. */
export function ReviewStep() {
  const t = useT();
  const state = useStore();
  const order = useOrder();
  const pdf = usePdf();
  const vehicle = vehicleOf(state);
  const aisle = useMemo(() => measureAisle(vehicle, state.boxes), [vehicle, state.boxes]);
  const mm = (n: number) => `${n.toLocaleString(LOCALE[state.lang])} mm`;
  const { setStep, setShowMeasures } = useStore.getState();

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
      <section className="flex min-w-0 flex-col md:min-h-0 md:flex-1">
        <div className="relative m-3 h-[55vh] shrink-0 overflow-hidden rounded-lg bg-[#232429] md:h-auto md:min-h-0 md:flex-1">
          <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-neutral-500">{t("scene.loading")}</div>}>
            <Scene review />
          </Suspense>
          <label className="absolute bottom-3 left-3 z-20 flex items-center gap-2 rounded-md bg-[#2a2c33]/90 px-3 py-1.5 text-xs text-neutral-200">
            <input type="checkbox" checked={state.showMeasures} onChange={(e) => setShowMeasures(e.target.checked)} className="accent-[#f2c14e]" />
            {t("review.showMeasures")}
          </label>
        </div>
        <OrderBar back={{ label: t("common.back"), onClick: () => setStep(3) }} next={{ label: t("review.next"), onClick: () => setStep(6) }}>
          <button
            type="button"
            onClick={() => setStep(5)}
            className="flex items-center gap-2 rounded-md bg-white/5 px-3 py-2 text-sm text-neutral-200 hover:bg-white/10"
          >
            <ShareIcon /> {t("review.share")}
          </button>
          <button
            type="button"
            onClick={pdf.run}
            disabled={pdf.busy}
            className="flex items-center gap-2 rounded-md bg-white/5 px-3 py-2 text-sm text-neutral-200 hover:bg-white/10 disabled:opacity-50"
          >
            <PrintIcon /> {pdf.busy ? t("review.pdfBusy") : t("review.pdf")}
          </button>
        </OrderBar>
      </section>

      <aside className="shrink-0 border-t border-white/5 bg-[#1f2025] md:w-[400px] md:overflow-y-auto md:border-l md:border-t-0">
        <div className="space-y-4 p-4">
          <h3 className="text-sm font-semibold text-white">{t("review.title")}</h3>
          {aisle ? (
            <dl className="grid grid-cols-3 gap-2 text-center text-xs">
              <Measure label={t("review.width")} value={mm(aisle.widthMm)} />
              <Measure label={t("review.length")} value={mm(aisle.lengthMm)} />
              <Measure label={t("review.headroom")} value={mm(aisle.headroomMm)} />
            </dl>
          ) : (
            <p className="text-xs text-neutral-500">{t("review.noAisle")}</p>
          )}
          <p className="text-xs text-neutral-500">{t("review.measureNote")}</p>
          <PanelCounts order={order} />
          <SetOfferBox order={order} />
          <ul className="divide-y divide-white/5">
            {order.all.map((l) => (
              <ArticleRow key={`${l.role}-${l.color ?? ""}`} line={l} order={order} />
            ))}
            {order.all.length === 0 && <li className="py-6 text-center text-sm text-neutral-500">{t("bom.empty")}</li>}
          </ul>
          <PriceSource />
        </div>
      </aside>
    </div>
  );
}

function Measure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-[#f2c14e]/10 px-1 py-2 ring-1 ring-[#f2c14e]/30">
      <dt className="text-neutral-400">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums text-[#f2c14e]">{value}</dd>
    </div>
  );
}
