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
      let buffer = "";
      fixture.stdout.on("data", (chunk) => {
        buffer += chunk;
        try {
          resolve(JSON.parse(buffer.split("\n")[0]));
        } catch {}
      });
      fixture.on("error", reject);
      fixture.on("exit", (code) => {
        if (code) reject(Error("Fixture failed"));
      });
    });
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.BONGORA_CHROMIUM_PATH || undefined,
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    });
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));

    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const response = await page.goto(data.base + "/missing-page-for-browser-test", {
        waitUntil: "domcontentloaded",
      });
      assert.equal(response.status(), 404);
      assert.equal(await page.title(), "Page not found | BongoraBD");
      assert.equal(
        await page.locator('meta[name="robots"]').getAttribute("content"),
        "noindex,nofollow",
      );
      assert.equal(await page.locator("h1").textContent(), "This page wandered off.");
      assert.equal(await page.locator('link[href="/404.css"]').count(), 1);
      assert.notEqual(
        await page.locator(".not-found-card").evaluate((element) => getComputedStyle(element).borderRadius),
        "0px",
      );
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        "404 page overflows at " + width,
      );
    }

    const questions = {
      en: "How do I place an order?",
      bn: "কীভাবে অর্ডার করব?",
      hi: "ऑर्डर कैसे करें?",
      ar: "كيف أقدّم طلباً؟",
    };
    const titles = {
      en: "This page wandered off.",
      bn: "এই পৃষ্ঠাটি খুঁজে পাওয়া যায়নি",
      hi: "यह पृष्ठ नहीं मिला",
      ar: "لم يتم العثور على هذه الصفحة",
    };
    await page.setViewportSize({ width: 390, height: 844 });
    for (const code of ["en", "bn", "hi", "ar"]) {
      await page.goto(data.base + "/missing-page-for-browser-test", {
        waitUntil: "domcontentloaded",
      });
      if (code === "bn") {
        await page.locator(".language-picker summary").focus();
        await page.keyboard.press("Enter");
        await page.locator(".language-picker [data-language=bn]").focus();
        await page.keyboard.press("Enter");
      } else {
        await page.locator(".language-picker summary").click();
        await page.locator(".language-picker [data-language=" + code + "]").click();
      }
      await page.waitForFunction(
        (language) => document.documentElement.lang === language,
        code,
      );

      await page.setViewportSize({ width: 390, height: 844 });
      const response = await page.goto(
        data.base + "/missing-page-for-browser-test",
        { waitUntil: "domcontentloaded" },
      );
      assert.equal(response.status(), 404);
      await page.waitForFunction(
        (title) => document.querySelector("h1").textContent.trim() === title,
        titles[code],
      );
      assert.equal(await page.locator("html").getAttribute("dir"), code === "ar" ? "rtl" : "ltr");
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        "localized 404 page overflows in " + code,
      );

      await page.goto(data.base + "/info.html?topic=faq", {
        waitUntil: "domcontentloaded",
      });
      await page.waitForFunction(
        (question) =>
          document.querySelector(".faq-item summary")?.textContent.trim() === question,
        questions[code],
      );
      assert.equal(await page.locator(".faq-item").count(), 4);
    }

    assert.deepEqual(errors, []);
    console.log(
      "PASS: branded 404 status, responsive layout, four localized FAQs, and RTL without page errors",
    );
  } finally {
    if (browser) await browser.close();
    fixture.stdin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
