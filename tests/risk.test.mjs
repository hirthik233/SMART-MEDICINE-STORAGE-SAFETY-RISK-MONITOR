import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../src/model.ts";
import { simulate } from "../src/monitor.ts";
import { ingest, review, reminders } from "../src/risk.ts";
test("boundaries, duration, repeated excursion, review and gap", () => {
  let d = seed(),
    t = Date.now() - 86400000;
  function read(i, v, h = "50") {
    ingest(d, {
      ...simulate(
        d.Locations[0],
        "Normal",
        i,
        new Date(t + i * 60000).toISOString(),
        "A",
      ),
      temperature: String(v),
      humidity: h,
    });
  }
  read(0, 25);
  assert.equal(d.Alerts.length, 0);
  read(1, 26);
  read(11, 27);
  let a = d.Alerts[0];
  assert.equal(a.duration, "10");
  read(12, 20);
  assert.ok(a.end);
  assert.equal(a.status, "Open");
  read(13, 26);
  assert.equal(d.Alerts[0].repeat, "2");
  review(d, a.id, { status: "Acknowledged", notes: "Checking" });
  review(d, a.id, { status: "Resolved", notes: "Reviewed" });
  assert.ok(a.resolved);
  read(100, 20, "80");
  assert.ok(d.Alerts.some((x) => x.type === "Humidity high"));
  assert.ok(d.Alerts.some((x) => x.type === "Monitoring gap"));
});
test("expiry reminders deduplicate", () => {
  let d = seed();
  d.Batches[0].expiry = "2001-01-01";
  reminders(d);
  reminders(d);
  assert.equal(d.Alerts.filter((x) => x.type === "Expired").length, 1);
});
