import type { ShopProduct } from "./types";

/** Shape of Shopify's `/products/<handle>.js` response (prices in cents, image URLs often protocol-relative). */
export interface AjaxProductJson {
  handle: string;
  title: string;
  url?: string;
  featured_image?: string | null;
  options: { name: string }[] | string[];
  variants: {
    id: number;
    price: number;
    compare_at_price?: number | null;
    available: boolean;
    options: string[];
    featured_image?: { src: string } | null;
  }[];
}

const absolute = (src: string | null | undefined) => (src ? (src.startsWith("//") ? `https:${src}` : src) : null);

export function fromAjaxJson(p: AjaxProductJson, base: string): ShopProduct {
  const names = p.options.map((o) => (typeof o === "string" ? o : o.name));
  return {
    handle: p.handle,
    title: p.title,
    url: `${base}products/${p.handle}`,
    image: absolute(p.featured_image),
    variants: p.variants.map((v) => ({
      id: String(v.id),
      price: v.price / 100,
      compareAtPrice: v.compare_at_price && v.compare_at_price > v.price ? v.compare_at_price / 100 : null,
      available: v.available,
      options: Object.fromEntries(names.map((n, i) => [n, v.options[i]])),
      image: absolute(v.featured_image?.src),
    })),
  };
}

export async function fetchAjaxProduct(base: string, handle: string): Promise<ShopProduct | null> {
  const res = await fetch(`${base}products/${encodeURIComponent(handle)}.js`, { headers: { Accept: "application/json" } });
  if (!res.ok) return null;
  return fromAjaxJson((await res.json()) as AjaxProductJson, base);
}

export async function fetchAjaxProducts(base: string, handles: string[]) {
  const results = await Promise.all(handles.map((h) => fetchAjaxProduct(base, h).catch(() => null)));
  const products = new Map<string, ShopProduct>();
  for (const p of results) if (p) products.set(p.handle, p);
  if (!products.size) throw new Error("Keine Produkte geladen");
  return products;
}
