import { seed, now } from "../src/model.ts";
import { simulate, preview, stale, readingKeys } from "../src/monitor.ts";
import test from "node:test";
import assert from "node:assert/strict";
test("simulator, missing values, stale data and power", () => {
  let d = seed(),
    r = (s) => simulate(d.Locations[0], s, 0, "2020-01-01T00:00Z", "test");
  assert.equal(r("Missing data").temperature, "");
  assert.equal(r("Power interruption").temperature, r("Normal").temperature);
  assert.ok(stale(d, r("Normal")));
});
test("CSV errors and duplicates", () => {
  let d = seed(),
    line = [now(), d.Locations[0].id, 5, "C", 40, 0].join(",");
  let p = preview(
    d,
    "Readings",
    [readingKeys.join(","), line, line, line.replace(",C,", ",K,"), "bad"].join(
      "\n",
    ),
  );
  assert.equal(p.valid.length, 1);
  assert.ok(p.errors.length >= 3);
});
