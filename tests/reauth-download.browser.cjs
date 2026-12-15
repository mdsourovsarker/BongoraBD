"use strict";
const { spawn } = require("./python-runtime.cjs");
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const fixture = spawn("python3", [
    "-B",
    "-u",
    __dirname + "/serve_completion_fixture.py",
  ]);
  let browser;
  try {
    const data = await new Promise((resolve, reject) => {
      let output = "";
      fixture.stdout.on("data", (chunk) => {
        output += chunk;
        try {
          resolve(JSON.parse(output.split("\n")[0]));
        } catch {}
      });
      fixture.on("exit", (code) => reject(Error("Fixture exited: " + code)));
    });
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.BONGORA_CHROMIUM_PATH,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await context.addCookies([
      {
        name: "bongora_session",
        value: data.cookies[3].split("=")[1],
        url: data.base,
      },
    ]);
    await page.goto(data.base + "/profile.html");
    await page.evaluate(() => {
      const link = document.createElement("a");
      link.id = "sensitive-export";
      link.href = "/api/pro/export?kind=orders";
      link.textContent = "Download orders";
      document.body.append(link);
    });
    const downloadEvent = page.waitForEvent("download");
    await page.locator("#sensitive-export").click();
    await page.locator(".reauth-dialog").waitFor();
    await page.locator('.reauth-dialog input[type="password"]').fill(
      "test-password-12345",
    );
    await page.getByRole("button", { name: "Confirm identity" }).click();
    const download = await downloadEvent;
    assert.equal(download.suggestedFilename(), "bongorabd-orders.csv");
    await page.evaluate(() => {
      for (const [id, href] of [
        ["backup-export", "/api/admin/backup"],
        [
          "statement-export",
          "/api/business/statement?store=1&format=pdf",
        ],
      ]) {
        const link = document.createElement("a");
        link.id = id;
        link.href = href;
        link.textContent = id;
        document.body.append(link);
      }
    });
    const backupEvent = page.waitForEvent("download");
    await page.locator("#backup-export").click();
    assert.equal((await backupEvent).suggestedFilename(), "BongoraBD_Backup.zip");
    const statementEvent = page.waitForEvent("download");
    await page.locator("#statement-export").click();
    assert.equal(
      (await statementEvent).suggestedFilename(),
      "commission-store-1.pdf",
    );
    await context.addCookies([
      {
        name: "bongora_session",
        value: data.cookies[2].split("=")[1],
        url: data.base,
      },
    ]);
    await page.evaluate(() => {
      const link = document.createElement("a");
      link.id = "inventory-export";
      link.href = "/api/seller/inventory.csv";
      link.textContent = "Download inventory";
      document.body.append(link);
    });
    const inventoryEvent = page.waitForEvent("download");
    await page.locator("#inventory-export").click();
    assert.equal(
      (await inventoryEvent).suggestedFilename(),
      "bongorabd_inventory.csv",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS: recent-auth checks and download retry cover orders, backup ZIP, statement PDF, and seller inventory CSV",
    );
  } finally {
    await browser?.close();
    fixture.stdin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
