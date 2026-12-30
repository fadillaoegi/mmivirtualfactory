import { NPCS, TOUR_STOPS, elevatorZone, findStation, firstStopOn, tourStop, type FloorNumber } from "@mmivf/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "../i18n";
import type { PresenceClient } from "../net/presence";
import type { TourLeg } from "../three/walker";
import { WhatsappLink } from "./Contact";

export type TourPhase = "off" | "walking" | "paused" | "stop" | "end";

/** Rounded walking time plus about ten seconds of reading per stop. */
const TOUR_MINUTES = 6;
const ASKED = "mmivf-visit-choice";

/** Once per browser session: a reload in the middle of a visit should not ask again. */
export function visitChosen(): boolean {
  try {
    return sessionStorage.getItem(ASKED) !== null;
  } catch {
    return false;
  }
}
function rememberChoice(): void {
  try {
    sessionStorage.setItem(ASKED, "1");
  } catch {
    // only a convenience
  }
}

/**
 * The guided tour: the floor's guide leads, the guest follows by themselves, and every stop explains
 * itself until the guest continues. Runs in this browser only; other guests just see someone walking.
 */
export function useTour(client: PresenceClient, floor: FloorNumber | null, epoch: number, seated: boolean) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<TourPhase>("off");
  const stop = phase === "off" || phase === "end" ? undefined : tourStop(index);

  // Sitting down is leaving the group for a moment.
  useEffect(() => {
    if (seated) setPhase((p) => (p === "walking" ? "paused" : p));
  }, [seated]);

  const start = useCallback(() => {
    if (floor === null) return;
    setIndex(firstStopOn(floor));
    setPhase("walking");
  }, [floor]);
  const end = useCallback(() => setPhase("off"), []);
  const resume = useCallback(() => setPhase("walking"), []);
  const next = useCallback(() => {
    if (index + 1 >= TOUR_STOPS.length) return setPhase("end");
    setIndex(index + 1);
    setPhase("walking");
  }, [index]);

  const stopId = stop?.id;
  const leg = useMemo<TourLeg | null>(() => {
    const target = stopId ? findStation(stopId) : undefined;
    if (!target || floor === null) return null;
    // Another floor: walk to the lift and ride it; the next scene continues from there.
    const lift = target.floor !== floor;
    return {
      id: `${epoch}:${target.id}`,
      goal: lift ? elevatorZone(floor) : { x: target.x, z: target.z },
      walking: phase === "walking" && !seated,
      onArrive: () => (lift ? client.sendFloor(target.floor) : setPhase("stop")),
      onInterrupt: () => setPhase((p) => (p === "walking" ? "paused" : p)),
      onDisplaced: () => setPhase((p) => (p === "stop" ? "walking" : p)),
    };
  }, [stopId, floor, epoch, phase, seated, client]);

  return { phase, index, stop, leg, start, end, resume, next };
}

/** How would you like to visit? Asked on arrival and from the compass button. */
export function VisitChoice({ touring, onGuide, onAlone, onClose }: { touring: boolean; onGuide: () => void; onAlone: () => void; onClose: () => void }) {
  const { t } = useI18n();
  useEffect(() => {
    rememberChoice();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={t("visitHow")}>
      <div className="panel modal-panel">
        <header className="modal-head">
          <h2>{t("visitHow")}</h2>
          <button type="button" className="icon-btn" aria-label={t("close")} onClick={onClose}>
            ✕
          </button>
        </header>
        <div className="visit-options">
          <button type="button" className={touring ? "visit-option visit-option--on" : "visit-option"} onClick={onGuide}>
            <span className="visit-icon" aria-hidden>
              🧭
            </span>
            <span>
              <strong>{t(touring ? "visitGuideOn" : "visitGuide")}</strong>
              <small>{t("visitGuideHint").replace("{stops}", String(TOUR_STOPS.length)).replace("{minutes}", String(TOUR_MINUTES))}</small>
            </span>
          </button>
          <button type="button" className="visit-option" onClick={onAlone}>
            <span className="visit-icon" aria-hidden>
              🚶
            </span>
            <span>
              <strong>{t("visitAlone")}</strong>
              <small>{t("visitAloneHint")}</small>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** What the guide is doing or explaining. */
export function TourCard({ tour, floor }: { tour: ReturnType<typeof useTour>; floor: FloorNumber }) {
  const { t, tr } = useI18n();
  const { phase, index, stop } = tour;
  const guide = NPCS[floor].name;
  if (phase === "end") {
    return (
      <aside className="info-card tour-card panel" role="status">
        <header className="modal-head">
          <h2>🎉 {t("tourDone")}</h2>
        </header>
        <p>{t("tourDoneHint")}</p>
        <div className="tour-actions">
          <WhatsappLink className="btn btn--whatsapp">
            <span aria-hidden>📞</span> {t("askWhatsapp")}
          </WhatsappLink>
          <button type="button" className="btn btn--primary" onClick={tour.end}>
            {t("visitAlone")}
          </button>
        </div>
      </aside>
    );
  }
  if (!stop) return null;
  const count = `${index + 1}/${TOUR_STOPS.length}`;
  if (phase !== "stop") {
    const paused = phase === "paused";
    return (
      <div className="tour-pill panel" role="status">
        <span className="tour-pill-text">
          🧭 {paused ? t("tourPaused") : (stop.floor === floor ? t("tourTo") : t("tourLift")).replace("{guide}", guide)} <strong>{stop.id === "reception" ? t("tourReception") : tr(stop.title)}</strong> <small>{count}</small>
        </span>
        {paused && (
          <button type="button" className="btn btn--small btn--primary" onClick={tour.resume}>
            {t("tourResume")}
          </button>
        )}
        <button type="button" className="btn btn--small" onClick={tour.end}>
          {t("tourEnd")}
        </button>
      </div>
    );
  }
  return (
    <aside className="info-card tour-card panel" role="dialog" aria-label={tr(stop.title)}>
      <header className="modal-head">
        <h2>
          <span aria-hidden>{stop.icon}</span> {tr(stop.title)}
        </h2>
        <small className="tour-count">{count}</small>
      </header>
      <p>{tr(stop.body)}</p>
      {stop.points && (
        <ul className="info-points">
          {stop.points.map((p) => (
            <li key={p.en}>{tr(p)}</li>
          ))}
        </ul>
      )}
      <div className="tour-actions">
        <button type="button" className="btn" onClick={tour.end}>
          {t("tourEnd")}
        </button>
        <button type="button" className="btn btn--primary" onClick={tour.next}>
          {t(index + 1 >= TOUR_STOPS.length ? "tourFinish" : "tourNext")} →
        </button>
      </div>
    </aside>
  );
}
