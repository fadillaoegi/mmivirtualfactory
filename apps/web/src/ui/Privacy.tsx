import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { deleteMe } from "../api";
import { useI18n } from "../i18n";
import { useSiteInfo } from "./Contact";
import { MiniLoader } from "./Loader";

/** What is kept and for how long, in one line, with the details and "delete my data" behind it. */
export function PrivacyNote({ onDeleted }: { onDeleted?: (() => void) | undefined }) {
  const { t } = useI18n();
  const days = String(useSiteInfo().retentionDays);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"idle" | "sure" | "busy" | "failed">("idle");
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function erase() {
    if (step !== "sure") return setStep("sure");
    setStep("busy");
    if (await deleteMe()) onDeleted?.();
    else setStep("failed");
  }

  return (
    <>
      <p className="privacy-note">
        {t("privacyShort").replace("{days}", days)}{" "}
        <button type="button" className="link-btn" onClick={() => setOpen(true)}>
          {t("privacyMore")}
        </button>
      </p>
      {onDeleted && (
        <p className="privacy-note">
          <button type="button" className="link-btn link-btn--warn" disabled={step === "busy"} onClick={() => void erase()}>
            {step === "busy" && <MiniLoader />}
            {t(step === "sure" ? "deleteSure" : "deleteMyData")}
          </button>
          {step === "failed" && <span role="alert"> {t("deleteFailed")}</span>}
        </p>
      )}
      {open && createPortal(
        <div className="modal modal--top" role="dialog" aria-modal="true" aria-label={t("privacyTitle")}>
          <div className="panel modal-panel">
            <header className="modal-head">
              <h2>{t("privacyTitle")}</h2>
              <button type="button" className="icon-btn" aria-label={t("close")} onClick={() => setOpen(false)}>
                ✕
              </button>
            </header>
            <ul className="privacy-list">
              {(["privacyProfile", "privacyFace", "privacyChat", "privacyMeeting", "privacyIp", "privacyCookie", "privacyDelete"] as const).map((k) => (
                <li key={k}>{t(k).replace("{days}", days)}</li>
              ))}
            </ul>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
