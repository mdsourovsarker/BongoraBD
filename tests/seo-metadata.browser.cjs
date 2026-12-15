"use strict";

const { spawn } = require("./python-runtime.cjs");
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

function assertSameUrl(actual, expected) {
  const actualUrl = new URL(actual);
  const expectedUrl = new URL(expected);
  assert.equal(actualUrl.origin, expectedUrl.origin);
  assert.equal(actualUrl.pathname, expectedUrl.pathname);
  assert.deepEqual(
    [...actualUrl.searchParams.entries()],
    [...expectedUrl.searchParams.entries()],
  );
}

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
      fixture.on("exit", (code) => {
        if (code) reject(Error("Fixture exited " + code));
      });
    });

    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.BONGORA_CHROMIUM_PATH || undefined,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage();

    async function checkPublicPage(path, canonicalPath) {
      const response = await page.goto(data.base + path);
      assert.equal(response.status(), 200, "page loads: " + path);
      await page.locator("main h1").first().waitFor();

      const metadata = await page.evaluate(() => {
        const content = (selector) => {
          const nodes = [...document.head.querySelectorAll(selector)];
          return {
            count: nodes.length,
            value:
              nodes[0]?.getAttribute("content") ||
              nodes[0]?.getAttribute("href") ||
              null,
          };
        };
        return {
          title: document.title,
          description: content('meta[name="description"]'),
          robots: content('meta[name="robots"]'),
          canonical: content('link[rel="canonical"]'),
          ogType: content('meta[property="og:type"]'),
          ogSite: content('meta[property="og:site_name"]'),
          ogLocale: content('meta[property="og:locale"]'),
          ogTitle: content('meta[property="og:title"]'),
          ogDescription: content('meta[property="og:description"]'),
          ogUrl: content('meta[property="og:url"]'),
          twitterCard: content('meta[name="twitter:card"]'),
          twitterTitle: content('meta[name="twitter:title"]'),
          twitterDescription: content('meta[name="twitter:description"]'),
        };
      });

      for (const [key, tag] of Object.entries(metadata)) {
        if (key === "title") continue;
        assert.equal(tag.count, 1, "one " + key + " tag: " + path);
      }
      assert(metadata.title.length > 10, "descriptive title: " + path);
      assert(metadata.description.value.length > 20, "descriptive summary: " + path);
      assert.equal(metadata.robots.value, "index,follow", "indexable: " + path);
      assertSameUrl(metadata.canonical.value, data.base + canonicalPath);
      assert.equal(metadata.ogSite.value, "BongoraBD");
      assert.equal(metadata.ogLocale.value, "bn_BD");
      assert.equal(metadata.ogTitle.value, metadata.title);
      assert.equal(metadata.ogDescription.value, metadata.description.value);
      assertSameUrl(metadata.ogUrl.value, metadata.canonical.value);
      assert(metadata.ogType.value);
      assert(metadata.twitterCard.value);
      assert.equal(metadata.twitterTitle.value, metadata.title);
      assert.equal(metadata.twitterDescription.value, metadata.description.value);
    }

    await checkPublicPage("/", "/");
    await checkPublicPage("/products.html", "/products.html");
    await checkPublicPage("/category.html", "/category.html");
    await checkPublicPage(
      "/category.html?cat=Fashion%20%26%20Clothing",
      "/category.html?cat=Fashion%20%26%20Clothing",
    );
    await checkPublicPage("/p/1/test-shirt", "/p/1/test-shirt");
    await checkPublicPage("/store.html?id=1", "/store.html?id=1");
    await checkPublicPage("/info.html?topic=about", "/info.html?topic=about");
    await checkPublicPage("/journal.html", "/journal.html");

    const signIn = await page.goto(data.base + "/signin.html");
    assert.equal(signIn.status(), 200);
    assert.equal(
      await page.locator('meta[name="robots"]').getAttribute("content"),
      "noindex,nofollow",
    );
    assert.equal(await page.locator('link[rel="canonical"]').count(), 0);

    const robots = await page.request.get(data.base + "/robots.txt");
    assert.equal(robots.status(), 200);
    assert(
      (await robots.text()).includes("Sitemap: " + data.base + "/sitemap.xml"),
    );
    console.log(
      "PASS: canonical, robots, Open Graph, and Twitter metadata across public pages; private sign-in stays noindex; robots.txt advertises the sitemap",
    );
  } finally {
    await browser?.close();
    fixture.stdin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
