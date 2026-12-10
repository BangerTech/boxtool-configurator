import { describe, expect, it } from "vitest";
import { getVehicle } from "../data/catalog";
import type { Box } from "../types";
import { blockOf, dims, dropHeight, gridSize, problemOf, settle, snapToCell, validateAll } from "./grid";

const sprinter = getVehicle("mercedes-sprinter-l2h2");
const box = (id: string, module: string, x: number, y: number, z: number, rot: Box["rot"] = 0): Box => ({
  id,
  module,
  x,
  y,
  z,
  rot,
  closed: false,
  frontOpen: true,
  decor: "none",
});

describe("grid", () => {
  it("derives the cell grid from the cargo dimensions", () => {
    expect(gridSize(sprinter)).toEqual({ nx: 16, ny: 9, nz: 8 });
  });

  it("swaps width and depth when rotated by 90 degrees", () => {
    expect(dims("b44f", 0)).toEqual({ dx: 2, dy: 1, dz: 2 });
    expect(dims("b42", 1)).toEqual({ dx: 1, dy: 1, dz: 2 });
  });

  it("snaps a floor point to the cell under the block centre and clamps to the floor", () => {
    expect(snapToCell(sprinter, 500, 500, 2, 2)).toEqual({ x: 2, z: 2 });
    expect(snapToCell(sprinter, 99999, -500, 2, 2)).toEqual({ x: 14, z: 0 });
  });

  it("reports boxes outside the cargo space", () => {
    expect(problemOf(sprinter, [], blockOf(box("a", "c40", 15, 0, 0)))).toBe("outside");
    expect(problemOf(sprinter, [], blockOf(box("a", "c40", 0, 8, 0)))).toBe("outside");
  });

  it("detects collisions between boxes", () => {
    const a = blockOf(box("a", "c40", 0, 0, 0));
    expect(problemOf(sprinter, [a], blockOf(box("b", "c20", 1, 0, 1)))).toBe("collision");
    expect(problemOf(sprinter, [a], blockOf(box("b", "c20", 2, 0, 0)))).toBeNull();
  });

  it("blocks the wheel arch on the floor but allows resting on top of it", () => {
    // Sprinter arch: x 1615..2565 mm, protrudes 218 mm from each wall, 340 mm high.
    expect(problemOf(sprinter, [], blockOf(box("a", "c20", 9, 0, 0)))).toBe("arch");
    expect(problemOf(sprinter, [], blockOf(box("a", "c20", 9, 0, 2)))).toBeNull();
    expect(dropHeight(sprinter, [], blockOf(box("a", "c20", 9, 0, 0)))).toBe(2);
    expect(problemOf(sprinter, [], blockOf(box("a", "c20", 9, 2, 0)))).toBeNull();
  });

  it("places the Transit arch over the rear axle", () => {
    // Arch 1240..2140 mm behind the bulkhead, 193 mm from each wall, 290 mm high.
    const transit = getVehicle("ford-transit-custom-l1h1");
    expect(problemOf(transit, [], blockOf(box("a", "c20", 5, 0, 0)))).toBeNull();
    expect(problemOf(transit, [], blockOf(box("a", "c20", 6, 0, 0)))).toBe("arch");
    expect(problemOf(transit, [], blockOf(box("a", "c20", 10, 0, 7)))).toBe("arch");
    expect(problemOf(transit, [], blockOf(box("a", "c20", 11, 0, 0)))).toBeNull();
    expect(dropHeight(transit, [], blockOf(box("a", "c20", 6, 0, 0)))).toBe(2);
  });

  it("leaves the T6.1 cargo floor free of arches", () => {
    const t6 = getVehicle("vw-t61-kr");
    expect(problemOf(t6, [], blockOf(box("a", "c20", 6, 0, 0)))).toBeNull();
    expect(dropHeight(t6, [], blockOf(box("a", "c20", 6, 0, 0)))).toBe(0);
  });

  it("flags floating boxes", () => {
    expect(problemOf(sprinter, [], blockOf(box("a", "c20", 3, 1, 4)))).toBe("floating");
  });

  it("lets boxes hang on the bulkhead and side walls", () => {
    expect(problemOf(sprinter, [], blockOf(box("a", "c20", 0, 5, 4)))).toBeNull();
    expect(problemOf(sprinter, [], blockOf(box("a", "c20", 3, 5, 0)))).toBeNull();
    expect(settle(sprinter, [box("a", "c20", 3, 5, 0)])[0].y).toBe(5);
  });

  it("stacks boxes with gravity and lets them fall when support is removed", () => {
    const stacked = settle(sprinter, [box("a", "c40", 0, 0, 0), box("b", "c20", 1, 5, 1)]);
    expect(stacked[1].y).toBe(2);
    const fallen = settle(sprinter, [stacked[1]]);
    expect(fallen[0].y).toBe(0);
    expect(validateAll(sprinter, stacked).size).toBe(0);
  });
});
