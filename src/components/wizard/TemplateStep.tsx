import { Suspense, lazy, useMemo, type ReactNode } from "react";
import { articleFor, thumb, useShop, formatPrice } from "../../commerce/shopStore";
import { COLORS } from "../../data/catalog";
import { LOCALE } from "../../i18n";
import { useT } from "../../i18n/useT";
import { countParts, setRole } from "../../lib/bom";
import { PRESETS, presetFits, proposalFor } from "../../presets";
import { setOf } from "../../presets/set";
import { keyOf, templateBoxes, useStore, vehicleOf, type Template } from "../../store";
import type { SetDecor } from "../../types";
import { setContentsText } from "../editor/BomPanel";
import { Badge, Card } from "./VehicleStep";
import { StepFooter } from "./StepFooter";

const SET_DECOR: { id: SetDecor; key: "template.setDecorNone" | "template.setDecorDiy" | "template.setDecorOak" }[] = [
  { id: "none", key: "template.setDecorNone" },
  { id: "diy", key: "template.setDecorDiy" },
  { id: "oak", key: "template.setDecorOak" },
];

const Scene = lazy(() => import("../three/Scene"));

/** Step 2: complete build (outdoor set of the vehicle class), single assemblies or an empty cargo space. */
export function TemplateStep() {
  const t = useT();
  const state = useStore();
  const shop = useShop();
  const { presets, template, color, lang, setDecor } = state;
  const { togglePreset, setTemplate, setSetDecor, setColor, applySelection, setStep } = useStore.getState();
  const vehicle = vehicleOf(state);
  const preview = useMemo(() => templateBoxes(vehicle, { template, presets, setDecor }), [vehicle, template, presets, setDecor]);
  const parts = useMemo(() => countParts(preview.boxes), [preview]);
  const outdoorSet = setOf(vehicle);
  const setColorId = color === "klartuerkis" ? "anthrazit" : color;
  const set = articleFor(shop, setRole(vehicle.setId, setDecor), setColorId);
  const fmt = (n: number) => formatPrice(n, shop.currency, LOCALE[lang]);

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
                  {set && (
                    <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium text-neutral-100">
                      {set.title}
                      {set.price != null && <span className="text-white">{fmt(set.price)}</span>}
                    </p>
                  )}
                  <p className="mt-1">{t("template.completeBody", { set: set?.title ?? outdoorSet.label })}</p>
                  <p className="mt-2 text-xs text-neutral-300">{t("template.completeSet", { contents: setContentsText(outdoorSet, setDecor !== "none", t) })}</p>
                  {template === "complete" && (
                    <div className="mt-3 space-y-2" onClick={(e) => e.stopPropagation()}>
                      <Choice label={t("template.setColor")}>
                        {COLORS.filter((c) => c.inSets).map((c) => (
                          <Pill key={c.id} active={setColorId === c.id} onClick={() => setColor(c.id)}>
                            <span className="h-3 w-3 rounded-full border border-white/30" style={{ background: c.hex }} />
                            {c.label}
                          </Pill>
                        ))}
                      </Choice>
                      <Choice label={t("template.setDecor")}>
                        {SET_DECOR.map((d) => {
                          const price = articleFor(shop, setRole(vehicle.setId, d.id), setColorId)?.price;
                          return (
                            <Pill key={d.id} active={setDecor === d.id} onClick={() => setSetDecor(d.id)}>
                              {t(d.key)}
                              {price != null && <span className="tabular-nums opacity-70">{fmt(price)}</span>}
                            </Pill>
                          );
                        })}
                      </Choice>
                      {set && (
                        <a href={set.url} target="_blank" rel="noopener noreferrer" className="inline-block text-xs text-accent underline">
                          {t("template.setShop")}
                        </a>
                      )}
                    </div>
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
      <StepFooter back={{ label: t("common.back"), onClick: () => setStep(1) }} next={{ label: preview.boxes.length ? t("template.next") : t("template.nextEmpty"), onClick: next }} />
    </>
  );
}

function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-14 shrink-0 text-xs text-neutral-500">{label}</span>
      {children}
    </div>
  );
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs ${
        active ? "border-accent bg-accent/15 text-white" : "border-white/10 text-neutral-300 hover:border-white/25"
      }`}
    >
      {children}
    </button>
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
