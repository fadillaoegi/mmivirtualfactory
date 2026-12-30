import { DEFAULT_LOOK, lookSchema, type Face, type Profile } from "@mmivf/shared";
import type { Pool } from "./pool";

export interface Guest extends Profile {
  id: string;
}

interface GuestRow {
  id: string;
  name: string;
  look: unknown;
  face: string | null;
}

function toGuest(row: GuestRow): Guest {
  // Re-validate stored JSON so an old or tampered row can never break clients.
  const look = lookSchema.safeParse(row.look);
  const { face: _, ...rest } = look.success ? look.data : DEFAULT_LOOK;
  // The face always comes from the guest's own row in `faces`, never from the saved look.
  return { id: row.id, name: row.name, look: row.face ? { ...rest, face: row.face } : rest };
}

const COLUMNS = "id, name, look, (SELECT f.id FROM faces f WHERE f.guest_id = guests.id) AS face";

export class GuestRepository {
  constructor(private readonly pool: Pool) {}

  async findByTokenHash(tokenHash: Buffer): Promise<Guest | null> {
    const { rows } = await this.pool.query<GuestRow>(`SELECT ${COLUMNS} FROM guests WHERE token_hash = $1`, [tokenHash]);
    return rows[0] ? toGuest(rows[0]) : null;
  }

  async create(tokenHash: Buffer, profile: Profile): Promise<Guest> {
    const { rows } = await this.pool.query<GuestRow>(`INSERT INTO guests (token_hash, name, look) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`, [
      tokenHash,
      profile.name,
      JSON.stringify(profile.look),
    ]);
    return toGuest(rows[0] as GuestRow);
  }

  async updateProfile(id: string, profile: Profile): Promise<Guest> {
    const { rows } = await this.pool.query<GuestRow>(
      `UPDATE guests SET name = $2, look = $3, updated_at = now() WHERE id = $1 RETURNING ${COLUMNS}`,
      [id, profile.name, JSON.stringify(profile.look)],
    );
    if (!rows[0]) throw new Error("Guest disappeared during update");
    return toGuest(rows[0]);
  }

  /** Stores or replaces the guest's face; returns its new id. */
  async saveFace(guestId: string, image: Buffer, details: Omit<Face, "image">): Promise<string> {
    const { rows } = await this.pool.query<{ id: string }>(
      "INSERT INTO faces (guest_id, image, details) VALUES ($1, $2, $3) ON CONFLICT (guest_id) DO UPDATE SET id = gen_random_uuid(), image = excluded.image, details = excluded.details, created_at = now() RETURNING id",
      [guestId, image, JSON.stringify(details)],
    );
    return rows[0]!.id;
  }

  async deleteFace(guestId: string): Promise<void> {
    await this.pool.query("DELETE FROM faces WHERE guest_id = $1", [guestId]);
  }

  async face(id: string): Promise<Face | null> {
    const { rows } = await this.pool.query<{ image: Buffer; details: Omit<Face, "image"> }>("SELECT image, details FROM faces WHERE id = $1", [id]);
    return rows[0] ? { image: rows[0].image.toString("base64"), ...rows[0].details } : null;
  }

  async delete(id: string): Promise<void> {
    await this.pool.query("DELETE FROM guests WHERE id = $1", [id]);
  }

  /** Deletes everyone whose last visit is longer ago than `days`; returns how many. */
  async deleteInactive(days: number): Promise<number> {
    const { rowCount } = await this.pool.query("DELETE FROM guests WHERE last_seen_at < now() - make_interval(days => $1)", [days]);
    return rowCount ?? 0;
  }

  async touch(id: string): Promise<void> {
    await this.pool.query("UPDATE guests SET last_seen_at = now() WHERE id = $1", [id]);
  }
}
