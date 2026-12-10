import { useState } from "react";
import { checkout, useShop } from "../../commerce/shopStore";
import { useT } from "../../i18n/useT";
import { markOrdered } from "../../lib/cloud";
import { track } from "../../lib/track";
import { useStore, vehicleOf } from "../../store";
import { ArticleRow, PriceSource, SetOfferBox } from "../editor/BomPanel";
import { useOrder } from "../editor/useOrder";
import { CartIcon, PrintIcon } from "../icons";
import { linkNow } from "../useCloud";
import { usePdf } from "./ReviewStep";

/** Step 6: articles plus the suggested accessories (pre-selected, deselectable), then hand-over to the shop cart. */
export function BuyStep() {
  const t = useT();
  const order = useOrder();
  const state = useStore();
  const shop = useShop();
  const pdf = usePdf();
  const [busy, setBusy] = useState(false);
  const { setStep, toggleAccessory, sayKey, say } = useStore.getState();
  const main = order.all.filter((l) => !l.accessory);
  const canOrder = order.status === "live" && order.lines.some((l) => l.unitPrice != null);

  const buy = async () => {
    setBusy(true);
    try {
      const { url, short } = await linkNow();
      const n = await checkout(order.lines, state.color, url);
      const id = useStore.getState().cloud?.id;
      if (short && id) markOrdered(shop.config, id).catch(() => undefined);
      track("warenkorb_uebergeben", {
        gesamtwert: Math.round(order.total * 100) / 100,
        waehrung: shop.currency,
        positionen: n,
        fahrzeug: vehicleOf(state).id,
      });
      sayKey("notice.cartDone", { n });
    } catch (err) {
      say(err instanceof Error ? err.message : t("notice.cartFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-3xl space-y-6">
          <div>
            <h2 className="text-xl font-semibold text-white">{t("buy.title")}</h2>
            <p className="mt-1 text-sm text-neutral-400">{t("buy.intro")}</p>
          </div>

          <SetOfferBox order={order} />

          <section className="rounded-xl border border-white/10 bg-[#23252b] p-4">
            <h3 className="text-sm font-semibold text-white">{t("buy.articles")}</h3>
            <ul className="mt-1 divide-y divide-white/5">
              {main.map((l) => (
                <ArticleRow key={`${l.role}-${l.color ?? ""}`} line={l} order={order} />
              ))}
              {main.length === 0 && <li className="py-6 text-center text-sm text-neutral-500">{t("bom.empty")}</li>}
            </ul>
          </section>

          {order.accessories.length > 0 && (
            <section className="rounded-xl border border-white/10 bg-[#23252b] p-4">
              <h3 className="text-sm font-semibold text-white">{t("buy.accessories")}</h3>
              <p className="text-xs text-neutral-500">{t("buy.accessoriesHint")}</p>
              <ul className="mt-1 divide-y divide-white/5">
                {order.accessories.map((l) => (
                  <ArticleRow
                    key={l.role}
                    line={l}
                    order={order}
                    control={
                      <input
                        type="checkbox"
                        aria-label={t("buy.include")}
                        checked={!state.skipped.includes(l.role)}
                        onChange={() => toggleAccessory(l.role)}
                        className="h-4 w-4 shrink-0 accent-[#2bb3ad]"
                      />
                    }
                  />
                ))}
              </ul>
            </section>
          )}

          <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#23252b] p-4 sm:flex-row sm:items-center">
            <div className="flex-1">
              <div className="text-xs text-neutral-400">{t("buy.total")}</div>
              <div className="text-2xl font-semibold tabular-nums text-white">{order.fmt(order.total)}</div>
              <div className="text-[11px] text-neutral-500">{t("bar.vat")}</div>
            </div>
            <button type="button" onClick={pdf.run} disabled={pdf.busy} className="flex items-center justify-center gap-2 rounded-md bg-white/5 px-4 py-2.5 text-sm text-neutral-200 hover:bg-white/10 disabled:opacity-50">
              <PrintIcon /> {t("review.pdf")}
            </button>
            <button
              type="button"
              onClick={buy}
              disabled={!canOrder || busy}
              className="flex items-center justify-center gap-2 rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-[#0f1f1e] hover:bg-accent-strong disabled:opacity-40"
            >
              <CartIcon /> {busy ? t("buy.busy") : t("buy.cart")}
            </button>
          </div>
          {order.status !== "live" && <p className="text-xs text-amber-400">{t("buy.offline")}</p>}
          {order.unavailable.length > 0 && <p className="text-xs text-amber-400">{t("bom.unavailableNote")}</p>}
          <p className="text-xs text-neutral-500">{t("buy.linkNote")}</p>
          <PriceSource />
          <button type="button" onClick={() => setStep(4)} className="text-sm text-neutral-400 hover:text-white">
            ← {t("common.back")}
          </button>
        </div>
      </div>
    </>
  );
}
