import { priceFor } from "../commerce/shopStore";
import type { ShopConfig, ShopProduct } from "../commerce/types";
import type { Box, ColorId, SetDecor, SetId } from "../types";
import { bestSetOffer, colorPackLines, countParts, lineTotal, mergeParts, ownColorGroups, packLines, type OrderLine } from "./bom";

interface OrderInput {
  boxes: Box[];
  color: ColorId;
  preferSet: boolean;
  /** Deselected accessory roles. */
  skipped: string[];
  /** Outdoor set of the vehicle class. */
  setId: SetId;
  /** Set variant chosen with the complete build; the set is then offered even if single packs are cheaper. */
  wantedSet?: { decor: SetDecor } | null;
}

/** Parts, priced lines and the optional set offer; `lines` is what goes into the cart (without deselected accessories). */
export function buildOrder(s: OrderInput, shop: { config: ShopConfig; products: Map<string, ShopProduct> }) {
  const price = priceFor(shop, s.color);
  const { main, groups } = ownColorGroups(s.boxes, s.color);
  const mainParts = countParts(main);
  const groupParts = [...groups].map(([color, boxes]) => ({ color, parts: countParts(boxes) }));
  const merged = mergeParts(mainParts, groupParts.map((g) => g.parts));
  // Packs and the set cover the main colour only; the own-colour boxes add their connectors, decor and handles.
  const orderParts = { ...merged, panels: mainParts.panels, panelTotal: mainParts.panelTotal };
  const extra = groupParts.flatMap((g) => colorPackLines(g.parts, priceFor(shop, g.color), g.color));
  const withExtra = (lines: OrderLine[]) => {
    const at = lines.reduce((last, l, i) => (/^(panel|special|set)\./.test(l.role) ? i + 1 : last), 0);
    return [...lines.slice(0, at), ...extra, ...lines.slice(at)];
  };
  const parts = merged;
  const single = withExtra(packLines(orderParts, price));
  const singleTotal = lineTotal(single);
  const setOffer = main.length ? bestSetOffer(orderParts, price, s.color, singleTotal - lineTotal(extra), s.setId, s.wantedSet ?? undefined) : null;
  const offer = setOffer && { ...setOffer, lines: withExtra(setOffer.lines), total: setOffer.total + lineTotal(extra) };
  const useSet = !!offer && s.preferSet;
  const all: OrderLine[] = useSet ? offer!.lines : single;
  const lines = all.filter((l) => !(l.accessory && s.skipped.includes(l.role)));
  return {
    parts,
    single,
    singleTotal,
    offer,
    useSet,
    all,
    lines,
    accessories: all.filter((l) => l.accessory),
    total: lineTotal(lines),
    unavailable: lines.filter((l) => l.unitPrice == null),
  };
}
