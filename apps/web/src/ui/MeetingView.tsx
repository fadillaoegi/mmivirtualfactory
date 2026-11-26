import { COLORS, findTable, floorInfo, type CallMember, type PresentRequest, type PresentationView } from "@mmivf/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { CallClient, CallSnapshot } from "../net/call";
import type { PlayerView, PresenceClient } from "../net/presence";
import { PresentControls, PresentRequests, Stage, type StageSource } from "./Presentation";

function StreamVideo({ stream, label, mirror = false, screen = false }: { stream: MediaStream; label: string; mirror?: boolean; screen?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    void video.play().catch(() => undefined);
    return () => { video.srcObject = null; };
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted aria-label={label} className={mirror ? "meeting-video meeting-video--mirror" : "meeting-video"} style={{ objectFit: screen ? "contain" : "cover" }} />;
}

function Tile({ member, self, host, state, player }: { member: CallMember; self: boolean; host: boolean; state: CallSnapshot; player: PlayerView | undefined }) {
  const { t } = useI18n();
  const stream = self ? state.localCam : state.remote.get(member.id)?.cam;
  const speaking = member.mic && state.speaking.has(self ? "self" : member.id);
  const color = player ? COLORS[player.look.color] : "#435c10";
  return (
    <li className={speaking ? "meeting-tile meeting-tile--speaking" : "meeting-tile"} data-member={member.id}>
      {stream ? <StreamVideo stream={stream} label={`${t("camera")}: ${member.name}`} mirror={self} /> : (
        <div className="meeting-avatar" style={{ background: `radial-gradient(circle at 30% 20%, ${color}, #172411)` }}>
          <span aria-hidden="true">{member.name.slice(0, 2).toLocaleUpperCase()}</span>
          <small>{member.cam ? t("cameraConnecting") : t("cameraOff")}</small>
        </div>
      )}
      <span className="meeting-name"><span aria-label={member.mic ? t("microphoneOn") : t("microphoneOff")}>{member.mic ? "🎙" : "🔇"}</span> {member.name}{self ? ` · ${t("you")}` : ""}{host ? ` · ${t("host")}` : ""}</span>
    </li>
  );
}

export function MeetingView({
  call,
  state,
  players,
  selfId,
  presence,
  presentation,
  requests,
  onStageSource,
}: {
  call: CallClient;
  state: CallSnapshot;
  players: readonly PlayerView[];
  selfId: string | null;
  presence: PresenceClient;
  /** The table's presentation (screen share or PDF slides), from the server. */
  presentation: PresentationView | null;
  /** Host only: guests asking to present. */
  requests: readonly PresentRequest[];
  /** The element the 3D meeting-room screen copies. */
  onStageSource: (el: StageSource) => void;
}) {
  const { t, tr } = useI18n();
  const [folded, setFolded] = useState(false);
  const meeting = state.call;
  const at = useMemo(() => (meeting ? { floor: meeting.floor, table: meeting.table } : null), [meeting?.floor, meeting?.table]);
  if (!meeting || !at) return null;
  const table = findTable(meeting.floor, meeting.table);
  const host = meeting.host === selfId;
  // Folded, the stage stays mounted as a thumbnail so the 3D meeting-room screen keeps showing it.
  const stage = presentation && (
    <div className={folded ? "meeting-screen meeting-screen--mini" : "meeting-screen"}>
      <Stage at={at} view={presentation} selfId={selfId} state={state} presence={presence} onSource={onStageSource} />
      <span>
        {presentation.name} · {t("present")}
      </span>
    </div>
  );
  const busy = state.starting !== null;
  const others = meeting.members.length - 1;
  const live = others > 0 && state.connected === others;
  const sharingMedia = meeting.members.some((m) => m.mic || m.cam !== null || m.screen !== null);
  return (
    <section className={folded ? "meeting panel meeting--folded" : "meeting panel"} aria-label={t("tableMeeting")}>
      <header className="meeting-head">
        <div>
          <small>{tr(floorInfo(meeting.floor).name)}</small>
          <h2>{t("tableMeeting")} · {table ? tr(table.title) : meeting.table}</h2>
        </div>
        <span className="meeting-count">{meeting.members.length}/{table?.seats.length ?? 4}</span>
        <span className={state.speaking.has("self") ? "meeting-count meeting-voice--live" : "meeting-count"} data-testid="voice-status">
          {state.mic ? "🎙" : "🔇"} {state.connected} {t("connectedCount")}
        </span>
        <button type="button" className="btn btn--ghost" aria-expanded={!folded} aria-label={folded ? t("expandMeeting") : t("foldMeeting")} onClick={() => setFolded((v) => !v)}>{folded ? "▣" : "−"}</button>
      </header>
      {!folded && <p className="meeting-status"><span className={live || (others > 0 && !sharingMedia) ? "dot dot--online" : "dot dot--off"} />{others === 0 ? t("waitingParticipants") : !sharingMedia ? t("meetingReady") : live ? t("meetingConnected") : t("meetingConnecting")}</p>}
      {/* Same tree slot folded or not: the stage never remounts (no PDF reload, no page reset). */}
      {stage}
      {!folded && <>
        <ul className={presentation ? "meeting-grid meeting-grid--small" : "meeting-grid"} data-count={meeting.members.length}>
          {meeting.members.map((m) => <Tile key={m.id} member={m} self={m.id === selfId} host={m.id === meeting.host} state={state} player={players.find((p) => p.id === m.id)} />)}
        </ul>
        {!state.cam && !state.mic && <p className="meeting-device-hint">{t("devicesOffOnJoin")}</p>}
      </>}
      {host && <PresentRequests requests={requests} presence={presence} />}
      {state.error && <div className="meeting-error" role="alert"><span>{tr(state.error)}</span><button type="button" aria-label={t("close")} onClick={() => call.clearError()}>×</button></div>}
      <footer className="meeting-bar">
        <button type="button" className={state.mic ? "btn btn--primary" : "btn btn--ghost"} aria-pressed={state.mic} disabled={busy} onClick={() => void call.toggleMic()}>{state.mic ? "🎙" : "🔇"} {state.mic ? t("muteMic") : t("enableMic")}</button>
        <button type="button" className={state.cam ? "btn btn--primary" : "btn btn--ghost"} aria-pressed={state.cam} disabled={busy} onClick={() => void call.toggleCam()}>{state.cam ? "🎥" : "📷"} {state.cam ? t("disableCamera") : t("enableCamera")}</button>
        <PresentControls at={at} view={presentation} selfId={selfId} host={host} call={call} state={state} presence={presence} />
        <button type="button" className="btn btn--ghost" onClick={() => { call.prime(); call.clearError(); }}>🔊 {t("sound")}</button>
        <button type="button" className="btn meeting-leave" onClick={() => call.leave()}>↗ {t("leaveMeeting")}</button>
      </footer>
      {busy && <p className="meeting-device-hint" role="status">{t("openingDevice")}</p>}
    </section>
  );
}
