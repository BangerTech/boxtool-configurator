import { catalog, getModule } from "../data/catalog";
import type { Box, ColorId, DecorSize, OutdoorSet, PanelType } from "../types";
import { blockOf } from "./grid";

export const PANEL_TYPES: PanelType[] = ["S20", "R2040", "S40"];
export type PanelKey = PanelType | `${PanelType}C`;

export interface Parts {
  panels: Record<PanelKey, number>;
  panelTotal: number;
  /** e.g. "oak.2x2" -> 3 */
  decor: Record<string, number>;
  connectors: number;
}

function panelType(a: number, b: number): PanelType {
  const [s, l] = a < b ? [a, b] : [b, a];
  if (s === 1 && l === 1) return "S20";
  if (s === 1 && l === 2) return "R2040";
  return "S40";
}

export function decorSize(module: string): DecorSize {
  const m = getModule(module);
  const cells = m.w * m.h;
  return cells === 1 ? "1x1" : cells === 2 ? "1x2" : "2x2";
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
    if (box.decor === "none") continue;
    const key = `${box.decor}.${decorSize(box.module)}`;
    decor[key] = (decor[key] ?? 0) + 1;
    if (box.decor === "diy") diy++;
  }

  const panelTotal = faces.size;
  const connectors = Math.ceil(panelTotal * catalog.connectorsPerPanel) + diy * catalog.diyDecorConnectors;
  return { panels, panelTotal, decor, connectors };
}

export interface OrderLine {
  role: string;
  label: string;
  detail: string;
  qty: number;
  unitPrice: number | null;
}

export type PriceOf = (role: string) => number | null;

const DECOR_LABEL: Record<string, string> = { oak: "Dekorelement Eiche", diy: "Dekorelement DIY" };
const SIZE_CM: Record<DecorSize, string> = { "1x1": "20 × 20 cm", "1x2": "20 × 40 cm", "2x2": "40 × 40 cm" };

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
    if (p.specials)
      lines.push({
        role: `special.${p.t}`,
        label: `${p.t} Special | ${p.info.specialPackSize}er-Pack inkl. 1 Verbinder-Set`,
        detail: `${need} ${p.t}-Paneele benötigt`,
        qty: p.specials,
        unitPrice: price(`special.${p.t}`),
      });
    if (p.packs)
      lines.push({
        role: `panel.${p.t}`,
        label: `${p.t} | ${p.info.packSize}er-Pack`,
        detail: `${need} ${p.t}-Paneele benötigt`,
        qty: p.packs,
        unitPrice: price(`panel.${p.t}`),
      });
    const closed = parts.panels[`${p.t}C`];
    if (closed)
      lines.push({
        role: `panel.${p.t}C`,
        label: `${p.t}C (geschlossen) | ${p.info.packSize}er-Pack`,
        detail: `${closed} ${p.t}C-Paneele benötigt`,
        qty: Math.ceil(closed / p.info.packSize),
        unitPrice: price(`panel.${p.t}C`),
      });
  }

  if (connectorSets > 0)
    lines.push({
      role: "connectorSet",
      label: `Verbinder-Set | ${catalog.connectorSetSize}er-Pack inkl. Befestigungsmaterial`,
      detail: `ca. ${parts.connectors} Verbinder (Schätzung)`,
      qty: connectorSets,
      unitPrice: setPrice,
    });

  for (const [key, qty] of Object.entries(parts.decor).sort()) {
    const [kind, size] = key.split(".") as [string, DecorSize];
    lines.push({ role: `decor.${key}`, label: `${DECOR_LABEL[kind]} | Universell`, detail: SIZE_CM[size], qty, unitPrice: price(`decor.${key}`) });
  }
  return lines;
}

export const lineTotal = (lines: OrderLine[]) => lines.reduce((sum, l) => sum + (l.unitPrice ?? 0) * l.qty, 0);

export interface SetOffer {
  set: OutdoorSet;
  lines: OrderLine[];
  total: number;
}

/**
 * Cheapest outdoor set (plus extra packs for whatever the set does not cover), if it beats buying packs.
 * Sets contain perforated panels only and exist in Hellgrau and Anthrazit.
 */
export function bestSetOffer(parts: Parts, price: PriceOf, color: ColorId, individualTotal: number): SetOffer | null {
  if (color === "klartuerkis") return null;
  let best: SetOffer | null = null;
  for (const set of catalog.sets) {
    const setPrice = price(`set.${set.id}`);
    if (setPrice == null) continue;
    const rest: Parts = {
      ...parts,
      panels: { ...parts.panels },
      connectors: Math.max(0, parts.connectors - set.connectorSets * catalog.connectorSetSize),
    };
    for (const t of PANEL_TYPES) rest.panels[t] = Math.max(0, parts.panels[t] - set.panels[t]);
    const extra = packLines(rest, price);
    const lines: OrderLine[] = [
      { role: `set.${set.id}`, label: set.label, detail: setContents(set), qty: 1, unitPrice: setPrice },
      ...extra,
    ];
    const total = lineTotal(lines);
    if (total < individualTotal - 0.005 && (!best || total < best.total)) best = { set, lines, total };
  }
  return best;
}

export function setContents(set: OutdoorSet) {
  return `${set.panels.S20} S20, ${set.panels.R2040} R2040, ${set.panels.S40} S40, ${set.connectorSets} Verbinder-Sets`;
}
