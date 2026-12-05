import { fileURLToPath } from "node:url";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";

export function buildApp(options: { serveWeb?: boolean } = {}) {
  const app = Fastify();
  if (options.serveWeb)
    app.register(fastifyStatic, {
      root: fileURLToPath(new URL("../web/", import.meta.url)),
      index: "index.html",
    });
  app.get("/api/health", async () => ({
    status: "ok",
    phase: "scaffold",
    capabilities: { reviewGeneration: false, mcp: false },
  }));
  return app;
}
