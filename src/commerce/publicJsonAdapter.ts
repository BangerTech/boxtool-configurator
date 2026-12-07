import { fetchAjaxProducts } from "./ajaxProduct";
import type { CommerceAdapter, ShopConfig } from "./types";

/**
 * Standalone adapter without token: the public product endpoints of a Shopify shop allow cross-origin reads,
 * the cart is filled via a cart permalink (opens checkout in a new tab).
 */
export function createPublicJsonAdapter(config: ShopConfig): CommerceAdapter {
  const base = `https://${config.shopDomain}/`;
  return {
    kind: "public",
    label: `Live-Preise aus ${config.shopDomain}`,
    async loadProducts(handles) {
      return { products: await fetchAjaxProducts(base, handles), currency: null };
    },
    async addToCart(lines, shareUrl) {
      const items = lines.map((l) => `${l.variantId}:${l.quantity}`).join(",");
      const url = `${base}cart/${items}?attributes[Konfiguration]=${encodeURIComponent(shareUrl)}`;
      return { url, newTab: true };
    },
  };
}
