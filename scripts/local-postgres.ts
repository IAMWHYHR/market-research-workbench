import { execFile } from "node:child_process";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createDatabase } from "../src/storage/database.js";

const exec = promisify(execFile);
const action = process.argv[2];
if (action !== "start" && action !== "stop")
  throw new Error("Usage: local-postgres.ts start|stop");
const bin = process.env.PG_BIN ?? "/opt/homebrew/opt/postgresql@18/bin";
const root = fileURLToPath(new URL("../.local/", import.meta.url));
const data = join(root, "postgresql18");
const socket = join(root, "socket");
const version = (await exec(join(bin, "postgres"), ["--version"])).stdout;
if (!version.includes("PostgreSQL) 18."))
  throw new Error("PG_BIN must point to PostgreSQL 18 binaries");
if (action === "stop") {
  await exec(join(bin, "pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"]);
  console.info("Project PostgreSQL stopped; data retained.");
} else {
  await mkdir(root, { recursive: true, mode: 0o700 });
  await mkdir(socket, { recursive: true, mode: 0o700 });
  let initialized = false;
  try {
    await access(join(data, "PG_VERSION"));
    initialized = true;
  } catch {}
  if (!initialized) {
    const passwordFile = join(root, "init-password");
    try {
      await writeFile(passwordFile, "local-development-only\n", {
        mode: 0o600,
        flag: "wx",
      });
      await exec(join(bin, "initdb"), [
        "-D",
        data,
        "-U",
        "workbench",
        "--encoding=UTF8",
        "--locale=C",
        "--auth-local=trust",
        "--auth-host=scram-sha-256",
        `--pwfile=${passwordFile}`,
      ]);
    } finally {
      await rm(passwordFile, { force: true });
    }
  }
  if ((await readFile(join(data, "PG_VERSION"), "utf8")).trim() !== "18")
    throw new Error("Unexpected data directory version");
  let running = false;
  try {
    await exec(join(bin, "pg_ctl"), ["-D", data, "status"]);
    running = true;
  } catch {}
  if (!running) {
    await exec(join(bin, "pg_ctl"), [
      "-D",
      data,
      "-l",
      join(root, "postgresql18.log"),
      "-o",
      `-h 127.0.0.1 -p 54329 -k '${socket}'`,
      "-w",
      "start",
    ]);
  }
  const pool = createDatabase(
    "postgresql://workbench:local-development-only@127.0.0.1:54329/postgres",
  );
  try {
    const exists = await pool.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      ["workbench"],
    );
    if (exists.rowCount === 0) await pool.query("CREATE DATABASE workbench");
    console.info(
      "Project PostgreSQL 18 ready on 127.0.0.1:54329; data in .local/postgresql18.",
    );
  } finally {
    await pool.end();
  }
}
