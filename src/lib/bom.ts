import { catalog, getModule } from "../data/catalog";
import type { Box, ColorId, DecorKind, DecorSize, OutdoorSet, PanelColorId, PanelType, Rotation, SetDecor, SetId } from "../types";
import { blockOf } from "./grid";

export const PANEL_TYPES: PanelType[] = ["S20", "R2040", "S40"];
export type PanelKey = PanelType | `${PanelType}C`;

export interface Parts {
  panels: Record<PanelKey, number>;
  panelTotal: number;
  /** e.g. "oak.2x2" -> 3 */
  decor: Record<string, number>;
  connectors: number;
  /** Boxes with a closed front, each gets one handle extension. */
  grips: number;
}

function panelType(a: number, b: number): PanelType {
  const [s, l] = a < b ? [a, b] : [b, a];
  if (s === 1 && l === 1) return "S20";
  if (s === 1 && l === 2) return "R2040";
  return "S40";
}

const sizeOfCells = (cells: number): DecorSize => (cells === 1 ? "1x1" : cells === 2 ? "1x2" : "2x2");

/** Decor size of the module's front. */
export function decorSize(module: string): DecorSize {
  const m = getModule(module);
  return sizeOfCells(m.w * m.h);
}

/** Faces of the box that carry its decor element, as directions (0: +z, 1: +x, 2: -z, 3: -x). */
export const decorFacesOf = (box: Box): Rotation[] => (box.decor === "none" ? [] : (box.decorFaces ?? [box.rot]));

/** Decor size of one face of the box, `dir` as in `decorFacesOf`. */
export function faceDecorSize(box: Box, dir: Rotation): DecorSize {
  const { dx, dy, dz } = blockOf(box);
  return sizeOfCells((dir % 2 === 0 ? dx : dz) * dy);
}

/** Decor kinds the shop offers for the front of a module (Asteiche only S20-compatible, i.e. 20 x 20 fronts). */
export function decorKindsFor(module: string): DecorKind[] {
  return decorSize(module) === "1x1" ? ["none", "oak", "knotty", "diy"] : ["none", "oak", "diy"];
}

/**
 * Splits every box into its six faces (one panel each). Faces two boxes share exactly are counted once,
 * open fronts are skipped, and the top face of a `closed` box (worktop, bed base) uses the closed C variant.
 */
export function countParts(boxes: Box[]): Parts {
  const faces = new Map<string, { type: PanelType; closed: boolean }>();
  const add = (key: string, a: number, b: number, closed: boolean) => {
    const prev = faces.get(key);
    faces.set(key, { type: panelType(a, b), closed: closed || !!prev?.closed });
  };

  for (const box of boxes) {
    const { x, y, z, dx, dy, dz } = blockOf(box);
    const front = [`z${z + dz}`, `x${x + dx}`, `z${z}`, `x${x}`][box.rot];
    const skip = (plane: string) => box.frontOpen && plane === front;
    for (const px of [x, x + dx]) if (!skip(`x${px}`)) add(`x${px}|${y}|${z}|${dy}|${dz}`, dy, dz, false);
    for (const pz of [z, z + dz]) if (!skip(`z${pz}`)) add(`z${pz}|${x}|${y}|${dx}|${dy}`, dx, dy, false);
    add(`y${y}|${x}|${z}|${dx}|${dz}`, dx, dz, false);
    add(`y${y + dy}|${x}|${z}|${dx}|${dz}`, dx, dz, box.closed);
  }

  const panels = { S20: 0, R2040: 0, S40: 0, S20C: 0, R2040C: 0, S40C: 0 } as Record<PanelKey, number>;
  for (const f of faces.values()) panels[f.closed ? (`${f.type}C` as PanelKey) : f.type]++;

  const decor: Record<string, number> = {};
  let diy = 0;
  for (const box of boxes) {
    for (const dir of decorFacesOf(box)) {
      const size = faceDecorSize(box, dir);
      const kind = box.decor === "knotty" && size !== "1x1" ? "oak" : box.decor;
      const key = `${kind}.${size}`;
      decor[key] = (decor[key] ?? 0) + 1;
      if (kind === "diy") diy++;
    }
  }

  const panelTotal = faces.size;
  const connectors = Math.ceil(panelTotal * catalog.connectorsPerPanel) + diy * catalog.diyDecorConnectors;
  return { panels, panelTotal, decor, connectors, grips: boxes.filter((b) => !b.frontOpen).length };
}

export interface OrderLine {
  /** Shop role from shop.config.json; title, image and link come from the shop article behind it. */
  role: string;
  qty: number;
  unitPrice: number | null;
  /** Parts this line covers, e.g. 16 S40 panels or 7 connectors (estimate). */
  need?: number;
  /** Panels left over from the last, partly used pack. */
  leftover?: number;
  /** Suggested accessory (connectors, handle extensions), pre-selected and deselectable before checkout. */
  accessory?: boolean;
  /** Shop colour of this line when it differs from the configuration colour (boxes with an own colour). */
  color?: PanelColorId;
}

export type PriceOf = (role: string) => number | null;

/** Converts part counts into shop packs, using the cheaper "Special" packs (2 packs + 1 connector set) where they save money. */
export function packLines(parts: Parts, price: PriceOf): OrderLine[] {
  const lines: OrderLine[] = [];
  let connectorSets = Math.ceil(parts.connectors / catalog.connectorSetSize);
  const setPrice = price("connectorSet");

  const perType = PANEL_TYPES.map((t) => {
    const info = catalog.panels[t];
    const packs = Math.ceil(parts.panels[t] / info.packSize);
    const pack = price(`panel.${t}`);
    const special = price(`special.${t}`);
    const saving = pack != null && special != null && setPrice != null ? 2 * pack + setPrice - special : 0;
    return { t, info, packs, saving, specials: 0 };
  });
  for (const p of [...perType].sort((a, b) => b.saving - a.saving)) {
    if (p.saving <= 0) continue;
    p.specials = Math.min(Math.floor(p.packs / 2), connectorSets);
    p.packs -= 2 * p.specials;
    connectorSets -= p.specials;
  }

  for (const p of perType) {
    const need = parts.panels[p.t];
    const leftover = (p.specials * p.info.specialPackSize + p.packs * p.info.packSize) - need;
    if (p.specials) lines.push({ role: `special.${p.t}`, qty: p.specials, unitPrice: price(`special.${p.t}`), need, leftover: p.packs ? undefined : leftover });
    if (p.packs) lines.push({ role: `panel.${p.t}`, qty: p.packs, unitPrice: price(`panel.${p.t}`), need, leftover });
    const closed = parts.panels[`${p.t}C`];
    if (closed) {
      const qty = Math.ceil(closed / p.info.packSize);
      lines.push({ role: `panel.${p.t}C`, qty, unitPrice: price(`panel.${p.t}C`), need: closed, leftover: qty * p.info.packSize - closed });
    }
  }

  for (const [key, qty] of Object.entries(parts.decor).sort()) lines.push({ role: `decor.${key}`, qty, unitPrice: price(`decor.${key}`) });
  lines.push(...accessoryLines(parts, price, connectorSets));
  return lines;
}

/** Connector sets not already contained in Special packs, and handle extensions. */
function accessoryLines(parts: Parts, price: PriceOf, connectorSets: number): OrderLine[] {
  const lines: OrderLine[] = [];
  if (connectorSets > 0) lines.push({ role: "connectorSet", qty: connectorSets, unitPrice: price("connectorSet"), need: parts.connectors, accessory: true });
  if (parts.grips > 0) lines.push({ role: "grips", qty: Math.ceil(parts.grips / catalog.gripSetSize), unitPrice: price("grips"), need: parts.grips, accessory: true });
  return lines;
}

/**
 * Boxes with an own colour, grouped by colour: their panels are separate packs in that colour (counted per colour
 * group, so a wall shared with a box of another colour counts on both sides). Connectors, decor and handles stay
 * with the main order.
 */
export function ownColorGroups(boxes: Box[], color: ColorId) {
  const main: Box[] = [];
  const groups = new Map<PanelColorId, Box[]>();
  for (const b of boxes) {
    if (!b.color || b.color === color) main.push(b);
    else groups.set(b.color, [...(groups.get(b.color) ?? []), b]);
  }
  return { main, groups };
}

/** Merges the parts of the own-colour groups into the main parts (connectors, decor, handles, and panel totals). */
export function mergeParts(main: Parts, extra: Parts[]): Parts {
  const out: Parts = { ...main, panels: { ...main.panels }, decor: { ...main.decor } };
  for (const p of extra) {
    for (const k of Object.keys(p.panels) as PanelKey[]) out.panels[k] += p.panels[k];
    for (const [k, n] of Object.entries(p.decor)) out.decor[k] = (out.decor[k] ?? 0) + n;
    out.panelTotal += p.panelTotal;
    out.connectors += p.connectors;
    out.grips += p.grips;
  }
  return out;
}

/** Plain packs for the panels of one own-colour group. */
export function colorPackLines(parts: Parts, price: PriceOf, color: PanelColorId): OrderLine[] {
  const lines: OrderLine[] = [];
  for (const t of PANEL_TYPES) {
    for (const key of [t, `${t}C`] as PanelKey[]) {
      const need = parts.panels[key];
      if (!need) continue;
      const qty = Math.ceil(need / catalog.panels[t].packSize);
      lines.push({ role: `panel.${key}`, qty, unitPrice: price(`panel.${key}`), need, leftover: qty * catalog.panels[t].packSize - need, color });
    }
  }
  return lines;
}

export const lineTotal = (lines: OrderLine[]) => lines.reduce((sum, l) => sum + (l.unitPrice ?? 0) * l.qty, 0);

export interface SetOffer {
  set: OutdoorSet;
  /** Shop role of the chosen set variant, e.g. "set.M" or "set.M.oak". */
  role: string;
  /** Decor kind of the variant "& Dekor …"; its elements (`set.decor`) are taken off the configuration's decor. */
  decorIncluded: "oak" | "diy" | null;
  lines: OrderLine[];
  total: number;
  /** Cheaper than buying single packs. */
  cheaper: boolean;
}

export const setRole = (setId: SetId, decor: SetDecor) => (decor === "none" ? `set.${setId}` : `set.${setId}.${decor}`);

/** Set variant plus the extra packs for whatever the set does not cover. */
export function setOffer(parts: Parts, price: PriceOf, set: OutdoorSet, decor: SetDecor, individualTotal: number): SetOffer | null {
  const role = setRole(set.id, decor);
  const setPrice = price(role);
  if (setPrice == null) return null;
  const rest: Parts = { ...parts, panels: { ...parts.panels }, decor: { ...parts.decor } };
  let includedDiy = 0;
  if (decor !== "none") {
    for (const size of ["1x1", "1x2", "2x2"] as DecorSize[]) {
      const key = `${decor}.${size}`;
      const used = Math.min(rest.decor[key] ?? 0, set.decor[size]);
      if (!used) continue;
      if (decor === "diy") includedDiy += used;
      if (rest.decor[key] === used) delete rest.decor[key];
      else rest.decor[key] -= used;
    }
  }
  rest.connectors = Math.max(0, parts.connectors - includedDiy * catalog.diyDecorConnectors - set.connectorSets * catalog.connectorSetSize);
  for (const t of PANEL_TYPES) rest.panels[t] = Math.max(0, parts.panels[t] - set.panels[t]);
  const lines: OrderLine[] = [{ role, qty: 1, unitPrice: setPrice }, ...packLines(rest, price)];
  const total = lineTotal(lines);
  return { set, role, decorIncluded: decor === "none" ? null : decor, lines, total, cheaper: total < individualTotal - 0.005 };
}

/**
 * Offer for the outdoor set of the vehicle class, if it beats buying packs (or always with `wanted`, i.e. the
 * customer started from the complete set). Sets exist in Hellgrau and Anthrazit only; variants with decor are
 * compared when the configuration uses that decor, or forced with `decor`.
 */
export function bestSetOffer(
  parts: Parts,
  price: PriceOf,
  color: ColorId,
  individualTotal: number,
  setId: SetId,
  wanted?: { decor: SetDecor },
): SetOffer | null {
  if (color === "klartuerkis") return null;
  const set = catalog.sets.find((s) => s.id === setId);
  if (!set) return null;
  const kinds = Object.keys(parts.decor).map((k) => k.split(".")[0]);
  const variants: SetDecor[] = wanted ? [wanted.decor] : ["none", ...(["oak", "diy"] as const).filter((d) => kinds.includes(d))];
  let best: SetOffer | null = null;
  for (const decor of variants) {
    const offer = setOffer(parts, price, set, decor, individualTotal);
    if (offer && (wanted || offer.cheaper) && (!best || offer.total < best.total)) best = offer;
  }
  return best;
}
