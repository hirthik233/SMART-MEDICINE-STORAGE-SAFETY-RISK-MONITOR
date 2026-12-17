import Papa from "papaparse";
import {
  fields,
  save,
  check,
  uid,
  find,
  now,
  type Data,
  type Row,
} from "./model.ts";
export const scenarios = [
  "Normal",
  "Temperature increase",
  "Temperature decrease",
  "Humidity spike",
  "Light exposure",
  "Repeated excursions",
  "Prolonged excursion",
  "Monitoring interruption",
  "Missing data",
  "Invalid data",
  "Power interruption",
  "Custom",
];
export const readingKeys = [
  "time",
  "location",
  "temperature",
  "unit",
  "humidity",
  "light",
];
export const columns = (k: string) =>
  k === "Readings" ? readingKeys : fields[k].map((x) => x.replace("?", ""));
export const csv = (rows: Row[]) =>
  Papa.unparse(rows, { escapeFormulae: true });
export const celsius = (v: string, u: string) =>
  u === "F" ? ((+v - 32) * 5) / 9 : +v;
export function simulate(
  l: Row,
  scenario: string,
  i: number,
  time: string,
  session: string,
  custom: Row = {},
): Row {
  let lo = celsius(l.min, l.unit),
    hi = celsius(l.max, l.unit),
    wave = Math.sin(i * 0.53) + Math.sin(i * 1.23) * 0.36;
  let temp = (lo + hi) / 2 + wave * (hi - lo) * 0.18,
    h = l.humidityMin ? (+l.humidityMin + +l.humidityMax) / 2 : 50;
  let bad = [7, 8, 9].includes(scenarios.indexOf(scenario));
  return {
    time,
    location: l.id,
    temperature: bad
      ? ""
      : scenario === "Custom"
        ? custom.temperature
        : ([1, 6].includes(scenarios.indexOf(scenario)) ||
          (scenario === "Repeated excursions" && i % 3 === 0)
            ? hi + 4
            : scenario === "Temperature decrease"
              ? lo - 4
              : temp
          ).toFixed(1),
    unit: "C",
    humidity: bad
      ? ""
      : scenario === "Custom"
        ? custom.humidity
        : scenario === "Humidity spike"
          ? "99"
          : String(Math.round(h + wave * 4)),
    light: bad
      ? ""
      : scenario === "Custom"
        ? custom.light
        : scenario === "Light exposure"
          ? "1500"
          : String(Math.round(70 + wave * 30)),
    source: "Simulated",
    scenario,
    session,
    quality: bad ? scenario : "Valid",
    id: uid(),
  };
}
export function preview(d: Data, k: string, content: string) {
  let data = structuredClone(d),
    result = Papa.parse<Row>(content, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (x) => x.trim(),
    });
  let errors: Row[] = result.errors.map((e) => ({
      row: String((e.row ?? 0) + 2),
      error: e.message,
    })),
    valid: Row[] = [];
  for (let key of columns(k))
    if (!result.meta.fields?.includes(key))
      errors.push({ row: "1", error: "Missing column " + key });
  if (!result.data.length) errors.push({ row: "2", error: "Empty file" });
  let session = uid();
  const latest = new Map<string, string>();
  for (let x of d.Readings)
    if (x.source === "Uploaded" && !latest.has(x.location))
      latest.set(x.location, x.time);
  result.data.forEach((raw, i) => {
    try {
      let r: Row = Object.fromEntries(
        columns(k).map((x) => [x, String(raw[x] ?? "").trim()]),
      );
      if (k === "Readings") {
        check(find(data, "Locations", r.location), "Unknown location ID");
        check(
          /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(
            r.time,
          ) &&
            Date.parse(r.time) <= Date.now() &&
            new Date(r.time.slice(0, 10))
              .toISOString()
              .startsWith(r.time.slice(0, 10)),
          "Expected past ISO timestamp with zone",
        );
        r.time = new Date(r.time).toISOString();
        check(
          r.time > (latest.get(r.location) || ""),
          "Duplicate or older than previous upload",
        );
        check(["C", "F"].includes(r.unit), "Expected C or F");
        check(
          ["temperature", "humidity", "light"].every(
            (x) => r[x] && Number.isFinite(+r[x]),
          ) &&
            +r.humidity >= 0 &&
            +r.humidity <= 100 &&
            +r.light >= 0 &&
            celsius(r.temperature, r.unit) >= -273.15,
          "Missing or invalid measurements",
        );
        check(
          !data.Readings.some(
            (x) =>
              x.location === r.location &&
              x.time === r.time &&
              x.source === "Uploaded",
          ),
          "Duplicate reading",
        );
        Object.assign(r, {
          source: "Uploaded",
          session,
          quality: "Valid",
          id: uid(),
        });
        data.Readings.push(r);
      } else save(data, k, r);
      valid.push(r);
    } catch (e) {
      errors.push({ row: String(i + 2), error: String(e) });
    }
  });
  return {
    errors,
    valid: valid.sort((a, b) => a.time?.localeCompare(b.time) || 0),
  };
}
export function stale(d: Data, r: Row) {
  return Date.now() - Date.parse(r.time) > +d.Settings[0].staleMinutes * 60000;
}
export function sample(d: Data) {
  let end = Date.now();
  for (let i = 0; i < 49; i++)
    for (let [j, l] of d.Locations.entries()) {
      let r = simulate(
        l,
        "Normal",
        i,
        new Date(end - (48 - i) * 1800000).toISOString(),
        "DEMO",
      );
      if (j === 0 && i >= 27 && i <= 30)
        r.temperature = String([26, 28, 27, 26][i - 27]);
      if (j === 1 && i >= 46) r.temperature = "9.2";
      if (j === 2 && i === 39) r.humidity = "76";
      d.Readings.unshift(r);
    }
  return d;
}
