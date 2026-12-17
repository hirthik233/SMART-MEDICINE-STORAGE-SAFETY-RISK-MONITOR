import { useState } from "react";
import { save, uid, now, type Row } from "./model";
import { preview, columns, csv } from "./monitor";
import { ingest, disclaimer } from "./risk";
import { kinds, uniform, report } from "./reports";
import { Grid, Detail, type Props } from "./components";
function download(name: string, content: string) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], {
      type: name.endsWith("csv")
        ? "text/csv;charset=utf-8"
        : "application/json",
    }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export default function Reports({ d, page, commit }: Props) {
  let transfer = page === "Transfer";
  let [k, K] = useState(transfer ? "Readings" : "Medicines"),
    [file, F] = useState(""),
    [msg, M] = useState(""),
    [from, A] = useState(""),
    [to, B] = useState(""),
    [src, S] = useState("");
  let rows = report(d, k, from, to, src),
    { errors, valid } = file ? preview(d, k, file) : { errors: [], valid: [] };
  async function act(action: string) {
    try {
      await commit(action + " " + k, (db) => {
        if (action === "Import") {
          let check = preview(db, k, file);
          if (check.errors.length) throw Error(check.errors[0].error);
          for (let r of check.valid)
            if (k === "Readings") ingest(db, r);
            else save(db, k, r);
          db.Imports.unshift({
            id: check.valid[0].session || uid(),
            time: now(),
            kind: k,
            rows: String(check.valid.length),
          });
        }
      });
      if (action === "Import") {
        F("");
        M("Imported " + valid.length + " records");
      }
      if (action === "Backup")
        download("monitor.json", JSON.stringify({ version: 1, data: d }));
      if (action === "CSV") download(k + ".csv", csv(uniform(rows)));
      if (action === "Print") window.print();
    } catch (e) {
      M(String(e));
    }
  }
  return (
    <>
      <section className="controls">
        <header>
          <label>
            Dataset
            <select
              value={k}
              onChange={(e) => {
                K(e.target.value);
                F("");
                M("");
              }}
            >
              {kinds.slice(0, transfer ? 4 : undefined).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {!transfer && (
            <>
              <label>
                From (UTC)
                <input
                  type="date"
                  value={from}
                  onChange={(e) => A(e.target.value)}
                />
              </label>
              <label>
                Through (UTC)
                <input
                  type="date"
                  value={to}
                  min={from}
                  onChange={(e) => B(e.target.value)}
                />
              </label>
              <label>
                Source
                <select value={src} onChange={(e) => S(e.target.value)}>
                  <option value="">All</option>
                  {["Local", "Simulated", "Uploaded", "Inventory"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            </>
          )}
        </header>
        <header>
          <button
            className="primary"
            disabled={!rows.length}
            onClick={() => act("CSV")}
          >
            Export CSV ({rows.length})
          </button>
          {transfer ? (
            <button onClick={() => act("Backup")}>Backup workspace JSON</button>
          ) : (
            <button disabled={!rows.length} onClick={() => act("Print")}>
              Print / Save PDF
            </button>
          )}
        </header>
        {transfer && (
          <>
            <h2>Import CSV</h2>
            <p>
              Use IDs from inventory tables and ISO timestamps with zone.
              Readings must follow previous uploads. Optional values may be
              blank. Up to 1 MB.
            </p>
            <button
              onClick={() =>
                download(k + "-template.csv", columns(k).join(",") + "\r\n")
              }
            >
              Download template
            </button>
            <label>
              Choose CSV
              <input
                key={k}
                type="file"
                accept=".csv"
                onChange={async (e) => {
                  let f = e.target.files?.[0];
                  F("");
                  M("");
                  e.target.value = "";
                  if (!f) return;
                  try {
                    if (!/\.csv$/i.test(f.name) || !f.size || f.size > 1000000)
                      throw Error("Select a nonempty CSV up to 1 MB");
                    F(await f.text());
                  } catch (e) {
                    M(String(e));
                  }
                }}
              />
            </label>
            {file && (
              <>
                <p>
                  {valid.length} valid · {errors.length} errors
                </p>
                {!!errors.length && (
                  <>
                    <button onClick={() => download("errors.csv", csv(errors))}>
                      Download errors
                    </button>
                    <Grid rows={errors} d={d} cols="row error" />
                  </>
                )}
                <button
                  className="primary"
                  disabled={!valid.length || !!errors.length}
                  onClick={() => act("Import")}
                >
                  Import records
                </button>
                <Grid d={d} rows={valid} cols={columns(k).join(" ")} />
              </>
            )}
          </>
        )}
        <p role="status">{msg}</p>
        <p>{disclaimer}</p>
      </section>
      <div className="controls">
        {transfer ? (
          <>
            <h2>Import history</h2>
            <Grid d={d} rows={d.Imports} cols="time kind rows id" />
          </>
        ) : (
          <>
            <h2>
              Preview · Exports include all {rows.length} records matching the
              filters above
            </h2>
            <Grid
              key={k}
              d={d}
              rows={rows}
              cols={Object.keys(rows[0] || { id: "" })
                .filter(
                  (x) =>
                    ![
                      "generated",
                      "period",
                      "limitations",
                      "disclaimer",
                    ].includes(x),
                )
                .slice(0, 9)
                .join(" ")}
            />
          </>
        )}
      </div>
      {!transfer && (
        <div className="printout">
          <h2>{k} · MediGuard</h2>
          {rows.map((r, i) => (
            <Detail key={i} d={d} r={r} />
          ))}
        </div>
      )}
    </>
  );
}
