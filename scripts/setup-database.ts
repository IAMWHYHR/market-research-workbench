import { createDatabase } from "../src/storage/database.js";
import { loadFixtures } from "../src/storage/fixtures.js";
import { migrate } from "../src/storage/migrate.js";
import { SnapshotStore } from "../src/storage/snapshots.js";

const pool = createDatabase(process.env.DATABASE_URL);
try {
  await migrate(pool);
  await new SnapshotStore(pool).import(await loadFixtures());
  console.info(
    "Migrations applied; versioned synthetic snapshots imported idempotently.",
  );
} finally {
  await pool.end();
}
