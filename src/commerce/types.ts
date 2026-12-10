import type { PanelColorId } from "../types";

export interface ProductMapping {
  handle: string;
  /** Option name -> value; "{color}" is replaced with the shop's value for the chosen colour. */
  options?: Record<string, string>;
}

export interface ShopConfig {
  shopDomain: string;
  adapter: "auto" | "ajax" | "storefront" | "public";
  storefrontToken: string;
  storefrontApiVersion: string;
  locale: string;
  currency: string;
  /** Page that opens shared configurations (`<url>#k=<id>`), e.g. the shop page with the widget; empty = `/k/<id>` on the configurator host. */
  shareBaseUrl: string;
  /** Configurator host serving `/api` and `/k`; empty = the asset base (same host as the app or embed script). */
  apiBase: string;
  colorValues: Record<PanelColorId, string>;
  /** Role (e.g. "panel.S40C", "decor.oak.2x2", "set.M") -> shop product. */
  products: Record<string, ProductMapping>;
}

export interface ShopVariant {
  id: string;
  /** Price in major units (e.g. EUR). */
  price: number;
  /** Struck-through "before" price; only set when higher than the price. */
  compareAtPrice: number | null;
  available: boolean;
  options: Record<string, string>;
  image: string | null;
}

export interface ShopProduct {
  handle: string;
  title: string;
  url: string;
  image: string | null;
  variants: ShopVariant[];
}

/** Offline copy of the shop articles (scripts/sync-shop.mjs), used when the shop cannot be reached. */
export interface ShopSnapshot {
  asOf: string;
  shopDomain: string;
  currency: string;
  products: ShopProduct[];
}

export interface CartLine {
  variantId: string;
  quantity: number;
  properties: Record<string, string>;
}

export interface CommerceAdapter {
  kind: "ajax" | "storefront" | "public";
  /** Short description for the UI, e.g. "Live-Preise aus www.boxxtool.com". */
  label: string;
  loadProducts(handles: string[]): Promise<{ products: Map<string, ShopProduct>; currency: string | null }>;
  /** Adds the lines to the shop cart and returns where to send the customer. */
  addToCart(lines: CartLine[], shareUrl: string): Promise<{ url: string; newTab: boolean }>;
}
