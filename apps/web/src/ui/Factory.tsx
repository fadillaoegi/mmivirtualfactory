import { findStation, floorInfo, type FloorNumber, type Profile } from "@mmivf/shared";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { LangSwitch, useI18n } from "../i18n";
import { useGamepad, useKeyboardControls } from "../input/controls";
import { PresenceClient } from "../net/presence";
import { CallClient } from "../net/call";
import { MeetingView } from "./MeetingView";
import type { StageSource } from "./Presentation";
import { WorldScene, type ScenePrompt } from "../three/WorldScene";
import { Creator } from "./Creator";
import { REALISTIC } from "../three/realistic";
import { ActionButton, Joystick } from "./Joystick";
import { WhatsappLink } from "./Contact";
import { Loader, MiniLoader } from "./Loader";
import { Logo } from "./Logo";
import { TourCard, VisitChoice, useTour, visitChosen } from "./Tour";
import { OwnerDoorPanel, Removed, VisitorsPanel } from "./Visitors";
import { ChatPanel, ElevatorPanel, InfoCard } from "./Panels";

const isTouch = () => typeof window !== "undefined" && (window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0);

export function Factory({ profile, onProfile, onForgotten }: { profile: Profile; onProfile: (p: Profile) => void; onForgotten: () => void }) {
  const { t, tr } = useI18n();
  const client = useMemo(() => new PresenceClient(), []);
  const call = useMemo(() => new CallClient(client), [client]);
  useEffect(() => {
    call.attach();
    return () => call.detach();
  }, [call]);
  const callState = useSyncExternalStore(call.subscribe, call.getSnapshot);
  /** The presentation's <video> or slide <canvas>, mirrored onto the owner meeting room's screen. */
  const [stageSource, setStageSource] = useState<StageSource>(null);
  useEffect(() => {
    client.open();
    return () => client.close();
  }, [client]);
  const snap = useSyncExternalStore(client.subscribe, client.getSnapshot);
  const seat = snap.players.find((p) => p.id === snap.selfId)?.seat ?? null;
  /** Zoom-style: the meeting covers the window while seated, unless folded to see the factory. */
  const [meetingFolded, setMeetingFolded] = useState(false);
  const meetingKey = callState.call ? `${callState.call.floor}:${callState.call.table}` : null;
  // Every new meeting opens full screen.
  useEffect(() => setMeetingFolded(false), [meetingKey]);
  const meetingFull = callState.call !== null && !meetingFolded;

  const [prompt, setPrompt] = useState<({ scene: number } & ScenePrompt) | null>(null);
  const [panel, setPanel] = useState<{ kind: "elevator" } | { kind: "info"; id: string } | { kind: "profile" } | { kind: "door" } | { kind: "visitors" } | { kind: "visit" } | null>(null);
  const tour = useTour(client, snap.floor, snap.epoch, seat !== null);
  const touring = tour.phase !== "off" && tour.phase !== "end";
  const [chatOpen, setChatOpen] = useState(() => !isTouch());
  const [touch, setTouch] = useState(isTouch);
  // Re-evaluate when a pointer is attached/detached (hybrid laptops, external mice on tablets).
  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const update = () => setTouch(isTouch());
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const livePrompt = prompt && prompt.scene === snap.epoch ? prompt : null;
  const modalOpen = panel !== null && panel.kind !== "info";
  useKeyboardControls(!modalOpen && !seat);

  // Leaving an info point closes its card.
  useEffect(() => {
    if (panel?.kind === "info" && !(livePrompt?.kind === "station" && livePrompt.id === panel.id)) setPanel(null);
  }, [livePrompt, panel]);
  // A new floor closes everything; the first one asks how to visit.
  useEffect(() => setPanel(snap.epoch === 1 && !visitChosen() ? { kind: "visit" } : null), [snap.epoch]);

  /** At a tour stop the action key continues, unless the guest wandered off to something else. */
  const tourNext = tour.phase === "stop" && (!livePrompt || (livePrompt.kind === "station" && livePrompt.id === tour.stop?.id));

  const act = useCallback(() => {
    // The full-screen meeting has its own Leave button; a stray E or Space must not stand you up.
    if (modalOpen || meetingFull) return;
    if (seat) { call.leave(); return; }
    // Following the guide: the guest passes chairs and doors without stopping.
    if (tour.phase === "walking") return;
    if (tourNext) { tour.next(); return; }
    if (!livePrompt) return;
    if (livePrompt.kind === "elevator" || livePrompt.kind === "door") setPanel({ kind: livePrompt.kind });
    else if (livePrompt.kind === "seat") {
      if (snap.players.some((p) => p.seat?.table === livePrompt.table && p.seat.seat === livePrompt.seat)) return;
      call.prime();
      client.sendSit(livePrompt.table, livePrompt.seat);
      setPanel(null);
    }
    else setPanel((p) => (p?.kind === "info" && p.id === livePrompt.id ? null : { kind: "info", id: livePrompt.id }));
  }, [livePrompt, modalOpen, meetingFull, seat, call, client, snap.players, tour.phase, tour.next, tourNext]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(e.target.tagName))) return;
      if (e.code === "KeyE" || e.code === "Space") {
        e.preventDefault();
        if (e.repeat) return;
        act();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act]);
  useGamepad({ onAction: act, onBack: () => panel ? setPanel(null) : seat ? call.leave() : undefined, canMove: !modalOpen && !seat }, true);

  const closePanel = useCallback(() => setPanel(null), []);
  const pickFloor = useCallback(
    (f: FloorNumber) => {
      client.sendFloor(f);
      setPanel(null);
    },
    [client],
  );

  const promptStation = livePrompt?.kind === "station" ? findStation(livePrompt.id) : null;
  const occupied = livePrompt?.kind === "seat" && snap.players.some((p) => p.seat?.table === livePrompt.table && p.seat.seat === livePrompt.seat);
  const actionLabel = seat ? t("leaveMeeting") : tour.phase === "walking" ? null : tourNext ? t("tourNext") : livePrompt ? (livePrompt.kind === "elevator" ? t("rideLift") : livePrompt.kind === "door" ? t("enterPin") : livePrompt.kind === "seat" ? t(occupied ? "seatOccupied" : "sitMeeting") : promptStation ? tr(promptStation.title) : t("info")) : null;
  const actionIcon = tourNext && !seat ? "🧭" : seat || livePrompt?.kind === "seat" ? "🪑" : livePrompt?.kind === "elevator" ? "🛗" : livePrompt?.kind === "door" ? "🔒" : (promptStation?.icon ?? "ℹ️");

  const forgotten = snap.status === "forgotten";
  useEffect(() => {
    if (forgotten) onForgotten();
  }, [forgotten, onForgotten]);

  if (snap.status === "removed") return <Removed />;
  if (snap.floor === null) {
    return (
      <div className="splash">
        <Loader label={snap.status === "reconnecting" ? t("reconnecting") : t("openingDoors")} />
      </div>
    );
  }

  const floor = snap.floor;
  const info = floorInfo(floor);

  return (
    <div className="factory">
      <WorldScene
        client={client}
        floor={floor}
        sceneKey={snap.epoch}
        travelling={snap.travelling}
        selfId={snap.selfId}
        players={snap.players}
        peek={snap.peek}
        bubbles={snap.bubbles}
        look={profile.look}
        name={profile.name}
        onPrompt={setPrompt}
        activeStation={livePrompt?.kind === "station" ? livePrompt.id : null}
        speaking={callState.call ? callState.speaking : null}
        meetingStage={callState.call?.floor === 2 && callState.call.table === "owner" ? stageSource : null}
        paused={meetingFull}
        ownerAccess={snap.access.owner}
        tour={tour.leg}
      />

      {!meetingFull && <>
      <header className="hud-top">
        <div className="hud-title panel">
          <Logo size={38} />
          <div>
            <strong>
              {info.label === "R" ? t("rooftop") : `${t("floorWord")} ${info.label}`} · {tr(info.name)}
            </strong>
            <small>
              {snap.status === "online" ? (
                <>
                  <span className="dot dot--online" /> {snap.players.length} {t("visitorsHere")}
                </>
              ) : (
                <>
                  <MiniLoader /> {t("reconnecting")}
                </>
              )}
            </small>
          </div>
        </div>
        <div className="hud-actions">
          <LangSwitch className="lang-switch panel" />
          <WhatsappLink label={t("whatsapp")} className="btn btn--ghost panel btn--whatsapp">
            <span aria-hidden>📞</span> <span className="btn-text">{t("whatsapp")}</span>
          </WhatsappLink>
          <button type="button" className="btn btn--ghost panel" aria-label={t("visitHow")} title={t("visitHow")} onClick={() => setPanel({ kind: "visit" })}>
            🧭
          </button>
          <button type="button" className="btn btn--ghost panel hud-visitors" aria-label={t("visitors")} title={t("visitors")} onClick={() => setPanel({ kind: "visitors" })}>
            👥{snap.access.staff && " ★"}
          </button>
          <button type="button" className="btn btn--ghost panel" aria-label={`${t("editTitle")}: ${profile.name}`} onClick={() => setPanel({ kind: "profile" })}>
            👤 <span className="btn-text">{profile.name}</span>
          </button>
        </div>
      </header>

      {!touch && tour.phase !== "walking" && (
        <p className="hud-hint">
          {actionLabel ? (
            <>
              {t("hintPress")} <kbd>E</kbd> · {actionIcon} {actionLabel}
            </>
          ) : (
            <>
              <kbd>WASD</kbd> {t("hintWalk")} · {REALISTIC && <><kbd>Shift</kbd> {t("hintRun")} · </>}<kbd>E</kbd> {t("hintInteract")} · <kbd>Enter</kbd> {t("hintChat")}
            </>
          )}
        </p>
      )}

      </>}

      {panel?.kind === "info" && <InfoCard id={panel.id} onClose={() => setPanel(null)} />}
      {panel?.kind === "elevator" && <ElevatorPanel current={floor} counts={snap.counts} onPick={pickFloor} onClose={() => setPanel(null)} />}
      {!seat && panel?.kind !== "info" && <TourCard tour={tour} floor={floor} />}
      {panel?.kind === "visit" && (
        <VisitChoice
          touring={touring}
          onGuide={() => {
            // A paused tour goes on; at a stop the card is still open behind this dialog.
            if (!touring) tour.start();
            else if (tour.phase === "paused") tour.resume();
            closePanel();
          }}
          onAlone={() => {
            tour.end();
            closePanel();
          }}
          onClose={closePanel}
        />
      )}
      {panel?.kind === "door" && <OwnerDoorPanel onClose={closePanel} />}
      {panel?.kind === "visitors" && (
        <VisitorsPanel
          players={snap.players}
          selfId={snap.selfId}
          staff={snap.access.staff}
          staffGuests={snap.staffGuests}
          notice={snap.notice ? tr(snap.notice.text) : null}
          client={client}
          onClose={closePanel}
        />
      )}
      {panel?.kind === "profile" && (
        <Creator
          mode="edit"
          initial={profile}
          onCancel={() => setPanel(null)}
          onDeleted={onForgotten}
          onSaved={(p) => {
            onProfile(p);
            setPanel(null);
          }}
        />
      )}

      {callState.call && (
        <MeetingView
          key={`${callState.call.floor}:${callState.call.table}`}
          call={call}
          state={callState}
          players={snap.players}
          selfId={snap.selfId}
          presence={client}
          presentation={snap.presentation}
          requests={snap.presentRequests}
          onStageSource={setStageSource}
          folded={meetingFolded}
          onFold={setMeetingFolded}
          chat={snap.callChat}
          chatNotice={snap.notice ? tr(snap.notice.text) : null}
        />
      )}

      {!meetingFull && <ChatPanel
        lines={snap.chat}
        selfId={snap.selfId}
        historyMark={snap.historyMark}
        notice={snap.notice ? tr(snap.notice.text) : null}
        open={chatOpen}
        onToggle={() => setChatOpen((o) => !o)}
        onSend={client.sendChat.bind(client)}
      />}

      {touch && !meetingFull && (
        <>
          <Joystick />
          <ActionButton icon={actionIcon} label={actionLabel} onPress={act} />
        </>
      )}
    </div>
  );
}
