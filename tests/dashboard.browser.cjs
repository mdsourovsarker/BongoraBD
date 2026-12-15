const {
  spawn,
} = require("./python-runtime.cjs");
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const pathModule = require("node:path");

(async () => {
  const fixture = spawn(
    process.env.BONGORA_PYTHON || "python3",
    ["-B", __dirname + "/serve_test_fixture.py"],
  );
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
      fixture.on("error", reject);
      fixture.on("exit", (code) => {
        if (code) reject(Error("Dashboard fixture failed"));
      });
    });
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.BONGORA_CHROMIUM_PATH || undefined,
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    });
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = [];
    const insightRequests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/api/business/insights**", async (route) => {
      const url = new URL(route.request().url());
      const days = Number(url.searchParams.get("days"));
      insightRequests.push(days);
      const today = new Date().toISOString().slice(0, 10);
      const rangeStart = new Date(Date.now() - (days - 1) * 86400000)
        .toISOString()
        .slice(0, 10);
      const dates = Array.from({ length: 7 }, (_, index) =>
        new Date(Date.now() - (6 - index) * 86400000)
          .toISOString()
          .slice(0, 10),
      );
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          range: { days, from: rangeStart, to: today },
          summary: {
            sales_paisa: 1234500,
            orders: 12,
            average_order_paisa: 105000,
            collected_paisa: 980000,
            refunded_paisa: 15000,
            commission_paisa: 48000,
          },
          previous: { sales_paisa: 1000000, orders: 10 },
          series: dates.map((date, index) => ({
            date,
            sales_paisa: index * 25000,
            orders: index,
          })),
          pending_orders: 3,
          pending_orders_list: [
            {
              order_id: 82,
              order_date: today,
              statuses: "processing",
              pending_statuses: "processing",
              pending_item_count: 1,
              item_count: 1,
              sales_paisa: 55000,
            },
          ],
          low_stock_count: 2,
          low_stock: [
            { product_id: 1, name: "Synthetic shirt", stock: 4, sku: "" },
            { product_id: 1, name: "Synthetic shirt", stock: 3, sku: "TEST-M" },
          ],
          balance: { available_paisa: 650000 },
          top_products: [
            { product_name: "Synthetic shirt", sales_paisa: 250000 },
          ],
          top_categories: [
            { category: "Fashion", sales_paisa: 350000 },
          ],
          recent_orders: [
            {
              order_id: 81,
              created_at: today + "T08:00:00+00:00",
              statuses: "processing",
              item_count: 2,
              sales_paisa: 180000,
            },
          ],
        }),
      });
    });
    await page.route("**/api/experience/inbox", (route) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          conversations: [
            {
              channel: "chat",
              id: 17,
              unread: 2,
              subject: "Synthetic store",
              owner_name: "Synthetic customer",
              preview: "Please help with this product",
              updated_at: new Date().toISOString(),
            },
          ],
        }),
      }),
    );

    async function signInAs(userId) {
      await context.clearCookies();
      await context.addCookies([
        {
          name: "bongora_session",
          value: data.cookies[userId].split("=")[1],
          url: data.base,
        },
      ]);
    }

    for (const [userId, path, mode] of [
      [3, "/admin.html", "admin"],
      [2, "/seller.html", "seller"],
    ]) {
      await signInAs(userId);
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.goto(data.base + path, { waitUntil: "domcontentloaded" });
        await page.locator("#priority-messages").waitFor();
        await page.locator("#stats .stat").first().waitFor({ state: "attached" });
        await page.locator(".theme-toggle").waitFor();
        if (
          process.env.BONGORA_QA_SCREENSHOT_DIR &&
          (width === 390 || width === 1440)
        )
          await page.screenshot({
            path: pathModule.join(
              process.env.BONGORA_QA_SCREENSHOT_DIR,
              `${mode}-${width}.png`,
            ),
            fullPage: true,
          });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          `${mode} dashboard horizontal overflow at ${width}px`,
        );
        assert.equal(await page.locator("#stats .stat").count(), 4);
        assert(
          await page
            .locator(".dashboard-kpi-rail")
            .getByText("৳12,345.00")
            .count(),
          "sales KPI should use the verified BDT value",
        );
        assert.equal(await page.locator(".category-chart svg").count(), 1);
        assert.equal(await page.locator(".sales-bar").count(), 7);
        assert.equal(await page.locator(".ranked-list li").count(), 1);
        assert.equal(await page.locator(".recent-orders-table tbody tr").count(), 1);
        assert.equal(await page.locator(".pending-order-row").count(), 1);
        assert(
          await page
            .locator(".pending-order-row")
            .getByText("processing")
            .count(),
          "pending order panel should identify the pending status",
        );
        assert(
          await page
            .locator(".pending-order-row")
            .getByText("1 item", { exact: true })
            .count(),
          "pending order panel should show the item count",
        );
        assert.equal(
          await page.locator(".priority-work-row[data-open-view]").count(),
          mode === "admin" ? 4 : 3,
        );
        assert.equal(await page.locator(".priority-message").count(), 1);
        assert.match(
          await page.locator(".priority-message").getAttribute("href"),
          /conversation=chat%3A17/,
        );
        assert.equal(await page.locator("#message-count").textContent(), "2");
        assert.equal(
          await page.locator("#message-sound").getAttribute("aria-pressed"),
          "false",
        );
        assert.equal(
          await page.locator(".sales-bar").first().evaluate((element) =>
            getComputedStyle(element).animationDuration,
          ),
          "0s",
          "reduced motion should remove chart animation",
        );
        assert.match(
          await page.locator(".sales-bar").last().evaluate((element) =>
            getComputedStyle(element).transform,
          ),
          /matrix\(1, 0, 0, 1, 0, 0\)/,
          "reduced-motion charts should still show complete data",
        );
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.locator("#dashboard-range").selectOption("7");
        await page.waitForFunction(() =>
          document.querySelector("#dashboard-range").value === "7",
        );
        assert.equal(
          await page.locator(".sales-bar").last().evaluate((element) =>
            getComputedStyle(element).animationName,
          ),
          "grow-sales",
          "sales bars should animate for users who allow motion",
        );
        assert.equal(insightRequests.at(-1), 7);
        const downloadPromise = page.waitForEvent("download");
        await page.getByRole("button", { name: "Export CSV" }).click();
        const download = await downloadPromise;
        assert.match(download.suggestedFilename(), /^bongorabd-dashboard-.*\.csv$/);
        const csv = await readFile(await download.path(), "utf8");
        assert.match(csv, /Bangladesh date,Net merchandise sales \(BDT paisa\),Orders/);
        assert.match(csv, /,150000,6/);
        await page.locator("#dashboard-range").focus();
        assert.equal(
          await page.locator("#dashboard-range").evaluate(
            (element) => getComputedStyle(element).outlineWidth,
          ),
          "3px",
          "date filter should show keyboard focus",
        );
        if (width === 390 && mode === "admin") {
          await page.locator(".theme-toggle").click();
          assert.equal(
            await page.locator("html").getAttribute("data-theme"),
            "dark",
          );
          assert.equal(
            await page.evaluate(() => localStorage.getItem("bongora-theme")),
            "dark",
          );
          await page.locator(".theme-toggle").click();
          assert.equal(
            await page.locator("html").getAttribute("data-theme"),
            "light",
          );
          await page.reload({ waitUntil: "domcontentloaded" });
          assert.equal(
            await page.locator("html").getAttribute("data-theme"),
            "light",
            "saved light theme should persist after reload",
          );
        }
        await page.locator("#dashboard-range").waitFor();
        await page.locator("#dashboard-range").focus();
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.keyboard.press("End");
        await page.waitForFunction(
          () => document.querySelector("#dashboard-range").value === "90",
        );
        assert.equal(insightRequests.at(-1), 90);
        await page.evaluate(() => (document.documentElement.dir = "rtl"));
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          `${mode} dashboard horizontal overflow in RTL at ${width}px`,
        );
        await page.evaluate(() => (document.documentElement.dir = "ltr"));
        const navViews = await page
          .locator(".sidebar [data-view]")
          .evaluateAll((buttons) => buttons.map((button) => button.dataset.view));
        assert(navViews.includes("orders"));
        assert(navViews.includes("pending"));
        if (mode === "admin") {
          assert(
            await page.locator('.sidebar a[href="/inquiries.html"]').count(),
          );
          assert(await page.locator('.sidebar a[href="/finance.html"]').count());
        } else {
          assert(
            await page.locator('a[href="/api/seller/inventory.csv"]').count(),
          );
          assert(
            await page.locator('a[href="/advanced-product.html"]').count(),
          );
        }
        await page.locator(".priority-work-row[data-open-view=approved]").first().click();
        await page.waitForFunction(
          () =>
            document.querySelector("#section-title").textContent ===
            "Approved Products",
        );
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS: Admin/Seller dashboard KPIs, chart, unread-message routing, silent-by-default sound, date filter, CSV export, reduced motion and 390/768/1440px layouts",
    );
  } finally {
    if (browser) await browser.close();
    fixture.stdin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
