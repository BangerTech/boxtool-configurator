// Writes src/data/shop-snapshot.json: title, prices, compare-at prices and image URLs of every article in
// shop.config.json, read from the shop's public product endpoints. The configurator uses the snapshot only
// when the shop cannot be reached. Run: node scripts/sync-shop.mjs
import { readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const config = JSON.parse(await readFile(new URL("shop.config.json", root), "utf8"));
const base = `https://${config.shopDomain}/`;
const handles = [...new Set(Object.values(config.products).map((m) => m.handle))];

const absolute = (src) => (src ? (src.startsWith("//") ? `https:${src}` : src) : null);

const products = [];
for (const handle of handles) {
  const res = await fetch(`${base}products/${handle}.js`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`${handle}: HTTP ${res.status}`);
  const p = await res.json();
  const names = p.options.map((o) => (typeof o === "string" ? o : o.name));
  products.push({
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
  });
  console.log(`${p.title} (${p.variants.length} Varianten)`);
}

const snapshot = { asOf: new Date().toISOString().slice(0, 10), shopDomain: config.shopDomain, currency: config.currency, products };
await writeFile(new URL("src/data/shop-snapshot.json", root), `${JSON.stringify(snapshot, null, 1)}\n`);
console.log(`${products.length} Artikel gespeichert.`);
