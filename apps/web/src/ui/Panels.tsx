import { CHAT_MAX, FLOORS, findStation, type FloorNumber } from "@mmivf/shared";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useI18n } from "../i18n";
import type { ChatLine } from "../net/presence";
import { WhatsappLink } from "./Contact";

const FLOOR_ICONS: Record<FloorNumber, string> = { 1: "🛎️", 2: "🧪", 3: "🏭", 4: "🌿" };

export function ElevatorPanel({ current, counts, onPick, onClose }: { current: FloorNumber; counts: Record<FloorNumber, number>; onPick: (f: FloorNumber) => void; onClose: () => void }) {
  const { t, tr } = useI18n();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      const key = e.key.toLowerCase();
      const n = key === "r" ? 4 : Number(key);
      if (n >= 1 && n <= 4 && n !== current) onPick(n as FloorNumber);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, onPick, onClose]);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={t("lift")}>
      <div className="panel modal-panel">
        <header className="modal-head">
          <h2>{t("lift")}</h2>
          <button type="button" className="icon-btn" aria-label={t("close")} onClick={onClose}>
            ✕
          </button>
        </header>
        <ol className="floor-list">
          {[...FLOORS].reverse().map((f) => (
            <li key={f.floor}>
              <button type="button" className={f.floor === current ? "floor-btn floor-btn--here" : "floor-btn"} disabled={f.floor === current} onClick={() => onPick(f.floor)}>
                <span className="floor-num">{f.label}</span>
                <span className="floor-icon" aria-hidden>
                  {FLOOR_ICONS[f.floor]}
                </span>
                <span className="floor-text">
                  <strong>{tr(f.name)}</strong>
                  <small>{f.floor === current ? t("youAreHere") : tr(f.tagline)}</small>
                </span>
                <span className="floor-count" title={t("visitorsOnFloor")}>
                  👤 {counts[f.floor]}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export function InfoCard({ id, onClose }: { id: string; onClose: () => void }) {
  const { t, tr } = useI18n();
  const station = findStation(id);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (!station) return null;
  return (
    <aside className="info-card panel" role="dialog" aria-label={tr(station.title)}>
      <header className="modal-head">
        <h2>
          <span aria-hidden>{station.icon}</span> {tr(station.title)}
        </h2>
        <button type="button" className="icon-btn" aria-label={t("close")} onClick={onClose}>
          ✕
        </button>
      </header>
      <p>{tr(station.body)}</p>
      {station.points && (
        <ul className="info-points">
          {station.points.map((p) => (
            <li key={p.en}>{tr(p)}</li>
          ))}
        </ul>
      )}
      <WhatsappLink topic={tr(station.title)} className="btn btn--whatsapp info-contact">
        <span aria-hidden>📞</span> {t("askWhatsapp")}
      </WhatsappLink>
    </aside>
  );
}

export function ChatPanel({
  lines,
  selfId,
  historyMark,
  notice,
  open,
  onToggle,
  onSend,
}: {
  lines: readonly ChatLine[];
  selfId: string | null;
  historyMark: string | null;
  notice: string | null;
  open: boolean;
  onToggle: () => void;
  onSend: (text: string) => boolean;
}) {
  const { t, tr } = useI18n();
  const [text, setText] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [seen, setSeen] = useState<string | null>(historyMark);
  const lastId = lines.at(-1)?.id ?? null;
  useEffect(() => {
    if (open) setSeen(lastId);
  }, [open, lastId]);
  useEffect(() => setSeen(historyMark), [historyMark]);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [lines, open]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        if (!open) onToggle();
        window.setTimeout(() => input.current?.focus(), 0);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onToggle]);

  const seenIndex = seen ? lines.findIndex((l) => l.id === seen) : -1;
  const unread = open ? 0 : lines.slice(seenIndex + 1).filter((l) => l.kind === "chat").length;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) {
      input.current?.blur();
      return;
    }
    if (onSend(text)) setText("");
  }

  if (!open) {
    return (
      <button type="button" className="chat-fab" onClick={onToggle} aria-label={t("openChat")}>
        💬 Chat{unread > 0 && <span className="badge">{unread}</span>}
      </button>
    );
  }

  return (
    <section className="chat panel" aria-label={t("floorChat")}>
      <header className="chat-head">
        <strong>{t("floorChat")}</strong>
        <button type="button" className="icon-btn" aria-label={t("closeChat")} onClick={onToggle}>
          ✕
        </button>
      </header>
      <ol className="chat-list" ref={list}>
        {lines.length === 0 && <li className="chat-empty">{t("chatEmpty")}</li>}
        {lines.map((l) =>
          l.kind === "notice" ? (
            <li key={l.id} className="chat-notice">
              {tr(l.text)}
            </li>
          ) : (
            <li key={l.id} className={l.msg.from === selfId ? "chat-line chat-line--self" : "chat-line"}>
              <span className="chat-name">{l.msg.name}</span> {l.msg.text}
            </li>
          ),
        )}
      </ol>
      {notice && <p className="chat-error">{notice}</p>}
      <form className="chat-form" onSubmit={submit}>
        <input
          ref={input}
          value={text}
          maxLength={CHAT_MAX}
          placeholder={t("chatPlaceholder")}
          aria-label={t("message")}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") input.current?.blur();
          }}
        />
        <button type="submit" className="btn btn--primary">
          {t("send")}
        </button>
      </form>
    </section>
  );
}
