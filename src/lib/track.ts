/**
 * The seven dataLayer events of the specification. The configurator only fills `window.dataLayer`; the live site
 * loads Google Tag Manager itself after consent (never on preview or staging).
 */
export type TrackEvent =
  | "konfigurator_start"
  | "fahrzeug_gewaehlt"
  | "fahrzeug_eigene_masse"
  | "vorlage_geladen"
  | "konfiguration_geteilt"
  | "stueckliste_pdf"
  | "warenkorb_uebergeben";

type DataLayerWindow = Window & { dataLayer?: Record<string, unknown>[] };

export function track(event: TrackEvent, params: Record<string, string | number | boolean | null> = {}) {
  const w = window as DataLayerWindow;
  (w.dataLayer ??= []).push({ event, ...params });
}
