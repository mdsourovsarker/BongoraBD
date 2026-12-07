const { spawn } = require("./python-runtime.cjs");
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const script = `import sys,json
sys.path.insert(0, TESTS_PATH)
from test_marketplace import MarketplaceTests,app
MarketplaceTests.setUpClass()
f=MarketplaceTests('test_permission_matrix');f.setUp()
try:
 with app.connect() as db: db.execute('UPDATE users SET password_hash=? WHERE id=3',(app.make_password('Legacy8!'),))
 print(json.dumps({'base':f.base}),flush=True)
 sys.stdin.read()
finally:
 f.tearDown()`;
  const fixture = spawn(process.env.BONGORA_PYTHON || "python3", [
    "-B",
    "-c",
    script.replace("TESTS_PATH", JSON.stringify(__dirname)),
  ]);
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
    });
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.BONGORA_CHROMIUM_PATH || undefined,
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    });
    const page = await browser.newPage();
    await page.goto(data.base + "/");
    await page.locator(".b-account summary").click();
    assert.equal(
      await page.getByRole("link", { name: "Admin Sign In", exact: true })
        .count(),
      0,
    );
    assert.equal(
      await page.getByRole("link", { name: "Sign In", exact: true }).count(),
      1,
    );
    await page.goto(data.base + "/admin-login.html");
    const robots = page.locator('meta[name="robots"]');
    assert.equal(await robots.count(), 1);
    assert.equal(await robots.getAttribute("content"), "noindex,nofollow");
    await page.locator("#email").fill("3@example.test");
    await page.locator("#password").fill("Legacy8!");
    await page.getByRole("button", { name: "Admin Sign In", exact: false })
      .click();
    await page.waitForURL("**/admin.html");
    const user = await page.evaluate(() =>
      fetch("/api/me").then((response) => response.json()),
    );
    assert.equal(user.user.role, "admin");
    console.log(
      "PASS: public menu hides Admin Sign In; direct admin login, existing 8-character password, session, and dashboard redirect work",
    );
  } finally {
    if (browser) await browser.close();
    fixture.stdin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
