import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type pg from "pg";

export async function migrate(
  pool: pg.Pool,
  directory = fileURLToPath(new URL("../../migrations/", import.meta.url)),
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(83124019)");
    const version = await client.query<{ version: string }>(
      "SELECT current_setting('server_version') AS version",
    );
    if (!version.rows[0]?.version?.startsWith("18."))
      throw new Error("PostgreSQL 18 is required");
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT clock_timestamp())",
    );
    const files = (await readdir(directory))
      .filter((name) => /^\d{4}_[a-z_]+\.sql$/.test(name))
      .sort();
    const history = await client.query<{ name: string; checksum: string }>(
      "SELECT name, checksum FROM schema_migrations ORDER BY name",
    );
    if (history.rows.some((row, index) => files[index] !== row.name)) {
      throw new Error(
        "migration_history_changed: applied migrations must remain an unchanged prefix",
      );
    }
    const applied = new Map(
      history.rows.map((row) => [row.name, row.checksum]),
    );
    for (const name of files) {
      const sql = await readFile(join(directory, name), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const existing = applied.get(name);
      if (existing) {
        if (existing !== checksum)
          throw new Error(`migration_changed: ${name}`);
        continue;
      }
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)",
        [name, checksum],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
