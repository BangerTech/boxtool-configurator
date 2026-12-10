import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";
import { catalog } from "../data/catalog";
import type { Box, ColorId, DecorKind, PanelColorId, Rotation, Vehicle } from "../types";
import type { PresetId } from "../presets";
import { newId } from "../presets/fill";

export const SHARE_PARAM = "bx";

export interface SharedState {
  vehicleId: string;
  custom: Vehicle | null;
  presets: PresetId[];
  color: ColorId;
  boxes: Box[];
}

/** Index = code in the link; append only, so old links keep their meaning. */
const DECOR: DecorKind[] = ["none", "oak", "diy", "knotty"];
/** Own box colour, index 0 = configuration colour; append only. */
const OWN_COLOR: (PanelColorId | undefined)[] = [undefined, "hellgrau", "anthrazit", "klartuerkis", "transluzent", "maerzgruen", "melonengelb", "verkehrsrot"];

/**
 * Compact, versioned encoding: boxes as [module, x, y, z, rot, flags, decor, own colour, decor faces], the last two
 * optional; decor faces as bit mask over the directions (bit n = direction n).
 */
export function encodeShare(s: SharedState) {
  const payload = {
    v: 1,
    veh: s.vehicleId,
    c: s.custom ? [s.custom.lengthMm, s.custom.widthMm, s.custom.heightMm, s.custom.wheelWidthMm] : undefined,
    p: s.presets,
    col: s.color,
    b: s.boxes.map((b) => {
      const row = [
        catalog.modules.findIndex((m) => m.id === b.module),
        b.x,
        b.y,
        b.z,
        b.rot,
        (b.closed ? 1 : 0) | (b.frontOpen ? 2 : 0),
        DECOR.indexOf(b.decor),
      ];
      const color = b.color ? OWN_COLOR.indexOf(b.color) : 0;
      if (b.decorFaces) return [...row, color, b.decorFaces.reduce<number>((m, f) => m | (1 << f), 0)];
      return color ? [...row, color] : row;
    }),
  };
  return compressToEncodedURIComponent(JSON.stringify(payload));
}

export function decodeShare(code: string, makeCustom: (l: number, w: number, h: number, wheel: number) => Vehicle): SharedState | null {
  try {
    const json = decompressFromEncodedURIComponent(code);
    if (!json) return null;
    const p = JSON.parse(json);
    if (p.v !== 1 || !Array.isArray(p.b)) return null;
    return {
      vehicleId: String(p.veh),
      custom: Array.isArray(p.c) ? makeCustom(p.c[0], p.c[1], p.c[2], p.c[3]) : null,
      presets: Array.isArray(p.p) ? p.p : [],
      color: p.col ?? "anthrazit",
      boxes: p.b
        .filter((r: unknown) => Array.isArray(r) && r.length >= 7 && catalog.modules[r[0] as number])
        .map((r: number[]) => ({
          id: newId(),
          module: catalog.modules[r[0]].id,
          x: r[1],
          y: r[2],
          z: r[3],
          rot: (r[4] % 4) as Rotation,
          closed: !!(r[5] & 1),
          frontOpen: !!(r[5] & 2),
          decor: DECOR[r[6]] ?? "none",
          ...(OWN_COLOR[r[7]] ? { color: OWN_COLOR[r[7]] } : {}),
          ...(r[8] ? { decorFaces: ([0, 1, 2, 3] as Rotation[]).filter((f) => r[8] & (1 << f)) } : {}),
        })),
    };
  } catch {
    return null;
  }
}

/** Link that carries the whole configuration in the hash; used when the server copy is not available. */
export function shareUrl(s: SharedState, base?: string) {
  const href = base ?? window.location.href;
  return `${href.split("#")[0]}#${SHARE_PARAM}=${encodeShare(s)}`;
}

export function readShareFromLocation() {
  const m = window.location.hash.match(new RegExp(`[#&]${SHARE_PARAM}=([^&]+)`));
  return m ? m[1] : null;
}

/** Id of a server-stored configuration: `/k/<id>` on the configurator host or `#k=<id>` on an embedding page. */
export function readCloudIdFromLocation() {
  const path = window.location.pathname.match(/\/k\/([A-Za-z0-9]{6,16})\/?$/);
  const hash = window.location.hash.match(/[#&]k=([A-Za-z0-9]{6,16})/);
  return path?.[1] ?? hash?.[1] ?? null;
}
