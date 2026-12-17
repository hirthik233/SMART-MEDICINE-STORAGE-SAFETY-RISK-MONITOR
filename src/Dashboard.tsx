import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Pill,
  Layers,
  TriangleAlert,
  ShieldAlert,
  CalendarClock,
  Thermometer,
  Droplets,
  Sun,
  ArrowRight,
  SlidersHorizontal,
  MapPin,
  Activity,
} from "lucide-react";
import {
  AreaChart,
  Area,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { find, options, type Row } from "./model";
import { celsius, stale } from "./monitor";
import { type Props, show, Grid, Detail, Modal } from "./components";
import { review, disclaimer } from "./risk";
export function Cases({ d, page, commit }: Props) {
  let [id, I] = useState(""),
    [err, E] = useState("");
  let a = find(d, "Alerts", id),
    rows = d.Alerts.filter((x) => page === "Alerts" || x.incident);
  return (
    <>
      {page === "Risk" && (
        <section>
          <h2>Exposure factors</h2>
          <p>
            Critical at deviation ≥ {d.Settings[0].criticalDeviation} in the
            rule’s unit or duration ≥ {d.Settings[0].prolongedMinutes} min.
            Missing data or {d.Settings[0].repeatCount}+ episodes raise priority
            to at least High. Select an incident to investigate.
          </p>
          <h2>Statistical anomalies</h2>
          <p>
            Temperature more than three standard deviations from the preceding
            6–12 samples, with a 0.2 °C minimum spread. Compare against the
            independent range check.
          </p>
          <Grid
            d={d}
            rows={d.Readings.filter((x) => x.anomaly)}
            cols="time location temperature unit anomaly result source"
          />
        </section>
      )}
      <p>{disclaimer}</p>
      <Grid
        d={d}
        rows={rows}
        cols={
          page === "Risk"
            ? "type severity deviation duration factors rule status"
            : "type severity status location medicine observed time source"
        }
        open={(x) => {
          I(x.id);
          E("");
        }}
      />
      {a && (
        <Modal title={a.type + " · " + id} close={() => I("")}>
          <p>{a.guidance}</p>
          {a.status !== "Resolved" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                let v = Object.fromEntries(
                  new FormData(e.currentTarget),
                ) as Row;
                try {
                  await commit("Review " + id + " " + JSON.stringify(v), (db) =>
                    review(db, id, v),
                  );
                  I("");
                } catch (e) {
                  E(String(e));
                }
              }}
            >
              <div className="grid grid-cols-2 gap-3">
                <label>
                  Workflow
                  <select
                    name="status"
                    defaultValue={
                      a.status === "Open" ? "Acknowledged" : a.status
                    }
                  >
                    <option>Acknowledged</option>
                    <option>Investigating</option>
                    <option>Resolved</option>
                  </select>
                </label>
                <label>
                  Assign to
                  <input name="owner" defaultValue={a.owner} />
                </label>
              </div>
              <label>
                Notes and actions taken
                <textarea name="notes" required />
              </label>
              <button className="primary">Save review</button>
              <p role="alert">{err}</p>
            </form>
          )}
          <Detail d={d} r={a} />
          {a.incident && (
            <Grid
              d={d}
              cols="time temperature humidity light quality"
              rows={d.Readings.filter(
                (x) =>
                  x.location === a.location &&
                  x.source === a.source &&
                  (x.source === "Uploaded" || x.session === a.session) &&
                  x.time >= a.time &&
                  x.time <= (a.end || a.last || a.time),
              )}
            />
          )}
        </Modal>
      )}
    </>
  );
}
export default function Dashboard({ d, page }: Props) {
  let [loc, L] = useState(d.Locations[0]?.id || ""),
    [metric, M] = useState(0),
    [filters, F] = useState<Row>({}),
    [expanded, X] = useState(false);
  let l = find(d, "Locations", loc),
    names = ["Temperature", "Humidity", "Light"],
    units = ["°C", "%", " lux"];
  let match = (r: Row) =>
    (!filters.from || r.time >= filters.from) &&
    (!filters.to || r.time.slice(0, 10) <= filters.to) &&
    ["source", "location", "severity", "medicine", "batch"].every(
      (k) =>
        !filters[k] ||
        (k === "severity" && !r.severity) ||
        r[k] === filters[k] ||
        r[k + "s"]?.split(",").includes(filters[k]),
    );
  let readings = d.Readings.filter(match).filter((r) => r.location === loc),
    latest = readings[0];
  let alerts = d.Alerts.filter(match),
    active = alerts.filter((x) => x.status !== "Resolved");
  let chart = readings
    .filter((r) => r.source === latest?.source && r.session === latest.session)
    .slice(0, 150)
    .reverse()
    .map((r) => ({
      time: new Date(r.time).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      value:
        r.quality === "Valid"
          ? +[celsius(r.temperature, r.unit), +r.humidity, +r.light][
              metric
            ].toFixed(1)
          : null,
    }));
  let max = l
    ? [celsius(l.max, l.unit), +l.humidityMax, +l.lightMax][metric]
    : 0;
  let severity = options.severity
    .map((name, i) => ({
      name,
      value: active.filter((a) => a.severity === name).length,
      color: ["#3988df", "#f8b540", "#fa7953", "#ee5067"][i],
    }))
    .reverse();
  let batches = d.Batches.filter(
    (b) =>
      (!filters.location || b.location === filters.location) &&
      (!filters.batch || b.id === filters.batch) &&
      (!filters.medicine || b.medicine === filters.medicine),
  );
  let cards = [
    [
      "Total medicines",
      filters.location || filters.batch || filters.medicine
        ? new Set(batches.map((b) => b.medicine)).size
        : d.Medicines.length,
      Pill,
      "Medicines",
    ],
    ["Total batches", batches.length, Layers, "Batches"],
    ["Active alerts", active.length, TriangleAlert, "Alerts"],
    [
      "Open incidents",
      active.filter((x) => x.incident).length,
      ShieldAlert,
      "Incidents",
    ],
    [
      "Near expiry",
      batches.filter((b) => {
        let days =
          (Date.parse(b.expiry) -
            Date.parse(new Date().toISOString().slice(0, 10))) /
          86400000;
        return (
          b.status !== "Removed" &&
          days >= 0 &&
          days <= +d.Settings[0].expiryDays
        );
      }).length,
      CalendarClock,
      "Batches",
    ],
  ] as const;
  return (
    <>
      <header>
        <div>
          <h1>{page === "Dashboard" ? "Storage overview" : page}</h1>
          <p>Monitor storage conditions, inventory and exposure risks.</p>
        </div>
        <div className="flex gap-3">
          <button onClick={() => X(!expanded)}>
            <SlidersHorizontal />
            Filters {Object.values(filters).filter(Boolean).length || ""}
          </button>
          <Link className="primary" to="/Simulation">
            <Activity />
            Run simulation
          </Link>
        </div>
      </header>
      {expanded && (
        <section className="flex gap-3 flex-wrap">
          {Object.entries({
            location: d.Locations,
            medicine: d.Medicines,
            batch: d.Batches,
            severity: options.severity.map((id) => ({ id, name: id })),
            source: ["Simulated", "Uploaded", "Inventory"].map((id) => ({
              id,
              name: id,
            })),
            from: [],
            to: [],
          }).map(([k, v]) => (
            <label key={k}>
              {k}
              {["from", "to"].includes(k) ? (
                <input
                  type="date"
                  value={filters[k] || ""}
                  onChange={(e) => F({ ...filters, [k]: e.target.value })}
                />
              ) : (
                <select
                  value={filters[k] || ""}
                  onChange={(e) => {
                    F({ ...filters, [k]: e.target.value });
                    if (k === "location" && e.target.value) L(e.target.value);
                  }}
                >
                  <option value="">All</option>
                  {(v as Row[]).map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name || x.number}
                    </option>
                  ))}
                </select>
              )}
            </label>
          ))}
          <button onClick={() => F({})}>Clear</button>
        </section>
      )}
      {page === "Dashboard" && (
        <div className="stats">
          {cards.map(([title, count, Icon, path], i) => (
            <Link key={title} to={"/" + path}>
              <i className={"tone" + i}>
                <Icon />
              </i>
              <div>
                {title}
                <strong>{count}</strong>
              </div>
            </Link>
          ))}
        </div>
      )}
      <div className="pair">
        <section>
          <header>
            <h2>Environmental trends</h2>
            <label className="place">
              <MapPin />
              <select
                aria-label="Chart location"
                value={loc}
                onChange={(e) => {
                  L(e.target.value);
                  F({ ...filters, location: "" });
                }}
              >
                {d.Locations.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
          </header>
          <header>
            <div className="tabs">
              {names.map((n, i) => (
                <button
                  key={n}
                  className={metric === i ? "chosen" : ""}
                  onClick={() => M(i)}
                >
                  {n}
                </button>
              ))}
            </div>
            <small>
              {latest?.source} · {units[metric]}
            </small>
          </header>
          <div style={{ height: 220 }}>
            {chart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chart}
                  margin={{ left: -20, right: 16, top: 10 }}
                >
                  <defs>
                    <linearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor="#10b7a2"
                        stopOpacity={0.26}
                      />
                      <stop
                        offset="100%"
                        stopColor="#10b7a2"
                        stopOpacity={0.01}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="4 4" />
                  <XAxis dataKey="time" minTickGap={30} />
                  <YAxis domain={["auto", "auto"]} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="value"
                    name={names[metric]}
                    unit={units[metric]}
                    stroke="#009e90"
                    strokeWidth={2.7}
                    fill="url(#wash)"
                    dot={chart.length < 4}
                    isAnimationActive={false}
                  />
                  {!!max && (
                    <ReferenceLine
                      y={max}
                      stroke="#ef8665"
                      strokeDasharray="5 5"
                      ifOverflow="extendDomain"
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <p>Run a simulation or import readings for this location.</p>
            )}
          </div>
          <footer>
            <span>● {names[metric]}</span>
            {!!max && (
              <small>
                – – Upper limit ({max}
                {units[metric]})
              </small>
            )}
          </footer>
        </section>
        <section>
          <header>
            <h2>Latest readings</h2>
            <Activity color="#009886" />
          </header>
          <p>
            {l?.name} · {latest ? show(d, latest, "time") : "No data"}
          </p>
          {[Thermometer, Droplets, Sun].map((Icon, i) => (
            <div className="reading" key={i}>
              <i className={"tone" + [3, 1, 2][i]}>
                <Icon />
              </i>
              <div>
                {names[i]}
                <small>
                  {l &&
                    [
                      l.min + "–" + l.max + " °" + l.unit,
                      l.humidityMax
                        ? l.humidityMin + "–" + l.humidityMax + "%"
                        : "No limit",
                      l.lightMax ? "≤ " + l.lightMax + " lux" : "No limit",
                    ][i]}
                </small>
              </div>
              <b>
                {latest?.quality === "Valid"
                  ? [
                      +celsius(latest.temperature, latest.unit).toFixed(1),
                      latest.humidity,
                      latest.light,
                    ][i] + units[i]
                  : "—"}
              </b>
            </div>
          ))}
          <footer className="health">
            {latest
              ? stale(d, latest)
                ? "Stale data"
                : latest.quality === "Valid"
                  ? "● Data current"
                  : latest.quality
              : "No data"}
            <span>{latest?.result}</span>
          </footer>
        </section>
      </div>
      {page === "Dashboard" ? (
        <>
          <div className="pair">
            <section>
              <header>
                <h2>Recent alerts</h2>
                <Link to="/Alerts">
                  View all <ArrowRight />
                </Link>
              </header>
              {alerts.slice(0, 5).map((a) => (
                <Link className="alert" key={a.id} to="/Alerts">
                  <i className={a.severity}>
                    <TriangleAlert />
                  </i>
                  <div>
                    {a.type}
                    <small>
                      {show(d, a, "location")} ·{" "}
                      {a.association || show(d, a, "batch")}
                    </small>
                  </div>
                  <small>{a.source}</small>
                  <em className={a.severity}>{a.severity}</em>
                  <small>
                    {new Date(a.time).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </small>
                </Link>
              ))}
              {!alerts.length && <p>No matching alerts</p>}
            </section>
            <section>
              <h2>Alert severity</h2>
              <div className="donut">
                <PieChart width={160} height={160}>
                  <Pie
                    data={severity}
                    dataKey="value"
                    innerRadius={54}
                    outerRadius={73}
                    paddingAngle={2}
                    isAnimationActive={false}
                  >
                    {severity.map((x) => (
                      <Cell key={x.name} fill={x.color} />
                    ))}
                  </Pie>
                </PieChart>
                <strong>
                  {active.length}
                  <small>Active</small>
                </strong>
              </div>
              {severity.map((x) => (
                <footer key={x.name}>
                  <span>
                    <b style={{ color: x.color }}>●</b> {x.name}
                  </span>
                  {x.value}
                </footer>
              ))}
            </section>
          </div>
          <section>
            <h2>Recent activity</h2>
            {d.Audit.slice(0, 4).map((a) => (
              <p key={a.id}>
                {show(d, a, "time")} · {a.action.slice(0, 90)}
              </p>
            ))}
          </section>
        </>
      ) : (
        <Grid
          d={d}
          rows={readings}
          cols="time source temperature unit humidity light quality result anomaly"
        />
      )}
      <section>
        <h2>Range compliance · {l?.name}</h2>
        <p>
          {readings.filter((x) => x.result === "Within range").length} within
          range of {readings.length} samples ·{" "}
          {readings.filter((x) => x.gap || x.result === "Unknown").length}{" "}
          quality flags
        </p>
        <h2>Incident timeline</h2>
        {alerts
          .filter((a) => a.incident)
          .map((a) => (
            <p key={a.id}>
              {show(d, a, "time")} · {a.type} · {a.rule} · {a.status}
            </p>
          ))}
      </section>
    </>
  );
}
