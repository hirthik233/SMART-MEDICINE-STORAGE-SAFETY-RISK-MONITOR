import test from "node:test";
import assert from "node:assert/strict";
import { seed, save } from "../src/model.ts";
test("inventory CRUD, constraints and transfers", () => {
  let d = seed(),
    m = save(d, "Medicines", { ...d.Medicines[0], id: "", name: "New" });
  save(d, "Medicines", { ...m, name: "Edited" });
  assert.equal(m.name, "Edited");
  assert.throws(() => save(d, "Medicines", { ...m, max: "0" }));
  save(d, "Medicines", m, true);
  assert.equal(d.Medicines.length, 12);
  let b = d.Batches[0];
  assert.throws(() => save(d, "Batches", { ...b, id: "" }));
  save(d, "Batches", { ...b, location: d.Locations[2].id });
  assert.ok(d.Stays[0].end);
});
