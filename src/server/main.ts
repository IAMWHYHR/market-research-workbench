import { createDatabase } from "../storage/database.js";
import { buildApp } from "./app.js";
import { readPort } from "./config.js";

const pool = createDatabase(process.env.DATABASE_URL);
const app = buildApp({ serveWeb: process.env.NODE_ENV === "production", pool });
app.addHook("onClose", async () => {
  await pool.end();
});
try {
  await app.listen({ host: "127.0.0.1", port: readPort(process.env.PORT) });
  console.info(`Workbench listening at ${app.listeningOrigin}`);
} catch (error) {
  console.error(error);
  await app.close();
  process.exitCode = 1;
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void app.close().catch(() => {
      process.exitCode = 1;
    });
  });
}
