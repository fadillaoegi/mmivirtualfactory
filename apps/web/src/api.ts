import { GUEST_RETENTION_DAYS, l, type Face, type FaceScanMode, type L, type Profile } from "@mmivf/shared";

export type SaveResult = { ok: true; profile: Profile } | { ok: false; field: string; message: L };

/** Our profile, null before check-in, or "removed" while staff keep us out. */
export async function fetchMe(): Promise<Profile | "removed" | null> {
  const res = await fetch("/api/me", { credentials: "same-origin", cache: "no-store" });
  if (!res.ok) throw new Error(`Server responded ${res.status}`);
  const body = (await res.json()) as { guest: Profile | null; removed?: boolean };
  return body.removed ? "removed" : body.guest;
}

export async function saveMe(profile: Profile): Promise<SaveResult> {
  let res: Response;
  try {
    res = await fetch("/api/me", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(profile),
    });
  } catch {
    return { ok: false, field: "body", message: l("Server tidak bisa dihubungi. Periksa koneksi lalu coba lagi.", "The server is unreachable. Check your connection and try again.") };
  }
  const body = (await res.json().catch(() => ({}))) as { guest?: Profile; field?: string; message?: L | string };
  if (res.ok && body.guest) return { ok: true, profile: body.guest };
  const message = body.message ?? l(`Terjadi kesalahan (${res.status}).`, `Something went wrong (${res.status}).`);
  return { ok: false, field: body.field ?? "body", message: typeof message === "string" ? l(message, message) : message };
}

export interface SiteInfo {
  /** The link behind the WhatsApp buttons, or null when none is set. */
  whatsapp: string | null;
  /** Days without a visit after which a guest is deleted. */
  retentionDays: number;
  faceScan: FaceScanMode;
}
export async function fetchInfo(): Promise<SiteInfo> {
  try {
    const res = await fetch("/api/info", { credentials: "same-origin" });
    if (res.ok) return (await res.json()) as SiteInfo;
  } catch {
    // The page works without it.
  }
  return { whatsapp: null, retentionDays: GUEST_RETENTION_DAYS, faceScan: "optional" };
}

/** Deletes everything the server keeps about us; false when it did not work. */
export async function deleteMe(): Promise<boolean> {
  try {
    return (await fetch("/api/me", { method: "DELETE", credentials: "same-origin" })).ok;
  } catch {
    return false;
  }
}

/** Sends a PIN; null when it was accepted, otherwise what to tell the guest. */
export async function unlock(area: "owner" | "staff", pin: string): Promise<L | null> {
  try {
    const res = await fetch("/api/unlock", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ area, pin }),
    });
    if (res.ok) return null;
    const body = (await res.json().catch(() => ({}))) as { message?: L };
    return body.message ?? l(`Terjadi kesalahan (${res.status}).`, `Something went wrong (${res.status}).`);
  } catch {
    return l("Server tidak bisa dihubungi. Periksa koneksi lalu coba lagi.", "The server is unreachable. Check your connection and try again.");
  }
}

/** Sends the scanned face, or removes it with null. The profile comes back with the face's id. */
export async function saveFace(face: Face | null): Promise<SaveResult> {
  const failed: SaveResult = { ok: false, field: "face", message: l("Wajah belum tersimpan. Periksa koneksi lalu coba lagi.", "Your face was not saved. Check your connection and try again.") };
  try {
    const res = await fetch("/api/me/face", face ? { method: "PUT", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(face) } : { method: "DELETE", credentials: "same-origin" });
    const body = (await res.json()) as { guest?: Profile; message?: L };
    if (res.ok && body.guest) return { ok: true, profile: body.guest };
    return body.message ? { ok: false, field: "face", message: body.message } : failed;
  } catch {
    return failed;
  }
}
