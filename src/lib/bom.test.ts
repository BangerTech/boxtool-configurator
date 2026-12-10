import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../commerce/config";
import { priceFor } from "../commerce/shopStore";
import type { ShopProduct, ShopSnapshot } from "../commerce/types";
import { catalog, getVehicle } from "../data/catalog";
import snapshot from "../data/shop-snapshot.json";
import { applyPresets, PRESETS } from "../presets";
import type { Box } from "../types";
import { bestSetOffer, countParts, lineTotal, packLines } from "./bom";
import { validateAll } from "./grid";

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
    const offer = bestSetOffer(parts, shopPrice, "anthrazit", Infinity);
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
    const offer = bestSetOffer(parts, shopPrice, "anthrazit", individual);
    if (offer) expect(offer.total).toBeLessThan(individual);
    expect(bestSetOffer(parts, shopPrice, "klartuerkis", individual)).toBeNull();
  });

  it("compares the set variant with decor when all fronts carry the same decor", () => {
    const parts = countParts(applyPresets(getVehicle("vw-t61-kr"), ["kitchen"]).boxes);
    expect(Object.keys(parts.decor).every((k) => k.startsWith("oak."))).toBe(true);
    const offer = bestSetOffer(parts, shopPrice, "hellgrau", Infinity);
    expect(offer?.role).toMatch(/^set\.[SML](\.oak)?$/);
    if (offer?.decorIncluded) expect(offer.lines.some((l) => l.role.startsWith("decor."))).toBe(false);
  });
});
