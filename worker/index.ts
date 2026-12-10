/**
 * Cloudflare Worker in front of the static configurator: a small API on D1 for saved configurations and the
 * short link /k/<id> with link preview (Open Graph). Everything else is served from the static assets.
 * Schema: migrations/0001_configurations.sql.
 */

interface D1Result<T> {
  results: T[];
}
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
  all<T>(): Promise<D1Result<T>>;
}
interface D1Database {
  prepare(sql: string): D1Statement;
}
interface Fetcher {
  fetch(input: Request | string): Promise<Response>;
}
interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}
interface Element {
  append(content: string, options?: { html?: boolean }): void;
}
declare class HTMLRewriter {
  on(selector: string, handlers: { element(el: Element): void }): HTMLRewriter;
  transform(res: Response): Response;
}

interface Payload {
  data?: unknown;
  vehicleId?: unknown;
  totalCents?: unknown;
  currency?: unknown;
  preview?: unknown;
}

const MAX_DATA = 64 * 1024;
const MAX_PREVIEW = 400 * 1024;
const ID_CHARS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Edit-Key",
  "Access-Control-Max-Age": "86400",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...CORS } });
const fail = (status: number, error: string) => json({ error }, status);

function randomId(length: number) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => ID_CHARS[b % ID_CHARS.length]).join("");
}

async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function previewBytes(value: unknown): Uint8Array | null {
  if (typeof value !== "string") return null;
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!m || m[1].length > MAX_PREVIEW) return null;
  const bin = atob(m[1]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function readPayload(req: Request) {
  const body = (await req.json().catch(() => null)) as Payload | null;
  if (!body || typeof body.data !== "string" || !body.data || body.data.length > MAX_DATA) return null;
  if (typeof body.vehicleId !== "string" || body.vehicleId.length > 64) return null;
  return {
    data: body.data,
    vehicleId: body.vehicleId,
    totalCents: Number.isFinite(body.totalCents) ? Math.round(body.totalCents as number) : null,
    currency: typeof body.currency === "string" ? body.currency.slice(0, 3) : null,
    preview: previewBytes(body.preview),
  };
}

async function authorized(env: Env, id: string, req: Request) {
  const key = req.headers.get("X-Edit-Key");
  if (!key) return false;
  const row = await env.DB.prepare("SELECT edit_key_hash FROM configurations WHERE id = ?").bind(id).first<{ edit_key_hash: string }>();
  return row != null && row.edit_key_hash === (await sha256(key));
}

async function api(req: Request, env: Env, parts: string[]) {
  const now = new Date().toISOString();
  const [resource, id, sub] = parts;

  if (resource === "configs" && !id && req.method === "POST") {
    const p = await readPayload(req);
    if (!p) return fail(400, "invalid payload");
    const editKey = randomId(32);
    const hash = await sha256(editKey);
    for (let attempt = 0; attempt < 4; attempt++) {
      const newId = randomId(8);
      try {
        await env.DB.prepare(
          "INSERT INTO configurations (id, edit_key_hash, data, vehicle_id, total_cents, currency, preview, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
          .bind(newId, hash, p.data, p.vehicleId, p.totalCents, p.currency, p.preview, now, now)
          .run();
        return json({ id: newId, editKey }, 201);
      } catch (err) {
        if (!String(err).includes("UNIQUE")) throw err;
      }
    }
    return fail(500, "no free id");
  }

  if (resource === "configs" && id && !sub && req.method === "PUT") {
    if (!(await authorized(env, id, req))) return fail(403, "forbidden");
    const p = await readPayload(req);
    if (!p) return fail(400, "invalid payload");
    await env.DB.prepare(
      "UPDATE configurations SET data = ?, vehicle_id = ?, total_cents = ?, currency = ?, preview = COALESCE(?, preview), updated_at = ? WHERE id = ?",
    )
      .bind(p.data, p.vehicleId, p.totalCents, p.currency, p.preview, now, id)
      .run();
    return json({ id });
  }

  if (resource === "configs" && id && !sub && req.method === "GET") {
    const row = await env.DB.prepare("SELECT id, data, ordered, updated_at FROM configurations WHERE id = ?")
      .bind(id)
      .first<{ id: string; data: string; ordered: number; updated_at: string }>();
    if (!row) return fail(404, "not found");
    return json({ id: row.id, data: row.data, ordered: row.ordered === 1, updatedAt: row.updated_at });
  }

  if (resource === "configs" && id && sub === "preview.jpg" && req.method === "GET") {
    const row = await env.DB.prepare("SELECT preview FROM configurations WHERE id = ?").bind(id).first<{ preview: ArrayBuffer | number[] | null }>();
    if (!row?.preview) return fail(404, "no preview");
    const bytes = row.preview instanceof ArrayBuffer ? new Uint8Array(row.preview) : new Uint8Array(row.preview);
    return new Response(bytes, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=300", ...CORS } });
  }

  if (resource === "configs" && id && sub === "ordered" && req.method === "POST") {
    if (!(await authorized(env, id, req))) return fail(403, "forbidden");
    await env.DB.prepare("UPDATE configurations SET ordered = 1, updated_at = ? WHERE id = ?").bind(now, id).run();
    return json({ id, ordered: true });
  }

  if (resource === "custom-vehicles" && !id && req.method === "POST") {
    const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const mm = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 && (v as number) < 20000 ? (v as number) : null);
    const [l, w, h] = [mm(b?.lengthMm), mm(b?.widthMm), mm(b?.heightMm)];
    if (l == null || w == null || h == null) return fail(400, "invalid size");
    await env.DB.prepare("INSERT INTO custom_vehicles (length_mm, width_mm, height_mm, wheel_width_mm, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(l, w, h, mm(b?.wheelWidthMm), now)
      .run();
    return json({ ok: true }, 201);
  }

  return fail(404, "unknown endpoint");
}

const escapeAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** The app itself with link-preview tags for this configuration; the app reads the id from the path. */
async function shortLinkPage(req: Request, env: Env, id: string) {
  const url = new URL(req.url);
  const page = await env.ASSETS.fetch(new Request(new URL("/", url).href, { headers: req.headers }));
  const row = await env.DB.prepare("SELECT vehicle_id, preview IS NOT NULL AS has_preview FROM configurations WHERE id = ?")
    .bind(id)
    .first<{ vehicle_id: string; has_preview: number }>();
  if (!row) return page;
  const title = "Mein boxxtool-Camper-Ausbau";
  const description = "Konfiguration im boxxtool Camper-Konfigurator ansehen, anpassen und bestellen.";
  const tags = [
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${escapeAttr(title)}">`,
    `<meta property="og:description" content="${escapeAttr(description)}">`,
    `<meta property="og:url" content="${escapeAttr(url.href)}">`,
    `<meta name="twitter:card" content="${row.has_preview ? "summary_large_image" : "summary"}">`,
  ];
  if (row.has_preview) {
    const image = new URL(`/api/configs/${id}/preview.jpg`, url).href;
    tags.push(
      `<meta property="og:image" content="${escapeAttr(image)}">`,
      `<meta property="og:image:width" content="600">`,
      `<meta property="og:image:height" content="315">`,
    );
  }
  const res = new HTMLRewriter()
    .on("head", { element: (el) => el.append(tags.join(""), { html: true }) })
    .transform(page);
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", "no-cache");
  return new Response(res.body, { status: 200, headers });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
      try {
        return await api(req, env, url.pathname.slice(5).split("/").filter(Boolean));
      } catch (err) {
        console.error(err);
        return fail(500, "server error");
      }
    }
    const k = /^\/k\/([A-Za-z0-9]{4,16})\/?$/.exec(url.pathname);
    if (k && req.method === "GET") return shortLinkPage(req, env, k[1]);
    return env.ASSETS.fetch(req);
  },
};
