import { SLIDES_MAX_BYTES, type FloorNumber, type L, type PresentMode, type PresentRequest, type PresentationView } from "@mmivf/shared";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../i18n";
import { Loader, MiniLoader } from "./Loader";
import type { CallClient, CallSnapshot } from "../net/call";
import type { PresenceClient } from "../net/presence";

type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfPage> };
/** pdf.js 6 tears a document down through its loading task (the document proxy has no destroy()). */
type PdfHandle = { doc: PdfDoc; release: () => void };
type PdfPage = {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: { canvas: HTMLCanvasElement; viewport: { width: number; height: number } }) => { promise: Promise<void>; cancel: () => void };
};

/** pdf.js is loaded only when someone shows slides. No scripting, no XFA, no WebAssembly. */
async function openPdf(data: ArrayBuffer): Promise<PdfHandle> {
  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({
    data,
    enableXfa: false,
    useWasm: false,
    maxImageSize: 16_000_000,
    stopAtErrors: false,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
  });
  const doc = (await task.promise) as unknown as PdfDoc;
  // Cleanup runs inside React effect teardown, where a throw would unmount the whole app.
  const release = () => {
    try {
      void Promise.resolve(task.destroy()).catch(() => undefined);
    } catch {
      // Already destroyed.
    }
  };
  return { doc, release };
}

export interface TableRef {
  floor: FloorNumber;
  table: string;
}

const slidesUrl = (at: TableRef) => `/api/tables/${at.floor}/${encodeURIComponent(at.table)}/slides`;

/** A <video> bound to a MediaStream (muted: presentation sound plays through its own element). */
function StreamVideo({ stream, label }: { stream: MediaStream; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.srcObject = stream;
    void v.play().catch(() => undefined);
    return () => {
      v.srcObject = null;
    };
  }, [stream]);
  return <video ref={ref} className="meeting-video" style={{ objectFit: "contain" }} autoPlay playsInline muted aria-label={label} />;
}

/** One page of the table's slides, drawn into a canvas. The presenter gets page buttons. */
function PdfStage({ at, view, isPresenter, presence, onCanvas }: { at: TableRef; view: PresentationView; isPresenter: boolean; presence: PresenceClient; onCanvas: (c: HTMLCanvasElement | null) => void }) {
  const { t } = useI18n();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [error, setError] = useState(false);
  const [rendered, setRendered] = useState(0);
  const pagesKnown = useRef(view.pages);
  pagesKnown.current = view.pages;

  useEffect(() => {
    if (!view.file) return;
    let cancelled = false;
    let loaded: PdfHandle | null = null;
    setError(false);
    setRendered(0);
    (async () => {
      const res = await fetch(`${slidesUrl(at)}/${encodeURIComponent(view.file as string)}`, { credentials: "same-origin", cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      loaded = await openPdf(await res.arrayBuffer());
      if (cancelled) return loaded.release();
      setDoc(loaded.doc);
      // Announce the page count once per uploaded file; a reload must not send everyone back to page 1.
      if (isPresenter && pagesKnown.current === null) presence.sendPresent({ t: "present_page", page: 1, pages: Math.max(1, loaded.doc.numPages) });
    })().catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
      setDoc(null);
      loaded?.release();
    };
  }, [at, view.file, isPresenter, presence]);

  useEffect(() => {
    const c = canvas.current;
    if (!doc || !c) return;
    let task: { cancel: () => void } | null = null;
    let cancelled = false;
    (async () => {
      const page = await doc.getPage(Math.min(Math.max(1, view.page), doc.numPages));
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2, 1280 / base.width) });
      if (cancelled) return;
      // pdf.js draws at the viewport size; the canvas must be given that size first.
      c.width = Math.floor(viewport.width);
      c.height = Math.floor(viewport.height);
      const r = page.render({ canvas: c, viewport });
      task = r;
      await r.promise;
      if (!cancelled) setRendered((n) => n + 1);
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, view.page]);

  useEffect(() => {
    onCanvas(canvas.current);
    return () => onCanvas(null);
  }, [onCanvas, doc]);

  const pages = doc?.numPages ?? view.pages ?? 1;
  const go = (page: number) => presence.sendPresent({ t: "present_page", page, pages });
  return (
    <div className="stage-pdf" data-testid="slides" data-page={view.page} data-rendered={rendered > 0 ? "yes" : "no"}>
      {!view.file ? (
        <p>{isPresenter ? t("choosePdfHint") : t("waitingSlides").replace("{name}", view.name)}</p>
      ) : error ? (
        <p>{t("slidesError")}</p>
      ) : (
        <>
        {rendered === 0 && <Loader label={t("loadingSlides")} size={64} />}
        <canvas ref={canvas} className="slide-canvas" style={rendered === 0 ? { visibility: "hidden" } : undefined} aria-label={`${t("slide")} ${view.page} / ${pages}`} />
        </>
      )}
      {view.file && (
        <div className="stage-pager">
          {isPresenter && (
            <button type="button" className="btn btn--ghost" aria-label={t("prevSlide")} disabled={view.page <= 1} onClick={() => go(view.page - 1)}>
              ◀
            </button>
          )}
          <span data-testid="slide-number">
            {view.page} / {pages}
          </span>
          {isPresenter && (
            <button type="button" className="btn btn--ghost" aria-label={t("nextSlide")} disabled={view.page >= pages} onClick={() => go(view.page + 1)}>
              ▶
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Plays the presentation's sound for a viewer, with their own volume (the presenter's tab plays it for them). */
function ScreenSound({ stream }: { stream: MediaStream }) {
  const { t } = useI18n();
  const el = useRef<HTMLAudioElement>(null);
  const [volume, setVolume] = useState(80);
  const [muted, setMuted] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const play = () => {
    el.current?.play().then(
      () => setBlocked(false),
      () => setBlocked(true),
    );
  };
  useEffect(() => {
    const a = el.current;
    if (!a) return;
    a.srcObject = stream;
    play();
    return () => {
      a.srcObject = null;
    };
  }, [stream]);
  useEffect(() => {
    if (el.current) el.current.volume = volume / 100;
  }, [volume]);
  useEffect(() => {
    if (el.current) el.current.muted = muted;
  }, [muted]);
  return (
    <>
      <audio ref={el} autoPlay playsInline data-testid="present-audio" />
      {blocked ? (
        <button type="button" className="btn btn--primary" onClick={play}>
          {t("tapToHear")}
        </button>
      ) : (
        <>
          <button type="button" className="stage-sound-btn" aria-label={muted ? t("unmutePresentation") : t("mutePresentation")} aria-pressed={muted} onClick={() => setMuted(!muted)}>
            {muted ? "🔇" : "🔊"}
          </button>
          <input type="range" min={0} max={100} value={volume} aria-label={t("presentationVolume")} data-testid="present-volume" onChange={(e) => setVolume(Number(e.target.value))} />
        </>
      )}
    </>
  );
}

/** The <video> the 3D meeting-room screen copies. */
function ScreenVideo({ stream, label, onVideo }: { stream: MediaStream; label: string; onVideo: (v: HTMLVideoElement | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    onVideo(box.current?.querySelector("video") ?? null);
    return () => onVideo(null);
  }, [stream, onVideo]);
  return (
    <div ref={box} className="stage-video">
      <StreamVideo stream={stream} label={label} />
    </div>
  );
}

export type StageSource = HTMLVideoElement | HTMLCanvasElement | null;

/** The shared screen or slides, shown on the meeting's stage. */
export function Stage({ at, view, selfId, state, presence, onSource }: { at: TableRef; view: PresentationView; selfId: string | null; state: CallSnapshot; presence: PresenceClient; onSource: (el: StageSource) => void }) {
  const { t } = useI18n();
  const isPresenter = view.presenter === selfId;
  if (view.mode === "pdf") return <PdfStage at={at} view={view} isPresenter={isPresenter} presence={presence} onCanvas={onSource} />;
  const stream = isPresenter ? state.localScreen : (state.remote.get(view.presenter)?.screen ?? null);
  const withSound = isPresenter ? state.localScreenAudio : (stream?.getAudioTracks().length ?? 0) > 0;
  return (
    <div className="stage-screen" data-testid="shared-screen" data-live={stream ? "yes" : "no"}>
      {stream ? (
        <>
          <ScreenVideo stream={stream} label={`${t("screenShare")}: ${view.name}`} onVideo={onSource} />
          <div className="stage-sound" data-testid="present-sound" data-sound={withSound ? "yes" : "no"}>
            {withSound ? isPresenter ? <span>{t("sharingSound")}</span> : <ScreenSound stream={stream} /> : <span>{isPresenter ? t("noSoundPresenter") : t("noSound")}</span>}
          </div>
        </>
      ) : (
        <p>{isPresenter ? t("pressShare") : t("waitingScreen").replace("{name}", view.name)}</p>
      )}
    </div>
  );
}

/** Present / stop buttons for the meeting bar, plus the presenter's start button and PDF picker. */
export function PresentControls({ at, view, selfId, host, call, state, presence, toolbar = false }: { at: TableRef; view: PresentationView | null; selfId: string | null; host: boolean; call: CallClient; state: CallSnapshot; presence: PresenceClient; /** Zoom-style toolbar: icon above label. */ toolbar?: boolean }) {
  const { t, tr } = useI18n();
  const cls = (base: string) => (toolbar ? `${base} call-btn` : base);
  const face = (icon: string, label: ReactNode) =>
    toolbar ? (
      <>
        <span className="call-icon" aria-hidden="true">{icon}</span>
        <span className="btn-label">{label}</span>
      </>
    ) : (
      <>
        {icon} {label}
      </>
    );
  const [menu, setMenu] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<L | string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const isPresenter = view?.presenter === selfId;
  const canShare = typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";

  const ask = (mode: PresentMode) => {
    setMenu(false);
    presence.sendPresent({ t: "present_request", mode });
  };
  const stop = () => {
    if (isPresenter) call.stopScreen();
    presence.sendPresent({ t: "present_stop" });
  };
  const upload = async (f: File) => {
    setUploadError(null);
    if (f.size > SLIDES_MAX_BYTES) return setUploadError(t("slidesTooBig"));
    setUploading(true);
    try {
      const res = await fetch(slidesUrl(at), { method: "POST", credentials: "same-origin", headers: { "content-type": "application/pdf" }, body: f });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: L };
        setUploadError(body.message ?? `HTTP ${res.status}`);
      }
    } catch {
      setUploadError(t("uploadFailed"));
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      {!view && (
        <span className="present-anchor">
          <button type="button" className={cls("btn btn--ghost zm-share")} aria-expanded={menu} onClick={() => setMenu(!menu)}>
            {face("🖥", host ? t("present") : t("askPresent"))}
          </button>
          {menu && (
            <span className="panel present-menu" role="menu" data-testid="present-menu">
              <button type="button" role="menuitem" className="btn btn--ghost" disabled={!canShare} onClick={() => ask("screen")}>
                ▣ {t("shareMyScreen")}
                {!canShare && t("desktopOnly")}
              </button>
              <button type="button" role="menuitem" className="btn btn--ghost" onClick={() => ask("pdf")}>
                📄 {t("showPdf")}
              </button>
            </span>
          )}
        </span>
      )}
      {isPresenter && view?.mode === "screen" && !state.screen && (
        <button type="button" className={cls("btn btn--primary")} disabled={state.starting === "screen"} onClick={() => void call.startScreen()}>
          {face("▣", t("startScreen"))}
        </button>
      )}
      {isPresenter && view?.mode === "pdf" && (
        <>
          <input
            ref={file}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            data-testid="slides-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
              e.target.value = "";
            }}
          />
          <button type="button" className={cls("btn btn--primary")} disabled={uploading} onClick={() => file.current?.click()}>
            {face("📄", uploading ? <><MiniLoader />{t("uploading")}</> : view.file ? t("anotherPdf") : t("choosePdf"))}
          </button>
        </>
      )}
      {view && (isPresenter || host) && (
        <button type="button" className={cls("btn btn--ghost btn--danger")} onClick={stop}>
          {face("⏹", t("stopPresenting"))}
        </button>
      )}
      {uploadError && (
        <span className="meeting-error" role="alert">
          <span>{tr(uploadError)}</span>
        </span>
      )}
    </>
  );
}

/** Host only: who is asking to present. */
export function PresentRequests({ requests, presence }: { requests: readonly PresentRequest[]; presence: PresenceClient }) {
  const { t } = useI18n();
  if (requests.length === 0) return null;
  return (
    <div className="present-requests" data-testid="present-requests" role="status">
      {requests.map((r) => (
        <div key={r.id} className="present-request" data-testid="present-request">
          <span>
            <strong>{r.name}</strong> {r.mode === "screen" ? t("wantsScreen") : t("wantsPdf")}
          </span>
          <button type="button" className="btn btn--primary" onClick={() => presence.sendPresent({ t: "present_decide", id: r.id, allow: true })}>
            {t("allow")}
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => presence.sendPresent({ t: "present_decide", id: r.id, allow: false })}>
            {t("notNow")}
          </button>
        </div>
      ))}
    </div>
  );
}
