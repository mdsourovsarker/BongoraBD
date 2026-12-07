"use strict";
const { spawn } = require("./python-runtime.cjs");
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const fixture = spawn("python3", [
    "-B",
    "-u",
    __dirname + "/serve_test_fixture.py",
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
      fixture.on("error", reject);
      fixture.on("exit", (code) => reject(Error("Fixture exited: " + code)));
    });
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.BONGORA_CHROMIUM_PATH,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(data.base + "/");
    const skip = page.locator(".b-skip-link");
    assert.equal(await skip.textContent(), "মূল কনটেন্টে যান");
    await page.keyboard.press("Tab");
    assert.equal(
      await page.evaluate(() =>
        document.activeElement?.classList.contains("b-skip-link"),
      ),
      true,
    );
    await page.keyboard.press("Enter");
    assert.equal(
      await page.evaluate(() => document.activeElement === document.querySelector("main")),
      true,
    );
    await page.evaluate(() => window.BongoraI18n.setLanguage("ar"));
    await page.waitForFunction(
      () =>
        document.querySelector(".b-skip-link")?.textContent ===
        "انتقل إلى المحتوى الرئيسي",
    );
    const search = page.locator("#searchInput");
    await search.focus();
    const searchFocus = await search.evaluate((element) => ({
      visible: element.matches(":focus-visible"),
      outlineStyle: getComputedStyle(element).outlineStyle,
      outlineWidth: getComputedStyle(element).outlineWidth,
    }));
    assert.deepEqual(searchFocus, {
      visible: true,
      outlineStyle: "solid",
      outlineWidth: "3px",
    });

    await page.evaluate(() => {
      const card = document.createElement("button");
      card.className = "cms-card";
      card.type = "button";
      card.id = "focus-card-test";
      document.body.append(card);
    });
    const card = page.locator("#focus-card-test");
    await card.focus();
    const cardFocus = await card.evaluate((element) => ({
      visible: element.matches(":focus-visible"),
      outlineStyle: getComputedStyle(element).outlineStyle,
      outlineWidth: getComputedStyle(element).outlineWidth,
    }));
    assert.deepEqual(cardFocus, {
      visible: true,
      outlineStyle: "solid",
      outlineWidth: "3px",
    });
    assert.deepEqual(errors, []);
    console.log(
      "PASS: homepage search and CMS card show visible 3px keyboard focus indicators",
    );
  } finally {
    await browser?.close();
    fixture.stdin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
