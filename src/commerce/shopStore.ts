import { create } from "zustand";
import type { OrderLine, PriceOf } from "../lib/bom";
import snapshotJson from "../data/shop-snapshot.json";
import type { PanelColorId } from "../types";
import { createAdapter } from ".";
import { DEFAULT_CONFIG } from "./config";
import { handlesOf, resolveVariant } from "./productMapping";
import type { CommerceAdapter, ShopConfig, ShopProduct, ShopSnapshot } from "./types";

export const CONFIG_PROPERTY = "_Konfiguration";

const snapshot = snapshotJson as ShopSnapshot;
const snapshotProducts = new Map(snapshot.products.map((p) => [p.handle, p]));

interface ShopState {
  config: ShopConfig;
  adapter: CommerceAdapter | null;
  /** "fallback": the shop could not be reached, titles and prices come from the snapshot of `snapshotDate`. */
  status: "idle" | "loading" | "live" | "fallback";
  products: Map<string, ShopProduct>;
  currency: string;
  snapshotDate: string;
  error: string | null;
  init(config: ShopConfig): Promise<void>;
}

export const useShop = create<ShopState>()((set) => ({
  config: DEFAULT_CONFIG,
  adapter: null,
  status: "idle",
  products: snapshotProducts,
  currency: snapshot.currency,
  snapshotDate: snapshot.asOf,
  error: null,

  async init(config) {
    const adapter = createAdapter(config);
    set({ config, adapter, status: "loading", currency: config.currency, error: null });
    try {
      const { products, currency } = await adapter.loadProducts(handlesOf(config));
      set({ products, currency: currency ?? config.currency, status: "live" });
    } catch (err) {
      console.warn("[boxxtool] Shop nicht erreichbar, nutze Snapshot vom", snapshot.asOf, err);
      set({ products: snapshotProducts, currency: snapshot.currency, status: "fallback", error: err instanceof Error ? err.message : String(err) });
    }
  },
}));

type ShopView = Pick<ShopState, "config" | "products">;

/** Price for a role in the chosen colour; null = not offered by the shop in this colour. */
export function priceFor(s: ShopView, color: PanelColorId): PriceOf {
  return (role) => resolveVariant(s.config, s.products, role, color)?.price ?? null;
}

export interface Article {
  title: string;
  url: string;
  image: string | null;
  price: number | null;
  compareAtPrice: number | null;
}

/** Shop article behind a role: shop title, product link, image of the chosen variant, prices. */
export function articleFor(s: ShopView, role: string, color: PanelColorId): Article | null {
  const mapping = s.config.products[role];
  if (!mapping) return null;
  const product = s.products.get(mapping.handle);
  if (!product) return null;
  const v = resolveVariant(s.config, s.products, role, color);
  return {
    title: product.title,
    url: product.url || `https://${s.config.shopDomain}/products/${mapping.handle}`,
    image: v?.image ?? product.image,
    price: v?.price ?? null,
    compareAtPrice: v?.compareAtPrice ?? null,
  };
}

/** Puts the lines into the shop cart and sends the customer there. */
export async function checkout(lines: OrderLine[], color: PanelColorId, shareUrl: string) {
  const s = useShop.getState();
  if (!s.adapter || s.status !== "live") throw new Error("Shop-Anbindung nicht verfügbar");
  const cart = lines.flatMap((l) => {
    const v = resolveVariant(s.config, s.products, l.role, l.color ?? color);
    return v && l.qty > 0 ? [{ variantId: v.id, quantity: l.qty, properties: { [CONFIG_PROPERTY]: shareUrl } }] : [];
  });
  if (!cart.length) throw new Error("Keine bestellbaren Positionen");
  const { url, newTab } = await s.adapter.addToCart(cart, shareUrl);
  if (newTab) window.open(url, "_blank", "noopener");
  else window.location.href = url;
  return cart.length;
}

/** Shopify CDN images scale on request; keeps thumbnails light. */
export const thumb = (src: string, width: number) => `${src}${src.includes("?") ? "&" : "?"}width=${width}`;

export function formatPrice(value: number, currency: string, locale: string) {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(value);
}
