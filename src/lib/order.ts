import { priceFor } from "../commerce/shopStore";
import type { ShopConfig, ShopProduct } from "../commerce/types";
import type { Box, ColorId } from "../types";
import { bestSetOffer, countParts, lineTotal, packLines, type OrderLine } from "./bom";

interface OrderInput {
  boxes: Box[];
  color: ColorId;
  preferSet: boolean;
  /** Deselected accessory roles. */
  skipped: string[];
}

/** Parts, priced lines and the optional set offer; `lines` is what goes into the cart (without deselected accessories). */
export function buildOrder(s: OrderInput, shop: { config: ShopConfig; products: Map<string, ShopProduct> }) {
  const price = priceFor(shop, s.color);
  const parts = countParts(s.boxes);
  const single = packLines(parts, price);
  const singleTotal = lineTotal(single);
  const offer = bestSetOffer(parts, price, s.color, singleTotal);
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
