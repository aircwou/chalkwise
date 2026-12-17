import test from "node:test";
import assert from "node:assert/strict";
import { total, ranges, importRows } from "../lib/scoring.mjs";
test("exact decimal allocations, invalid marks and pass rules", () => {
  const r = { target: "0.3", criteria: [{ points: ".1" }, { points: "0.2" }] };
  assert.match(total(r), /valid/);
  r.criteria[0].points = "0.1";
  assert.equal(total(r), "0.3 of 0.3 allocated.");
  assert.equal(
    total({ mode: "passfail", passing: "All outcomes" }),
    "All outcomes",
  );
});
test("contiguous and missing letter bands", () => {
  const r = { mode: "letters", target: 100, bands: "F,0,50\nP,50,100" };
  assert.equal(ranges(r), "");
  for (const x of [49, 51])
    assert.match(
      ranges({ ...r, bands: "F,0,50\nP," + x + ",100" }),
      /overlaps/,
    );
});
test("imports all rows or leaves ambiguous text for manual review", () => {
  const r = importRows(
    "Name | High | Medium | Low | Points\nEvidence | cited | partial | absent | 20\nReasoning | full | basic | absent | 20",
  );
  assert.equal(r.criteria.length, 2);
  assert.equal(
    total({ ...r, target: 100 }),
    "40 of 100 allocated. Add 60 points.",
  );
  assert.equal(importRows("Analysis\t20\nbad row"), null);
});
