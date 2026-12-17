import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../src/model.ts";
import { report, uniform } from "../src/reports.ts";
import { csv } from "../src/monitor.ts";
test("reports preserve sparse details, metadata and spreadsheet escaping", () => {
  let d = seed();
  d.Alerts = [
    { type: "=x", source: "Simulated" },
    { type: "b", history: "review" },
  ];
  let out = csv(uniform(report(d, "Alerts")));
  for (let s of ["'=x", "review", "disclaimer", "period"])
    assert.ok(out.includes(s));
  assert.equal(report(d, "Alerts", "", "", "Uploaded").length, 0);
});
