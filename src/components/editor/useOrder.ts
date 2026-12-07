import { useMemo } from "react";
import { formatPrice, priceFor, useShop } from "../../commerce/shopStore";
import { bestSetOffer, countParts, lineTotal, packLines } from "../../lib/bom";
import { shareUrl as buildShareUrl } from "../../lib/share";
import { useStore } from "../../store";

/** Parts, priced order lines and the optional set offer for the current arrangement. */
export function useOrder() {
  const { boxes, color, preferSet, vehicleId, custom, presets } = useStore();
  const shop = useShop();
  const { status, config, products, currency } = shop;

  return useMemo(() => {
    const price = priceFor({ status, config, products }, color);
    const parts = countParts(boxes);
    const single = packLines(parts, price);
    const singleTotal = lineTotal(single);
    const offer = bestSetOffer(parts, price, color, singleTotal);
    const useSet = !!offer && preferSet;
    const lines = useSet ? offer!.lines : single;
    const total = useSet ? offer!.total : singleTotal;
    const fmt = (n: number) => formatPrice(n, currency, config.locale);
    const share = () => buildShareUrl({ vehicleId, custom, presets, color, boxes }, config.shareBaseUrl || undefined);
    return { parts, single, singleTotal, offer, useSet, lines, total, fmt, share, status, unavailable: lines.filter((l) => l.unitPrice == null) };
  }, [boxes, color, preferSet, status, config, products, currency, vehicleId, custom, presets]);
}
