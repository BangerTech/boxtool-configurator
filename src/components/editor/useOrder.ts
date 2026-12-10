import { useMemo } from "react";
import { articleFor, formatPrice, useShop } from "../../commerce/shopStore";
import { LOCALE } from "../../i18n";
import { buildOrder } from "../../lib/order";
import { setChoiceOf, useStore } from "../../store";
import type { PanelColorId } from "../../types";

/** Order for the current arrangement plus formatting and the shop article behind each role. */
export function useOrder() {
  const { boxes, color, preferSet, skipped, lang, template, setDecor, vehicleId, custom } = useStore();
  const shop = useShop();
  const { status, config, products, currency } = shop;

  return useMemo(() => {
    const choice = setChoiceOf({ vehicleId, custom, template, setDecor });
    const order = buildOrder({ boxes, color, preferSet, skipped, ...choice }, { config, products });
    const fmt = (n: number) => formatPrice(n, currency, LOCALE[lang]);
    const article = (role: string, own?: PanelColorId) => articleFor({ config, products }, role, own ?? color);
    return { ...order, fmt, article, status };
  }, [boxes, color, preferSet, skipped, lang, status, config, products, currency, template, setDecor, vehicleId, custom]);
}

export type Order = ReturnType<typeof useOrder>;
