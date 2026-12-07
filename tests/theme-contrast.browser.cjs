const { spawn } = require("./python-runtime.cjs");
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

const routes = [
  ["/", null],
  ["/category.html", null],
  ["/product.html?id=1", null],
  ["/cart.html", null],
  ["/signin.html", null],
  ["/profile.html", "1"],
  ["/service-center.html", "1"],
  ["/admin.html", "3"],
  ["/finance.html", "3"],
  ["/workspace.html", "3"],
  ["/seller.html", "2"],
];

const auditContrast = () =>
  [...document.body.querySelectorAll("*")].flatMap((element) => {
    if (
      !element.getClientRects().length ||
      element.closest('[hidden], [aria-hidden="true"]')
    ) {
      return [];
    }

    const text = [...element.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent)
      .join(" ")
      .trim();
    if (!text) return [];

    const style = getComputedStyle(element);
    if (style.visibility === "hidden" || Number(style.opacity) === 0) return [];

    const parse = (value) => {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const channels = match[1].split(",").map(Number);
      return [
        channels[0],
        channels[1],
        channels[2],
        channels.length > 3 ? channels[3] : 1,
      ];
    };
    const luminance = ([r, g, b]) => {
      const linear = (channel) => {
        channel /= 255;
        return channel <= 0.04045
          ? channel / 12.92
          : ((channel + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    };

    let background = null;
    for (let ancestor = element; ancestor && !background; ancestor = ancestor.parentElement) {
      const candidate = parse(getComputedStyle(ancestor).backgroundColor);
      if (candidate && candidate[3] > 0.95) background = candidate;
    }
    if (!background) background = parse(getComputedStyle(document.body).backgroundColor);

    let foreground = parse(style.color);
    if (!foreground || !background) return [];
    if (foreground[3] < 1) {
      foreground = [0, 1, 2].map(
        (channel) =>
          foreground[channel] * foreground[3] +
          background[channel] * (1 - foreground[3]),
      );
    }

    const foregroundLuminance = luminance(foreground);
    const backgroundLuminance = luminance(background);
    const ratio =
      (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
      (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
    const fontSize = Number.parseFloat(style.fontSize);
    const fontWeight = Number.parseInt(style.fontWeight, 10) || 400;
    const minimum =
      fontSize >= 24 || (fontSize >= 18.67 && fontWeight >= 700) ? 3 : 4.5;

    return ratio < minimum
      ? [
          {
            text: text.slice(0, 50),
            selector: element.id || element.className || element.tagName,
            ratio: Number(ratio.toFixed(2)),
            minimum,
          },
        ]
      : [];
  });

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
        if (code) reject(Error("Fixture exited with code " + code));
      });
    });

    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.BONGORA_CHROMIUM_PATH || undefined,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const context = await browser.newContext();
    await context.addInitScript(() =>
      localStorage.setItem("bongora-theme", "dark"),
    );
    const page = await context.newPage();

    for (const [path, user] of routes) {
      await context.clearCookies();
      if (user) {
        await context.addCookies([
          {
            name: "bongora_session",
            value: data.cookies[user].split("=")[1],
            url: data.base,
          },
        ]);
      }
      await page.goto(data.base + path, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(100);
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        "dark",
        "dark theme applied on " + path,
      );
      const failures = await page.evaluate(auditContrast);
      assert.deepEqual(failures, [], "low contrast on " + path);
    }

    console.log("PASS: dark-mode text contrast on public, customer, seller and admin routes");
  } finally {
    await browser?.close();
    fixture.stdin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
