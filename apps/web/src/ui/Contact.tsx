import { GUEST_RETENTION_DAYS, l } from "@mmivf/shared";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { fetchInfo, type SiteInfo } from "../api";
import { useI18n } from "../i18n";

const Info = createContext<SiteInfo>({ whatsapp: null, retentionDays: GUEST_RETENTION_DAYS, faceScan: "optional" });
export const useSiteInfo = () => useContext(Info);

export function ContactProvider({ children }: { children: ReactNode }) {
  const [info, setInfo] = useState(useSiteInfo());
  useEffect(() => {
    void fetchInfo().then(setInfo);
  }, []);
  return <Info.Provider value={info}>{children}</Info.Provider>;
}

/**
 * Opens WhatsApp, with a first message the guest can still change when the link is a plain number
 * (a CRM link chooses its own). Nothing when no contact is set.
 */
export function WhatsappLink({ topic, label, className, children }: { topic?: string; /** Spoken name where the text is hidden on small screens. */ label?: string; className: string; children: ReactNode }) {
  const { tr } = useI18n();
  const url = useSiteInfo().whatsapp;
  if (!url) return null;
  const text = topic
    ? l(`Halo MMI, saya melihat "${topic}" di pabrik virtual dan ingin bertanya.`, `Hello MMI, I saw "${topic}" in the virtual factory and have a question.`)
    : l("Halo MMI, saya sedang mengunjungi pabrik virtual dan ingin bertanya soal maklon kosmetik.", "Hello MMI, I am visiting the virtual factory and have a question about cosmetics manufacturing.");
  return (
    <a aria-label={label} className={className} href={url.startsWith("https://wa.me/") ? `${url}?text=${encodeURIComponent(tr(text))}` : url} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
