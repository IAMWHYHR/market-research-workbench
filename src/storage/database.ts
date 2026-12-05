import pg from "pg";

export function createDatabase(connectionString: string | undefined) {
  if (!connectionString) throw new Error("DATABASE_URL is required");
  const pool = new pg.Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
    idleTimeoutMillis: 10000,
  });
  // pg removes a failed idle connection; keep HTTP alive and never log credentials.
  pool.on("error", () => {
    console.error("PostgreSQL idle connection failed");
  });
  return pool;
}
