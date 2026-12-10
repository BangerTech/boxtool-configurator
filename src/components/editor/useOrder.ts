import { useMemo } from "react";
import { articleFor, formatPrice, useShop } from "../../commerce/shopStore";
import { LOCALE } from "../../i18n";
import { buildOrder } from "../../lib/order";
import { useStore } from "../../store";

/** Order for the current arrangement plus formatting and the shop article behind each role. */
export function useOrder() {
  const { boxes, color, preferSet, skipped, lang } = useStore();
  const shop = useShop();
  const { status, config, products, currency } = shop;

  return useMemo(() => {
    const order = buildOrder({ boxes, color, preferSet, skipped }, { config, products });
    const fmt = (n: number) => formatPrice(n, currency, LOCALE[lang]);
    const article = (role: string) => articleFor({ config, products }, role, color);
    return { ...order, fmt, article, status };
  }, [boxes, color, preferSet, skipped, lang, status, config, products, currency]);
}

export type Order = ReturnType<typeof useOrder>;
