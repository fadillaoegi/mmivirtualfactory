import { useRef, useState, type PointerEvent } from "react";
import { input } from "../input/controls";

const RADIUS = 52;

/**
 * Floating analog stick for touch screens: touch anywhere in the left part of the screen and the stick
 * appears under your thumb. Writes a world-space vector into `input.joystick`.
 */
export function Joystick() {
  const origin = useRef<{ x: number; y: number; pointer: number } | null>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const [base, setBase] = useState<{ x: number; y: number } | null>(null);

  // The knob is moved by writing the style directly: pointermove fires at up to 120 Hz on
  // phones and a React re-render per event makes the stick feel laggy.
  function update(e: PointerEvent<HTMLDivElement>) {
    const o = origin.current;
    if (!o || o.pointer !== e.pointerId) return;
    let dx = e.clientX - o.x;
    let dy = e.clientY - o.y;
    const len = Math.hypot(dx, dy);
    input.hurry.stick = len > RADIUS * 1.7;
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    if (knobRef.current) knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    input.joystick.x = dx / RADIUS;
    input.joystick.z = dy / RADIUS;
  }

  function end(e: PointerEvent<HTMLDivElement>) {
    if (origin.current?.pointer !== e.pointerId) return;
    origin.current = null;
    setBase(null);
    if (knobRef.current) knobRef.current.style.transform = "translate(0px, 0px)";
    input.joystick.x = 0;
    input.joystick.z = 0;
    input.hurry.stick = false;
  }

  return (
    <div
      className="pad-zone"
      data-testid="pad-zone"
      onPointerDown={(e) => {
        if (origin.current) return;
        const zone = e.currentTarget.getBoundingClientRect();
        origin.current = { x: e.clientX, y: e.clientY, pointer: e.pointerId };
        setBase({ x: e.clientX - zone.left, y: e.clientY - zone.top });
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={update}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div
        className={base ? "joystick joystick--active" : "joystick"}
        data-testid="joystick"
        aria-label="Movement stick"
        role="presentation"
        style={base ? { left: base.x, top: base.y, bottom: "auto" } : undefined}
      >
        <div ref={knobRef} className="joystick-knob" />
      </div>
    </div>
  );
}

/** The big round "A" button: does whatever the current prompt offers (enter, ride, order, sit…). */
export function ActionButton({ icon, label, onPress }: { icon: string; label: string | null; onPress: () => void }) {
  return (
    <button
      type="button"
      className={label ? "pad-action" : "pad-action pad-action--idle"}
      data-testid="action-button"
      aria-label={label ? `Action: ${label}` : "Action (nothing here)"}
      disabled={!label}
      onClick={onPress}
    >
      <span className="pad-action-icon" aria-hidden>
        {label ? icon : "Ⓐ"}
      </span>
      {label && <span className="pad-action-label">{label}</span>}
    </button>
  );
}
