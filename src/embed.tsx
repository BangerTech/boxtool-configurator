import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import App from "./App";
import { resolveConfig } from "./commerce/config";
import type { ShopConfig } from "./commerce/types";
import css from "./index.css?inline";
import { setAssetBase } from "./lib/assets";

const TAG = "boxxtool-configurator";

/** Images live next to the script on the configurator host (script: <host>/embed/boxxtool-configurator.js). */
const scriptSrc = (document.currentScript as HTMLScriptElement | null)?.src;
if (scriptSrc) setAssetBase(new URL("../", scriptSrc).href);

/**
 * `@property` rules are ignored inside a shadow root, but Tailwind 4 relies on them for
 * shadows, transforms and gradients, so they are registered once on the document.
 */
function registerProperties() {
  if (document.getElementById(`${TAG}-properties`)) return;
  const rules = css.match(/@property[^{]+\{[^}]*\}/g);
  if (!rules) return;
  const style = document.createElement("style");
  style.id = `${TAG}-properties`;
  style.textContent = rules.join("\n");
  document.head.appendChild(style);
}

function parseJson(text: string | null): Partial<ShopConfig> | null {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    console.warn(`<${TAG}>: data-config ist kein gültiges JSON`);
    return null;
  }
}

/**
 * <boxxtool-configurator data-shop-domain="…" data-storefront-token="…" data-adapter="ajax" data-height="85vh" data-api-base="…"
 *   data-config='{"products": {…}}'></boxxtool-configurator>
 * A `<script type="application/json">` child is read as config as well (used by the Liquid section).
 */
class BoxxtoolConfigurator extends HTMLElement {
  private root: Root | null = null;

  connectedCallback() {
    if (this.root) return;
    registerProperties();

    const d = this.dataset;
    if (d.assetBase) setAssetBase(d.assetBase);
    const inline = this.querySelector('script[type="application/json"]');
    const config = resolveConfig(parseJson(inline?.textContent ?? null), parseJson(d.config ?? null), {
      shopDomain: d.shopDomain,
      storefrontToken: d.storefrontToken,
      adapter: d.adapter as ShopConfig["adapter"] | undefined,
      shareBaseUrl: d.shareBaseUrl,
      apiBase: d.apiBase ?? (scriptSrc ? new URL("../", scriptSrc).href : undefined),
      locale: d.locale,
      currency: d.currency,
    });

    this.style.display = "block";
    this.style.height = d.height || "85vh";
    this.style.minHeight = "600px";
    this.style.position = "relative";

    const shadow = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `${css}\n:host{display:block;contain:content}`;
    const mount = document.createElement("div");
    mount.style.height = "100%";
    shadow.replaceChildren(style, mount);

    this.root = createRoot(mount);
    this.root.render(
      <StrictMode>
        <App config={config} />
      </StrictMode>,
    );
  }

  disconnectedCallback() {
    this.root?.unmount();
    this.root = null;
  }
}

if (!customElements.get(TAG)) customElements.define(TAG, BoxxtoolConfigurator);
