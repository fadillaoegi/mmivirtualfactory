/** The logo filling up from the bottom inside a turning ring. Only moves things the browser can animate while the page is busy. */
export function Loader({ label, size = 104 }: { label?: string; size?: number }) {
  return (
    <div className="loader" role="status" style={{ "--loader": `${size}px` } as React.CSSProperties}>
      <LoaderMark />
      {label && <p>{label}</p>}
    </div>
  );
}

function LoaderMark() {
  return (
    <span className="loader-mark" aria-hidden>
      <img className="loader-base" src="/mmi-logo.png" alt="" />
      <span className="loader-fill">
        <img src="/mmi-logo.png" alt="" />
      </span>
      <span className="loader-ring" />
    </span>
  );
}

/** The logo and its ring at the size of the text, for buttons and short notes; too small to show the filling. */
export function MiniLoader() {
  return (
    <span className="loader loader--mini">
      <span className="loader-mark" aria-hidden>
        <img src="/mmi-logo.png" alt="" />
        <span className="loader-ring" />
      </span>
    </span>
  );
}

/** Covers its parent. Stays mounted so it can fade away. */
export function LoadingCover({ show, label, size }: { show: boolean; label: string; size?: number }) {
  return (
    <div className={show ? "loading-cover" : "loading-cover loading-cover--gone"} aria-hidden={!show}>
      <Loader label={label} {...(size ? { size } : {})} />
    </div>
  );
}
