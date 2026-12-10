import raw from "./catalog.json";
import type { BoxModule, Catalog, ColorId, PanelColorId, Vehicle, VehicleBody } from "../types";

export const catalog = raw as unknown as Catalog;
export const GRID = catalog.gridMm;

export const COLORS: { id: ColorId; label: string; hex: string; inSets: boolean }[] = [
  { id: "anthrazit", label: "Anthrazit", hex: "#2e333a", inSets: true },
  { id: "hellgrau", label: "Hellgrau", hex: "#d6d9db", inSets: true },
  { id: "klartuerkis", label: "Klartürkis", hex: "#14a091", inSets: false },
];

/** Every colour of the S20 pack, for boxes with an own colour. The extra colours have no closed (C) panels. */
export const S20_COLORS: { id: PanelColorId; label: string; hex: string }[] = [
  ...COLORS,
  { id: "transluzent", label: "Transluzent", hex: "#e4ecee" },
  { id: "maerzgruen", label: "Märzgrün", hex: "#97c11f" },
  { id: "melonengelb", label: "Melonengelb", hex: "#f59c1a" },
  { id: "verkehrsrot", label: "Verkehrsrot", hex: "#c8141e" },
];

export const colorHex = (id: PanelColorId) => S20_COLORS.find((c) => c.id === id)?.hex ?? COLORS[0].hex;
export const hasClosedPanels = (id: PanelColorId) => COLORS.some((c) => c.id === id);
/** Module whose boxes may get an own colour (made of S20 panels only). */
export const OWN_COLOR_MODULE = "c20";

const modules = new Map(catalog.modules.map((m) => [m.id, m]));

export function getModule(id: string): BoxModule {
  return modules.get(id) ?? catalog.modules[0];
}

export function getVehicle(id: string, custom?: Vehicle | null): Vehicle {
  if (id === "custom" && custom) return custom;
  return catalog.vehicles.find((v) => v.id === id) ?? catalog.vehicles[catalog.vehicles.length - 1];
}

/** Custom vehicle with a rough wheel-arch guess, used for "Eigene Maße". */
export function customVehicle(lengthMm: number, widthMm: number, heightMm: number, wheelWidthMm?: number): Vehicle {
  const wheel = wheelWidthMm ?? Math.round(widthMm * 0.76);
  const setId = lengthMm >= 2900 ? "L" : lengthMm >= 2300 ? "M" : "S";
  return {
    id: "custom",
    name: "Eigenes Fahrzeug",
    variant: `${lengthMm} × ${widthMm} × ${heightMm} mm`,
    alsoFits: [],
    category: "custom",
    setId,
    lengthMm,
    widthMm,
    wheelWidthMm: wheel,
    heightMm,
    arch: { startMm: Math.max(0, Math.round(lengthMm * 0.62 - 450)), lengthMm: 900, heightMm: 300 },
    source: "Eigene Eingabe",
    image: "vehicles/custom-van.jpg",
  };
}

/** Exterior body of a vehicle; for custom vehicles a generic panel van around the entered cargo space. */
export function bodyOf(v: Vehicle): VehicleBody {
  if (v.body) return v.body;
  const cabMm = 2300;
  const floorMm = 600;
  const heightMm = v.heightMm + floorMm + 90;
  const rearAxle = cabMm + v.arch.startMm + v.arch.lengthMm / 2;
  return {
    lengthMm: cabMm + v.lengthMm + 60,
    widthMm: v.widthMm + 200,
    heightMm,
    wheelbaseMm: Math.max(2400, rearAxle - 950),
    floorMm,
    tireMm: 700,
    cabMm,
    hoodMm: 850,
    cowlMm: 1150,
    screenMm: 800,
    cabRoofMm: Math.min(heightMm, 2050),
    bumperMm: 840,
  };
}
