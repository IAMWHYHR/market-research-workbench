import { createDatabase } from "../src/storage/database.js";

const pool = createDatabase(process.env.DATABASE_URL);
try {
  const result = await pool.query<{ version: string }>("SELECT version()");
  const version = result.rows[0]?.version;
  if (!version?.startsWith("PostgreSQL 18.")) {
    throw new Error(
      "This project requires PostgreSQL 18 for development and CI",
    );
  }
  console.info("PostgreSQL 18 connectivity check passed (read-only)");
} finally {
  await pool.end();
}
