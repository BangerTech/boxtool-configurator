import { useState } from "react";
import { checkout, productUrl, useShop } from "../../commerce/shopStore";
import { COLORS } from "../../data/catalog";
import { setContents } from "../../lib/bom";
import { openPrintView } from "../../lib/print";
import { useStore, vehicleOf } from "../../store";
import { sceneCanvas } from "../three/sceneCanvas";
import { CartIcon, PrintIcon, ShareIcon } from "../icons";
import { useOrder } from "./useOrder";

const STATUS: Record<string, string> = {
  idle: "Preise werden geladen …",
  loading: "Preise werden geladen …",
  fallback: "Shop nicht erreichbar – Richtpreise",
};

/** Actions shared by the summary bar and the detail panel. */
export function useOrderActions() {
  const order = useOrder();
  const state = useStore();
  const [busy, setBusy] = useState(false);

  const share = async () => {
    const url = order.share();
    try {
      await navigator.clipboard.writeText(url);
      state.say("Link zur Konfiguration kopiert.");
    } catch {
      window.prompt("Link zur Konfiguration:", url);
    }
  };

  const print = () => {
    const v = vehicleOf(state);
    let image: string | null = null;
    try {
      image = sceneCanvas.current?.toDataURL("image/png") ?? null;
    } catch {
      image = null;
    }
    const ok = openPrintView({
      vehicle: v,
      colorLabel: COLORS.find((c) => c.id === state.color)?.label ?? state.color,
      boxCount: state.boxes.length,
      parts: order.parts,
      lines: order.lines,
      total: order.fmt(order.total),
      fmt: order.fmt,
      image,
      shareUrl: order.share(),
    });
    if (!ok) state.say("Bitte Pop-ups erlauben, um die Druckansicht zu öffnen.");
  };

  const addToCart = async () => {
    setBusy(true);
    try {
      const n = await checkout(order.lines, state.color, order.share());
      state.say(`${n} Positionen in den Warenkorb gelegt.`);
    } catch (err) {
      state.say(err instanceof Error ? err.message : "Warenkorb-Fehler");
    } finally {
      setBusy(false);
    }
  };

  return { order, share, print, addToCart, busy, canOrder: order.status === "live" && order.lines.length > 0 };
}

export function SummaryBar({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { order, addToCart, busy, canOrder } = useOrderActions();
  const boxes = useStore((s) => s.boxes.length);
  return (
    <div className="bx-no-print flex shrink-0 flex-wrap items-center gap-3 border-t border-white/5 bg-[#1f2025] px-4 py-3">
      <div className="min-w-0 flex-1 text-xs text-neutral-400">
        <span className="text-neutral-200">{boxes}</span> Boxen · <span className="text-neutral-200">{order.parts.panelTotal}</span> Paneele · ca.{" "}
        <span className="text-neutral-200">{order.parts.connectors}</span> Verbinder
        {order.useSet && <span className="ml-2 rounded bg-accent/15 px-1.5 py-0.5 text-accent">mit {order.offer!.set.label}</span>}
      </div>
      <div className="text-right">
        <div className="text-lg font-semibold tabular-nums text-white">{order.fmt(order.total)}</div>
        <div className="text-[11px] text-neutral-500">{STATUS[order.status] ?? "inkl. MwSt., zzgl. Versand"}</div>
      </div>
      <button type="button" onClick={onToggle} className="rounded-md bg-white/5 px-3 py-2 text-sm text-neutral-200 hover:bg-white/10">
        {open ? "Stückliste schließen" : "Stückliste"}
      </button>
      <button
        type="button"
        onClick={addToCart}
        disabled={!canOrder || busy}
        className="flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-[#0f1f1e] hover:bg-accent-strong disabled:opacity-40"
      >
        <CartIcon /> {busy ? "Wird übertragen …" : "In den Warenkorb"}
      </button>
    </div>
  );
}

export function BomPanel() {
  const { order, share, print } = useOrderActions();
  const shop = useShop();
  const { preferSet } = useStore();
  const { setPreferSet } = useStore.getState();

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
        <h3 className="text-sm font-semibold text-white">Stückliste</h3>
        <div className="flex gap-1">
          <button type="button" onClick={share} title="Link teilen" className="rounded p-2 text-neutral-400 hover:bg-white/5 hover:text-white">
            <ShareIcon />
          </button>
          <button type="button" onClick={print} title="Drucken / PDF" className="rounded p-2 text-neutral-400 hover:bg-white/5 hover:text-white">
            <PrintIcon />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <dl className="grid grid-cols-3 gap-2 text-center text-xs">
          {(["S20", "R2040", "S40"] as const).map((t) => (
            <div key={t} className="rounded-md bg-white/5 py-2">
              <dt className="text-neutral-500">{t}</dt>
              <dd className="text-sm font-semibold tabular-nums text-white">
                {order.parts.panels[t]}
                {order.parts.panels[`${t}C`] > 0 && <span className="text-neutral-400"> + {order.parts.panels[`${t}C`]}C</span>}
              </dd>
            </div>
          ))}
        </dl>

        {order.offer && (
          <div className="rounded-lg border border-accent/40 bg-accent/10 p-3 text-xs">
            <div className="font-medium text-white">Günstiger mit dem {order.offer.set.label}</div>
            <p className="mt-1 text-neutral-300">
              {setContents(order.offer.set)}. Mit Ergänzung {order.fmt(order.offer.total)} statt {order.fmt(order.singleTotal)}.
            </p>
            {order.offer.set.note && <p className="mt-1 text-neutral-500">{order.offer.set.note}</p>}
            <label className="mt-2 flex items-center gap-2 text-neutral-200">
              <input type="checkbox" checked={preferSet} onChange={(e) => setPreferSet(e.target.checked)} className="accent-[#2bb3ad]" />
              Set verwenden
            </label>
          </div>
        )}

        <ul className="divide-y divide-white/5">
          {order.lines.map((l) => {
            const url = productUrl(shop, l.role);
            return (
              <li key={l.role} className="flex gap-3 py-2.5 text-sm">
                <span className="w-8 shrink-0 tabular-nums text-neutral-400">{l.qty}×</span>
                <div className="min-w-0 flex-1">
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer" className="text-neutral-100 hover:text-accent">
                      {l.label}
                    </a>
                  ) : (
                    <span className="text-neutral-100">{l.label}</span>
                  )}
                  <div className="text-xs text-neutral-500">{l.detail}</div>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  {l.unitPrice == null ? (
                    <span className="text-xs text-amber-400">nicht im Shop</span>
                  ) : (
                    <>
                      <div className="text-neutral-100">{order.fmt(l.unitPrice * l.qty)}</div>
                      {l.qty > 1 && <div className="text-[11px] text-neutral-500">je {order.fmt(l.unitPrice)}</div>}
                    </>
                  )}
                </div>
              </li>
            );
          })}
          {order.lines.length === 0 && <li className="py-6 text-center text-sm text-neutral-500">Noch keine Boxen platziert.</li>}
        </ul>
        {order.unavailable.length > 0 && (
          <p className="text-xs text-amber-400">Positionen ohne Preis sind im Shop in dieser Farbe nicht verfügbar und werden nicht in den Warenkorb gelegt.</p>
        )}
        <p className="text-xs text-neutral-500">
          Verbinder sind eine Schätzung ({Math.round(order.parts.connectors)} Stück, kalibriert an den boxxtool-Vorschlägen). Radkasten-Maße sind
          Richtwerte, bitte nachmessen.
        </p>
        <p className="text-xs text-neutral-600">{shop.status === "live" ? shop.adapter?.label : STATUS[shop.status]}</p>
      </div>
    </div>
  );
}
