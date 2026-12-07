import { fetchAjaxProducts } from "./ajaxProduct";
import type { CommerceAdapter } from "./types";

interface ShopifyGlobal {
  routes?: { root?: string };
  currency?: { active?: string };
  shop?: string;
}

export const shopifyGlobal = () => (window as unknown as { Shopify?: ShopifyGlobal }).Shopify;

/** Same-origin adapter for the widget inside a Shopify theme: Ajax API, no token, shop currency and market prices. */
export function createAjaxAdapter(): CommerceAdapter {
  const root = shopifyGlobal()?.routes?.root ?? "/";
  return {
    kind: "ajax",
    label: "Live-Preise aus diesem Shop",
    async loadProducts(handles) {
      return { products: await fetchAjaxProducts(root, handles), currency: shopifyGlobal()?.currency?.active ?? null };
    },
    async addToCart(lines) {
      const res = await fetch(`${root}cart/add.js`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ items: lines.map((l) => ({ id: Number(l.variantId), quantity: l.quantity, properties: l.properties })) }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { description?: string } | null;
        throw new Error(err?.description ?? `Warenkorb-Fehler (${res.status})`);
      }
      // Common theme hooks so cart drawers/counters refresh.
      document.dispatchEvent(new CustomEvent("cart:refresh", { bubbles: true }));
      document.documentElement.dispatchEvent(new CustomEvent("cart:refresh", { bubbles: true }));
      return { url: `${root}cart`, newTab: false };
    },
  };
}
