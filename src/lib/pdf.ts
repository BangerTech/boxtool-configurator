import type { T } from "../i18n";
import type { Vehicle } from "../types";
import type { Parts } from "./bom";
import type { Aisle } from "./measure";

export interface PdfRow {
  qty: number;
  title: string;
  detail: string;
  unit: string;
  sum: string;
}

export interface PdfData {
  t: T;
  locale: string;
  vehicle: Vehicle;
  colorLabel: string;
  boxCount: number;
  parts: Parts;
  rows: PdfRow[];
  total: string;
  /** JPEG/PNG data URL of the 3D view. */
  image: string | null;
  link: string;
  aisle: Aisle | null;
}

/** Parts list as an A4 PDF download (jsPDF is loaded on first use). */
export async function downloadPdf(d: PdfData) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const { t } = d;
  const left = 15;
  const right = 195;
  const mm = (n: number) => `${n.toLocaleString(d.locale)} mm`;
  let y = 18;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text(t("pdf.title"), left, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(90);
  y += 6;
  doc.text(`${d.vehicle.name} · ${d.vehicle.variant} · ${t("pdf.cargo", { l: d.vehicle.lengthMm, w: d.vehicle.widthMm, h: d.vehicle.heightMm })} · ${t("pdf.color", { color: d.colorLabel })}`, left, y);
  y += 4;

  if (d.image) {
    const props = doc.getImageProperties(d.image);
    const w = right - left;
    const h = Math.min(100, (w * props.height) / props.width);
    doc.addImage(d.image, d.image.startsWith("data:image/png") ? "PNG" : "JPEG", left, y, w, h);
    y += h + 6;
  } else y += 4;

  doc.setTextColor(30);
  doc.setFontSize(10);
  const p = d.parts.panels;
  doc.text(
    t("pdf.summary", { boxes: d.boxCount, panels: d.parts.panelTotal, s20: p.S20 + p.S20C, r2040: p.R2040 + p.R2040C, s40: p.S40 + p.S40C, connectors: d.parts.connectors }),
    left,
    y,
  );
  y += 5;
  if (d.aisle) {
    doc.text(t("pdf.measures", { width: mm(d.aisle.widthMm), length: mm(d.aisle.lengthMm), headroom: mm(d.aisle.headroomMm) }), left, y);
    y += 5;
  }
  y += 3;

  const header = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(t("pdf.qty"), left, y);
    doc.text(t("pdf.article"), left + 14, y);
    doc.text(t("pdf.unit"), right - 28, y, { align: "right" });
    doc.text(t("pdf.sum"), right, y, { align: "right" });
    doc.setDrawColor(200);
    doc.line(left, y + 2, right, y + 2);
    doc.setFont("helvetica", "normal");
    y += 7;
  };
  header();
  for (const r of d.rows) {
    const title = doc.splitTextToSize(r.title, 112) as string[];
    const height = title.length * 4.2 + (r.detail ? 4 : 0) + 3;
    if (y + height > 280) {
      doc.addPage();
      y = 18;
      header();
    }
    doc.setFontSize(9.5);
    doc.setTextColor(30);
    doc.text(`${r.qty} ×`, left, y);
    doc.text(title, left + 14, y);
    doc.text(r.unit, right - 28, y, { align: "right" });
    doc.text(r.sum, right, y, { align: "right" });
    if (r.detail) {
      doc.setFontSize(8);
      doc.setTextColor(110);
      doc.text(r.detail, left + 14, y + title.length * 4.2);
    }
    y += height;
    doc.setDrawColor(230);
    doc.line(left, y - 2.5, right, y - 2.5);
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(30);
  y += 3;
  doc.text(t("pdf.total"), left + 14, y);
  doc.text(d.total, right, y, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(90);
  y += 8;
  doc.text(t("pdf.link"), left, y);
  doc.setTextColor(31, 154, 148);
  doc.textWithLink(d.link.length > 95 ? `${d.link.slice(0, 92)}…` : d.link, left, y + 4.5, { url: d.link });
  doc.setTextColor(110);
  doc.text(doc.splitTextToSize(t("pdf.note"), right - left) as string[], left, y + 11);

  doc.save(`boxxtool-${d.vehicle.id}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
