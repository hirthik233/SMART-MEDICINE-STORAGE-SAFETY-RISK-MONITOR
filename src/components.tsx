import { useState, useEffect, useRef, type ReactNode } from "react";
import { Search, ArrowUpDown, X, Plus } from "lucide-react";
import {
  fields,
  options,
  numeric,
  find,
  save,
  now,
  type Row,
  type Data,
} from "./model";
export type Props = {
  d: Data;
  commit: (action: string, fn?: (data: Data) => void) => Promise<void>;
  page: string;
};
export const label = (s: string) =>
  (
    ({
      min: "Minimum °",
      max: "Maximum °",
      since: "Stored since",
      interval: "Expected interval (min)",
      lightMax: "Light maximum (lux)",
      humidityMin: "Humidity minimum (%)",
      humidityMax: "Humidity maximum (%)",
      reference: "Requirements source",
    }) as Row
  )[s] ||
  s
    .replace(/[A-Z]/g, (x) => " " + x)
    .trim()
    .replace(/^./, (x) => x.toUpperCase());
export function show(d: Data, r: Row, f: string) {
  let v = r[f];
  if (!v) return "—";
  return (
    (
      {
        medicine: () => find(d, "Medicines", v)?.name,
        location: () => find(d, "Locations", v)?.name,
        batch: () => find(d, "Batches", v)?.number,
      } as Record<string, () => string | undefined>
    )[f]?.() || (/^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).toLocaleString() : v)
  );
}
export function Detail({ d, r }: { d: Data; r: Row }) {
  return (
    <dl>
      {Object.keys(r).map((f) => (
        <div key={f}>
          <dt>{label(f)}</dt>
          <dd>{show(d, r, f)}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  let ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog aria-label={title} ref={ref} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Grid({
  d,
  rows,
  cols,
  open,
}: {
  d: Data;
  rows: Row[];
  cols: string;
  open?: (r: Row) => void;
}) {
  let [q, Q] = useState(""),
    [sort, S] = useState(""),
    [limit, L] = useState(20),
    [choice, C] = useState(""),
    [selected, R] = useState<Row>();
  let keys = cols.split(" "),
    filter =
      keys.find((x) =>
        ["status", "severity", "category", "source", "unit", "action"].includes(
          x,
        ),
      ) || keys[0];
  let list = rows.filter(
    (r) =>
      (!choice || r[filter] === choice) &&
      Object.keys(r).some((f) =>
        (show(d, r, f) + " " + r[f]).toLowerCase().includes(q.toLowerCase()),
      ),
  );
  if (sort) {
    let f = sort.replace("-", "");
    list.sort(
      (a, b) =>
        (sort.startsWith("-") ? -1 : 1) *
        (["time", "created", "since"].includes(f)
          ? a[f]
          : show(d, a, f)
        ).localeCompare(
          ["time", "created", "since"].includes(f) ? b[f] : show(d, b, f),
          undefined,
          { numeric: true },
        ),
    );
  }
  return (
    <section>
      <header>
        <label className="search">
          <Search />
          <input
            placeholder="Search records"
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter"
          value={choice}
          onChange={(e) => C(e.target.value)}
        >
          <option value="">All · {label(filter)}</option>
          {[...new Set(rows.map((r) => r[filter]).filter(Boolean))].map((v) => (
            <option key={v} value={v}>
              {show(d, { [filter]: v }, filter)}
            </option>
          ))}
        </select>
      </header>
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {keys.map((f) => (
                <th key={f}>
                  <button onClick={() => S(sort === f ? "-" + f : f)}>
                    {label(f)} <ArrowUpDown size={13} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.slice(0, limit).map((r, i) => (
              <tr
                key={i}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (open || R)(r);
                }}
                onClick={() => (open || R)(r)}
              >
                {keys.map((f) => (
                  <td key={f}>{show(d, r, f)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && (
        <p>
          No matching records. Clear filters, add records or run a simulation.
        </p>
      )}
      {list.length > limit && (
        <button onClick={() => L(limit + 50)}>Show more</button>
      )}
      {selected && (
        <Modal title="Record details" close={() => R(undefined)}>
          <Detail d={d} r={selected} />
        </Modal>
      )}
    </section>
  );
}
export function Inventory({ d, page: k, commit }: Props) {
  let [r, R] = useState<Row>(),
    [edit, E] = useState(false),
    [error, B] = useState("");
  function start(x: Row, edit = false) {
    B("");
    R(x);
    E(edit);
  }
  async function submit(remove = false) {
    try {
      if (
        remove &&
        !confirm("Delete this record? Historical events will remain.")
      )
        return;
      await commit(
        (remove ? "Delete " : r?.id ? "Update " : "Add ") +
          k +
          " " +
          JSON.stringify(r),
        (db) => {
          save(db, k, r!, remove);
        },
      );
      R(undefined);
    } catch (e) {
      B(String(e));
    }
  }
  return (
    <>
      <header>
        <p>{d[k].length} records · Select a row for details</p>
        <button
          className="primary"
          onClick={() =>
            start(
              k === "Settings"
                ? d.Settings[0]
                : k === "Batches"
                  ? { status: "Active", since: now() }
                  : { unit: "C" },
              true,
            )
          }
        >
          <Plus />
          {k === "Settings"
            ? "Configure rules"
            : "Add " +
              (
                {
                  Medicines: "medicine",
                  Batches: "batch",
                  Locations: "location",
                } as Row
              )[k]}
        </button>
      </header>
      {k === "Locations" && (
        <section>
          <h2>Monitoring health</h2>
          {d.Locations.map((x) => {
            let v = d.Readings.find((y) => y.location === x.id);
            return (
              <p key={x.id}>
                {x.name} ·{" "}
                {v
                  ? (Date.now() - Date.parse(v.time) >
                    +d.Settings[0].staleMinutes * 60000
                      ? "Stale"
                      : v.quality) +
                    " · " +
                    v.source +
                    " · " +
                    show(d, v, "time")
                  : "No data"}{" "}
                ·{" "}
                {
                  d.Alerts.filter(
                    (y) =>
                      y.location === x.id &&
                      y.incident &&
                      y.status !== "Resolved",
                  ).length
                }{" "}
                open incidents
              </p>
            );
          })}
        </section>
      )}
      <Grid
        d={d}
        rows={d[k]}
        cols={
          (
            {
              Medicines: "name category manufacturer min max unit id",
              Locations: "name code interval min max unit id",
              Batches: "number medicine location quantity expiry status",
              Settings:
                "lowStock expiryDays prolongedMinutes repeatCount severity",
            } as Row
          )[k]
        }
        open={(x) => start(x)}
      />
      {r && (
        <Modal title={r.name || r.number || k} close={() => R(undefined)}>
          {edit ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <div className="grid sm:grid-cols-2 gap-4">
                {fields[k].map((key) => {
                  let f = key.replace("?", ""),
                    ref =
                      f === "medicine"
                        ? d.Medicines
                        : f === "location"
                          ? d.Locations
                          : null;
                  let props = {
                    required: !key.includes("?"),
                    value: r[f] || "",
                    onChange: (e: { target: { value: string } }) =>
                      R({ ...r, [f]: e.target.value }),
                  };
                  return (
                    <label key={f}>
                      {label(f)}
                      {props.required ? " *" : ""}
                      {ref || options[f] ? (
                        <select
                          {...props}
                          disabled={!!r.id && f === "medicine"}
                        >
                          <option value="">Select</option>
                          {ref
                            ? ref.map((x) => (
                                <option key={x.id} value={x.id}>
                                  {x.name}
                                </option>
                              ))
                            : options[f].map((v) => (
                                <option key={v}>{v}</option>
                              ))}
                        </select>
                      ) : (
                        <input
                          {...props}
                          disabled={!!r.id && f === "since"}
                          type={
                            numeric.includes(f)
                              ? "number"
                              : ["expiry", "manufactured"].includes(f)
                                ? "date"
                                : "text"
                          }
                          step="any"
                        />
                      )}
                    </label>
                  );
                })}
              </div>
              <button className="primary">Save</button>
            </form>
          ) : (
            <>
              <Detail d={d} r={r} />
              <header>
                <button onClick={() => E(true)}>Edit</button>
                {k !== "Settings" && (
                  <button onClick={() => submit(true)}>Delete</button>
                )}
              </header>
              {k !== "Settings" &&
                ["Batches", "Alerts", "Readings"].map((t) => {
                  let rows = d[t].filter((x) =>
                    [
                      x.medicine,
                      x.location,
                      x.batch,
                      ...(x.batches || "").split(","),
                      ...(x.medicines || "").split(","),
                    ].includes(r.id),
                  );
                  return rows.length && t !== k ? (
                    <details key={t}>
                      <summary>
                        {t} ({rows.length})
                      </summary>
                      <Grid
                        d={d}
                        rows={rows}
                        cols={Object.keys(rows[0]).slice(0, 5).join(" ")}
                      />
                    </details>
                  ) : null;
                })}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
    </>
  );
}
