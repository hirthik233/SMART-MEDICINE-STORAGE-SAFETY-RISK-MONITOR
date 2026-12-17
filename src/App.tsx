import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ShieldPlus,
  LayoutDashboard,
  Pill,
  Layers,
  MapPin,
  Activity,
  FlaskConical,
  ChartNoAxesCombined,
  History,
  Bell,
  FileChartColumn,
  ArrowLeftRight,
  ScrollText,
  Settings,
  CircleHelp,
  PanelLeft,
  CalendarDays,
  ChevronRight,
} from "lucide-react";
import { seed, fields, type Data } from "./model";
import { transact } from "./repository";
import { Grid, Inventory } from "./components";
import { lazy, Suspense } from "react";
import Reports from "./ReportPage";
const Dashboard = lazy(() => import("./Dashboard"));
const Cases = lazy(() =>
  import("./Dashboard").then((m) => ({ default: m.Cases })),
);
import Simulation from "./Simulation";
import { sample } from "./monitor";
import { ingest, reminders, disclaimer } from "./risk";
import "@fontsource-variable/inter/index.css";
const pages =
  "Dashboard Medicines Batches Locations Monitoring Simulation Risk Incidents Alerts Reports Transfer Audit Settings Help".split(
    " ",
  );
const titles = [
  "Dashboard",
  "Medicine inventory",
  "Batch management",
  "Storage locations",
  "Environmental monitoring",
  "Simulation center",
  "Risk analysis",
  "Incident history",
  "Alerts",
  "Reports & analytics",
  "Import & export",
  "Audit logs",
  "Settings",
  "Help & about",
];
const icons = [
  LayoutDashboard,
  Pill,
  Layers,
  MapPin,
  Activity,
  FlaskConical,
  ChartNoAxesCombined,
  History,
  Bell,
  FileChartColumn,
  ArrowLeftRight,
  ScrollText,
  Settings,
  CircleHelp,
];
function init() {
  let db = sample(seed()),
    rows = db.Readings.splice(0).reverse();
  for (let r of rows) ingest(db, r);
  reminders(db);
  return db;
}
export default function App() {
  let [d, D] = useState<Data>(),
    [msg, M] = useState(""),
    [collapsed, T] = useState(false);
  let i = Math.max(0, pages.indexOf(useLocation().pathname.slice(1))),
    page = pages[i];
  async function commit(a?: string, fn?: (d: Data) => void) {
    D(
      await transact(init, a, (db) => {
        fn?.(db);
        reminders(db);
      }),
    );
    if (a && !a.includes(" simulation ") && a !== "Health refresh") {
      M("Changes saved");
      setTimeout(() => M(""), 2300);
    }
  }
  useEffect(() => {
    commit().catch((e) => M(String(e)));
    let t = setInterval(() => commit().catch((e) => M(String(e))), 60000);
    return () => clearInterval(t);
  }, []);
  if (!d)
    return (
      <main>
        {msg || "Loading monitor…"}
        {msg && <button onClick={() => location.reload()}>Retry</button>}
      </main>
    );
  let count = d.Alerts.filter((a) => a.status !== "Resolved").length,
    props = { d, commit, page };
  return (
    <div className={collapsed ? "shell folded" : "shell"}>
      <aside>
        <div className="brand">
          <ShieldPlus />
          <div>
            MediGuard<small>Storage monitor</small>
          </div>
        </div>
        {pages.map((p, j) => {
          let Icon = icons[j];
          return (
            <div key={p}>
              {[0, 4, 9, 12].includes(j) && (
                <h3>
                  {
                    (
                      {
                        0: "Workspace",
                        4: "Monitoring",
                        9: "Data & reports",
                        12: "System",
                      } as Record<number, string>
                    )[j]
                  }
                </h3>
              )}
              <Link
                title={titles[j]}
                to={"/" + p}
                onClick={() => {
                  if (innerWidth <= 800) T(false);
                }}
                className={page === p ? "on" : ""}
              >
                <Icon />
                <span>{titles[j]}</span>
                {j === 8 && <em>{count}</em>}
              </Link>
            </div>
          );
        })}
        <div className="local">● Local demo mode</div>
      </aside>
      <div className="body">
        <nav>
          <button aria-label="Toggle menu" onClick={() => T(!collapsed)}>
            <PanelLeft />
          </button>
          <span>Workspace</span>
          <ChevronRight />
          <b>{titles[i]}</b>
          <em>
            <FlaskConical />
            {d.Imports.some((x) => x.kind === "Readings")
              ? "Simulated + uploaded"
              : "Simulated data"}
          </em>
          <span>
            <CalendarDays />
            {new Date().toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
          <Link aria-label="Notifications" to="/Alerts">
            <Bell />
            {!!count && <sup />}
          </Link>
          <strong>DM</strong>
        </nav>
        <main key={page}>
          <Suspense fallback={<p>Loading…</p>}>
            {msg && <output>{msg}</output>}
            {!["Dashboard", "Monitoring"].includes(page) && (
              <h1>{titles[i]}</h1>
            )}
            {fields[page] ? (
              <Inventory {...props} />
            ) : page === "Simulation" ? (
              <Simulation {...props} />
            ) : ["Dashboard", "Monitoring"].includes(page) ? (
              <Dashboard {...props} />
            ) : ["Risk", "Incidents", "Alerts"].includes(page) ? (
              <Cases {...props} />
            ) : ["Transfer", "Reports"].includes(page) ? (
              <Reports {...props} />
            ) : page === "Audit" ? (
              <Grid d={d} rows={d.Audit} cols="time action" />
            ) : (
              <section>
                <h2>Smart Medicine Storage Safety Risk Monitor</h2>
                <p>
                  Local single-browser demonstration. No authentication,
                  hardware, email or SMS. Initial records and limits are
                  synthetic. Back up before clearing browser data.
                </p>
                <p>{disclaimer}</p>
                <h2>Getting started</h2>
                <p>
                  Add locations and medicines with documented rules, then add
                  batches using their occupancy start in ISO format. Open
                  Simulation center and choose What if to compare scenarios.
                  Select an alert row to review evidence and record actions.
                  Data lives only in this browser profile and origin.
                </p>
                <p>
                  Chart scope follows the selected location and latest matching
                  session. Inventory cards count current records. Date and
                  severity filters apply to events. Temperature uses °C in
                  charts, humidity uses % RH and light uses lux. Report dates
                  use UTC.
                </p>
                <h2>Special Innovation Feature — To Be Defined</h2>
              </section>
            )}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
