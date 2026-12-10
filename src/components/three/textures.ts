import * as THREE from "three";
import type { DecorKind } from "../../types";

/** Texture pixels per 20 cm cell; 1 px ≈ 0.78 mm. */
const PX = 256;
const MM_PX = PX / 200;
const cache = new Map<string, THREE.Material>();

function shade(hex: string, f: number) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, f);
  return `#${c.getHexString()}`;
}

function gray(v: number) {
  const n = Math.round(Math.max(0, Math.min(1, v)) * 255);
  return `rgb(${n},${n},${n})`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function makeCanvas(u: number, v: number) {
  const canvas = document.createElement("canvas");
  canvas.width = u * PX;
  canvas.height = v * PX;
  return [canvas, canvas.getContext("2d")!] as const;
}

/** Hole centres of a panel side: 4 holes per 20 cm side, 10 holes per 40 cm side (as on S20, R2040 and S40). */
function holeCenters(cells: number, sizePx: number) {
  const n = cells === 1 ? 4 : 10;
  const pitch = (cells === 1 ? 32 : 34) * MM_PX;
  const start = sizePx / 2 - (pitch * (n - 1)) / 2;
  return Array.from({ length: n }, (_, i) => start + i * pitch);
}

interface Palette {
  edge: string;
  frame: string;
  field: string;
  fieldLine: string;
  chamferOuter: string;
  chamferInner: string;
  dimple: string;
  slot: string;
  pin: string;
}

/**
 * Face of a boxxtool panel (S20, R2040 or S40 depending on u x v): raised outer frame, recessed field with the
 * round-hole grid (Ø 24 mm with chamfer), an oval connector seat in the middle of every 20 cm edge segment and
 * small screw bosses. Perforated panels get real holes (alpha), C panels closed dimples.
 */
function drawPanel(ctx: CanvasRenderingContext2D, u: number, v: number, closed: boolean, p: Palette, cutHoles: boolean) {
  const w = u * PX;
  const h = v * PX;
  const mm = MM_PX;

  ctx.fillStyle = p.edge;
  ctx.fillRect(0, 0, w, h);
  roundRect(ctx, 2 * mm, 2 * mm, w - 4 * mm, h - 4 * mm, 5 * mm);
  ctx.fillStyle = p.frame;
  ctx.fill();

  const inset = 15 * mm;
  roundRect(ctx, inset, inset, w - 2 * inset, h - 2 * inset, 6 * mm);
  ctx.fillStyle = p.field;
  ctx.fill();
  ctx.strokeStyle = p.fieldLine;
  ctx.lineWidth = 1.2 * mm;
  ctx.stroke();

  // connector seats: one per 20 cm edge segment, centred on the segment
  const seat = (cx: number, cy: number, horizontal: boolean) => {
    const [sw, sh] = horizontal ? [34 * mm, 12 * mm] : [12 * mm, 34 * mm];
    roundRect(ctx, cx - sw / 2, cy - sh / 2, sw, sh, 6 * mm);
    ctx.fillStyle = p.slot;
    ctx.fill();
    ctx.strokeStyle = p.fieldLine;
    ctx.lineWidth = 1 * mm;
    ctx.stroke();
    circle(ctx, cx, cy, 3 * mm);
    ctx.fillStyle = p.pin;
    ctx.fill();
  };
  const seatInset = 11 * mm;
  for (let i = 0; i < u; i++) {
    const cx = (i + 0.5) * PX;
    seat(cx, seatInset, true);
    seat(cx, h - seatInset, true);
  }
  for (let j = 0; j < v; j++) {
    const cy = (j + 0.5) * PX;
    seat(seatInset, cy, false);
    seat(w - seatInset, cy, false);
  }

  // screw bosses in the field corners
  for (const [bx, by] of [
    [inset + 9 * mm, inset + 9 * mm],
    [w - inset - 9 * mm, inset + 9 * mm],
    [inset + 9 * mm, h - inset - 9 * mm],
    [w - inset - 9 * mm, h - inset - 9 * mm],
  ]) {
    circle(ctx, bx, by, 4.5 * mm);
    ctx.fillStyle = p.chamferInner;
    ctx.fill();
    circle(ctx, bx, by, 2 * mm);
    ctx.fillStyle = p.pin;
    ctx.fill();
  }

  const xs = holeCenters(u, w);
  const ys = holeCenters(v, h);
  const rHole = 12 * mm;
  const rChamfer = 14.5 * mm;
  for (const x of xs)
    for (const y of ys) {
      const g = ctx.createRadialGradient(x, y, rHole * 0.9, x, y, rChamfer);
      g.addColorStop(0, p.chamferInner);
      g.addColorStop(1, p.chamferOuter);
      circle(ctx, x, y, rChamfer);
      ctx.fillStyle = g;
      ctx.fill();
      if (closed) {
        circle(ctx, x, y, rHole);
        ctx.fillStyle = p.dimple;
        ctx.fill();
      }
    }

  if (!closed && cutHoles) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    for (const x of xs)
      for (const y of ys) {
        circle(ctx, x, y, rHole);
        ctx.fill();
      }
    ctx.globalCompositeOperation = "source-over";
  }
}

function texture(canvas: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function panelMaterial(color: string, closed: boolean, u: number, v: number) {
  const key = `p:${color}:${closed}:${u}x${v}`;
  let m = cache.get(key);
  if (!m) {
    const [colorCanvas, cc] = makeCanvas(u, v);
    drawPanel(
      cc,
      u,
      v,
      closed,
      {
        edge: shade(color, -0.08),
        frame: color,
        field: shade(color, -0.025),
        fieldLine: shade(color, 0.05),
        chamferOuter: shade(color, 0.04),
        chamferInner: shade(color, -0.12),
        dimple: shade(color, -0.07),
        slot: shade(color, -0.05),
        pin: shade(color, 0.06),
      },
      true,
    );
    const [bumpCanvas, bc] = makeCanvas(u, v);
    drawPanel(
      bc,
      u,
      v,
      closed,
      {
        edge: gray(0.55),
        frame: gray(0.85),
        field: gray(0.62),
        fieldLine: gray(0.75),
        chamferOuter: gray(0.62),
        chamferInner: gray(0.25),
        dimple: gray(0.4),
        slot: gray(0.45),
        pin: gray(0.7),
      },
      false,
    );
    m = new THREE.MeshStandardMaterial({
      map: texture(colorCanvas),
      bumpMap: texture(bumpCanvas, false),
      bumpScale: 2.5,
      roughness: 0.55,
      metalness: 0.02,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
    cache.set(key, m);
  }
  return m;
}

/** Random generator with a fixed seed so the wood looks the same on every render. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function drawOak(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rnd = seeded(w * 31 + h * 7);
  ctx.fillStyle = "#c7a57a";
  ctx.fillRect(0, 0, w, h);
  // broad colour bands of the veneer
  for (let i = 0; i < 9; i++) {
    const y = rnd() * h;
    const bh = 20 + rnd() * 70;
    ctx.fillStyle = rnd() > 0.5 ? "rgba(214,184,140,0.35)" : "rgba(170,130,85,0.22)";
    ctx.fillRect(0, y, w, bh);
  }
  // fine grain lines running along the long side
  for (let i = 0; i < h * 0.9; i++) {
    const y = rnd() * h;
    const amp = 1 + rnd() * 4;
    const freq = 0.004 + rnd() * 0.01;
    const phase = rnd() * 10;
    ctx.strokeStyle = rnd() > 0.35 ? `rgba(130,92,52,${0.08 + rnd() * 0.2})` : `rgba(235,210,170,${0.1 + rnd() * 0.15})`;
    ctx.lineWidth = 0.4 + rnd() * 1.4;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const yy = y + Math.sin(x * freq + phase) * amp;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // a few pores / flecks typical for oak
  for (let i = 0; i < (w * h) / 900; i++) {
    ctx.fillStyle = `rgba(110,75,40,${0.15 + rnd() * 0.2})`;
    ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 1);
  }
}

/** Asteiche: the oak veneer with dark knots and the grain flowing around them. */
function drawKnottyOak(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawOak(ctx, w, h);
  const rnd = seeded(w * 7 + h * 29);
  const knots = 2 + Math.floor(rnd() * 3);
  for (let k = 0; k < knots; k++) {
    const x = w * (0.15 + rnd() * 0.7);
    const y = h * (0.15 + rnd() * 0.7);
    const r = Math.min(w, h) * (0.025 + rnd() * 0.035);
    for (let ring = 6; ring > 0; ring--) {
      ctx.strokeStyle = `rgba(105,68,36,${0.12 + ring * 0.03})`;
      ctx.lineWidth = 1 + rnd() * 1.5;
      ctx.beginPath();
      ctx.ellipse(x, y, r * (1 + ring * 0.9), r * (0.5 + ring * 0.35), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.2);
    g.addColorStop(0, "rgba(52,30,14,0.95)");
    g.addColorStop(0.6, "rgba(84,52,26,0.85)");
    g.addColorStop(1, "rgba(120,80,45,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.2, r * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDiy(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rnd = seeded(w * 13 + h * 17);
  ctx.fillStyle = "#3e2721";
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    const g = ctx.createRadialGradient(rnd() * w, rnd() * h, 0, rnd() * w, rnd() * h, 40 + rnd() * 120);
    g.addColorStop(0, `rgba(${rnd() > 0.5 ? "80,50,40" : "40,24,20"},0.25)`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
}

/**
 * Decor element on a box front: oak or knotty oak veneer (Queenply) or brown phenolic film (DIY), framed by the grey
 * connectors, with the milled connector seats (two screw points each) on every 20 cm edge segment.
 */
function decorCanvas(kind: Exclude<DecorKind, "none">, u: number, v: number) {
  const [canvas, ctx] = makeCanvas(u, v);
  const w = canvas.width;
  const h = canvas.height;
  const mm = MM_PX;
  const grey = "#bfc3c7";

  ctx.fillStyle = grey;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  roundRect(ctx, 3 * mm, 3 * mm, w - 6 * mm, h - 6 * mm, 2 * mm);
  ctx.clip();
  if (kind === "oak") drawOak(ctx, w, h);
  else if (kind === "knotty") drawKnottyOak(ctx, w, h);
  else drawDiy(ctx, w, h);
  ctx.restore();
  roundRect(ctx, 3 * mm, 3 * mm, w - 6 * mm, h - 6 * mm, 2 * mm);
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 1 * mm;
  ctx.stroke();

  const seat = (cx: number, cy: number, horizontal: boolean) => {
    const [sw, sh] = horizontal ? [30 * mm, 13 * mm] : [13 * mm, 30 * mm];
    roundRect(ctx, cx - sw / 2, cy - sh / 2, sw, sh, 6 * mm);
    ctx.fillStyle = grey;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.3)";
    ctx.lineWidth = 0.8 * mm;
    ctx.stroke();
    const dx = horizontal ? 7 * mm : 0;
    const dy = horizontal ? 0 : 7 * mm;
    for (const s of [-1, 1]) {
      circle(ctx, cx + s * dx, cy + s * dy, 2.6 * mm);
      ctx.fillStyle = "#8d9196";
      ctx.fill();
    }
  };
  const inset = 9 * mm;
  for (let i = 0; i < u; i++) {
    const cx = (i + 0.5) * PX;
    seat(cx, inset, true);
    seat(cx, h - inset, true);
  }
  for (let j = 0; j < v; j++) {
    const cy = (j + 0.5) * PX;
    seat(inset, cy, false);
    seat(w - inset, cy, false);
  }
  return canvas;
}

export function decorMaterial(kind: Exclude<DecorKind, "none">, u: number, v: number) {
  const key = `d:${kind}:${u}x${v}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      map: texture(decorCanvas(kind, u, v)),
      roughness: kind === "diy" ? 0.4 : 0.7,
      side: THREE.DoubleSide,
    });
    cache.set(key, m);
  }
  return m;
}

export const hiddenMaterial = new THREE.MeshBasicMaterial({ visible: false });
