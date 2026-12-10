import type { ShopConfig } from "../commerce/types";
import type { Vehicle } from "../types";
import { assetUrl } from "./assets";

/**
 * Server copy of a configuration (Worker API + D1, see worker/index.ts). No login: whoever created a
 * configuration keeps its edit key in this browser; everyone else saves changes into a copy with its own link.
 */
const KEYS = "boxxtool-edit-keys";

export interface CloudPayload {
  /** encodeShare() of the configuration. */
  data: string;
  vehicleId: string;
  totalCents: number;
  currency: string;
  /** JPEG data URL of the 3D view, about 600 x 315 px. */
  preview: string | null;
}

export function apiRoot(config: Pick<ShopConfig, "apiBase">) {
  const root = config.apiBase || assetUrl("");
  return root.endsWith("/") ? root : `${root}/`;
}

export function shortLink(config: Pick<ShopConfig, "apiBase" | "shareBaseUrl">, id: string) {
  if (config.shareBaseUrl) return `${config.shareBaseUrl.split("#")[0]}#k=${id}`;
  return new URL(`k/${id}`, new URL(apiRoot(config), window.location.href)).href;
}

function keys(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEYS) ?? "{}");
  } catch {
    return {};
  }
}

export const editKeyOf = (id: string) => keys()[id] ?? null;

function rememberKey(id: string, key: string) {
  try {
    localStorage.setItem(KEYS, JSON.stringify({ ...keys(), [id]: key }));
  } catch {
    // Private mode: the link still works, later changes just go into a copy.
  }
}

async function call<T>(root: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${root}api/${path}`, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.includes("application/json")) throw new Error(`API ${res.status}`);
  return (await res.json()) as T;
}

/** Writes the configuration: updates `id` if this browser owns it, otherwise creates a new one. Returns the id. */
export async function saveConfig(config: Pick<ShopConfig, "apiBase">, id: string | null, payload: CloudPayload): Promise<string> {
  const root = apiRoot(config);
  const key = id ? editKeyOf(id) : null;
  if (id && key) {
    await call(root, `configs/${id}`, { method: "PUT", headers: { "X-Edit-Key": key }, body: JSON.stringify(payload) });
    return id;
  }
  const created = await call<{ id: string; editKey: string }>(root, "configs", { method: "POST", body: JSON.stringify(payload) });
  rememberKey(created.id, created.editKey);
  return created.id;
}

export async function loadConfig(config: Pick<ShopConfig, "apiBase">, id: string) {
  return call<{ id: string; data: string; ordered: boolean; updatedAt: string }>(apiRoot(config), `configs/${id}`);
}

export async function markOrdered(config: Pick<ShopConfig, "apiBase">, id: string) {
  const key = editKeyOf(id);
  if (!key) return;
  await call(apiRoot(config), `configs/${id}/ordered`, { method: "POST", headers: { "X-Edit-Key": key }, body: "{}" });
}

/** Anonymous record of entered cargo dimensions, so boxxtool sees which vehicles are missing. */
export function reportCustomVehicle(config: Pick<ShopConfig, "apiBase">, v: Vehicle) {
  call(apiRoot(config), "custom-vehicles", {
    method: "POST",
    body: JSON.stringify({ lengthMm: v.lengthMm, widthMm: v.widthMm, heightMm: v.heightMm, wheelWidthMm: v.wheelWidthMm }),
  }).catch(() => undefined);
}

/** Small JPEG of the current 3D view for the link preview. */
export function previewOf(canvas: HTMLCanvasElement | null): string | null {
  if (!canvas || !canvas.width) return null;
  try {
    const out = document.createElement("canvas");
    out.width = 600;
    out.height = 315;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = "#1c1d22";
    ctx.fillRect(0, 0, out.width, out.height);
    const scale = Math.max(out.width / canvas.width, out.height / canvas.height);
    const w = canvas.width * scale;
    const h = canvas.height * scale;
    ctx.drawImage(canvas, (out.width - w) / 2, (out.height - h) / 2, w, h);
    return out.toDataURL("image/jpeg", 0.78);
  } catch {
    return null;
  }
}
