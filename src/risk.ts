import { find, uid, now, check, type Row, type Data } from "./model.ts";
import { celsius, stale } from "./monitor.ts";
export const disclaimer =
  "Indicators do not establish medicine stability. Consult official product instructions and the responsible pharmacist before any disposition decision.";
function issue(
  d: Data,
  r: Row,
  type: string,
  rule: string,
  observed: string,
  deviation = 0,
  extra: Row = {},
) {
  let a: Row = {
    id: uid(),
    time: r.time,
    location: r.location,
    source: r.source,
    session: r.session || "",
    type,
    rule,
    observed,
    deviation: String(+deviation.toFixed(2)),
    severity: d.Settings[0].severity,
    status: "Open",
    acknowledged: "No",
    guidance: type.match(/data|gap|Stale/i)
      ? "Verify clock, device and missing records. Reconstruct occupancy."
      : type.match(/stock|expiry|Expired/i)
        ? "Reconcile stock and check batch labels. Notify the pharmacist."
        : "Inspect equipment and logs. Review product instructions with pharmacist.",
    ...extra,
  };
  d.Alerts.unshift(a);
  return a;
}
export function ingest(d: Data, r: Row) {
  let l = find(d, "Locations", r.location)!,
    s = d.Settings[0],
    same = (x: Row) =>
      x.location === r.location &&
      x.source === r.source &&
      (r.source === "Uploaded" || x.session === r.session);
  let prior = d.Readings.filter(same),
    last = prior[0];
  check(
    !last || last.time < r.time,
    "Time must follow latest record for this stream",
  );
  let gap = last && (Date.parse(r.time) - Date.parse(last.time)) / 60000;
  let missing = r.quality !== "Valid",
    broken = gap > +l.interval * 1.5;
  let stays = d.Stays.filter(
    (v) =>
      v.location === l.id && v.start <= r.time && (!v.end || r.time < v.end),
  );
  r.batches = stays.map((v) => v.batch).join(",");
  r.medicines = stays.map((v) => v.medicine).join(",");
  r.association = stays.length
    ? stays.map((v) => v.number).join(", ")
    : "Occupancy unconfirmed";
  let active = d.Alerts.filter(
    (a) => same(a) && a.incident && !a.end && !a.interrupted,
  );
  if (broken || missing)
    for (let a of active)
      if (a.type !== "Missing data")
        a.interrupted = "Uncertain duration through " + r.time;
  if (broken) {
    r.gap = gap + " min";
    issue(
      d,
      r,
      "Monitoring gap",
      "Expected every " + l.interval + " min",
      r.gap,
      0,
      {
        incident: "Yes",
        time: last.time,
        end: r.time,
        uncertainty: "Exposure and occupancy uncertain",
      },
    );
  }
  let triggered: string[] = [],
    limits: string[] = [];
  function flag(
    type: string,
    rule: string,
    value: string,
    dev: number,
    m: Row,
    batches: string,
  ) {
    let key = [type, rule, m.id, batches].join("|");
    triggered.push(key);
    let a = active.find(
      (x) => x.key === key && !x.interrupted && x.status !== "Resolved",
    );
    if (!a) {
      let count = 1 + d.Alerts.filter((x) => same(x) && x.key === key).length;
      a = issue(d, r, type, rule, value, dev, {
        incident: "Yes",
        key,
        medicine: m === l ? "" : m.id,
        batches,
        association:
          stays
            .filter((v) => batches.split(",").includes(v.batch))
            .map((v) => v.number)
            .join(", ") || "Occupancy unconfirmed",
        product: m.name,
        locationName: l.name,
        repeat: String(count),
        duration: "0",
        last: r.time,
        uncertainty: missing ? "Exposure unknown" : "Sample-based estimate",
      });
    }
    if (dev >= +a.deviation) {
      a.deviation = String(+dev.toFixed(2));
      a.observed = value;
    }
    a.duration = String(
      +((Date.parse(r.time) - Date.parse(a.time)) / 60000).toFixed(1),
    );
    a.last = r.time;
    a.factors = [
      dev ? "Peak deviation " + a.deviation : "Incomplete data",
      +a.duration >= +s.prolongedMinutes ? "Prolonged" : "",
      +a.repeat >= +s.repeatCount ? "Repeated ×" + a.repeat : "",
    ]
      .filter(Boolean)
      .join(" · ");
    if (
      +a.deviation >= +s.criticalDeviation ||
      +a.duration >= +s.prolongedMinutes
    )
      a.severity = "Critical";
    else if (
      (missing || +a.repeat >= +s.repeatCount) &&
      a.severity !== "Critical"
    )
      a.severity = "High";
  }
  if (missing)
    flag(
      "Missing data",
      "Valid measurement required",
      r.quality,
      0,
      l,
      r.batches,
    );
  else {
    let temp = celsius(r.temperature, r.unit);
    for (let m of [
      l,
      ...d.Medicines.filter((x) => stays.some((v) => v.medicine === x.id)),
    ]) {
      let batches = stays
        .filter((v) => m === l || v.medicine === m.id)
        .map((x) => x.batch)
        .join(",");
      const compare = (
        type: string,
        value: number,
        min: string,
        max: string,
        unit: string,
      ) => {
        if (!max) return;
        let rule = min + "–" + max + " " + unit;
        limits.push(m.name + " " + rule);
        if (value < +min || value > +max)
          flag(
            type + (value < +min ? " low" : " high"),
            rule,
            +value.toFixed(2) + " " + unit,
            Math.max(+min - value, value - +max),
            m,
            batches,
          );
      };
      compare(
        "Temperature",
        m.unit === "F" ? temp * 1.8 + 32 : temp,
        m.min,
        m.max,
        "°" + m.unit,
      );
      compare("Humidity", +r.humidity, m.humidityMin, m.humidityMax, "%");
      compare("Light", +r.light, "0", m.lightMax, "lux");
    }
    let series = prior
      .filter((x) => x.quality === "Valid")
      .slice(0, 12)
      .map((x) => celsius(x.temperature, x.unit));
    if (series.length >= 6 && s.anomaly === "Enabled") {
      let mean = series.reduce((a, b) => a + b) / series.length,
        sd = Math.sqrt(
          series.reduce((a, b) => a + (b - mean) ** 2, 0) / series.length,
        );
      if (Math.abs(temp - mean) > 3 * Math.max(0.2, sd))
        r.anomaly = "Unusual temperature (>3σ)";
    }
  }
  for (let a of active)
    if (!triggered.includes(a.key) && !a.interrupted) a.end = r.time;
  r.limits = limits.join(" · ");
  r.result = missing
    ? "Unknown"
    : triggered.length
      ? "Outside range"
      : "Within range";
  let idx = d.Readings.findIndex((x) => x.time <= r.time);
  if (idx < 0) d.Readings.push(r);
  else d.Readings.splice(idx, 0, r);
}
export function reminders(d: Data) {
  let s = d.Settings[0],
    time = now();
  function add(
    r: Row,
    type: string,
    rule: string,
    value: string,
    extra: Row = {},
  ) {
    if (
      !d.Alerts.some(
        (a) =>
          a.type === type &&
          a.origin === r.id &&
          a.rule === rule &&
          a.observed === value,
      )
    )
      issue(d, { ...r, time }, type, rule, value, 0, {
        origin: r.id,
        ...extra,
      });
  }
  for (let b of d.Batches.filter((x) => x.status !== "Removed")) {
    let days =
      (Date.parse(b.expiry) - Date.parse(time.slice(0, 10))) / 86400000;
    let r = { ...b, source: "Inventory" },
      meta = { batch: b.id, medicine: b.medicine };
    if (days <= +s.expiryDays)
      add(
        r,
        days < 0 ? "Expired" : "Near expiry",
        s.expiryDays + " days",
        b.expiry,
        { ...meta, severity: days < 0 ? "Critical" : "Warning" },
      );
    if (+b.quantity <= +s.lowStock)
      add(r, "Low stock", s.lowStock + " units", b.quantity, meta);
  }
  let seen = new Set();
  for (let r of d.Readings) {
    let k = r.location + r.source;
    if (seen.has(k)) continue;
    seen.add(k);
    if (stale(d, r)) add(r, "Stale data", s.staleMinutes + " min", r.time);
  }
}
export function review(d: Data, id: string, updates: Row) {
  let a = find(d, "Alerts", id)!;
  check(a.status !== "Resolved", "Already resolved");
  check(updates.notes.trim(), "Add investigation notes");
  Object.assign(a, updates, {
    acknowledged: "Yes",
    resolved: updates.status === "Resolved" ? now() : "",
    history: (a.history || "") + "\n" + now() + " " + JSON.stringify(updates),
  });
}
