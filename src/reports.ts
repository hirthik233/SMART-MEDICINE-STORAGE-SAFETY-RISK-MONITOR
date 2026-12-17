import { type Data, type Row, now } from "./model.ts";
import { disclaimer } from "./risk.ts";
export const kinds = [
  "Medicines",
  "Batches",
  "Locations",
  "Readings",
  "Incidents",
  "Alerts",
  "Quality",
  "Compliance",
  "Simulation",
  "Audit",
  "Stays",
];
export function report(d: Data, k: string, from = "", to = "", source = "") {
  let rows: Row[] =
    k === "Incidents"
      ? d.Alerts.filter((x) => x.incident)
      : k === "Simulation"
        ? d.Readings.filter((x) => x.source === "Simulated")
        : ["Quality", "Compliance"].includes(k)
          ? d.Readings
          : d[k];
  let generated = now();
  return rows
    .filter((x) => {
      let date = (x.time || x.created || x.start || "").slice(0, 10);
      return (
        (!from || date >= from) &&
        (!to || date <= to) &&
        (!source || source === (x.source || "Local"))
      );
    })
    .map(
      (x) =>
        ({
          ...x,
          source: x.source || "Local",
          generated,
          period: (from || "Beginning") + " to " + (to || "present") + " UTC",
          units: "Temperature as recorded, RH %, light lux, duration minutes",
          limitations:
            "Point samples only. Missing occupancy or readings limit assessment.",
          disclaimer,
        }) as Row,
    );
}
export function uniform(rows: Row[]) {
  let keys = [...new Set(rows.flatMap((x) => Object.keys(x)))];
  return rows.map(
    (x) => Object.fromEntries(keys.map((k) => [k, x[k] || ""])) as Row,
  );
}
