import { createHash } from "node:crypto";
import type pg from "pg";
import {
  type Snapshot,
  type SnapshotInput,
  SnapshotInputSchema,
  SnapshotSchema,
} from "../contracts/review.js";
import { snapshotRef } from "../domain/review.js";

type Row = { body: unknown; imported_at: Date };
function decode(row: Row): Snapshot {
  return SnapshotSchema.parse({
    ...SnapshotInputSchema.parse(row.body),
    importedAt: row.imported_at.toISOString(),
  });
}

export class SnapshotStore {
  constructor(private readonly pool: pg.Pool) {}

  async import(values: SnapshotInput[]) {
    const inputs = values.map((value) => SnapshotInputSchema.parse(value));
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      for (const input of inputs) {
        // Parsing gives fields a canonical order; arrays retain their meaningful order.
        const body = JSON.stringify(input);
        const hash = createHash("sha256").update(body).digest("hex");
        await client.query(
          "INSERT INTO snapshots (snapshot_id, version, date_label, content_sha256, body) VALUES ($1, $2, $3, $4, $5::jsonb) ON CONFLICT (snapshot_id, version) DO NOTHING",
          [input.id, input.version, input.date, hash, body],
        );
        const stored = await client.query<{ content_sha256: string }>(
          "SELECT content_sha256 FROM snapshots WHERE snapshot_id = $1 AND version = $2",
          [input.id, input.version],
        );
        if (stored.rows[0]?.content_sha256 !== hash)
          throw new Error("snapshot_version_conflict");
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async list() {
    const result = await this.pool.query<Row>(
      "SELECT DISTINCT ON (snapshot_id) body, imported_at FROM snapshots ORDER BY snapshot_id DESC, version DESC",
    );
    return result.rows
      .map(decode)
      .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
      .map((item) => ({
        ...snapshotRef(item),
        market: item.market,
        simulated: item.simulated,
      }));
  }

  async read(id: string, version: number): Promise<Snapshot | null> {
    const result = await this.pool.query<Row>(
      "SELECT body, imported_at FROM snapshots WHERE snapshot_id = $1 AND version = $2",
      [id, version],
    );
    return result.rows[0] ? decode(result.rows[0]) : null;
  }

  async previous(snapshot: Snapshot): Promise<Snapshot | null> {
    const result = await this.pool.query<Row>(
      "SELECT body, imported_at FROM snapshots WHERE date_label < $1 AND body->>'market' = $2 AND body->>'scope' = $3 AND body->'observedCount' = to_jsonb($4::bigint) ORDER BY date_label DESC, version DESC, snapshot_id LIMIT 1",
      [snapshot.date, snapshot.market, snapshot.scope, snapshot.observedCount],
    );
    return result.rows[0] ? decode(result.rows[0]) : null;
  }
}
