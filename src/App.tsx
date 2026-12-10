import { useEffect } from "react";
import { useStore, type Step } from "./store";
import { useShop } from "./commerce/shopStore";
import type { ShopConfig } from "./commerce/types";
import { LANGS } from "./i18n";
import { useT } from "./i18n/useT";
import { track } from "./lib/track";
import { assetUrl } from "./lib/assets";
import { VehicleStep } from "./components/wizard/VehicleStep";
import { TemplateStep } from "./components/wizard/TemplateStep";
import { EditorStep } from "./components/wizard/EditorStep";
import { ReviewStep } from "./components/wizard/ReviewStep";
import { ShareStep } from "./components/wizard/ShareStep";
import { BuyStep } from "./components/wizard/BuyStep";
import { useCloud } from "./components/useCloud";
import { CheckIcon, RedoIcon, UndoIcon } from "./components/icons";

/** Sharing (step 5) is optional and reached from the review step, so it has no entry in the step bar. */
const STEPS: Step[] = [1, 2, 3, 4, 6];
let started = false;

export default function App({ config }: { config: ShopConfig }) {
  const step = useStore((s) => s.step);
  const notice = useStore((s) => s.notice);
  useCloud();

  useEffect(() => {
    useShop.getState().init(config);
  }, [config]);

  useEffect(() => {
    if (started) return;
    started = true;
    track("konfigurator_start", { sprache: useStore.getState().lang });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => useStore.getState().say(null), 4500);
    return () => clearTimeout(t);
  }, [notice]);

  return (
    <div className="bx-root relative flex h-full min-h-[600px] flex-col bg-[#1c1d22] text-neutral-200">
      <Header step={step} />
      <div className="flex min-h-0 flex-1 flex-col">
        {step === 1 && <VehicleStep />}
        {step === 2 && <TemplateStep />}
        {step === 3 && <EditorStep />}
        {step === 4 && <ReviewStep />}
        {step === 5 && <ShareStep />}
        {step === 6 && <BuyStep />}
      </div>
      {notice && (
        <div
          className="absolute bottom-24 left-1/2 z-50 max-w-[90%] -translate-x-1/2 rounded-md bg-[#33353d] px-4 py-2 text-sm text-white shadow-lg"
          onClick={() => useStore.getState().say(null)}
          role="status"
        >
          {notice}
        </div>
      )}
    </div>
  );
}

function Header({ step }: { step: Step }) {
  const t = useT();
  const { past, future, appliedKey, lang } = useStore();
  const { setStep, undo, redo, setLang } = useStore.getState();
  const reachable = (s: Step) => s <= 2 || appliedKey != null;

  return (
    <header className="bx-no-print relative flex h-14 shrink-0 items-center justify-between gap-1 border-b border-white/5 px-2 sm:justify-center sm:gap-2 sm:px-3">
      <a href="https://www.boxxtool.com" target="_blank" rel="noreferrer" className="absolute left-4 hidden items-center gap-3 md:flex" title="boxxtool.com">
        <img src={assetUrl("brand/boxxtool-logo.png")} alt="boxxtool" width={98} height={44} className="h-9 w-auto" />
        <span className="hidden text-xs text-neutral-400 xl:inline">{t("app.subtitle")}</span>
      </a>
      <nav className="flex items-center gap-0.5 sm:gap-1.5" aria-label={t("app.steps")}>
        {STEPS.map((s, i) => {
          const done = s < step;
          const active = s === step || (s === 4 && step === 5);
          return (
            <div key={s} className="flex items-center gap-0.5 sm:gap-1.5">
              {i > 0 && <div className={`h-px w-2 sm:w-4 lg:w-6 ${done || active ? "bg-accent" : "bg-white/10"}`} />}
              <button
                type="button"
                disabled={!reachable(s)}
                onClick={() => setStep(s)}
                aria-current={active ? "step" : undefined}
                title={t(`step.${s}`)}
                className={`flex items-center gap-1.5 rounded-full px-1.5 py-1.5 text-xs font-medium transition disabled:opacity-40 sm:px-2.5 ${
                  active ? "bg-accent/15 text-white" : "text-neutral-400 hover:text-white"
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                    active ? "bg-accent text-[#10201f]" : done ? "bg-accent/30 text-white" : "bg-white/10"
                  }`}
                >
                  {done && !active ? <CheckIcon className="h-3 w-3" /> : i + 1}
                </span>
                <span className={active ? "inline" : "hidden lg:inline"}>{t(`step.${s}`)}</span>
              </button>
            </div>
          );
        })}
      </nav>
      <div className="flex shrink-0 items-center gap-0.5 sm:absolute sm:right-3 sm:gap-1">
        {step === 3 && (
          <>
            <button className="rounded p-1.5 text-neutral-400 hover:bg-white/5 hover:text-white disabled:opacity-30 sm:p-2" onClick={undo} disabled={!past.length} title={t("app.undo")}>
              <UndoIcon />
            </button>
            <button className="rounded p-1.5 sm:p-2 text-neutral-400 hover:bg-white/5 hover:text-white disabled:opacity-30" onClick={redo} disabled={!future.length} title={t("app.redo")}>
              <RedoIcon />
            </button>
          </>
        )}
        <div className="ml-1 flex rounded-md bg-white/5 p-0.5 text-[11px]" role="group" aria-label={t("app.language")}>
          {LANGS.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l)}
              aria-pressed={lang === l}
              className={`rounded px-1.5 py-1 uppercase ${lang === l ? "bg-white/15 text-white" : "text-neutral-400 hover:text-white"}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
