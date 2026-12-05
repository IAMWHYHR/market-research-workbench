import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SnapshotInputSchema, SnapshotSchema } from "../contracts/review.js";
import { buildReview } from "./review.js";

const inputs: unknown[] = JSON.parse(
  readFileSync(
    new URL("../../fixtures/snapshots.json", import.meta.url),
    "utf8",
  ),
);
const snapshots = inputs.map((value) =>
  SnapshotSchema.parse({
    ...SnapshotInputSchema.parse(value),
    importedAt: "2026-12-05T08:00:00Z",
  }),
);
const [earlier, current] = snapshots;
if (!earlier || !current) throw new Error("Both sample fixtures are required");

describe("snapshot boundary (AC-01/05)", () => {
  it("accepts the fixed samples and keeps explicit nulls", () => {
    expect(current.metrics.advancing).toBe(360);
    expect(current.observedCount).toBe(500);
    const partial = {
      ...current,
      metrics: { ...current.metrics, amountYi: null, advancing: null },
    };
    expect(SnapshotSchema.parse(partial).metrics.amountYi).toBeNull();
  });

  it.each([
    { metrics: { ...current.metrics, advancing: -1 } },
    { metrics: { ...current.metrics, advancing: 361 } },
    { metrics: { ...current.metrics, amountYi: 1.5 } },
    { date: "2026-02-30" },
    { dataAt: "2026-12-04T15:00:00" },
    { sectors: [] },
    { sectors: [current.sectors[0], current.sectors[0]] },
    { sectors: [{ id: "a", name: "A", changeBps: null }] },
    { injected: "unexpected field" },
  ])("rejects invalid snapshots: %j", (change) => {
    expect(SnapshotSchema.safeParse({ ...current, ...change }).success).toBe(
      false,
    );
  });
});

describe("deterministic evidence (AC-02/03/05)", () => {
  it.each([
    [3, 4, 33.33],
    [20000, 20001, 0.01],
    [20000, 19999, -0.01],
  ])(
    "rounds integer amount ratios without float accumulation (%i → %i)",
    (before, after, expected) => {
      const result = buildReview(
        { ...current, metrics: { ...current.metrics, amountYi: after } },
        { ...earlier, metrics: { ...earlier.metrics, amountYi: before } },
      );
      expect(
        result.evidence.find((item) => item.metric === "amount_change")?.value,
      ).toBe(expected);
    },
  );
  it("distinguishes 20 percent relative amount change from 1 percentage point sector change", () => {
    const result = buildReview(current, earlier);
    const amount = result.evidence.find(
      (item) => item.metric === "amount_change",
    );
    const sector = result.evidence.find(
      (item) =>
        item.metric === "sector_change_difference" &&
        item.subject === "sector-a",
    );
    expect(amount).toMatchObject({
      value: 20,
      unit: "%",
      status: "available",
      formulaVersion: "relative-change-v1",
    });
    expect(sector).toMatchObject({
      value: 1,
      unit: "个百分点",
      status: "available",
    });
    expect(amount?.sources).toEqual([
      { snapshotId: current.id, version: 1, date: "2026-12-04" },
      { snapshotId: earlier.id, version: 1, date: "2026-12-03" },
    ]);
    expect(new Set(result.evidence.map((item) => item.id)).size).toBe(
      result.evidence.length,
    );
  });

  it("keeps a missing metric missing, while retaining a real zero", () => {
    const partial = SnapshotSchema.parse({
      ...current,
      metrics: { ...current.metrics, amountYi: null, advancing: null },
    });
    const result = buildReview(partial, earlier);
    expect(
      result.evidence.find((item) => item.metric === "amount_change"),
    ).toMatchObject({ value: null, status: "missing_data" });
    expect(
      result.evidence.find((item) => item.metric === "advancing"),
    ).toMatchObject({ value: null, status: "missing_data" });
    const zero = buildReview(
      SnapshotSchema.parse({
        ...current,
        metrics: { advancing: 0, declining: 480, unchanged: 20, amountYi: 0 },
      }),
      earlier,
    );
    expect(
      zero.evidence.find((item) => item.metric === "advancing"),
    ).toMatchObject({ value: 0, status: "available" });
    expect(
      zero.evidence.find((item) => item.metric === "amount_change"),
    ).toMatchObject({ value: -100, status: "available" });
  });

  it("does not invent a predecessor or divide by zero", () => {
    expect(
      buildReview(earlier, null).evidence.find(
        (item) => item.metric === "amount_change",
      ),
    ).toMatchObject({ value: null, status: "no_comparison" });
    const zeroBaseline = SnapshotSchema.parse({
      ...earlier,
      metrics: { ...earlier.metrics, amountYi: 0 },
    });
    expect(
      buildReview(current, zeroBaseline).evidence.find(
        (item) => item.metric === "amount_change",
      ),
    ).toMatchObject({ value: null, status: "zero_baseline" });
  });

  it("rejects future, same-day and incomparable snapshots instead of leaking data", () => {
    expect(() => buildReview(earlier, current)).toThrow("invalid_comparison");
    expect(() => buildReview(current, current)).toThrow("invalid_comparison");
    expect(() =>
      buildReview(current, { ...earlier, market: "其他市场" }),
    ).toThrow("invalid_comparison");
    expect(() =>
      buildReview(current, { ...earlier, observedCount: 501 }),
    ).toThrow("invalid_comparison");
  });

  it("does not borrow a sector absent from the predecessor", () => {
    const reduced = { ...earlier, sectors: earlier.sectors.slice(1) };
    expect(
      buildReview(current, reduced).evidence.find(
        (item) =>
          item.metric === "sector_change_difference" &&
          item.subject === "sector-a",
      ),
    ).toMatchObject({ value: null, status: "missing_data" });
  });
});
