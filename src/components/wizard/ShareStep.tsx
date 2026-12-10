import { useEffect, useState } from "react";
import { useT } from "../../i18n/useT";
import { track } from "../../lib/track";
import { useStore, vehicleOf } from "../../store";
import { ShareIcon } from "../icons";
import { scenePreview } from "../three/sceneCanvas";
import { linkNow } from "../useCloud";
import { StepFooter } from "./StepFooter";

/** Step 5: fixed short link with preview image; copy it or hand it to the device's share sheet. */
export function ShareStep() {
  const t = useT();
  const state = useStore();
  const { setStep, sayKey } = useStore.getState();
  const [link, setLink] = useState<{ url: string; short: boolean } | null>(null);
  const vehicle = vehicleOf(state);

  useEffect(() => {
    let live = true;
    linkNow().then((l) => live && setLink(l));
    return () => {
      live = false;
    };
  }, [state.boxes, state.color]);

  const shared = (via: string) => track("konfiguration_geteilt", { weg: via, kurzlink: !!link?.short, fahrzeug: vehicle.id });
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      sayKey("notice.linkCopied");
    } catch {
      window.prompt(t("share.copyPrompt"), link.url);
    }
    shared("kopieren");
  };
  const native = async () => {
    if (!link) return;
    try {
      await navigator.share({ title: t("share.shareTitle"), text: t("share.shareText", { vehicle: vehicle.name }), url: link.url });
      shared("geraet");
    } catch {
      // Cancelled by the user.
    }
  };
  const text = encodeURIComponent(`${t("share.shareText", { vehicle: vehicle.name })} ${link?.url ?? ""}`);

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-xl font-semibold text-white">{t("share.title")}</h2>
          <p className="mt-1 text-sm text-neutral-400">{t("share.intro")}</p>

          <div className="mt-6 overflow-hidden rounded-xl border border-white/10 bg-[#23252b]">
            {scenePreview.current ? (
              <img src={scenePreview.current} alt={t("share.previewAlt")} className="aspect-[1.91/1] w-full object-cover" />
            ) : (
              <div className="flex aspect-[1.91/1] items-center justify-center text-sm text-neutral-500">{t("share.noPreview")}</div>
            )}
            <div className="space-y-3 p-4">
              <div className="text-sm font-medium text-white">
                {t("share.cardTitle", { vehicle: vehicle.name, n: state.boxes.length })}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  readOnly
                  value={link?.url ?? t("share.saving")}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 flex-1 rounded-md bg-[#1c1d22] px-3 py-2 text-sm text-neutral-200 outline-none ring-1 ring-white/10"
                />
                <button type="button" onClick={copy} disabled={!link} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-[#0f1f1e] hover:bg-accent-strong disabled:opacity-40">
                  {t("share.copy")}
                </button>
                {"share" in navigator && (
                  <button type="button" onClick={native} disabled={!link} className="flex items-center justify-center gap-2 rounded-md bg-white/5 px-4 py-2 text-sm text-neutral-200 hover:bg-white/10 disabled:opacity-40">
                    <ShareIcon /> {t("share.native")}
                  </button>
                )}
              </div>
              <div className="flex gap-3 text-xs">
                <a href={`https://wa.me/?text=${text}`} target="_blank" rel="noopener noreferrer" onClick={() => shared("whatsapp")} className="text-accent hover:underline">
                  WhatsApp
                </a>
                <a href={`mailto:?subject=${encodeURIComponent(t("share.shareTitle"))}&body=${text}`} onClick={() => shared("email")} className="text-accent hover:underline">
                  {t("share.email")}
                </a>
              </div>
              <p className="text-xs text-neutral-500">{link && !link.short ? t("share.offline") : t("share.autosave")}</p>
            </div>
          </div>
        </div>
      </div>
      <StepFooter back={{ label: t("common.back"), onClick: () => setStep(4) }} next={{ label: t("share.next"), onClick: () => setStep(6) }} />
    </>
  );
}
