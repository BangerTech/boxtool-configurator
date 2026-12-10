import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../commerce/config";
import { priceFor } from "../commerce/shopStore";
import type { ShopProduct, ShopSnapshot } from "../commerce/types";
import { catalog, customVehicle, getVehicle } from "../data/catalog";
import snapshot from "../data/shop-snapshot.json";
import { applyPresets, PRESETS } from "../presets";
import { fitsSet, setBuild, setOf } from "../presets/set";
import type { Box } from "../types";
import { bestSetOffer, countParts, lineTotal, packLines } from "./bom";
import { validateAll } from "./grid";
import { buildOrder } from "./order";

const products = new Map<string, ShopProduct>((snapshot as ShopSnapshot).products.map((p) => [p.handle, p]));
const shopPrice = priceFor({ config: DEFAULT_CONFIG, products }, "anthrazit");

const box = (id: string, module: string, x: number, y: number, z: number, extra: Partial<Box> = {}): Box => ({
  id,
  module,
  x,
  y,
  z,
  rot: 0,
  closed: false,
  frontOpen: false,
  decor: "none",
  ...extra,
});
/** Fixed prices so the pack logic does not depend on today's shop prices. */
const PRICES: Record<string, number> = {
  "panel.S20": 99,
  "panel.S40": 149,
  "panel.R2040": 99,
  "special.S40": 309,
  "special.S20": 209,
  "special.R2040": 209,
  connectorSet: 15,
  grips: 9.99,
};
const price = (role: string) => PRICES[role] ?? null;

describe("countParts", () => {
  it("uses one panel per face of a closed cube", () => {
    expect(countParts([box("a", "c40", 0, 0, 0)]).panels.S40).toBe(6);
    expect(countParts([box("a", "c20", 0, 0, 0)]).panels.S20).toBe(6);
  });

  it("maps 20 x 40 faces to R2040", () => {
    const p = countParts([box("a", "b42", 0, 0, 0)]).panels;
    expect(p).toMatchObject({ S20: 2, R2040: 4, S40: 0 });
  });

  it("counts a face shared by two neighbours once", () => {
    const p = countParts([box("a", "c40", 0, 0, 0), box("b", "c40", 2, 0, 0)]).panels;
    expect(p.S40).toBe(11);
  });

  it("skips the open front", () => {
    expect(countParts([box("a", "c40", 0, 0, 0, { frontOpen: true })]).panels.S40).toBe(5);
  });

  it("uses a closed panel only for the top face of a closed box", () => {
    const p = countParts([box("a", "c40", 0, 0, 0, { closed: true }), box("b", "c40", 0, 2, 0, { closed: true })]).panels;
    expect(p.S40C).toBe(2);
    expect(p.S40).toBe(9);
  });

  it("counts decor by front size and adds connectors for DIY decor", () => {
    const parts = countParts([box("a", "c40", 0, 0, 0, { decor: "oak" }), box("b", "b42", 2, 0, 0, { decor: "diy" })]);
    expect(parts.decor).toEqual({ "oak.2x2": 1, "diy.1x2": 1 });
    expect(parts.connectors).toBe(Math.ceil(parts.panelTotal * catalog.connectorsPerPanel) + catalog.diyDecorConnectors);
  });

  it("counts decor on side faces by the size of that face", () => {
    const parts = countParts([box("a", "b44s", 0, 0, 0, { rot: 2, decor: "diy", decorFaces: [2, 1] })]);
    expect(parts.decor).toEqual({ "diy.2x2": 1, "diy.1x2": 1 });
  });
});

describe("S-set decor", () => {
  it("wraps around the L like in the shop: rear end, aisle side and the corner cube", () => {
    const boxes = setBuild(getVehicle("vw-caddy-maxi"), "diy");
    expect(countParts(boxes).decor).toEqual({ "diy.2x2": 6, "diy.1x2": 2 });
    const rearEnd = boxes.find((b) => b.module === "b44s" && b.decorFaces?.includes(1));
    expect(rearEnd?.decorFaces).toEqual([2, 1]);
  });

  it("uses the decor elements of the M and L sets and never more", () => {
    for (const id of ["vw-t61-kr", "ford-transit-custom-l1h1", "fiat-ducato-l2h2", "mercedes-sprinter-l2h2"]) {
      const v = getVehicle(id);
      const decor = countParts(setBuild(v, "oak")).decor;
      const set = setOf(v);
      for (const size of ["1x1", "1x2", "2x2"] as const) expect(decor[`oak.${size}`] ?? 0).toBeLessThanOrEqual(set.decor[size]);
      expect(decor["oak.2x2"]).toBe(set.decor["2x2"] - (id === "mercedes-sprinter-l2h2" ? 1 : 0));
    }
    const m = countParts(setBuild(getVehicle("vw-t61-kr"), "oak")).decor;
    expect(m).toEqual({ "oak.1x1": 1, "oak.1x2": 4, "oak.2x2": 8 });
  });

  it("puts the L kitchen fronts towards the rear doors and no decor on faces hidden by a wheel arch", () => {
    const v = getVehicle("mercedes-sprinter-l2h2");
    const boxes = setBuild(v, "oak");
    for (const b of boxes.filter((b) => b.x === 0 && b.module !== "b42")) expect(b.rot).toBe(1);
    const bedAisle = boxes.filter((b) => b.module === "c40" && b.y === 0 && b.z === 2 && b.x >= 8 && b.x <= 12);
    for (const b of bedAisle) expect(b.decor).toBe("none");
  });
});

describe("packLines", () => {
  it("rounds up to packs and prefers cheaper special packs", () => {
    const parts = countParts([box("a", "c40", 0, 0, 0), box("b", "c40", 2, 0, 0), box("c", "c40", 4, 0, 0)]);
    // 16 S40 -> 3 packs; connectors ceil(16 * 0.4) = 7 -> 1 set; one special replaces 2 packs + 1 set.
    const lines = packLines(parts, price);
    expect(lines.map((l) => [l.role, l.qty])).toEqual([
      ["special.S40", 1],
      ["panel.S40", 1],
      ["grips", 1],
    ]);
    expect(lines[1].leftover).toBe(12 + 6 - 16);
    expect(lineTotal(lines)).toBeCloseTo(309 + 149 + 9.99);
  });

  it("puts Asteiche only on S20 fronts and prices it from the S20-compatible article", () => {
    const parts = countParts([box("a", "c20", 0, 0, 0, { decor: "knotty" }), box("b", "c40", 2, 0, 0, { decor: "knotty" })]);
    expect(parts.decor).toEqual({ "knotty.1x1": 1, "oak.2x2": 1 });
    expect(shopPrice("decor.knotty.1x1")).toBe(9.9);
  });

  it("offers nothing but the shop articles of the outdoor page", () => {
    const v = getVehicle("vw-t61-kr");
    const all = applyPresets(v, ["bed", "kitchen", "highboard"]).boxes.map((b, i) => ({ ...b, decor: (["oak", "diy", "none", "knotty"] as const)[i % 4] }));
    const parts = countParts(all);
    const lines = packLines(parts, shopPrice);
    const offer = bestSetOffer(parts, shopPrice, "anthrazit", Infinity, v.setId);
    for (const l of [...lines, ...(offer?.lines ?? [])]) {
      expect(DEFAULT_CONFIG.products[l.role], l.role).toBeDefined();
      expect(l.unitPrice, l.role).not.toBeNull();
    }
  });
});

describe("presets", () => {
  for (const v of catalog.vehicles) {
    it(`generates valid, non-overlapping layouts for ${v.name}`, () => {
      const all = PRESETS.map((p) => p.id);
      for (const id of all) {
        const { boxes } = applyPresets(v, [id]);
        expect(validateAll(v, boxes).size).toBe(0);
      }
      const combo = v.category === "hochdachkombi" ? (["bed", "table"] as const) : (["bed", "kitchen", "highboard"] as const);
      const { boxes, failed } = applyPresets(v, [...combo]);
      expect(failed).toEqual([]);
      expect(validateAll(v, boxes).size).toBe(0);
    });
  }

  it("keeps bed panel counts in the range of the official boxxtool proposal", () => {
    const parts = countParts(applyPresets(getVehicle("mercedes-sprinter-l2h2"), ["bed"]).boxes);
    expect(parts.panelTotal).toBeGreaterThan(100);
    expect(parts.panelTotal).toBeLessThan(400);
  });

  it("recommends a set when it is cheaper than single packs", () => {
    const parts = countParts(applyPresets(getVehicle("mercedes-sprinter-l2h2"), ["bed", "kitchen", "highboard", "sideboard"]).boxes);
    const individual = lineTotal(packLines(parts, shopPrice));
    const offer = bestSetOffer(parts, shopPrice, "anthrazit", individual, "L");
    if (offer) expect(offer.total).toBeLessThan(individual);
    expect(bestSetOffer(parts, shopPrice, "klartuerkis", individual, "L")).toBeNull();
  });

  it("only offers the set of the vehicle class", () => {
    const v = getVehicle("vw-t61-kr");
    const parts = countParts(applyPresets(v, ["bed", "kitchen", "highboard"]).boxes);
    const offer = bestSetOffer(parts, shopPrice, "anthrazit", Infinity, v.setId);
    expect(offer?.set.id).toBe("M");
  });

  it("takes the decor elements of the set variant off by size", () => {
    const parts = countParts(applyPresets(getVehicle("vw-t61-kr"), ["kitchen"]).boxes);
    expect(Object.keys(parts.decor).every((k) => k.startsWith("oak."))).toBe(true);
    const offer = bestSetOffer(parts, shopPrice, "hellgrau", Infinity, "M", { decor: "oak" });
    expect(offer?.role).toBe("set.M.oak");
    const m = catalog.sets.find((s) => s.id === "M")!;
    const extra = offer!.lines.find((l) => l.role === "decor.oak.2x2")?.qty ?? 0;
    expect(extra).toBe(Math.max(0, (parts.decor["oak.2x2"] ?? 0) - m.decor["2x2"]));
  });
});

describe("outdoor set build", () => {
  const vehicles = [...catalog.vehicles, customVehicle(2100, 1550, 1250), customVehicle(2600, 1700, 1400), customVehicle(3200, 1800, 1900)];
  for (const v of vehicles) {
    for (const decor of ["none", "diy", "oak"] as const) {
      it(`is exactly the ${v.setId}-Set (${decor}) for ${v.name} ${v.variant}`, () => {
        const boxes = setBuild(v, decor);
        expect(boxes.length).toBeGreaterThan(10);
        expect(validateAll(v, boxes).size).toBe(0);
        const set = setOf(v);
        expect(fitsSet(set, boxes)).toBe(true);
        const parts = countParts(boxes);
        const offer = bestSetOffer(parts, shopPrice, "anthrazit", lineTotal(packLines(parts, shopPrice)), v.setId, { decor });
        expect(offer?.lines.filter((l) => !l.accessory).map((l) => l.role)).toEqual([decor === "none" ? `set.${v.setId}` : `set.${v.setId}.${decor}`]);
        expect(offer?.lines.filter((l) => l.accessory).map((l) => l.role)).toEqual(["grips"]);
        if (decor !== "none") expect(boxes.some((b) => b.decor === decor)).toBe(true);
      });
    }
  }

  it("prices the set like the shop", () => {
    const v = getVehicle("vw-t61-kr");
    const parts = countParts(setBuild(v, "none"));
    const setTotal = (o: ReturnType<typeof bestSetOffer>) => lineTotal(o!.lines.filter((l) => !l.accessory));
    expect(setTotal(bestSetOffer(parts, shopPrice, "anthrazit", 0, "M", { decor: "none" }))).toBe(2399);
    expect(setTotal(bestSetOffer(parts, priceFor({ config: DEFAULT_CONFIG, products }, "hellgrau"), "hellgrau", 0, "M", { decor: "none" }))).toBe(2399);
  });
});

describe("boxes with an own colour", () => {
  const order = (boxes: Box[]) =>
    buildOrder({ boxes, color: "anthrazit", preferSet: false, skipped: [], setId: "M" }, { config: DEFAULT_CONFIG, products });

  it("orders their S20 panels as a pack in that colour", () => {
    const o = order([box("a", "c40", 0, 0, 0), box("r1", "c20", 2, 0, 0, { color: "verkehrsrot" }), box("r2", "c20", 3, 0, 0, { color: "verkehrsrot" })]);
    const red = o.lines.filter((l) => l.color === "verkehrsrot");
    expect(red).toEqual([expect.objectContaining({ role: "panel.S20", qty: 1, need: 11, leftover: 1 })]);
    expect(red[0].unitPrice).not.toBeNull();
    expect(o.lines.some((l) => l.role === "panel.S20" && !l.color)).toBe(false);
    expect(o.parts.panels.S20).toBe(11);
  });

  it("keeps a box in the configuration colour in the main order", () => {
    const o = order([box("a", "c20", 0, 0, 0, { color: "anthrazit" })]);
    expect(o.lines.find((l) => l.role === "panel.S20")).toMatchObject({ qty: 1, need: 6 });
    expect(o.lines.every((l) => !l.color)).toBe(true);
  });
});
