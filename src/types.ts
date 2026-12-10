export type ColorId = "hellgrau" | "anthrazit" | "klartuerkis";
/** Colours of single panels; the S20 pack also comes in the four extra colours, all other panels only in `ColorId`. */
export type PanelColorId = ColorId | "transluzent" | "maerzgruen" | "melonengelb" | "verkehrsrot";
export type PanelType = "S20" | "R2040" | "S40";
export type SetId = "S" | "M" | "L";
/** Decor element on the front; "knotty" (Asteiche) exists only for S20 fronts (1 x 1 cell). */
export type DecorKind = "none" | "oak" | "knotty" | "diy";
export type DecorSize = "1x1" | "1x2" | "2x2";
/** 0: front faces +z (right wall side), 1: +x (rear doors), 2: -z, 3: -x (cab). */
export type Rotation = 0 | 1 | 2 | 3;

export interface WheelArch {
  /** Distance from the cab bulkhead to the front edge of the arch. */
  startMm: number;
  lengthMm: number;
  heightMm: number;
}

export interface Vehicle {
  id: string;
  name: string;
  variant: string;
  /** Vehicles sharing the same cargo body, shown as "auch passend für". */
  alsoFits: string[];
  category: "hochdachkombi" | "kleinbus" | "transporter" | "custom";
  setId: SetId;
  lengthMm: number;
  widthMm: number;
  /** Width between the wheel arches; the arches protrude (widthMm - wheelWidthMm) / 2 from each wall. */
  wheelWidthMm: number;
  heightMm: number;
  arch: WheelArch;
  source: string;
  /** Picture for the vehicle card, relative to the asset base. */
  image?: string;
  /** Exterior proportions for the 3D body; derived from the cargo space when missing (custom vehicles). */
  body?: VehicleBody;
  /** Licensed 3D model of the real vehicle; replaces the procedural body when it loads. */
  model?: VehicleModelRef;
}

export interface VehicleModelRef {
  /** GLB path relative to the asset base, e.g. "vehicles/sprinter.glb". */
  src: string;
  /** Direction the vehicle front points to in the GLB file. */
  front: "+x" | "-x" | "+z" | "-z";
  /** "length" scales uniformly to the body length; "box" fits length and height separately (model of another length/roof variant). */
  fit?: "length" | "box";
  /**
   * Cargo opening of the model as fractions of its length from the front: [seat backs, inside of the rear doors].
   * The model is then fitted so this span matches the cargo length (instead of fitting the overall length).
   */
  cargoSpan?: [number, number];
  /** Regex (node/mesh/material name) of parts with broken normals in the source file; their normals are rebuilt with hard edges kept. */
  normals?: string;
  /** Regex (node/mesh/material name) of the rear door / tailgate parts, hidden in the work views to look in from behind. */
  rearDoors?: string;
  /** Regex (node/mesh/material name) of interior parts that are never drawn inside the cargo volume, e.g. rear seats. */
  clearCargo?: string;
  /**
   * Material overrides: [regex on node/mesh/material name, colour]. First match wins.
   * Colour is a hex value or one of "paint", "glass", "chrome".
   */
  paint?: [string, string][];
  title: string;
  author: string;
  license: string;
  sourceUrl: string;
}

/** Exterior dimensions in mm. Lengths along the vehicle are measured from the front bumper. */
export interface VehicleBody {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  wheelbaseMm: number;
  /** Ground to cargo floor. */
  floorMm: number;
  tireMm: number;
  /** Front bumper to cab bulkhead (= start of the cargo space). */
  cabMm: number;
  /** Front bumper to the bottom edge of the windscreen, and its height. */
  hoodMm: number;
  cowlMm: number;
  /** Horizontal run of the windscreen. */
  screenMm: number;
  /** Roof height above the windscreen; lower than heightMm for high-roof vans. */
  cabRoofMm: number;
  bumperMm: number;
}

export interface BoxModule {
  id: string;
  label: string;
  /** Size in 20 cm cells before rotation: width (along the front), height, depth. */
  w: number;
  h: number;
  d: number;
}

export interface Box {
  id: string;
  module: string;
  /** Grid cell of the corner nearest to cab / floor / left wall. */
  x: number;
  y: number;
  z: number;
  rot: Rotation;
  closed: boolean;
  frontOpen: boolean;
  decor: DecorKind;
  /** Faces (as directions, like `rot`) that carry the decor element; without it only the front does. */
  decorFaces?: Rotation[];
  /** Own panel colour instead of the configuration colour; only for boxes made of S20 panels only (`c20`). */
  color?: PanelColorId;
}

export interface OutdoorSet {
  id: SetId;
  label: string;
  panels: Record<PanelType, number>;
  connectorSets: number;
  /** Decor elements of the "& Dekor Eiche / DIY" variants per front size (shop: Größe 1 / 2 / 3). */
  decor: Record<DecorSize, number>;
}

/** Variant of an outdoor set: perforated panels only, or with oak / DIY decor elements. */
export type SetDecor = "none" | "oak" | "diy";

export interface ProposalReference {
  module: string;
  category: Vehicle["category"];
  panels: number;
  connectors: number;
}

export interface Catalog {
  gridMm: number;
  vehicles: Vehicle[];
  modules: BoxModule[];
  panels: Record<PanelType, { label: string; sizeCm: [number, number]; packSize: number; specialPackSize: number }>;
  connectorSetSize: number;
  connectorsPerPanel: number;
  diyDecorConnectors: number;
  /** Handle extensions per Grifferweiterungen-Set; one per box with a closed front. */
  gripSetSize: number;
  sets: OutdoorSet[];
  proposals: ProposalReference[];
}
