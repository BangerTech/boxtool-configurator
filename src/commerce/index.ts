import { createAjaxAdapter, shopifyGlobal } from "./ajaxAdapter";
import { createPublicJsonAdapter } from "./publicJsonAdapter";
import { createStorefrontAdapter } from "./storefrontAdapter";
import type { CommerceAdapter, ShopConfig } from "./types";

/** "auto": Ajax API inside a Shopify storefront, Storefront API with a token, otherwise public product JSON. */
export function createAdapter(config: ShopConfig): CommerceAdapter {
  const kind =
    config.adapter !== "auto" ? config.adapter : shopifyGlobal()?.routes ? "ajax" : config.storefrontToken ? "storefront" : "public";
  if (kind === "ajax") return createAjaxAdapter();
  if (kind === "storefront") return createStorefrontAdapter(config);
  return createPublicJsonAdapter(config);
}

export * from "./types";
