import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../server/app.js";
import { createDatabase } from "./database.js";
import { loadFixtures } from "./fixtures.js";
import { migrate } from "./migrate.js";
import { SnapshotStore } from "./snapshots.js";

const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
const admin = createDatabase(url);
let pool: pg.Pool;
let schema: string;
const inputs = await loadFixtures();
const [firstInput, secondInput] = inputs;
if (!firstInput || !secondInput)
  throw new Error("Both sample fixtures are required");
function required<T>(value: T | null): T {
  if (value === null) throw new Error("Expected a persisted snapshot");
  return value;
}

beforeEach(async () => {
  schema = `test_${randomUUID().replaceAll("-", "")}`;
  await admin.query(`CREATE SCHEMA "${schema}"`);
  pool = new pg.Pool({
    connectionString: url,
    options: `-c search_path=${schema}`,
    max: 5,
    connectionTimeoutMillis: 5000,
  });
  await migrate(pool);
});
afterEach(async () => {
  await pool?.end();
  if (schema) await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
});
afterAll(async () => {
  await admin.end();
});

describe("real PostgreSQL snapshot storage", () => {
  it("rejects removal or insertion before an already applied migration", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "workbench-migration-history-"),
    );
    try {
      await expect(migrate(pool, directory)).rejects.toThrow(
        "migration_history_changed",
      );
      const original = await readFile(
        new URL("../../migrations/0001_snapshots.sql", import.meta.url),
        "utf8",
      );
      await writeFile(join(directory, "0001_snapshots.sql"), original);
      await writeFile(
        join(directory, "0000_inserted.sql"),
        "CREATE TABLE reordered_probe (id int);",
      );
      await expect(migrate(pool, directory)).rejects.toThrow(
        "migration_history_changed",
      );
      expect(
        (
          await pool.query(
            "SELECT to_regclass('reordered_probe') AS table_name",
          )
        ).rows[0].table_name,
      ).toBeNull();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
  it("repeats migrations and concurrent imports without duplicating or changing import time", async () => {
    await migrate(pool);
    const store = new SnapshotStore(pool);
    await store.import(inputs);
    const before = await store.read(firstInput.id, 1);
    await Promise.all([store.import(inputs), store.import(inputs)]);
    expect(await store.list()).toHaveLength(2);
    expect(await store.read(firstInput.id, 1)).toEqual(before);
    expect(
      (await pool.query("SELECT count(*)::int AS count FROM schema_migrations"))
        .rows[0].count,
    ).toBe(1);
  });

  it("rejects a same-version content conflict and rolls back the entire import batch", async () => {
    const store = new SnapshotStore(pool);
    await store.import(inputs);
    const input = secondInput;
    const changed = { ...input, metrics: { ...input.metrics, amountYi: 999 } };
    await expect(
      store.import([{ ...input, version: 2 }, changed]),
    ).rejects.toThrow("snapshot_version_conflict");
    expect(await store.read(input.id, 2)).toBeNull();
    expect((await store.read(input.id, 1))?.metrics.amountYi).toBe(1200);
  });

  it("retains old versions, rejects SQL mutation and only selects an earlier comparable date", async () => {
    const store = new SnapshotStore(pool);
    await store.import(inputs);
    const earlier = firstInput;
    await store.import([
      {
        ...earlier,
        version: 2,
        metrics: { ...earlier.metrics, amountYi: 1100 },
      },
    ]);
    expect((await store.read(earlier.id, 1))?.metrics.amountYi).toBe(1000);
    expect((await store.read(earlier.id, 2))?.metrics.amountYi).toBe(1100);
    expect(
      await store.previous(required(await store.read(earlier.id, 1))),
    ).toBeNull();
    expect(
      await store.previous(required(await store.read(secondInput.id, 1))),
    ).toMatchObject({ id: earlier.id, version: 2 });
    await expect(
      pool.query("UPDATE snapshots SET body = body"),
    ).rejects.toThrow("immutable");
    await expect(pool.query("DELETE FROM snapshots")).rejects.toThrow(
      "immutable",
    );
  });

  it("reopens stored snapshots through a new connection pool without importing again", async () => {
    await new SnapshotStore(pool).import(inputs);
    await pool.end();
    pool = new pg.Pool({
      connectionString: url,
      options: `-c search_path=${schema}`,
    });
    expect(
      (await new SnapshotStore(pool).read(secondInput.id, 1))?.metrics.amountYi,
    ).toBe(1200);
  });

  it("rolls back a failed migration and detects changes to applied SQL", async () => {
    const directory = await mkdtemp(join(tmpdir(), "workbench-migrations-"));
    try {
      const original = await readFile(
        new URL("../../migrations/0001_snapshots.sql", import.meta.url),
        "utf8",
      );
      await writeFile(join(directory, "0001_snapshots.sql"), original);
      await writeFile(
        join(directory, "0002_broken.sql"),
        "CREATE TABLE rollback_probe (id int); SELECT * FROM deliberately_missing_relation;",
      );
      await expect(migrate(pool, directory)).rejects.toThrow(
        "deliberately_missing_relation",
      );
      expect(
        (await pool.query("SELECT to_regclass('rollback_probe') AS table_name"))
          .rows[0].table_name,
      ).toBeNull();
      expect(
        (
          await pool.query(
            "SELECT name FROM schema_migrations WHERE name = '0002_broken.sql'",
          )
        ).rowCount,
      ).toBe(0);
      await rm(join(directory, "0002_broken.sql"));
      await writeFile(
        join(directory, "0001_snapshots.sql"),
        `${original}\n-- changed`,
      );
      await expect(migrate(pool, directory)).rejects.toThrow(
        "migration_changed",
      );
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

describe("HTTP backed by real PostgreSQL (AC-01/02/03/04)", () => {
  it("lists supported dates, reads exact versions and refuses unsupported input", async () => {
    await new SnapshotStore(pool).import(inputs);
    const app = buildApp({ pool });
    try {
      const list = await app.inject("/api/snapshots");
      expect(list.statusCode).toBe(200);
      expect(list.json().map((item: { date: string }) => item.date)).toEqual([
        "2026-12-04",
        "2026-12-03",
      ]);
      const response = await app.inject(
        "/api/snapshots/sample-2026-12-04?version=1",
      );
      expect(response.statusCode).toBe(200);
      const view = response.json();
      expect(view.snapshot.metrics).toMatchObject({
        advancing: 360,
        amountYi: 1200,
      });
      expect(view.snapshot.simulated).toBe(true);
      expect(
        view.evidence.find(
          (item: { metric: string }) => item.metric === "amount_change",
        ),
      ).toMatchObject({ value: 20, unit: "%" });
      const first = (
        await app.inject("/api/snapshots/sample-2026-12-03?version=1")
      ).json();
      expect(first.comparison).toBeNull();
      expect(
        first.evidence
          .flatMap((item: { sources: unknown[] }) => item.sources)
          .every((source: { date: string }) => source.date === "2026-12-03"),
      ).toBe(true);
      const unsupported = await app.inject(
        "/api/snapshots/sample-2026-12-09?version=1",
      );
      expect(unsupported.statusCode).toBe(404);
      expect(unsupported.json().code).toBe("unsupported_date");
      expect(
        (await app.inject("/api/snapshots/sample-2026-12-04?version=999"))
          .statusCode,
      ).toBe(404);
      expect(
        (await app.inject("/api/snapshots/sample-2026-12-04?version=oops"))
          .statusCode,
      ).toBe(400);
      expect(
        (
          await app.inject(
            "/api/snapshots/sample-2026-12-04?version=1&path=secret",
          )
        ).statusCode,
      ).toBe(400);
    } finally {
      await app.close();
    }
  });
});
