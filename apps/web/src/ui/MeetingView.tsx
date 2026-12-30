import { CHAT_MAX, COLORS, findTable, floorInfo, validateChat, type CallMember, type PresentRequest, type PresentationView } from "@mmivf/shared";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useI18n } from "../i18n";
import type { CallClient, CallSnapshot } from "../net/call";
import type { ChatLine, PlayerView, PresenceClient } from "../net/presence";
import { PresentControls, PresentRequests, Stage, type StageSource } from "./Presentation";
import { MiniLoader } from "./Loader";

function StreamVideo({ stream, label, mirror = false }: { stream: MediaStream; label: string; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    void video.play().catch(() => undefined);
    return () => {
      video.srcObject = null;
    };
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted aria-label={label} className={mirror ? "meeting-video meeting-video--mirror" : "meeting-video"} />;
}

/** Zoom's microphone mark: a red slash when muted. */
function MicIcon({ on, label }: { on: boolean; label: string }) {
  return (
    <span className={on ? "zm-mic" : "zm-mic zm-mic--off"} role="img" aria-label={label}>
      🎙
    </span>
  );
}

function Initials({ player, name, small = false }: { player: PlayerView | undefined; name: string; small?: boolean }) {
  const color = player ? COLORS[player.look.color] : "#435c10";
  return (
    <span className={small ? "zm-initials zm-initials--small" : "zm-initials"} style={{ background: `radial-gradient(circle at 30% 20%, ${color}, #172411)` }} aria-hidden="true">
      {name.slice(0, 2).toLocaleUpperCase()}
    </span>
  );
}

function Tile({ member, self, host, state, player }: { member: CallMember; self: boolean; host: boolean; state: CallSnapshot; player: PlayerView | undefined }) {
  const { t } = useI18n();
  const stream = self ? state.localCam : state.remote.get(member.id)?.cam;
  const speaking = member.mic && state.speaking.has(self ? "self" : member.id);
  return (
    <li className={speaking ? "meeting-tile meeting-tile--speaking" : "meeting-tile"} data-member={member.id} data-testid="meeting-tile" data-cam={stream ? "on" : "off"}>
      {stream ? <StreamVideo stream={stream} label={`${t("camera")}: ${member.name}`} mirror={self} /> : <Initials player={player} name={member.name} />}
      {!stream && member.cam && <small className="zm-tile-note"><MiniLoader />{t("cameraConnecting")}</small>}
      <span className="meeting-name">
        <MicIcon on={member.mic} label={member.mic ? t("microphoneOn") : t("microphoneOff")} /> {member.name}
        {self ? ` (${t("you")})` : ""}
        {host ? ` · ${t("host")}` : ""}
      </span>
    </li>
  );
}

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Zoom's chat sidebar: only the people in this call see it, and it starts empty when you join. */
function MeetingChat({ lines, selfId, notice, onSend, onClose }: { lines: readonly ChatLine[]; selfId: string | null; notice: string | null; onSend: (text: string) => boolean; onClose: () => void }) {
  const { t, tr } = useI18n();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const log = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Phones would pop the keyboard over the meeting; focus only where there is a real keyboard.
    if (!window.matchMedia("(pointer: coarse)").matches) input.current?.focus();
  }, []);
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const check = validateChat(draft);
    if (!check.ok) return setError(tr(check.message));
    if (!onSend(check.value)) return setError(t("notConnectedYet"));
    setError(null);
    setDraft("");
  };
  const shown = error ?? notice;
  return (
    <section className="zm-panel" aria-label={t("meetingChat")} data-testid="meeting-chat">
      <header className="zm-panel-head">
        <strong>{t("meetingChat")}</strong>
        <button type="button" className="zm-close" aria-label={t("closeChat")} onClick={onClose}>
          ✕
        </button>
      </header>
      <ol className="zm-chat-log" ref={log} role="log" aria-live="polite" data-testid="meeting-chat-log">
        {lines.length === 0 && <li className="zm-chat-empty">{t("chatOnlyMembers")}</li>}
        {lines.map((line) =>
          line.kind === "chat" ? (
            <li key={line.id} className={line.msg.from === selfId ? "zm-msg zm-msg--self" : "zm-msg"}>
              <div className="zm-msg-head">
                <span className="zm-msg-from">
                  {line.msg.from === selfId ? t("me") : line.msg.name} <span className="zm-msg-to">{t("toEveryone")}</span>
                </span>
                <time dateTime={new Date(line.msg.at).toISOString()}>{clock(line.msg.at)}</time>
              </div>
              <p className="zm-msg-text">{line.msg.text}</p>
            </li>
          ) : null,
        )}
      </ol>
      {shown && (
        <p className="zm-chat-error" role="alert">
          {shown}
        </p>
      )}
      <form className="zm-chat-form" onSubmit={submit}>
        <span className="zm-to">
          {t("to")} <b>{t("everyone")}</b>
        </span>
        <div className="zm-chat-row">
          <input
            ref={input}
            value={draft}
            maxLength={CHAT_MAX + 50}
            autoComplete="off"
            enterKeyHint="send"
            aria-label={t("meetingMessage")}
            placeholder={t("typeMessageHere")}
            onChange={(e) => {
              setDraft(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              // Escape leaves the field, never the meeting.
              if (e.key === "Escape") {
                e.stopPropagation();
                e.currentTarget.blur();
              }
            }}
          />
          <button type="submit" className="zm-send" aria-label={t("sendMeetingMessage")} disabled={draft.trim() === ""}>
            ➤
          </button>
        </div>
      </form>
    </section>
  );
}

/** Zoom's participants sidebar. */
function Participants({ members, selfId, hostId, state, players, onClose }: { members: readonly CallMember[]; selfId: string | null; hostId: string | null; state: CallSnapshot; players: readonly PlayerView[]; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <section className="zm-panel" aria-label={t("participants")} data-testid="meeting-participants">
      <header className="zm-panel-head">
        <strong>
          {t("participants")} ({members.length})
        </strong>
        <button type="button" className="zm-close" aria-label={t("closeParticipants")} onClick={onClose}>
          ✕
        </button>
      </header>
      <ul className="zm-people">
        {members.map((m) => {
          const self = m.id === selfId;
          const cam = self ? state.cam : m.cam !== null;
          return (
            <li key={m.id} className="zm-person">
              <Initials player={players.find((p) => p.id === m.id)} name={m.name} small />
              <span className="zm-person-name">
                {m.name}
                {self && ` (${t("me")})`}
                {m.id === hostId && <span className="zm-person-role"> · {t("host")}</span>}
              </span>
              <MicIcon on={m.mic} label={m.mic ? t("microphoneOn") : t("microphoneOff")} />
              <span className={cam ? "zm-person-cam" : "zm-person-cam zm-person-cam--off"} role="img" aria-label={cam ? t("videoOn") : t("videoOff")}>
                📹
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The meeting at a table, full screen and laid out like Zoom so Zoom users feel at home: a gallery of
 * 16:9 tiles (or the presentation with a filmstrip above it), a bottom toolbar, and a sidebar for the
 * meeting chat and participants. "Factory" folds it into a small bar so the 3D factory shows again.
 *
 * The tree keeps the same shape folded or not, so the presentation stage never remounts (no PDF
 * reload, no page reset for everyone, and the owner room's 3D screen keeps its source).
 */
export function MeetingView({
  call,
  state,
  players,
  selfId,
  presence,
  presentation,
  requests,
  onStageSource,
  folded,
  onFold,
  chat,
  chatNotice,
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
  folded: boolean;
  onFold: (folded: boolean) => void;
  /** The meeting chat (this call only). */
  chat: readonly ChatLine[];
  chatNotice: string | null;
}) {
  const { t, tr } = useI18n();
  const [side, setSide] = useState<"chat" | "people" | null>(null);
  const meeting = state.call;
  const at = useMemo(() => (meeting ? { floor: meeting.floor, table: meeting.table } : null), [meeting?.floor, meeting?.table]);

  // Unread: messages from others that arrived while the chat sidebar was closed.
  const [seen, setSeen] = useState(0);
  const chatOpen = side === "chat" && !folded;
  useEffect(() => {
    if (chatOpen || chat.length < seen) setSeen(chat.length);
  }, [chatOpen, chat.length, seen]);
  const unread = chatOpen ? 0 : chat.slice(seen).filter((l) => l.kind === "chat" && l.msg.from !== selfId).length;

  if (!meeting || !at) return null;
  const table = findTable(meeting.floor, meeting.table);
  const host = meeting.host === selfId;
  const members = meeting.members;
  const busy = state.starting !== null;
  const others = members.length - 1;
  const live = others > 0 && state.connected === others;
  const sharingMedia = members.some((m) => m.mic || m.cam !== null || m.screen !== null);
  const title = `${tr(floorInfo(meeting.floor).name)} · ${table ? tr(table.title) : meeting.table}`;
  const count = `${members.length} ${members.length === 1 ? t("personOne") : t("personMany")}`;
  const toggle = (which: "chat" | "people") => setSide((s) => (s === which ? null : which));
  const leave = (top: boolean) => (
    <button type="button" className={top ? "btn call-btn zm-leave zm-leave--top" : "btn call-btn zm-leave"} onClick={() => call.leave()}>
      {t("leave")}
    </button>
  );
  const tiles = members.map((m) => <Tile key={m.id} member={m} self={m.id === selfId} host={m.id === meeting.host} state={state} player={players.find((p) => p.id === m.id)} />);
  const micLabel = state.starting === "mic" ? t("zmStarting") : state.mic ? t("zmMute") : t("zmUnmute");
  const camLabel = state.starting === "cam" ? t("zmStarting") : state.cam ? t("zmStopVideo") : t("zmStartVideo");

  return (
    <section className={folded ? "meeting zm zm--folded" : "meeting zm"} data-testid="meeting" aria-label={t("tableMeeting")}>
      <header className="zm-top">
        <span className="zm-title">{title}</span>
        <span className="zm-pill" data-testid="meeting-count">
          {count}
        </span>
        {!folded && (
          <span className={state.speaking.has("self") ? "zm-status zm-status--live" : "zm-status"} data-testid="voice-status">
            <span className={live || (others > 0 && !sharingMedia) ? "dot dot--online" : "dot dot--off"} />{" "}
            <span className="zm-status-text">{others === 0 ? t("waitingParticipants") : !sharingMedia ? t("meetingReady") : `${state.connected} ${t("connectedCount")}`}</span>
          </span>
        )}
        {/* Phones: Leave sits top right, like Zoom's mobile app (the toolbar one is hidden there). */}
        {!folded && leave(true)}
      </header>
      <div className="zm-body">
        <div className={presentation ? "zm-main zm-main--share" : "zm-main"}>
          {!folded && presentation && <ul className="zm-strip">{tiles}</ul>}
          {/* Same slot folded or not: the stage never remounts. */}
          {presentation && (
            <div className={folded ? "zm-stage zm-stage--mini" : "zm-stage"}>
              <Stage at={at} view={presentation} selfId={selfId} state={state} presence={presence} onSource={onStageSource} />
              <span className="zm-stage-label">
                {presentation.name} · {t("present")}
              </span>
            </div>
          )}
          {!folded && !presentation && (
            <ul className="zm-gallery" data-count={Math.min(members.length, 9)}>
              {tiles}
            </ul>
          )}
        </div>
        {!folded && side === "chat" && <MeetingChat lines={chat} selfId={selfId} notice={chatNotice} onSend={(text) => presence.sendCallChat(text)} onClose={() => setSide(null)} />}
        {!folded && side === "people" && <Participants members={members} selfId={selfId} hostId={meeting.host} state={state} players={players} onClose={() => setSide(null)} />}
      </div>
      {host && <PresentRequests requests={requests} presence={presence} />}
      {state.error && (
        <div className="meeting-error zm-error" role="alert">
          <span>{tr(state.error)}</span>
          <button type="button" aria-label={t("close")} onClick={() => call.clearError()}>
            ×
          </button>
        </div>
      )}
      {!folded && (busy || (!state.cam && !state.mic)) && (
        <p className="zm-hint" role="status">
          {busy && <MiniLoader />}
          {busy ? t("openingDevice") : t("devicesOffOnJoin")}
        </p>
      )}
      <footer className="zm-bar meeting-bar">
        <div className="zm-group">
          <button type="button" className={state.mic ? "btn call-btn" : "btn call-btn call-btn--off"} aria-pressed={state.mic} disabled={busy} onClick={() => void call.toggleMic()}>
            <span className="call-icon">
              <MicIcon on={state.mic} label={state.mic ? t("microphoneOn") : t("microphoneOff")} />
            </span>
            <span className="btn-label">{micLabel}</span>
          </button>
          <button type="button" className={state.cam ? "btn call-btn" : "btn call-btn call-btn--off"} aria-pressed={state.cam} disabled={busy} onClick={() => void call.toggleCam()}>
            <span className={state.cam ? "call-icon" : "call-icon call-icon--slash"} aria-hidden="true">
              📹
            </span>
            <span className="btn-label">{camLabel}</span>
          </button>
        </div>
        <div className="zm-group zm-group--center">
          {!folded && (
            <button type="button" className={side === "people" ? "btn call-btn call-btn--active" : "btn call-btn"} aria-pressed={side === "people"} onClick={() => toggle("people")}>
              <span className="call-icon" aria-hidden="true">
                👥<span className="zm-count">{members.length}</span>
              </span>
              <span className="btn-label">{t("participants")}</span>
            </button>
          )}
          {!folded && (
            <button
              type="button"
              className={side === "chat" ? "btn call-btn call-btn--active" : "btn call-btn"}
              aria-label={unread ? `${t("chatTab")}, ${unread} ${t("unread")}` : t("chatTab")}
              aria-pressed={side === "chat"}
              data-testid="meeting-chat-toggle"
              onClick={() => toggle("chat")}
            >
              <span className="call-icon" aria-hidden="true">
                💬
                {unread > 0 && (
                  <span className="badge" data-testid="meeting-chat-unread">
                    {unread}
                  </span>
                )}
              </span>
              <span className="btn-label">{t("chatTab")}</span>
            </button>
          )}
          {/* Kept mounted folded or not: it holds the presenter's upload state. */}
          <span className={folded ? "zm-present zm-present--hidden" : "zm-present"}>
            <PresentControls at={at} view={presentation} selfId={selfId} host={host} call={call} state={state} presence={presence} toolbar />
          </span>
          {!folded && (
            <button
              type="button"
              className="btn call-btn zm-sound"
              onClick={() => {
                call.prime();
                call.clearError();
              }}
            >
              <span className="call-icon" aria-hidden="true">
                🔊
              </span>
              <span className="btn-label">{t("sound")}</span>
            </button>
          )}
          <button type="button" className="btn call-btn" aria-label={folded ? t("showMeeting") : t("showFactory")} aria-expanded={!folded} onClick={() => onFold(!folded)}>
            <span className="call-icon" aria-hidden="true">
              {folded ? "🔲" : "🏭"}
              {folded && unread > 0 && <span className="badge">{unread}</span>}
            </span>
            <span className="btn-label">{folded ? t("tableMeeting") : t("factoryTab")}</span>
          </button>
        </div>
        <div className="zm-group zm-group--end">{leave(false)}</div>
      </footer>
    </section>
  );
}
