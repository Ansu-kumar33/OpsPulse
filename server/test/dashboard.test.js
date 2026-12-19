import assert from "node:assert/strict";
import test from "node:test";
import { createTrendBuckets, summarizeServices } from "../routes/dashboard.js";

test("dashboard service summary uses zero totals when MongoDB has no services", () => {
  assert.deepEqual(summarizeServices([]), {
    total: 0,
    operational: 0,
    degraded: 0,
    down: 0,
  });
});

test("dashboard trend includes all days and fills dates without incidents with zero", () => {
  const start = new Date("2026-12-01T00:00:00.000Z");
  const trend = createTrendBuckets(start, [
    { _id: "2026-12-01", count: 2 },
    { _id: "2026-12-03", count: 1 },
  ]);

  assert.equal(trend.length, 30);
  assert.deepEqual(trend.slice(0, 3), [
    { date: "2026-12-01", count: 2 },
    { date: "2026-12-02", count: 0 },
    { date: "2026-12-03", count: 1 },
  ]);
});
