import type {
  Evidence,
  ReviewView,
  Snapshot,
  SnapshotRef,
} from "../contracts/review.js";

export function snapshotRef(snapshot: Snapshot): SnapshotRef {
  return {
    snapshotId: snapshot.id,
    version: snapshot.version,
    date: snapshot.date,
  };
}

function fromHundredths(value: bigint): number {
  if (
    value > BigInt(Number.MAX_SAFE_INTEGER) ||
    value < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    throw new Error("invalid_calculation_range");
  }
  return Number(value) / 100;
}

// Round exact integer ratios to two decimal places, half away from zero.
function relativeChange(current: number, previous: number): number {
  const numerator = (BigInt(current) - BigInt(previous)) * 10000n;
  const denominator = BigInt(previous);
  const magnitude =
    (numerator < 0n ? -numerator : numerator) + denominator / 2n;
  return fromHundredths(
    (numerator < 0n ? -1n : 1n) * (magnitude / denominator),
  );
}

export function buildReview(
  snapshot: Snapshot,
  comparison: Snapshot | null,
): ReviewView {
  if (
    comparison &&
    (comparison.date >= snapshot.date ||
      comparison.market !== snapshot.market ||
      comparison.scope !== snapshot.scope ||
      comparison.observedCount !== snapshot.observedCount)
  ) {
    throw new Error("invalid_comparison");
  }
  const currentRef = snapshotRef(snapshot);
  const comparisonRef = comparison ? snapshotRef(comparison) : null;
  const evidence: Evidence[] = [];
  function add(
    metric: Evidence["metric"],
    label: string,
    subject: string,
    value: number | null,
    unit: Evidence["unit"],
    formulaVersion: Evidence["formulaVersion"],
    compared = false,
    unavailable: Evidence["status"] = "missing_data",
  ) {
    const sources =
      compared && comparisonRef ? [currentRef, comparisonRef] : [currentRef];
    const identity = `${snapshot.id}@${snapshot.version}:${metric}:${subject}`;
    evidence.push({
      id: compared
        ? `${identity}:${comparisonRef ? `${comparisonRef.snapshotId}@${comparisonRef.version}` : "none"}`
        : identity,
      metric,
      label,
      subject,
      value,
      unit,
      formulaVersion,
      sources,
      status: value === null ? unavailable : "available",
    });
  }
  for (const [key, label] of [
    ["advancing", "上涨数量"],
    ["declining", "下跌数量"],
    ["unchanged", "平盘数量"],
  ] as const) {
    add(key, label, "market", snapshot.metrics[key], "家", "identity-v1");
  }
  add(
    "amount",
    "成交额",
    "market",
    snapshot.metrics.amountYi,
    "亿元",
    "identity-v1",
  );
  const amount = snapshot.metrics.amountYi;
  const previousAmount = comparison?.metrics.amountYi ?? null;
  const amountStatus = !comparison
    ? "no_comparison"
    : amount === null || previousAmount === null
      ? "missing_data"
      : previousAmount === 0
        ? "zero_baseline"
        : "available";
  add(
    "amount_change",
    "成交额较前序变化",
    "market",
    comparison &&
      amount !== null &&
      previousAmount !== null &&
      previousAmount !== 0
      ? relativeChange(amount, previousAmount)
      : null,
    "%",
    "relative-change-v1",
    true,
    amountStatus,
  );
  for (const sector of snapshot.sectors) {
    add(
      "sector_change",
      sector.name,
      sector.id,
      sector.changeBps === null ? null : sector.changeBps / 100,
      "%",
      "bps-to-percent-v1",
    );
    const previous = comparison?.sectors.find((item) => item.id === sector.id);
    const difference =
      sector.changeBps !== null && previous?.changeBps != null
        ? fromHundredths(BigInt(sector.changeBps) - BigInt(previous.changeBps))
        : null;
    add(
      "sector_change_difference",
      `${sector.name}涨跌幅变化`,
      sector.id,
      difference,
      "个百分点",
      "bps-difference-v1",
      true,
      comparison ? "missing_data" : "no_comparison",
    );
  }
  return { snapshot, comparison: comparisonRef, evidence };
}
