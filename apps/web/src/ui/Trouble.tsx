import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import { useI18n } from "../i18n";
import { CLASSIC_URL, REALISTIC } from "../three/realistic";
import { WhatsappLink } from "./Contact";
import { Logo } from "./Logo";

/** three.js needs WebGL 2. Checked once, before anything 3D is mounted. */
export const CAN_SHOW_3D = (() => {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
})();

/** Full-screen explanation instead of an empty page. */
export function Trouble({ kind }: { kind: "unsupported" | "broken" }) {
  const { t } = useI18n();
  const broken = kind === "broken";
  return (
    <div className="splash trouble" role="alert">
      <Logo size={64} />
      <h1>{t(broken ? "brokenTitle" : "no3dTitle")}</h1>
      <p className="splash-note">{t(broken ? "brokenHint" : "no3dHint")}</p>
      <div className="trouble-actions">
        {broken && (
          <button type="button" className="btn btn--primary" onClick={() => location.reload()}>
            {t("reload")}
          </button>
        )}
        {broken && REALISTIC && (
          <a className="btn btn--link" href={CLASSIC_URL}>
            {t("tryClassic")}
          </a>
        )}
        <WhatsappLink className="btn btn--link">
          <span aria-hidden>📞</span> {t("askWhatsapp")}
        </WhatsappLink>
      </div>
    </div>
  );
}

/** A failed download or a drawing error ends here instead of in a white page. */
export class TroubleBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <Trouble kind="broken" /> : this.props.children;
  }
}

/** Browsers may give a lost picture back by themselves; only report it when they don't. */
const RESTORE_MS = 4000;

/**
 * Inside a Canvas: throws to the boundary when the graphics context is lost for good. If that happens
 * while the picture is `hidden` behind a meeting, the meeting goes on and the Canvas is rebuilt when
 * it is needed again. `onRestored` should rebuild the Canvas: images drawn on the graphics card (light, reflections) are gone after a loss.
 */
export function ContextWatch({ hidden = false, onRestored }: { hidden?: boolean; onRestored?: () => void }) {
  const gl = useThree((s) => s.gl);
  const [lost, setLost] = useState<"no" | "hidden" | "yes">("no");
  const covered = useRef(hidden);
  covered.current = hidden;
  const restored = useRef(onRestored);
  restored.current = onRestored;
  useEffect(() => {
    const canvas = gl.domElement;
    let timer = 0;
    const onLost = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setLost(covered.current ? "hidden" : "yes"), RESTORE_MS);
    };
    const onBack = () => {
      window.clearTimeout(timer);
      setLost("no");
      restored.current?.();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onBack);
    return () => {
      // Leaving the page also "loses" the context: not trouble.
      window.clearTimeout(timer);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onBack);
    };
  }, [gl]);
  useEffect(() => {
    if (lost === "hidden" && !hidden) restored.current?.();
  }, [lost, hidden]);
  if (lost === "yes") throw new Error("WebGL context lost");
  return null;
}
