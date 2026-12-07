import type { CommerceAdapter, ShopConfig, ShopProduct } from "./types";

interface GqlProduct {
  handle: string;
  title: string;
  onlineStoreUrl: string | null;
  variants: {
    nodes: { id: string; availableForSale: boolean; price: { amount: string; currencyCode: string }; selectedOptions: { name: string; value: string }[] }[];
  };
}

/** Standalone adapter with a (public) Storefront API token: GraphQL prices, cart via cartCreate -> checkoutUrl. */
export function createStorefrontAdapter(config: ShopConfig): CommerceAdapter {
  const endpoint = `https://${config.shopDomain}/api/${config.storefrontApiVersion}/graphql.json`;

  async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Storefront-Access-Token": config.storefrontToken },
      body: JSON.stringify({ query, variables }),
    });
    const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
    if (!res.ok || json.errors?.length || !json.data) throw new Error(json.errors?.[0]?.message ?? `Storefront API ${res.status}`);
    return json.data;
  }

  return {
    kind: "storefront",
    label: `Live-Preise aus ${config.shopDomain} (Storefront API)`,
    async loadProducts(handles) {
      const fields = handles
        .map(
          (h, i) =>
            `p${i}: product(handle: ${JSON.stringify(h)}) { handle title onlineStoreUrl variants(first: 100) { nodes { id availableForSale price { amount currencyCode } selectedOptions { name value } } } }`,
        )
        .join("\n");
      const data = await gql<Record<string, GqlProduct | null>>(`query { ${fields} }`);
      const products = new Map<string, ShopProduct>();
      let currency: string | null = null;
      for (const p of Object.values(data)) {
        if (!p) continue;
        currency ??= p.variants.nodes[0]?.price.currencyCode ?? null;
        products.set(p.handle, {
          handle: p.handle,
          title: p.title,
          url: p.onlineStoreUrl ?? `https://${config.shopDomain}/products/${p.handle}`,
          variants: p.variants.nodes.map((v) => ({
            id: v.id,
            price: Number(v.price.amount),
            available: v.availableForSale,
            options: Object.fromEntries(v.selectedOptions.map((o) => [o.name, o.value])),
          })),
        });
      }
      if (!products.size) throw new Error("Keine Produkte geladen");
      return { products, currency };
    },
    async addToCart(lines, shareUrl) {
      const data = await gql<{ cartCreate: { cart: { checkoutUrl: string } | null; userErrors: { message: string }[] } }>(
        `mutation($input: CartInput!) { cartCreate(input: $input) { cart { checkoutUrl } userErrors { message } } }`,
        {
          input: {
            attributes: [{ key: "Konfiguration", value: shareUrl }],
            lines: lines.map((l) => ({
              merchandiseId: l.variantId,
              quantity: l.quantity,
              attributes: Object.entries(l.properties).map(([key, value]) => ({ key, value })),
            })),
          },
        },
      );
      const { cart, userErrors } = data.cartCreate;
      if (!cart) throw new Error(userErrors[0]?.message ?? "Warenkorb konnte nicht erstellt werden");
      return { url: cart.checkoutUrl, newTab: false };
    },
  };
}
