import { floorInfo, type StaffGuest } from "@mmivf/shared";
import { useEffect, useState, type FormEvent } from "react";
import { unlock } from "../api";
import { useI18n } from "../i18n";
import type { PlayerView, PresenceClient } from "../net/presence";
import { Logo } from "./Logo";
import { MiniLoader } from "./Loader";

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
}

function PinForm({ area, submit, onDone }: { area: "owner" | "staff"; submit: string; onDone?: () => void }) {
  const { t, tr } = useI18n();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Awaited<ReturnType<typeof unlock>>>(null);
  async function send(e: FormEvent) {
    e.preventDefault();
    if (busy || !pin.trim()) return;
    setBusy(true);
    const problem = await unlock(area, pin.trim());
    setBusy(false);
    setError(problem);
    setPin("");
    if (!problem) onDone?.();
  }
  return (
    <form className="pin-form" onSubmit={send}>
      <input
        type="password"
        autoComplete="off"
        autoFocus
        maxLength={64}
        value={pin}
        placeholder={t("pin")}
        aria-label={t("pin")}
        aria-invalid={error !== null}
        onChange={(e) => setPin(e.target.value)}
      />
      <button type="submit" className="btn btn--primary" disabled={busy || !pin.trim()}>
        {busy && <MiniLoader />}
        {submit}
      </button>
      {error && (
        <p className="field-error" role="alert">
          {tr(error)}
        </p>
      )}
    </form>
  );
}

/** Asked at the owner room's door. */
export function OwnerDoorPanel({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  useEscape(onClose);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={t("ownerRoom")}>
      <div className="panel modal-panel">
        <header className="modal-head">
          <h2>🔒 {t("ownerRoom")}</h2>
          <button type="button" className="icon-btn" aria-label={t("close")} onClick={onClose}>
            ✕
          </button>
        </header>
        <p>{t("ownerPinHint")}</p>
        <PinForm area="owner" submit={t("open")} onDone={onClose} />
      </div>
    </div>
  );
}

function StaffRow({ guest, self, client }: { guest: StaffGuest; self: boolean; client: PresenceClient }) {
  const { t } = useI18n();
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const timer = window.setTimeout(() => setSure(false), 4000);
    return () => window.clearTimeout(timer);
  }, [sure]);
  const info = floorInfo(guest.floor);
  return (
    <li className="visitor">
      <span className="visitor-floor">{info.label}</span>
      <span className="visitor-name">
        {guest.name}
        {self && <small> ({t("you")})</small>}
        {guest.staff && <small> · {t("staffTag")}</small>}
        {guest.muted && <small> · 🔇</small>}
      </span>
      {!guest.staff && (
        <>
          <button type="button" className="btn btn--small" onClick={() => client.sendStaff({ t: "staff_mute", id: guest.id, on: !guest.muted })}>
            {t(guest.muted ? "unmute" : "mute")}
          </button>
          <button
            type="button"
            className="btn btn--small btn--warn"
            onClick={() => {
              if (sure) client.sendStaff({ t: "staff_remove", id: guest.id });
              else setSure(true);
            }}
          >
            {t(sure ? "removeSure" : "remove")}
          </button>
        </>
      )}
    </li>
  );
}

/** Who is here. Staff see the whole building and can mute or remove guests. */
export function VisitorsPanel({
  players,
  selfId,
  staff,
  staffGuests,
  notice,
  client,
  onClose,
}: {
  players: readonly PlayerView[];
  selfId: string | null;
  staff: boolean;
  staffGuests: readonly StaffGuest[];
  notice: string | null;
  client: PresenceClient;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [signIn, setSignIn] = useState(false);
  useEscape(onClose);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={t("visitors")}>
      <div className="panel modal-panel">
        <header className="modal-head">
          <h2>
            {t("visitors")}
            {staff && ` · ${t("staffMode")}`}
          </h2>
          <button type="button" className="icon-btn" aria-label={t("close")} onClick={onClose}>
            ✕
          </button>
        </header>
        <ul className="visitor-list">
          {staff
            ? [...staffGuests].sort((a, b) => a.floor - b.floor || a.name.localeCompare(b.name)).map((g) => <StaffRow key={g.id} guest={g} self={g.id === selfId} client={client} />)
            : players.map((p) => (
                <li key={p.id} className="visitor">
                  <span className="visitor-name">
                    {p.name}
                    {p.id === selfId && <small> ({t("you")})</small>}
                  </span>
                </li>
              ))}
        </ul>
        {staff && <p className="visitor-hint">{t("staffHint")}</p>}
        {staff && notice && <p className="field-error">{notice}</p>}
        {!staff &&
          (signIn ? (
            <>
              <p className="visitor-hint">{t("staffPinHint")}</p>
              <PinForm area="staff" submit={t("open")} />
            </>
          ) : (
            <button type="button" className="link-btn" onClick={() => setSignIn(true)}>
              {t("staffSignIn")}
            </button>
          ))}
      </div>
    </div>
  );
}

/** Shown after staff ended the visit. */
export function Removed() {
  const { t } = useI18n();
  return (
    <div className="splash" role="alert">
      <Logo size={64} />
      <p>{t("removedTitle")}</p>
      <p className="splash-note">{t("removedHint")}</p>
    </div>
  );
}
