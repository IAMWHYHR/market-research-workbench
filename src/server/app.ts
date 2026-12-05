import { fileURLToPath } from "node:url";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import type pg from "pg";
import { z } from "zod";
import { ReviewViewSchema, SnapshotListSchema } from "../contracts/review.js";
import { buildReview } from "../domain/review.js";
import { SnapshotStore } from "../storage/snapshots.js";

export function buildApp(options: { serveWeb?: boolean; pool?: pg.Pool } = {}) {
  const app = Fastify();
  const store = options.pool ? new SnapshotStore(options.pool) : null;
  if (options.serveWeb) {
    app.register(fastifyStatic, {
      root: fileURLToPath(new URL("../web/", import.meta.url)),
      index: "index.html",
    });
  }
  // Liveness only: this must not claim that the database or model is ready.
  app.get("/api/health", async () => ({
    status: "ok",
    phase: "data-foundation",
    capabilities: {
      snapshots: Boolean(store),
      reviewGeneration: false,
      mcp: false,
    },
  }));
  app.get("/api/snapshots", async (_request, reply) => {
    if (!store)
      return reply
        .code(503)
        .send({ code: "data_unavailable", message: "数据库尚未配置" });
    try {
      return SnapshotListSchema.parse(await store.list());
    } catch {
      return reply.code(503).send({
        code: "data_unavailable",
        message: "读取数据失败，请检查数据库与迁移状态",
      });
    }
  });
  const paramsSchema = z.strictObject({
    id: z.string().regex(/^[a-z0-9-]{1,80}$/),
  });
  const querySchema = z.strictObject({
    version: z
      .string()
      .regex(/^[1-9]\d{0,9}$/)
      .transform(Number)
      .pipe(z.number().int().max(2147483647)),
  });
  app.get("/api/snapshots/:id", async (request, reply) => {
    const params = paramsSchema.safeParse(request.params);
    const query = querySchema.safeParse(request.query);
    if (!params.success || !query.success)
      return reply.code(400).send({
        code: "invalid_snapshot_request",
        message: "请指定有效快照身份与版本",
      });
    if (!store)
      return reply
        .code(503)
        .send({ code: "data_unavailable", message: "数据库尚未配置" });
    try {
      const snapshot = await store.read(params.data.id, query.data.version);
      if (!snapshot)
        return reply.code(404).send({
          code: "unsupported_date",
          message: "该日期或快照版本不受支持",
        });
      return ReviewViewSchema.parse(
        buildReview(snapshot, await store.previous(snapshot)),
      );
    } catch {
      return reply.code(503).send({
        code: "data_unavailable",
        message: "读取或校验数据失败，请检查数据库与样本",
      });
    }
  });
  return app;
}
