import { useEffect } from "react";
import { useShop } from "../commerce/shopStore";
import { customVehicle } from "../data/catalog";
import { apiRoot, loadConfig, previewOf, saveConfig, shortLink } from "../lib/cloud";
import { buildOrder } from "../lib/order";
import { decodeShare, encodeShare, readCloudIdFromLocation, readShareFromLocation, shareUrl } from "../lib/share";
import { setChoiceOf, useStore } from "../store";
import { sceneCanvas, scenePreview } from "./three/sceneCanvas";

const AUTOSAVE_MS = 2000;
let pending: Promise<string | null> | null = null;

const codeOf = (s: ReturnType<typeof useStore.getState>) =>
  encodeShare({ vehicleId: s.vehicleId, custom: s.custom, presets: s.presets, color: s.color, boxes: s.boxes });

/** On the configurator's own host the address bar follows the short link, so a reload keeps the configuration. */
function showInAddressBar(id: string) {
  const config = useShop.getState().config;
  const own = !config.shareBaseUrl && new URL(apiRoot(config), window.location.href).origin === window.location.origin;
  if (own && window.location.pathname !== `/k/${id}`) window.history.replaceState(null, "", `/k/${id}`);
}

/** Saves now (if anything changed) and resolves to the short link id; null if the server is not reachable. */
export function saveNow(): Promise<string | null> {
  const run = async () => {
    const s = useStore.getState();
    const shop = useShop.getState();
    const data = codeOf(s);
    if (s.cloud && s.cloud.saved === data) return s.cloud.id;
    scenePreview.current = previewOf(sceneCanvas.current) ?? scenePreview.current;
    const order = buildOrder({ ...s, ...setChoiceOf(s) }, shop);
    try {
      const id = await saveConfig(shop.config, s.cloud?.id ?? null, {
        data,
        vehicleId: s.vehicleId,
        totalCents: Math.round(order.total * 100),
        currency: shop.currency,
        preview: scenePreview.current,
      });
      useStore.getState().setCloud({ id, saved: data });
      showInAddressBar(id);
      return id;
    } catch (err) {
      console.warn("[boxxtool] Speichern auf dem Server fehlgeschlagen", err);
      return null;
    }
  };
  pending = (pending ?? Promise.resolve(null)).then(run, run);
  return pending;
}

/** Fixed short link of the configuration, or a self-contained hash link when the server is not available. */
export async function linkNow(): Promise<{ url: string; short: boolean }> {
  const id = await saveNow();
  const s = useStore.getState();
  const config = useShop.getState().config;
  if (id) return { url: shortLink(config, id), short: true };
  return { url: shareUrl({ vehicleId: s.vehicleId, custom: s.custom, presets: s.presets, color: s.color, boxes: s.boxes }, config.shareBaseUrl || undefined), short: false };
}

/** Loads a shared configuration from the address, then saves every change (debounced) from the build step on. */
export function useCloud() {
  useEffect(() => {
    const id = readCloudIdFromLocation();
    const code = readShareFromLocation();
    if (id) {
      loadConfig(useShop.getState().config, id)
        .then((r) => {
          const shared = decodeShare(r.data, customVehicle);
          if (shared) useStore.getState().loadShared(shared, { id, saved: r.data });
        })
        .catch(() => useStore.getState().sayKey("notice.linkNotFound"));
    } else if (code) {
      const shared = decodeShare(code, customVehicle);
      if (shared) useStore.getState().loadShared(shared);
    }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useStore.subscribe((s, prev) => {
      const changed = s.boxes !== prev.boxes || s.color !== prev.color || s.vehicleId !== prev.vehicleId || s.custom !== prev.custom;
      if (!changed || s.step < 3 || !s.boxes.length) return;
      clearTimeout(timer);
      timer = setTimeout(() => void saveNow(), AUTOSAVE_MS);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);
}
