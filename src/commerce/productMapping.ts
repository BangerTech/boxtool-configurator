import type { PanelColorId } from "../types";
import type { ShopConfig, ShopProduct, ShopVariant } from "./types";

export function handlesOf(config: ShopConfig) {
  return [...new Set(Object.values(config.products).map((m) => m.handle))];
}

/** The variant for a role in the chosen colour, or null if the shop does not offer it. */
export function resolveVariant(config: ShopConfig, products: Map<string, ShopProduct>, role: string, color: PanelColorId): ShopVariant | null {
  const mapping = config.products[role];
  if (!mapping) return null;
  const product = products.get(mapping.handle);
  if (!product) return null;
  const wanted = Object.entries(mapping.options ?? {}).map(([name, tpl]) => [name, tpl.replace("{color}", config.colorValues[color])]);
  const variant = product.variants.find((v) => wanted.every(([name, value]) => v.options[name] === value));
  return variant && variant.available ? variant : null;
}
