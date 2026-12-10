import { Suspense, lazy, useMemo, type ReactNode } from "react";
import { articleFor, thumb, useShop, formatPrice } from "../../commerce/shopStore";
import { LOCALE } from "../../i18n";
import { useT } from "../../i18n/useT";
import { countParts } from "../../lib/bom";
import { applyPresets, PRESETS, presetFits, proposalFor } from "../../presets";
import { completeBuild, keyOf, useStore, vehicleOf, type Template } from "../../store";
import { Badge, Card } from "./VehicleStep";
import { StepFooter } from "./StepFooter";

const Scene = lazy(() => import("../three/Scene"));

/** Step 2: complete build (outdoor set of the vehicle class), single assemblies or an empty cargo space. */
export function TemplateStep() {
  const t = useT();
  const state = useStore();
  const shop = useShop();
  const { presets, template, color, lang } = state;
  const { togglePreset, setTemplate, applySelection, setStep } = useStore.getState();
  const vehicle = vehicleOf(state);
  const preview = useMemo(() => applyPresets(vehicle, presets), [vehicle, presets]);
  const parts = useMemo(() => countParts(preview.boxes), [preview]);
  const set = articleFor(shop, `set.${vehicle.setId}`, color === "klartuerkis" ? "anthrazit" : color);
  const fmt = (n: number) => formatPrice(n, shop.currency, LOCALE[lang]);
  const complete = completeBuild(vehicle);

  const next = () => {
    const s = useStore.getState();
    const replaces = s.appliedKey != null && keyOf(s) !== s.appliedKey && s.boxes.length > 0 && s.past.length > 0;
    if (replaces && !window.confirm(t("template.replaceConfirm"))) return;
    applySelection();
  };

  const option = (id: Template, title: string, body: ReactNode, image?: string | null) => (
    <Card selected={template === id} onClick={() => setTemplate(id)}>
      <div className="flex gap-3">
        {image && (
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-white">
            <img src={thumb(image, 200)} alt="" loading="lazy" className="h-full w-full object-cover" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-white">{title}</h3>
            {template === id && <Badge>{t("common.selected")}</Badge>}
          </div>
          <div className="mt-1 text-sm text-neutral-400">{body}</div>
        </div>
      </div>
    </Card>
  );

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[1fr_360px]">
          <div>
            <h2 className="text-xl font-semibold text-white">{t("template.title")}</h2>
            <p className="mt-1 text-sm text-neutral-400">{t("template.intro", { vehicle: vehicle.name })}</p>

            <div className="mt-6 grid gap-4">
              {option(
                "complete",
                t("template.complete"),
                <>
                  <p>{t("template.completeBody", { list: complete.map((p) => t(`preset.${p}.label`)).join(", ") })}</p>
                  {set && (
                    <p className="mt-2 text-xs text-neutral-300">
                      {t("template.completeSet", { set: set.title })}
                      {set.price != null && <span className="ml-1 font-medium text-white">{fmt(set.price)}</span>}
                    </p>
                  )}
                </>,
                set?.image,
              )}
              {option("groups", t("template.groups"), <p>{t("template.groupsBody")}</p>)}
              {template === "groups" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {PRESETS.map((p) => {
                    const selected = presets.includes(p.id);
                    const fits = selected || presetFits(vehicle, p.id, presets);
                    const ref = proposalFor(p.id, vehicle.category);
                    return (
                      <Card key={p.id} selected={selected} disabled={!fits} onClick={() => togglePreset(p.id)}>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-semibold text-white">{t(`preset.${p.id}.label`)}</h3>
                          {selected ? <Badge>{t("common.selected")}</Badge> : !fits ? <Badge>{t("template.noRoom")}</Badge> : null}
                        </div>
                        <p className="mt-1 text-sm text-neutral-400">{t(`preset.${p.id}.description`)}</p>
                        {ref && <p className="mt-3 text-xs text-neutral-500">{t("template.proposal", { panels: ref.panels, connectors: ref.connectors })}</p>}
                      </Card>
                    );
                  })}
                </div>
              )}
              {option("empty", t("template.empty"), <p>{t("template.emptyBody")}</p>)}
            </div>
          </div>

          <aside className="lg:sticky lg:top-0 lg:self-start">
            <div className="rounded-xl border border-white/10 bg-[#23252b] p-4">
              <h3 className="text-sm font-semibold text-white">{t("template.preview")}</h3>
              <p className="text-xs text-neutral-500">
                {vehicle.name} · {vehicle.variant}
              </p>
              <div className="mt-3 aspect-[4/3] overflow-hidden rounded-lg bg-[#1c1d22]">
                <Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-neutral-500">{t("scene.loading")}</div>}>
                  <Scene preview={preview.boxes} />
                </Suspense>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <Stat label={t("stat.boxes")} value={preview.boxes.length} />
                <Stat label={t("stat.panels")} value={parts.panelTotal} />
                <Stat label={t("stat.connectors")} value={parts.connectors} />
              </dl>
              {preview.failed.length > 0 && (
                <p className="mt-3 text-xs text-amber-400">{t("template.failed", { list: preview.failed.map((f) => t(`preset.${f}.label`)).join(", ") })}</p>
              )}
            </div>
            <div className="mt-4 space-y-2 rounded-xl border border-white/10 bg-[#23252b] p-4 text-xs text-neutral-400">
              <p>
                <span className="font-medium text-neutral-200">{t("template.fixingTitle")}</span> {t("template.fixing")}
              </p>
              <p>
                <span className="font-medium text-neutral-200">{t("template.boxioTitle")}</span> {t("template.boxioBefore")}{" "}
                <a href="https://boxio.de/discount/boxxtool10" target="_blank" rel="noopener noreferrer" className="text-accent underline">
                  BOXIO
                </a>{" "}
                {t("template.boxioAfter")}
              </p>
            </div>
          </aside>
        </div>
      </div>
      <StepFooter back={{ label: t("common.back"), onClick: () => setStep(1) }} next={{ label: presets.length ? t("template.next") : t("template.nextEmpty"), onClick: next }} />
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-white/5 py-2">
      <dt className="text-neutral-500">{label}</dt>
      <dd className="text-base font-semibold tabular-nums text-white">{value}</dd>
    </div>
  );
}
