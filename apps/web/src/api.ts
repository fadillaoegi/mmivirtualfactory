import { l, type L, type Profile } from "@mmivf/shared";

export type SaveResult = { ok: true; profile: Profile } | { ok: false; field: string; message: L };

export async function fetchMe(): Promise<Profile | null> {
  const res = await fetch("/api/me", { credentials: "same-origin", cache: "no-store" });
  if (!res.ok) throw new Error(`Server responded ${res.status}`);
  const body = (await res.json()) as { guest: Profile | null };
  return body.guest;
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
