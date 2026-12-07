import defaults from "../../shop.config.json";
import type { ShopConfig } from "./types";

export const DEFAULT_CONFIG = defaults as ShopConfig;

/** Merges overrides (from data attributes, Liquid settings or env) into the defaults; product mappings merge per role. */
export function resolveConfig(...overrides: (Partial<ShopConfig> | null | undefined)[]): ShopConfig {
  let config: ShopConfig = { ...DEFAULT_CONFIG, colorValues: { ...DEFAULT_CONFIG.colorValues }, products: { ...DEFAULT_CONFIG.products } };
  for (const o of overrides) {
    if (!o) continue;
    const clean = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "")) as Partial<ShopConfig>;
    config = {
      ...config,
      ...clean,
      colorValues: { ...config.colorValues, ...clean.colorValues },
      products: { ...config.products, ...clean.products },
    };
  }
  return config;
}

export function envOverrides(): Partial<ShopConfig> {
  const env = import.meta.env;
  return {
    shopDomain: env.VITE_SHOP_DOMAIN,
    storefrontToken: env.VITE_STOREFRONT_TOKEN,
    adapter: env.VITE_SHOP_ADAPTER as ShopConfig["adapter"] | undefined,
  };
}
