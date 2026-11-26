import type { Profile } from "@mmivf/shared";
import { useCallback, useEffect, useState } from "react";
import { fetchMe } from "./api";
import { I18nProvider, useI18n } from "./i18n";
import { Creator } from "./ui/Creator";
import { Factory } from "./ui/Factory";
import { Logo } from "./ui/Logo";

type Screen = { kind: "loading" } | { kind: "error" } | { kind: "creator" } | { kind: "factory"; profile: Profile };

function AppInner() {
  const { t } = useI18n();
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });

  const load = useCallback(() => {
    setScreen({ kind: "loading" });
    fetchMe()
      .then((profile) => setScreen(profile ? { kind: "factory", profile } : { kind: "creator" }))
      .catch(() => setScreen({ kind: "error" }));
  }, []);

  useEffect(load, [load]);

  switch (screen.kind) {
    case "loading":
      return (
        <div className="splash" role="status">
          <Logo size={64} />
          <p>{t("loading")}</p>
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
    case "creator":
      return <Creator mode="checkin" initial={null} onSaved={(profile) => setScreen({ kind: "factory", profile })} />;
    case "factory":
      return <Factory profile={screen.profile} onProfile={(profile) => setScreen({ kind: "factory", profile })} />;
  }
}

export function App() {
  return (
    <I18nProvider>
      <AppInner />
    </I18nProvider>
  );
}
