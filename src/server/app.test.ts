import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { readPort } from "./config.js";

describe("HTTP skeleton", () => {
  const app = buildApp();
  afterEach(async () => {
    await app.close();
  });

  it("reports process liveness without claiming review or MCP is available", async () => {
    const response = await app.inject({ method: "GET", url: "/api/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: "ok",
      phase: "data-foundation",
      capabilities: { snapshots: false, reviewGeneration: false, mcp: false },
    });
  });
});

describe("port configuration", () => {
  it("defaults only when the variable is absent", () => {
    expect(readPort(undefined)).toBe(3000);
    expect(readPort("3001")).toBe(3001);
  });

  it.each(["", "0", "65536", "3000oops", "1.5", "-1"])(
    "rejects invalid PORT %j",
    (value) => {
      expect(() => readPort(value)).toThrow("PORT must be an integer");
    },
  );
});
