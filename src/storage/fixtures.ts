import { readFile } from "node:fs/promises";
import { z } from "zod";
import { SnapshotInputSchema } from "../contracts/review.js";

export async function loadFixtures() {
  const content = await readFile(
    new URL("../../fixtures/snapshots.json", import.meta.url),
    "utf8",
  );
  return z.array(SnapshotInputSchema).parse(JSON.parse(content));
}
