import type { ShopProduct } from "./types";

/** Shape of Shopify's `/products/<handle>.js` response (prices in cents). */
interface AjaxProductJson {
  handle: string;
  title: string;
  url?: string;
  options: { name: string }[] | string[];
  variants: { id: number; price: number; available: boolean; options: string[] }[];
}

export async function fetchAjaxProduct(base: string, handle: string): Promise<ShopProduct | null> {
  const res = await fetch(`${base}products/${encodeURIComponent(handle)}.js`, { headers: { Accept: "application/json" } });
  if (!res.ok) return null;
  const p = (await res.json()) as AjaxProductJson;
  const names = p.options.map((o) => (typeof o === "string" ? o : o.name));
  return {
    handle: p.handle,
    title: p.title,
    url: `${base}products/${p.handle}`,
    variants: p.variants.map((v) => ({
      id: String(v.id),
      price: v.price / 100,
      available: v.available,
      options: Object.fromEntries(names.map((n, i) => [n, v.options[i]])),
    })),
  };
}

export async function fetchAjaxProducts(base: string, handles: string[]) {
  const results = await Promise.all(handles.map((h) => fetchAjaxProduct(base, h).catch(() => null)));
  const products = new Map<string, ShopProduct>();
  for (const p of results) if (p) products.set(p.handle, p);
  if (!products.size) throw new Error("Keine Produkte geladen");
  return products;
}
