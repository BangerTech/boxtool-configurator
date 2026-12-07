import type { ColorId } from "../types";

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
  /** Base URL for share links; empty = current page. */
  shareBaseUrl: string;
  colorValues: Record<ColorId, string>;
  /** Role (e.g. "panel.S40C", "decor.oak.2x2", "set.M") -> shop product. */
  products: Record<string, ProductMapping>;
}

export interface ShopVariant {
  id: string;
  /** Price in major units (e.g. EUR). */
  price: number;
  available: boolean;
  options: Record<string, string>;
}

export interface ShopProduct {
  handle: string;
  title: string;
  url: string;
  variants: ShopVariant[];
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
