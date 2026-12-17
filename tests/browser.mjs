import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
let s = await preview({ preview: { host: "127.0.0.1", port: 5180 } });
let b = await chromium.launch({ channel: "msedge" });
try {
  let p = await b.newPage({ viewport: { width: 1440, height: 960 } });
  p.setDefaultTimeout(4500);
  let errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  let url = s.resolvedUrls.local[0],
    click = (t) => p.getByText(t, { exact: true }).first().click();
  await p.goto(url + "#/Medicines");
  await click("Paracetamol");
  await click("Edit");
  await p.locator("dialog input").first().fill("Example");
  await click("Save");
  await p.locator("dialog").waitFor({ state: "hidden" });
  await p.reload();
  await click("Example");
  await p.keyboard.press("Escape");
  await click("Add medicine");
  let dialog = p.locator("dialog");
  for (let [f, v] of Object.entries({
    "Name *": "QA Sample",
    "Category *": "Tablet",
    "Manufacturer *": "Test",
    "Instructions *": "Demo",
    "Minimum ° *": "5",
    "Maximum ° *": "15",
    "Requirements source *": "Synthetic",
  }))
    await dialog.getByLabel(f, { exact: true }).fill(v);
  await click("Save");
  await click("QA Sample");
  p.once("dialog", (x) => x.accept());
  await click("Delete");
  await p.getByText("QA Sample", { exact: true }).waitFor({ state: "hidden" });

  for (let page of ["Dashboard", "Simulation", "Alerts"]) {
    await p.goto(url + "#/" + page);
    await p.waitForTimeout(700);
    await p.screenshot({ path: "docs/" + page + ".png" });
    if (page === "Simulation") {
      await p.getByLabel("Scenario").selectOption("Temperature increase");
      await click("Start");
      await click("Pause");
      await click("Resume");
      await click("Stop");
      await click("What if");
      await p.locator("tbody tr").first().waitFor();
    }
  }
  await p.locator("tbody tr").first().click();
  await p.locator("textarea").fill("Checking");
  await click("Save review");
  await p.locator("dialog").waitFor({ state: "hidden" });
  for (let j = 0; j < 14; j++) {
    await p.locator("aside a").nth(j).click();
    await p.locator("main h1").waitFor();
    await p.waitForTimeout(150);
    assert.ok(
      (await p.locator("main section").count()) ||
        (await p.locator("main table").count()),
    );
  }
  await p.goto(url + "#/Locations");
  let loc = await p
    .locator("tbody tr")
    .first()
    .locator("td")
    .last()
    .innerText();
  await p.goto(url + "#/Transfer");
  let file = p.locator("input[type=file]");
  await file.setInputFiles({
    name: "records.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "time,location,temperature,unit,humidity,light\n" +
        new Date().toISOString() +
        "," +
        loc +
        ",32,C,50,30",
    ),
  });
  await click("Import records");
  await p.getByText("Imported 1 records").waitFor();
  await p.goto(url + "#/Reports");
  let download = p.waitForEvent("download");
  await p.getByRole("button", { name: /Export CSV/ }).click();
  assert.equal((await download).suggestedFilename(), "Medicines.csv");
  let pdf = await p.pdf({ format: "A4" });
  assert.ok(pdf.length > 1000);
  await p.goto(url + "#/Dashboard");
  await p.mouse.move(0, 0);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(600);
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= 390),
  );
  await p.screenshot({ path: "docs/Mobile.png" });
  assert.deepEqual(errors, []);
  console.log(
    "All 14 routes, medicine CRUD, persistence, simulation controls, alert review, CSV upload/download, print rendering and mobile width passed",
  );
} finally {
  await b.close();
  await s.close();
}
