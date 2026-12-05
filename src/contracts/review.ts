import { z } from "zod";

export const DateLabelSchema = z.iso.date();
const nonnegativeInteger = z.number().int().nonnegative();
const text = z.string().trim().min(1).max(200);
const inputShape = {
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]{1,80}$/),
  version: z.number().int().positive().max(2147483647),
  date: DateLabelSchema,
  market: text,
  scope: text,
  observedCount: z.number().int().positive(),
  simulated: z.literal(true),
  source: z.strictObject({ kind: z.literal("synthetic"), label: text }),
  dataAt: z.iso.datetime({ offset: true }),
  units: z.strictObject({
    counts: z.literal("家"),
    amount: z.literal("亿元"),
    sectorChange: z.literal("基点"),
  }),
  metrics: z.strictObject({
    advancing: nonnegativeInteger.nullable(),
    declining: nonnegativeInteger.nullable(),
    unchanged: nonnegativeInteger.nullable(),
    amountYi: nonnegativeInteger.nullable(),
  }),
  sectors: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9-]{1,80}$/),
        name: text,
        changeBps: z.number().int().nullable(),
      }),
    )
    .min(1)
    .max(100),
};

function validateSnapshot(
  value: z.infer<z.ZodObject<typeof inputShape>>,
  ctx: z.RefinementCtx,
) {
  const counts = [
    value.metrics.advancing,
    value.metrics.declining,
    value.metrics.unchanged,
  ];
  const sum = counts.reduce<number>((total, count) => total + (count ?? 0), 0);
  if (
    sum > value.observedCount ||
    (counts.every((count) => count !== null) && sum !== value.observedCount)
  ) {
    ctx.addIssue({
      code: "custom",
      message: "Counts must agree with observedCount",
      path: ["metrics"],
    });
  }
  if (
    new Set(value.sectors.map((sector) => sector.id)).size !==
    value.sectors.length
  ) {
    ctx.addIssue({
      code: "custom",
      message: "Sector IDs must be unique",
      path: ["sectors"],
    });
  }
  if (!value.sectors.some((sector) => sector.changeBps !== null)) {
    ctx.addIssue({
      code: "custom",
      message: "At least one valid sector is required",
      path: ["sectors"],
    });
  }
  // This slice explicitly uses Asia/Shanghai sample timestamps.
  if (
    !value.dataAt.endsWith("+08:00") ||
    value.dataAt.slice(0, 10) !== value.date
  ) {
    ctx.addIssue({
      code: "custom",
      message: "dataAt must match the sample date in +08:00",
      path: ["dataAt"],
    });
  }
}

export const SnapshotInputSchema = z
  .strictObject(inputShape)
  .superRefine(validateSnapshot);
export const SnapshotSchema = z
  .strictObject({ ...inputShape, importedAt: z.iso.datetime({ offset: true }) })
  .superRefine(validateSnapshot);
export type SnapshotInput = z.infer<typeof SnapshotInputSchema>;
export type Snapshot = z.infer<typeof SnapshotSchema>;

export const SnapshotRefSchema = z.strictObject({
  snapshotId: inputShape.id,
  version: inputShape.version,
  date: DateLabelSchema,
});
export type SnapshotRef = z.infer<typeof SnapshotRefSchema>;
export const SnapshotListSchema = z.array(
  z.strictObject({
    ...SnapshotRefSchema.shape,
    simulated: z.literal(true),
    market: text,
  }),
);

export const EvidenceSchema = z
  .strictObject({
    id: z.string().min(1),
    metric: z.enum([
      "advancing",
      "declining",
      "unchanged",
      "amount",
      "sector_change",
      "amount_change",
      "sector_change_difference",
    ]),
    label: text,
    subject: z.string(),
    value: z.number().finite().nullable(),
    unit: z.enum(["家", "亿元", "%", "个百分点"]),
    status: z.enum([
      "available",
      "missing_data",
      "no_comparison",
      "zero_baseline",
    ]),
    sources: z.array(SnapshotRefSchema).min(1).max(2),
    formulaVersion: z.enum([
      "identity-v1",
      "bps-to-percent-v1",
      "relative-change-v1",
      "bps-difference-v1",
    ]),
  })
  .refine((item) => (item.status === "available") === (item.value !== null), {
    message: "Evidence value and availability must agree",
  });
export type Evidence = z.infer<typeof EvidenceSchema>;
export const ReviewViewSchema = z.strictObject({
  snapshot: SnapshotSchema,
  comparison: SnapshotRefSchema.nullable(),
  evidence: z.array(EvidenceSchema),
});
export type ReviewView = z.infer<typeof ReviewViewSchema>;
