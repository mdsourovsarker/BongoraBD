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
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto(data.base + "/");
    await page.locator(".b-nav").waitFor();
    const heroButton = page.locator("#heroButton");
    const heroImageLink = page.locator(".hero-visual");
    const heroImage = heroImageLink.locator("img");
    await page.waitForFunction(
      () => {
        const image = document.querySelector(".hero-visual img");
        return image && image.complete && image.naturalWidth === 1416;
      },
    );
    assert.equal(await heroButton.getAttribute("href"), "/products.html");
    assert((await heroButton.getAttribute("aria-label")).trim().length > 0);
    assert.equal(await heroImageLink.getAttribute("href"), "/products.html");
    assert((await heroImageLink.getAttribute("aria-label")).trim().length > 0);
    assert(await page.locator("#heroTitle").isVisible());
    assert(await heroButton.isVisible());
    assert.equal(await heroImage.getAttribute("alt"), "");
    assert.equal(
      await heroImage.evaluate((image) => image.naturalHeight),
      606,
    );
    assert.equal(
      await heroImage.evaluate((image) => getComputedStyle(image).objectFit),
      "cover",
    );
    for (const [label, href] of [
      ["Instagram", "https://www.instagram.com/sourov.sarker.9028"],
      ["Facebook", "https://www.facebook.com/sourov.sarker.9028"],
    ]) {
      const socialLink = page.locator(".site-footer a", { hasText: label });
      assert.equal(await socialLink.getAttribute("href"), href);
      assert.equal(await socialLink.getAttribute("target"), "_blank");
      assert.equal(await socialLink.getAttribute("rel"), "noopener noreferrer");
    }
    const newsletterPreview = page.locator("#newsletter-preview");
    const newsletterCopy = {
      en: [
        "Newsletter preview",
        "Newsletter signup is currently in preview mode; no emails are collected, stored, or sent.",
        "Retention period: 0 days (no data stored).",
      ],
      bn: [
        "নিউজলেটার প্রিভিউ",
        "নিউজলেটার সাইন-আপ বর্তমানে প্রিভিউ মোডে আছে; কোনো ইমেইল সংগ্রহ, সংরক্ষণ বা পাঠানো হয় না।",
        "তথ্য সংরক্ষণের মেয়াদ: ০ দিন (কোনো তথ্য সংরক্ষিত হয় না)।",
      ],
      hi: [
        "न्यूज़लेटर पूर्वावलोकन",
        "न्यूज़लेटर साइनअप अभी प्रीव्यू मोड में है; कोई ईमेल एकत्र, संग्रहीत या भेजा नहीं जाता।",
        "डेटा प्रतिधारण अवधि: 0 दिन (कोई डेटा संग्रहीत नहीं होता)।",
      ],
      ar: [
        "معاينة النشرة الإخبارية",
        "التسجيل في النشرة الإخبارية في وضع المعاينة حالياً؛ لا يتم جمع عناوين البريد الإلكتروني أو تخزينها أو إرسالها.",
        "مدة الاحتفاظ: 0 يوم (لا يتم تخزين أي بيانات).",
      ],
    };
    const heroCopy = {
      en: ["Premium brands", "SHOP NOW"],
      bn: ["প্রিমিয়াম ব্র্যান্ড", "এখনই কিনুন"],
      hi: ["प्रीमियम ब्रांड", "अभी खरीदें"],
      ar: ["علامات تجارية مميزة", "تسوق الآن"],
    };
    for (const [language, expected] of Object.entries(newsletterCopy)) {
      assert.equal(
        await page.evaluate((code) => window.BongoraI18n.setLanguage(code), language),
        true,
      );
      await page.waitForFunction(
        (code) => document.documentElement.lang === code,
        language,
      );
      assert.deepEqual(
        [
          await page.locator(".hero-eyebrow").textContent(),
          await page.locator("#heroButton").textContent(),
        ].map((text) => text.trim()),
        heroCopy[language],
      );
      assert.deepEqual(
        (await newsletterPreview.locator("h3, p").allTextContents()).map((text) =>
          text.trim(),
        ),
        expected,
      );
      assert.equal(await newsletterPreview.locator("form,input,button").count(), 0);
      for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          "newsletter disclosure overflows in " + language + " at " + width,
        );
      }
    }
    await page.evaluate(() => window.BongoraI18n.setLanguage("bn"));
    await page.waitForFunction(
      () => document.documentElement.lang === "bn",
    );
    await page.evaluate(() => document.fonts.load('400 16px "Hind Siliguri"', "বাংলা"));
    assert(
      await page.evaluate(() =>
        document.fonts.check('400 16px "Hind Siliguri"', "বাংলা"),
      ),
      "local Bangla font loads",
    );
    assert.equal(
      await page.locator("head link[rel=canonical]").getAttribute("href"),
      data.base + "/",
    );
    const descriptions = page.locator('head meta[name="description"]');
    assert.equal(await descriptions.count(), 1);
    assert((await descriptions.getAttribute("content")).length > 20);
    assert.equal(await page.locator("h1").count(), 1);
    const bestSellers = page.locator("#best-sellers");
    await bestSellers.waitFor({ state: "visible" });
    assert.equal(await bestSellers.locator("article.product").count(), 1);
    assert.equal(await page.locator("#testimonials").count(), 0);
    const savedReview = await page.request.post(data.base + "/api/reviews/save", {
      data: {
        target_type: "product",
        target_id: 1,
        rating: 5,
        body: "A thoughtful browser-test purchase.",
      },
      headers: { Cookie: data.cookies[1], Origin: data.base },
    });
    assert.equal(savedReview.status(), 200);
    await page.reload();
    const testimonials = page.locator("#testimonials");
    await testimonials.waitFor({ state: "visible" });
    assert.equal(await testimonials.locator(".testimonial").count(), 1);
    assert(
      (await testimonials.textContent()).includes(
        "A thoughtful browser-test purchase.",
      ),
    );

    const featured = page.locator("#flash-sale article.product").first();
    const productId = await featured.getAttribute("data-product-id");
    const duplicate = page.locator(
      '#productGrid article.product[data-product-id="' + productId + '"]',
    );
    assert.equal(await duplicate.count(), 1);
    assert(await duplicate.evaluate((card) => card.hidden));
    assert(await page.locator("#products").isHidden());

    const name = (await featured.locator("h3 a").textContent()).trim();
    await page.locator("#searchInput").fill(name);
    await page.locator("#searchInput").press("Enter");
    await page.locator("#flash-sale").waitFor({ state: "hidden" });
    await bestSellers.waitFor({ state: "hidden" });
    await testimonials.waitFor({ state: "hidden" });
    await page.locator("#products").waitFor({ state: "visible" });
    await duplicate.waitFor({ state: "visible" });
    assert(await page.locator("#homeEmpty").isHidden());

    await page.locator("#searchInput").fill("no-such-bongorabd-product");
    await page.locator("#searchInput").press("Enter");
    await page.locator("#homeEmpty").waitFor({ state: "visible" });
    await page.locator("#resetProducts").click();
    await page.locator("#flash-sale").waitFor({ state: "visible" });
    await bestSellers.waitFor({ state: "visible" });
    await testimonials.waitFor({ state: "visible" });
    await page.locator("#products").waitFor({ state: "hidden" });

    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "homepage overflow at " + width,
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS: no-send newsletter disclosure in four languages without form controls, responsive layouts, homepage SEO, best sellers/testimonials, search/reset; no page errors",
    );
  } finally {
    await browser?.close();
    fixture.stdin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
