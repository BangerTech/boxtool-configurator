import { describe, expect, it } from "vitest";
import { customVehicle } from "../data/catalog";
import type { Box } from "../types";
import { decodeShare, encodeShare } from "./share";

const boxes: Box[] = [
  { id: "a", module: "c40", x: 0, y: 0, z: 0, rot: 0, closed: false, frontOpen: true, decor: "none" },
  { id: "b", module: "b44s", x: 2, y: 2, z: 3, rot: 3, closed: true, frontOpen: false, decor: "oak", decorFaces: [0, 3] },
  { id: "c", module: "c20", x: 5, y: 0, z: 0, rot: 1, closed: false, frontOpen: false, decor: "none", color: "verkehrsrot" },
];

describe("share link", () => {
  it("round-trips vehicle, presets, colour and boxes", () => {
    const code = encodeShare({ vehicleId: "custom", custom: customVehicle(3000, 1750, 1800, 1350), presets: ["bed"], color: "hellgrau", boxes });
    const s = decodeShare(code, customVehicle)!;
    expect(s.vehicleId).toBe("custom");
    expect(s.custom?.lengthMm).toBe(3000);
    expect(s.presets).toEqual(["bed"]);
    expect(s.color).toBe("hellgrau");
    expect(s.boxes.map(({ id: _id, ...b }) => b)).toEqual(boxes.map(({ id: _id, ...b }) => b));
  });

  it("rejects garbage", () => {
    expect(decodeShare("not-a-share-code", customVehicle)).toBeNull();
  });
});
