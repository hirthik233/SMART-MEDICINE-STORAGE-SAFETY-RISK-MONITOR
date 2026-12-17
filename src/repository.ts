import Dexie from "dexie";
import { now, uid, type Data } from "./model";
const db = new Dexie("MedicineMonitor");
db.version(1).stores({ workspace: "id" });
export async function transact(
  init: () => Data,
  action?: string,
  change?: (d: Data) => void,
) {
  return db.transaction("rw", db.table("workspace"), async () => {
    let record = await db.table("workspace").get(1);
    let d: Data = record ? record.data : init();
    for (let k of [
      "Medicines",
      "Locations",
      "Batches",
      "Settings",
      "Stays",
      "Readings",
      "Alerts",
      "Sessions",
      "Imports",
      "Audit",
    ])
      if (
        !Array.isArray(d?.[k]) ||
        d[k].some((x) => !x || typeof x !== "object")
      )
        throw Error("Invalid workspace. Preserve browser data for recovery.");
    if (!d.Settings[0]) throw Error("Missing configuration");
    let before = d.Alerts.length;
    change?.(d);
    if (!action && before !== d.Alerts.length) action = "Monitoring reminders";
    if (action || !record) {
      d.Audit.unshift({
        id: uid(),
        time: now(),
        action: action || "Synthetic workspace created",
      });
      await db.table("workspace").put({ id: 1, data: d });
    }
    return d;
  });
}
