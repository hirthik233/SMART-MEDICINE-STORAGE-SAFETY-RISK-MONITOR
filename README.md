# Smart Medicine Storage Safety Risk Monitor

MediGuard is a local academic demonstration. All starting data, including product rules, is synthetic. It has no sensor connection, secure identity system, shared backend, SMS or email. Do not enter confidential records. Indicators cannot establish medicine stability. Consult official product information and the responsible pharmacist.

![Dashboard](docs/Dashboard.png)

## Run on Windows

Use Node 24 (tested 24.16.0), npm 11 and a current browser with IndexedDB. In PowerShell from the project directory run

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the local address printed by Vite. If dependencies are already installed, just run the second command. The Windows shortcut script **Start Monitor.cmd** also starts Vite and opens the app. Stop it with Ctrl+C.

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd run browser
npm.cmd run preview
```

The browser test needs installed Microsoft Edge and a prior build. It starts its own Vite preview and isolated browser profile, then updates docs screenshots. No separate lint configuration. Format with the installed Prettier CLI.

## Implementation

- src/App.tsx and main.tsx provide hash navigation, local demo mode, health checks and the shell.
- src/model.ts and repository.ts contain validation, synthetic inventory, occupancy changes and transactional storage. Dexie schema version 1 stores one workspace object with primary key id=1. Arrays model the logical tables shown in [the diagrams](docs/Design.md). Each edit and audit entry commits in one read/write transaction.
- src/components.tsx provides searchable sortable tables, detail dialogs and inventory forms. Delete or transfer dependent batches before deleting a parent. Batch moves close the old occupancy interval and begin a new interval at save time.
- src/monitor.ts and Simulation.tsx implement the scenario runner, sample history and import checks. The starting dataset has 12 medicines, 18 batches, four locations and 196 readings. Start samples while the simulation screen stays open. Stop before closing the tab. Reset clears scenario controls and preserves history. What if generates a separate session over the preceding 1–1440 minutes.
- src/risk.ts evaluates product and location rules independently, so one event can have multiple review records. Alerts with an incident flag double as incident records. Dashboard.tsx renders trends, investigation records, severity and statistical comparisons. See [decision rules](docs/Design.md).
- src/ReportPage.tsx and reports.ts generate exports using the dataset, UTC dates and source selectors. The table search only narrows the preview. Use Print / Save PDF and select the browser PDF destination. A report audit entry records the request, not confirmation of a saved file.

## Import and backup

Choose Import & export, select the dataset, then download its CSV header template. Use UTF-8, retain every header, and leave optional cells blank. Enter internal IDs from the location and medicine tables. Use C or F, numeric relative humidity (0–100), lux, ISO timestamp with time zone, and YYYY-MM-DD dates. Batch status is Active, Held or Removed. Use an ISO occupancy start with timezone. Supply verified product rules and a reference. Imports add records, never update matching rows. Fix all errors before importing. New uploaded readings must follow the latest upload per location. Use the error CSV for corrections.

Backup workspace JSON archives all logical tables and their identifiers. Keep a copy before clearing site data. No one-click JSON restore. To rebuild manually, import records using the templates in location, medicine, batch and reading order, remapping IDs. This cannot recreate original audit events. Changing host, port, browser or profile opens separate storage.

## Verification and limits

On Windows, dependency installation, Vite dev startup, TypeScript, six Node tests, production build and the production preview test passed. Edge checked all 14 routes, medicine CRUD and reload, scenario controls, alert review, reading import, CSV download, PDF rendering and 390px dashboard width. The final run detected no browser console errors or uncaught page errors. No external deployment, hardware, multi-user security, large-volume benchmark, clinical validation or independent accessibility audit was performed.

This single-workspace design loads the full dataset, so use modest demonstration runs in one tab. The simulator and reminders require an open app. Abrupt tab closure can leave an old session labelled Running. Imports use the current rule definitions and recorded occupancy, not reconstructed historical rule versions. Deleted references may appear as IDs. The chart shows at most 150 samples from the latest matching session. An upload is not verified sensor evidence. Alert review is local and the audit trail is editable by someone with browser storage access. The separate Special Innovation Feature remains undefined.

## Build and deployment recovery

Use the committed lockfile. Windows Application Control blocked the native Rollup binary here. The project pins the WebAssembly distribution under the rollup alias and uses Tailwind 3 through PostCSS. Keep the override. If the native error returns, check npm.cmd ls rollup and reinstall with npm.cmd ci. If registry lookup fails, restore permitted network access before retrying. On a busy port, use the displayed URL and remember the storage origin changes.

Run npm.cmd run build and serve the contents of dist through a static HTTP host. Hash routes and relative assets support subdirectories. Do not open index.html directly. If the page is blank, inspect the console and asset paths and verify the same dist folder locally using preview. For storage errors, check site permissions and free space, preserve the existing profile and test a fresh profile before considering any reset. Keep source and lockfile separate from the deployed assets.

[Demonstration and academic outline](docs/Submission.md) · [Simulation](docs/Simulation.png) · [Alerts](docs/Alerts.png) · [Mobile](docs/Mobile.png)

