import { create } from "zustand";
import { catalog } from "../data/catalog";
import type { OrderLine, PriceOf } from "../lib/bom";
import type { ColorId } from "../types";
import { createAdapter } from ".";
import { DEFAULT_CONFIG } from "./config";
import { handlesOf, resolveVariant } from "./productMapping";
import type { CommerceAdapter, ShopConfig, ShopProduct } from "./types";

export const CONFIG_PROPERTY = "_Konfiguration";

interface ShopState {
  config: ShopConfig;
  adapter: CommerceAdapter | null;
  status: "idle" | "loading" | "live" | "fallback";
  products: Map<string, ShopProduct>;
  currency: string;
  error: string | null;
  init(config: ShopConfig): Promise<void>;
}

export const useShop = create<ShopState>()((set) => ({
  config: DEFAULT_CONFIG,
  adapter: null,
  status: "idle",
  products: new Map(),
  currency: DEFAULT_CONFIG.currency,
  error: null,

  async init(config) {
    const adapter = createAdapter(config);
    set({ config, adapter, status: "loading", currency: config.currency, error: null });
    try {
      const { products, currency } = await adapter.loadProducts(handlesOf(config));
      set({ products, currency: currency ?? config.currency, status: "live" });
    } catch (err) {
      console.warn("Shop-Preise konnten nicht geladen werden, nutze Fallback-Preise", err);
      set({ status: "fallback", error: err instanceof Error ? err.message : String(err) });
    }
  },
}));

/** Live price for a role in the chosen colour; null = not offered by the shop. Falls back to catalog prices offline. */
export function priceFor(s: Pick<ShopState, "status" | "config" | "products">, color: ColorId): PriceOf {
  if (s.status !== "live") return (role) => (s.config.products[role] ? (catalog.fallbackPrices[role] ?? null) : null);
  return (role) => resolveVariant(s.config, s.products, role, color)?.price ?? null;
}

export function productUrl(s: Pick<ShopState, "config" | "products">, role: string) {
  const mapping = s.config.products[role];
  if (!mapping) return null;
  return s.products.get(mapping.handle)?.url ?? `https://${s.config.shopDomain}/products/${mapping.handle}`;
}

/** Puts all available lines into the shop cart and sends the customer there. */
export async function checkout(lines: OrderLine[], color: ColorId, shareUrl: string) {
  const s = useShop.getState();
  if (!s.adapter || s.status !== "live") throw new Error("Shop-Anbindung nicht verfügbar");
  const cart = lines.flatMap((l) => {
    const v = resolveVariant(s.config, s.products, l.role, color);
    return v && l.qty > 0 ? [{ variantId: v.id, quantity: l.qty, properties: { [CONFIG_PROPERTY]: shareUrl } }] : [];
  });
  if (!cart.length) throw new Error("Keine bestellbaren Positionen");
  const { url, newTab } = await s.adapter.addToCart(cart, shareUrl);
  if (newTab) window.open(url, "_blank", "noopener");
  else window.location.href = url;
  return cart.length;
}

export function formatPrice(value: number, currency: string, locale: string) {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(value);
}
