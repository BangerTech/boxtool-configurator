import { describe, expect, it } from "vitest";
import { getVehicle } from "../data/catalog";
import { applyPresets } from "../presets";
import { measureAisle } from "./measure";

const t6 = getVehicle("vw-t61-kr");

describe("measureAisle", () => {
  it("reports the manufacturer's free length and the width between the arches for an empty cargo space", () => {
    const a = measureAisle(t6, [])!;
    expect(a.lengthMm).toBe(2572);
    expect(a.widthMm).toBe(1244);
    expect(a.headroomMm).toBe(1410);
  });

  it("narrows the aisle next to a kitchen and shortens it in front of the bed", () => {
    const { boxes } = applyPresets(t6, ["bed", "kitchen"]);
    const a = measureAisle(t6, boxes)!;
    expect(a.lengthMm).toBeLessThan(2572);
    expect(a.widthMm).toBeLessThan(1700);
    expect(a.widthMm % 1).toBe(0);
  });
});
