import { useState, useEffect, useRef } from "react";
import { scenarios, simulate } from "./monitor";
import { uid, now, find, type Row } from "./model";
import { ingest } from "./risk";
import { Grid, type Props } from "./components";
export default function Simulation({ d, commit }: Props) {
  let [loc, L] = useState(d.Locations[0]?.id),
    [scenario, S] = useState(scenarios[0]),
    [speed, V] = useState(1),
    [id, I] = useState(""),
    [error, E] = useState(""),
    [custom, C] = useState<Row>({
      temperature: "32",
      humidity: "50",
      light: "80",
      minutes: "120",
    });
  let session = find(d, "Sessions", id),
    running = session?.status === "Running",
    busy = running || session?.status === "Paused";
  let current = useRef("");
  current.current = busy ? id : "";
  useEffect(
    () => () => {
      let key = current.current;
      if (key)
        commit("Stop simulation " + key, (db) => {
          let x = find(db, "Sessions", key);
          if (x) x.status = "Stopped";
        }).catch((e) => window.alert(String(e)));
    },
    [],
  );
  async function run(action: string) {
    try {
      let key = action === "Start" || action === "What if" ? uid() : id;
      await commit(action + " simulation " + key, (db) => {
        let l = find(db, "Locations", loc);
        if (!l) throw Error("Create a location first");
        if (action === "Start" || action === "What if") {
          if (
            Object.values(custom).some((x) => !x || !Number.isFinite(+x)) ||
            +custom.minutes < 1 ||
            +custom.minutes > 1440 ||
            +custom.temperature < -273.15 ||
            +custom.humidity < 0 ||
            +custom.humidity > 100 ||
            +custom.light < 0
          )
            throw Error("Check measurements and duration (1–1440 minutes)");
          db.Sessions.unshift({
            id: key,
            scenario,
            location: loc,
            time: now(),
            status: action === "Start" ? "Running" : "Complete",
            ...custom,
          });
        }
        let s = find(db, "Sessions", key)!;
        if (["Start", "Tick", "What if"].includes(action)) {
          let n =
            action === "What if"
              ? Math.min(
                  1440,
                  Math.ceil(+custom.minutes / Math.min(5, +l.interval)),
                )
              : 0;
          let t = Date.now(),
            count = db.Readings.filter((x) => x.session === key).length;
          for (let i = 0; i <= n; i++)
            ingest(
              db,
              simulate(
                l,
                scenario,
                i + count,
                new Date(
                  t - (n ? ((n - i) * +custom.minutes * 60000) / n : 0),
                ).toISOString(),
                key,
                custom,
              ),
            );
        } else
          s.status =
            action === "Pause"
              ? "Paused"
              : action === "Resume"
                ? "Running"
                : "Stopped";
      });
      I(key);
      E("");
    } catch (e) {
      E(String(e));
      I("");
    }
  }
  useEffect(() => {
    if (running) {
      let timer = setTimeout(() => run("Tick"), 1000 / speed);
      return () => clearTimeout(timer);
    }
  }, [running, d, speed]);
  return (
    <>
      <section>
        <h2>Simulation control center</h2>
        <p>
          Simulated data only. Sampling runs while this page stays open. What if
          generates a separate historical session ending now.
        </p>
        <fieldset disabled={busy} className="grid sm:grid-cols-2 gap-4">
          <label>
            Location
            <select value={loc} onChange={(e) => L(e.target.value)}>
              {d.Locations.map((x) => (
                <option value={x.id} key={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Scenario
            <select value={scenario} onChange={(e) => S(e.target.value)}>
              {scenarios.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {Object.keys(custom)
            .filter((x) => x === "minutes" || scenario === "Custom")
            .map((f) => (
              <label key={f}>
                {f === "minutes"
                  ? "What-if duration (minutes)"
                  : f +
                    " " +
                    ({ temperature: "°C", humidity: "%", light: "lux" } as Row)[
                      f
                    ]}
                <input
                  type="number"
                  value={custom[f]}
                  onChange={(e) => C({ ...custom, [f]: e.target.value })}
                />
              </label>
            ))}
        </fieldset>
        <label>
          Samples per second
          <select value={speed} onChange={(e) => V(+e.target.value)}>
            {[0.25, 0.5, 1, 2].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <header>
          {(busy
            ? [running ? "Pause" : "Resume", "Stop"]
            : ["Start", "What if", "Reset"]
          ).map((a) => (
            <button
              className="primary"
              key={a}
              onClick={() => {
                if (a === "Reset") {
                  I("");
                  S("Normal");
                  E("");
                  C({
                    temperature: "32",
                    humidity: "50",
                    light: "80",
                    minutes: "120",
                  });
                } else run(a);
              }}
            >
              {a}
            </button>
          ))}
        </header>
        <p role="alert">{error}</p>
      </section>
      {session && (
        <>
          <h2>
            {session.scenario} · {session.status} · {id}
          </h2>
          <Grid
            d={d}
            rows={d.Alerts.filter((x) => x.session === id)}
            cols="type severity observed rule duration factors"
          />
          <Grid
            d={d}
            rows={d.Readings.filter((x) => x.session === id)}
            cols="time temperature humidity light quality result"
          />
        </>
      )}
      <h2>Sessions</h2>
      <Grid
        d={d}
        rows={d.Sessions}
        cols="time location scenario status id"
        open={(x) => {
          if (!busy) {
            I(x.id);
            L(x.location);
            S(x.scenario);
          }
        }}
      />
    </>
  );
}
