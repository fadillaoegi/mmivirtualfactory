import type { Pool } from "./pool";

/** Ordered, append-only migrations. Never edit one that has shipped; add a new entry. */
export const MIGRATIONS: readonly { id: string; sql: string }[] = [
  {
    id: "001_guests",
    sql: `
      CREATE TABLE guests (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        token_hash bytea NOT NULL UNIQUE,
        name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 20),
        look jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        last_seen_at timestamptz NOT NULL DEFAULT now()
      );
    `,
  },
  {
    // One face per guest; it goes when the guest goes. The id changes with every scan.
    id: "002_faces",
    sql: `
      CREATE TABLE faces (
        guest_id uuid PRIMARY KEY REFERENCES guests (id) ON DELETE CASCADE,
        id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
        image bytea NOT NULL,
        details jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `,
  },
];

/** Applies pending migrations in one transaction, guarded by an advisory lock (safe with several instances). */
export async function migrate(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(726391)");
    await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const { rows } = await client.query<{ id: string }>("SELECT id FROM schema_migrations");
    const done = new Set(rows.map((r) => r.id));
    for (const m of MIGRATIONS) {
      if (done.has(m.id)) continue;
      await client.query(m.sql);
      await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [m.id]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
