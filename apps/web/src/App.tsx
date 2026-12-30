import type { Profile } from "@mmivf/shared";
import { useCallback, useEffect, useState } from "react";
import { fetchMe } from "./api";
import { I18nProvider, useI18n } from "./i18n";
import { Creator } from "./ui/Creator";
import { ContactProvider } from "./ui/Contact";
import { Factory } from "./ui/Factory";
import { CAN_SHOW_3D, Trouble, TroubleBoundary } from "./ui/Trouble";
import { Removed } from "./ui/Visitors";
import { Loader } from "./ui/Loader";
import { Logo } from "./ui/Logo";

type Screen = { kind: "loading" } | { kind: "error" } | { kind: "creator" } | { kind: "removed" } | { kind: "factory"; profile: Profile };

function AppInner() {
  const { t } = useI18n();
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });

  const load = useCallback(() => {
    setScreen({ kind: "loading" });
    fetchMe()
      .then((profile) => setScreen(profile === "removed" ? { kind: "removed" } : profile ? { kind: "factory", profile } : { kind: "creator" }))
      .catch(() => setScreen({ kind: "error" }));
  }, []);

  useEffect(load, [load]);

  switch (screen.kind) {
    case "loading":
      return (
        <div className="splash">
          <Loader label={t("loading")} />
        </div>
      );
    case "error":
      return (
        <div className="splash" role="alert">
          <Logo size={64} />
          <p>{t("serverSilent")}</p>
          <button type="button" className="btn btn--primary" onClick={load}>
            {t("retry")}
          </button>
        </div>
      );
    case "removed":
      return <Removed />;
    case "creator":
      return <Creator mode="checkin" initial={null} onSaved={(profile) => setScreen({ kind: "factory", profile })} />;
    case "factory":
      return <Factory profile={screen.profile} onProfile={(profile) => setScreen({ kind: "factory", profile })} onForgotten={() => setScreen({ kind: "creator" })} />;
  }
}

export function App() {
  return (
    <I18nProvider>
      <ContactProvider>{CAN_SHOW_3D ? <TroubleBoundary><AppInner /></TroubleBoundary> : <Trouble kind="unsupported" />}</ContactProvider>
    </I18nProvider>
  );
}
