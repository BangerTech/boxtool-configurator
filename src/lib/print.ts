import type { OrderLine, Parts } from "./bom";
import type { Vehicle } from "../types";

interface PrintData {
  vehicle: Vehicle;
  colorLabel: string;
  boxCount: number;
  parts: Parts;
  lines: OrderLine[];
  total: string;
  fmt: (n: number) => string;
  image: string | null;
  shareUrl: string;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Opens a clean, printable summary in a new window (works the same standalone and inside a shop theme). */
export function openPrintView(d: PrintData) {
  const win = window.open("", "_blank");
  if (!win) return false;
  const rows = d.lines
    .map(
      (l) =>
        `<tr><td>${l.qty}×</td><td><strong>${esc(l.label)}</strong><br><small>${esc(l.detail)}</small></td><td class="r">${
          l.unitPrice == null ? "–" : d.fmt(l.unitPrice)
        }</td><td class="r">${l.unitPrice == null ? "nicht verfügbar" : d.fmt(l.unitPrice * l.qty)}</td></tr>`,
    )
    .join("");
  const p = d.parts.panels;
  win.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>boxxtool Konfiguration – ${esc(d.vehicle.name)}</title>
<style>
body{font-family:Inter,system-ui,sans-serif;color:#1c1d22;margin:32px;font-size:13px}
h1{font-size:20px;margin:0 0 4px}.muted{color:#666}img{width:100%;border-radius:8px;margin:16px 0;background:#1c1d22}
table{width:100%;border-collapse:collapse;margin-top:12px}td,th{padding:6px 8px;border-bottom:1px solid #ddd;text-align:left;vertical-align:top}
.r{text-align:right;white-space:nowrap}tfoot td{font-weight:700;font-size:15px;border:0}.grid{display:flex;gap:24px;flex-wrap:wrap;margin-top:8px}
a{color:#1f9a94;word-break:break-all}
</style></head><body>
<h1>boxxtool Camper-Ausbau</h1>
<div class="muted">${esc(d.vehicle.name)} · ${esc(d.vehicle.variant)} · Laderaum ${d.vehicle.lengthMm} × ${d.vehicle.widthMm} × ${d.vehicle.heightMm} mm · Farbe ${esc(d.colorLabel)}</div>
${d.image ? `<img src="${d.image}" alt="3D-Ansicht">` : ""}
<div class="grid"><div><strong>${d.boxCount}</strong> Boxen</div><div><strong>${d.parts.panelTotal}</strong> Paneele (S20 ${p.S20 + p.S20C}, R2040 ${p.R2040 + p.R2040C}, S40 ${p.S40 + p.S40C})</div><div>ca. <strong>${d.parts.connectors}</strong> Verbinder</div></div>
<table><thead><tr><th>Menge</th><th>Artikel</th><th class="r">Einzelpreis</th><th class="r">Summe</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr><td></td><td>Gesamt</td><td></td><td class="r">${esc(d.total)}</td></tr></tfoot></table>
<p class="muted">Konfiguration öffnen: <a href="${esc(d.shareUrl)}">${esc(d.shareUrl)}</a></p>
<p class="muted">Maße der Radkästen sind Richtwerte. Möbel an geeigneten Punkten fixieren (Airline-Schiene, Zurrpunkte).</p>
<script>window.onload=()=>setTimeout(()=>window.print(),300)</script>
</body></html>`);
  win.document.close();
  return true;
}
