export type Row = Record<string, string>;
export type Data = Record<string, Row[]>;
export const now = () => new Date().toISOString(),
  uid = () => crypto.randomUUID().slice(0, 8).toUpperCase();
export const fields: Record<string, string[]> = {
  Medicines:
    "name generic? category manufacturer description? instructions unit min max humidityMin? humidityMax? lightMax? requirements? reference warnings?".split(
      " ",
    ),
  Locations:
    "name code description? unit min max humidityMin? humidityMax? lightMax? interval".split(
      " ",
    ),
  Batches:
    "number medicine quantity manufactured? expiry location status since".split(
      " ",
    ),
  Settings:
    "lowStock expiryDays prolongedMinutes repeatCount criticalDeviation severity staleMinutes anomaly".split(
      " ",
    ),
};
export const options: Record<string, string[]> = {
  unit: ["C", "F"],
  status: ["Active", "Held", "Removed"],
  severity: ["Information", "Warning", "High", "Critical"],
  anomaly: ["Enabled", "Disabled"],
};
export const numeric =
  "min max humidityMin humidityMax lightMax interval quantity lowStock expiryDays prolongedMinutes repeatCount criticalDeviation staleMinutes".split(
    " ",
  );
export function check(ok: unknown, msg: string) {
  if (!ok) throw Error(msg);
}
export const find = (d: Data, k: string, id: string) =>
  d[k].find((x) => x.id === id);
export function save(d: Data, k: string, input: Row, remove = false) {
  let r = { ...input },
    old = find(d, k, r.id),
    t = now();
  if (remove) {
    check(
      !d.Batches.some((b) => [b.medicine, b.location].includes(r.id)),
      "Reassign or delete linked batches first",
    );
    d[k] = d[k].filter((x) => x.id !== r.id);
  } else {
    for (let key of fields[k]) {
      let f = key.replace("?", ""),
        v = (r[f] = String(r[f] ?? "").trim());
      if (!v && key.endsWith("?")) continue;
      check(v, "Enter " + f);
      if (options[f]) check(options[f].includes(v), "Invalid " + f);
      if (numeric.includes(f))
        check(
          Number.isFinite(+v) &&
            (["min", "max"].includes(f)
              ? +v >= (r.unit === "C" ? -273.15 : -459.67)
              : +v >= 0) &&
            (!f.startsWith("humidity") || +v <= 100) &&
            (![
              "interval",
              "staleMinutes",
              "repeatCount",
              "prolongedMinutes",
              "criticalDeviation",
            ].includes(f) ||
              +v > 0) &&
            (f !== "quantity" || Number.isInteger(+v)),
          "Invalid " + f,
        );
    }
    let unique =
      k === "Batches" ? "number" : k === "Locations" ? "code" : "name";
    if (k !== "Settings")
      check(
        !d[k].some(
          (x) =>
            x.id !== r.id &&
            x[unique].toLowerCase() === r[unique].toLowerCase(),
        ),
        "Duplicate " + unique,
      );
    if (r.unit) {
      check(+r.min < +r.max, "Minimum must be below maximum");
      check(
        (!r.humidityMin && !r.humidityMax) ||
          (!!r.humidityMin &&
            !!r.humidityMax &&
            +r.humidityMin < +r.humidityMax),
        "Supply both humidity bounds in order",
      );
    }
    if (k === "Batches") {
      check(
        find(d, "Medicines", r.medicine) && find(d, "Locations", r.location),
        "Select existing medicine and location IDs",
      );
      for (let date of [r.manufactured, r.expiry].filter(Boolean))
        check(
          /^\d{4}-\d\d-\d\d$/.test(date) &&
            new Date(date).toISOString().startsWith(date),
          "Invalid date",
        );
      check(
        (!r.manufactured || r.manufactured <= r.since.slice(0, 10)) &&
          r.manufactured < r.expiry &&
          (!r.manufactured || r.manufactured <= t.slice(0, 10)),
        "Check manufacture and expiry dates",
      );
      check(
        Number.isFinite(Date.parse(r.since)) &&
          Date.parse(r.since) <= Date.now(),
        "Enter a valid occupancy start through now",
      );
      r.since = new Date(r.since).toISOString();
      if (old) {
        check(old.medicine === r.medicine, "Medicine identity cannot change");
        r.since =
          old.location !== r.location ||
          (old.status === "Removed" && r.status !== "Removed")
            ? t
            : old.since;
      }
    }
    if (old) Object.assign(old, r);
    else d[k].push((r = { ...r, id: uid(), created: t }));
  }
  if (k === "Batches") {
    let visit = d.Stays.find((x) => x.batch === r.id && !x.end);
    if (
      visit &&
      (remove || visit.location !== r.location || r.status === "Removed")
    )
      visit.end = t;
    if (!remove && r.status !== "Removed" && (!visit || visit.end))
      d.Stays.push({
        batch: r.id,
        number: r.number,
        medicine: r.medicine,
        location: r.location,
        start: r.since,
        end: "",
      });
  }
  return r;
}
export function seed() {
  let d: Data = {
    Medicines: [],
    Locations: [],
    Batches: [],
    Stays: [],
    Readings: [],
    Alerts: [],
    Audit: [],
    Sessions: [],
    Imports: [],
    Settings: [
      {
        id: "local",
        lowStock: "10",
        expiryDays: "30",
        prolongedMinutes: "90",
        repeatCount: "2",
        criticalDeviation: "5",
        severity: "Warning",
        staleMinutes: "60",
        anomaly: "Enabled",
      },
    ],
  };
  let date = (n: number) => new Date(Date.now() + 86400000 * n).toISOString();
  for (let [i, name] of [
    "Main Pharmacy",
    "Cold Storage",
    "Medicine Cabinet",
    "Dispensary",
  ].entries())
    save(d, "Locations", {
      name,
      code: "LOC-0" + (i + 1),
      unit: "C",
      min: i === 1 ? "2" : "15",
      max: i === 1 ? "8" : "25",
      humidityMin: "30",
      humidityMax: "65",
      lightMax: "400",
      interval: "30",
    });
  for (let [i, name] of [
    "Paracetamol",
    "Insulin demo",
    "Cetirizine",
    "Amoxicillin",
    "Metformin",
    "Cold vial",
    "Aspirin",
    "Omeprazole",
    "Ibuprofen",
    "Chilled sample",
    "Vitamin D",
    "Azithromycin",
  ].entries()) {
    let { unit, min, max, humidityMin, humidityMax, lightMax } =
      d.Locations[i % 4];
    let m = save(d, "Medicines", {
      name,
      category: i % 4 === 1 ? "Injection" : "Tablet",
      manufacturer: "Demo Labs",
      instructions: "Illustrative limits only",
      reference: "Synthetic example",
      unit,
      min,
      max,
      humidityMin,
      humidityMax,
      lightMax,
    });
    for (let j = 0; j < 1 + (i % 2); j++)
      save(d, "Batches", {
        number: "BT-" + (1020 + i * 2 + j),
        medicine: m.id,
        location: d.Locations[i % 4].id,
        quantity: i === 2 ? "8" : String(40 + i),
        expiry: date(i === 0 ? 12 : 180 + i).slice(0, 10),
        status: "Active",
        since: date(-7),
      });
  }
  return d;
}
