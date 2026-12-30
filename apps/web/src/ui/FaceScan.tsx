import type { Face } from "@mmivf/shared";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { FaceReader } from "../face/reader";
import type { Hint } from "../face/scan";
import type { ScanStage } from "../face/stage";
import { useI18n, type StringKey } from "../i18n";
import { useSiteInfo } from "./Contact";
import { Loader } from "./Loader";

/** Not everyone can move their head in a circle: after this long the scan may end early. */
const PATIENCE_MS = 12000;
/** How long the check mark stays before the avatar shows. */
const CHECK_MS = 950;
/** A hint must hold this long before it is shown, or the text flickers. */
const SETTLE_MS = 220;
const HINTS: Record<Hint, StringKey> = {
  none: "scanNone", many: "scanMany", closer: "scanCloser", back: "scanBack", centre: "scanCentre", dark: "scanDark",
  bright: "scanBright", straight: "scanStraight", eyes: "scanEyes", hold: "scanHold", circle: "scanCircle",
  left: "scanLeft", right: "scanRight", up: "scanUp", down: "scanDown",
};

type Phase = "ask" | "loading" | "live" | "making" | "done" | "denied" | "nocamera" | "failed";

/** Resolves when the camera has a new picture. */
function nextPicture(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve) => {
    // Some browsers only have the screen's pace.
    if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback(() => resolve());
    else requestAnimationFrame(() => resolve());
  });
}

/** Shows the movement before the camera starts: a face looking around inside a ring that fills up. */
function ScanGlyph() {
  return (
    <svg className="scan-glyph" viewBox="0 0 100 100" aria-hidden>
      <circle className="scan-glyph-ring" cx="50" cy="50" r="44" pathLength="72" />
      <circle className="scan-glyph-fill" cx="50" cy="50" r="44" pathLength="72" />
      <circle className="scan-glyph-head" cx="50" cy="50" r="31" />
      <g className="scan-glyph-face">
        <path d="M39 41v6M61 41v6M51 42v11q0 3-4 3M39 63q11 9 22 0" />
      </g>
    </svg>
  );
}

/** Asks for consent, then follows the face live while the guest completes a circle with their head, and turns that into an avatar face. */
export function FaceScan({ onDone, onNoCamera, onClose }: { onDone: (face: Face) => void; onNoCamera: () => void; onClose: () => void }) {
  const { t } = useI18n();
  const days = String(useSiteInfo().retentionDays);
  const [phase, setPhase] = useState<Phase>("ask");
  const [hint, setHint] = useState<Hint>("none");
  const [slow, setSlow] = useState(false);
  const [progress, setProgress] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const enough = useRef(false);
  const reader = useRef<Promise<FaceReader> | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const noCamera = useRef(onNoCamera);
  noCamera.current = onNoCamera;
  const running = phase === "loading" || phase === "live" || phase === "making" || phase === "done";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // The detector loads while the guest reads the notice. This does not touch the camera.
  const load = () => (reader.current ??= import("../face/reader").then((m) => m.openReader()));
  const drop = () => {
    void reader.current?.then((r) => r.close(), () => {});
    reader.current = null;
  };
  useEffect(() => {
    load().catch(() => (reader.current = null));
    return drop;
  }, []);

  useEffect(() => {
    if (!running) return;
    let stopped = false;
    let stream: MediaStream | null = null;
    let stage: ScanStage | null = null;
    const stop = () => {
      stopped = true;
      stage?.close();
      stream?.getTracks().forEach((track) => track.stop());
    };
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotFoundError");
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } } });
      } catch (error) {
        if (stopped) return;
        const denied = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
        noCamera.current();
        setPhase(denied ? "denied" : "nocamera");
        return;
      }
      if (stopped) return stop();
      try {
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const [{ Scan }, { ScanStage }] = await Promise.all([import("../face/scan"), import("../face/stage")]);
        if (stopped) return;
        stage = new ScanStage(canvas.current!, v);
        const eyes = await load();
        if (stopped) return;
        setPhase("live");
        stage.mode = "seek";
        const picture = document.createElement("canvas");
        const pen = picture.getContext("2d", { willReadFrequently: true })!;
        const scan = new Scan();
        stage.lit = scan.ring.lit;
        let since = 0, newest: Hint = "none", changed = 0;
        while (!scan.complete && !(scan.front && enough.current)) {
          // The middle of the picture, upright, whatever the camera's shape; enough detail, not more.
          const height = Math.min(960, v.videoHeight), scale = height / v.videoHeight, width = Math.min(Math.round(v.videoWidth * scale), height);
          if (picture.height !== height) picture.height = height;
          if (picture.width !== width) picture.width = width;
          const cut = width / scale;
          pen.drawImage(v, (v.videoWidth - cut) / 2, 0, cut, v.videoHeight, 0, 0, width, height);
          const reading = await eyes.read(picture);
          if (stopped) return;
          const now = performance.now(), hadFront = scan.front !== null;
          scan.see(reading, picture, now);
          stage.face(reading.faces === 1 ? reading.points : null, width, height);
          stage.good = scan.hint === "hold";
          stage.aim = scan.aim;
          stage.way = scan.hint === "left" || scan.hint === "right" || scan.hint === "up" || scan.hint === "down" ? scan.hint : null;
          if (scan.front && !hadFront) {
            stage.mode = "circle";
            since = now;
            navigator.vibrate?.(12);
          }
          if (scan.front && now - since > PATIENCE_MS) setSlow(true);
          if (scan.hint !== newest) [newest, changed] = [scan.hint, now];
          if (now - changed >= SETTLE_MS || newest === "circle") setHint(newest);
          setProgress(Math.round(scan.ring.progress * 100));
          await nextPicture(v);
          if (stopped) return;
        }
        setSlow(false);
        setPhase("making");
        stage.mode = "making";
        v.pause();
        const [face] = await Promise.all([eyes.make(scan.front!, scan.sides), wait(450)]);
        if (stopped) return;
        stream.getTracks().forEach((track) => track.stop());
        stage.mode = "done";
        setPhase("done");
        navigator.vibrate?.([14, 70, 20]);
        await wait(CHECK_MS);
        if (!stopped) done.current(face);
        stop();
      } catch (error) {
        // Closing the window also ends a reading that was under way; that is no failure.
        if (stopped) return;
        console.warn("face scan failed", error);
        drop();
        setPhase("failed");
        stop();
      }
    })();
    return stop;
    // Runs once per press of "start"; the phases in between belong to the same run.
  }, [running]);

  const start = () => {
    enough.current = false;
    setHint("none");
    setProgress(0);
    setSlow(false);
    setPhase("loading");
  };

  return createPortal(
    <div className="modal modal--top" role="dialog" aria-modal="true" aria-label={t("scanTitle")}>
      <div className="panel modal-panel scan">
        <header className="modal-head">
          <h2>{t("scanTitle")}</h2>
          <button type="button" className="icon-btn" aria-label={t("close")} onClick={onClose}>
            ✕
          </button>
        </header>
        {running ? (
          <>
            <div className="scan-stage" role="progressbar" aria-label={t("scanTitle")} aria-valuenow={progress}>
              <video ref={video} playsInline muted />
              <canvas ref={canvas} aria-hidden />
              {phase === "loading" && <Loader size={84} />}
            </div>
            <p className="scan-hint" role="status" key={phase === "live" ? hint : phase}>
              {t(phase === "live" ? HINTS[hint] : phase === "making" ? "scanMaking" : phase === "done" ? "scanDone" : "scanLoading")}
            </p>
            {slow && (
              <button type="button" className="btn btn--ghost" onClick={() => (enough.current = true)}>
                {t("scanFrontOnly")}
              </button>
            )}
          </>
        ) : (
          <>
            {phase === "ask" ? (
              <>
                <ScanGlyph />
                <p>{t("scanIntro")}</p>
                <ul className="privacy-list">
                  <li>{t("scanTips")}</li>
                  <li>{t("scanPhotos")}</li>
                  <li>{t("scanKept").replace("{days}", days)}</li>
                </ul>
              </>
            ) : (
              <p role="alert">{t(phase === "denied" ? "scanDenied" : phase === "nocamera" ? "scanNoCamera" : "scanFailed")}</p>
            )}
            <div className="scan-actions">
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                {t("cancel")}
              </button>
              <button type="button" className="btn btn--primary" onClick={start}>
                {t(phase === "ask" ? "scanAgree" : "scanRetry")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
