const { spawn } = require("./python-runtime.cjs");
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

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
        if (code) reject(Error("Inquiry browser fixture failed"));
      });
    });
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.BONGORA_CHROMIUM_PATH || undefined,
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    await context.addCookies([
      {
        name: "bongora_session",
        value: data.cookies["3"].split("=")[1],
        url: data.base,
      },
    ]);
    const page = await context.newPage();
    const errors = [];
    const requests = [];
    page.on("console", (message) => {
      if (message.type() === "error") console.error("Browser:", message.text());
    });
    page.on("requestfailed", (request) =>
      console.error("Request failed:", request.url(), request.failure()?.errorText),
    );
    let currentStatus = "new";
    const record = () => ({
      id: 8,
      conversation_id: 12,
      customer_id: 1,
      customer_name: '<img src=x onerror="window.pwned=true">',
      product_id: null,
      product_name: null,
      order_item_id: null,
      store_id: null,
      store_name: null,
      recipient: "admin",
      status: currentStatus,
      created_at: "2026-11-22T10:00:00+00:00",
      updated_at: "2026-11-22T10:05:00+00:00",
      summary_preview: "<script>window.pwned=true</script>",
      handoff_summary: "<script>window.pwned=true</script>",
    });
    await page.route("**/api/experience/inquiries*", async (route) => {
      const url = new URL(route.request().url());
      requests.push({ method: "GET", search: url.searchParams.get("q") || "" });
      if (url.searchParams.has("id")) {
        await route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({
            viewer_role: "admin",
            inquiry: record(),
          }),
        });
        return;
      }
      const q = url.searchParams.get("q") || "";
      const inquiries = q === "no-match" ? [] : [record()];
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          viewer_role: "admin",
          total: inquiries.length,
          inquiries,
        }),
      });
    });
    await page.route("**/api/experience/inquiry-status", async (route) => {
      const payload = route.request().postDataJSON();
      requests.push({ method: "POST", payload });
      currentStatus = payload.status;
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          inquiry_id: payload.inquiry_id,
          status: currentStatus,
        }),
      });
    });
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto(data.base + "/inquiries.html", {
      waitUntil: "domcontentloaded",
    });
    await page.locator("#inquiry-list [data-inquiry-id='8']").waitFor();
    await page.locator("#inquiry-messages").getByText(
      "<script>window.pwned=true</script>",
      { exact: true },
    ).waitFor();
    assert.equal(await page.locator("#inquiry-list img").count(), 0);
    assert.equal(await page.locator("#inquiry-messages script").count(), 0);
    assert.equal(await page.evaluate(() => window.pwned), undefined);
    assert.equal(
      await page.locator("[data-inquiry-conversation]").getAttribute("href"),
      "/chat.html?conversation=chat%3A12",
    );

    await page.locator("#inquiry-filters [name=q]").fill("no-match");
    await page.locator("#inquiry-filters").getByRole("button", {
      name: "Search",
    }).click();
    await page.getByText("No inquiries match these filters.").waitFor();
    assert.equal(await page.locator("#inquiry-detail").isHidden(), true);
    await page.locator("#inquiry-filters [name=q]").fill("customer");
    await page.locator("#inquiry-filters").getByRole("button", {
      name: "Search",
    }).click();
    await page.locator("#inquiry-list [data-inquiry-id='8']").waitFor();

    await page.locator("#inquiry-status-select").selectOption("resolved");
    await page.locator("#inquiry-status-form").getByRole("button", {
      name: "Save status",
    }).click();
    await page.getByText("Inquiry status updated.").waitFor();
    assert(
      requests.some(
        (request) =>
          request.method === "POST" &&
          request.payload.inquiry_id === 8 &&
          request.payload.status === "resolved",
      ),
    );

    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "Inquiry page overflows at " + width + "px",
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS: inquiry rendering, search, status updates, safe text rendering, conversation link, and 390/768/1440px layouts",
    );
  } finally {
    if (browser) await browser.close();
    fixture.stdin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
