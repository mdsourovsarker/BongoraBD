import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import worker from "../src/index.ts";

class LocalPreparedStatement {
  constructor(database, sql) {
    this.database = database;
    this.sql = sql;
    this.values = [];
  }

  bind(...values) {
    this.values = values;
    return this;
  }

  async all() {
    return { results: this.database.prepare(this.sql).all(...this.values) };
  }

  async first() {
    return this.database.prepare(this.sql).get(...this.values) ?? null;
  }

  async run() {
    const result = this.database.prepare(this.sql).run(...this.values);
    return {
      success: true,
      meta: {
        changes: result.changes,
        last_row_id: result.lastInsertRowid,
      },
    };
  }
}

class LocalD1 {
  constructor(database) {
    this.database = database;
  }

  prepare(sql) {
    return new LocalPreparedStatement(this.database, sql);
  }

  async batch(statements) {
    this.database.exec("BEGIN");
    try {
      const results = [];
      for (const statement of statements) {
        results.push(await statement.run());
      }
      this.database.exec("COMMIT");
      return results;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}

class LocalMediaBucket {
  constructor() {
    this.objects = new Map();
    this.reads = [];
    this.heads = [];
  }

  async get(key) {
    this.reads.push(key);
    const object = this.objects.get(key);
    return object
      ? {
          ...object,
          size: object.bytes.length,
          body: new Response(object.bytes).body,
        }
      : null;
  }

  async head(key) {
    this.heads.push(key);
    const object = this.objects.get(key);
    return object
      ? {
          size: object.bytes.length,
          httpEtag: object.httpEtag,
          uploaded: object.uploaded,
        }
      : null;
  }
}

function createCatalog() {
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys = ON");
  database.exec(
    readFileSync(new URL("../migrations/0001_catalog_projection.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0002_catalog_categories_and_variants.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0003_catalog_images_and_variant_details.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0004_catalog_category_images_and_slugs.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0005_public_storefronts_and_reviews.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0006_public_catalog_facet_indexes.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0007_product_seo_and_slug_history.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0008_public_media_manifest.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0009_public_journal.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0010_staging_transaction_projection.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0011_staging_identity_and_checkout.sql", import.meta.url), "utf8"),
  );
  const customerSalt = randomBytes(16);
  const customerDigest = pbkdf2Sync(
    "TestPassword123",
    customerSalt,
    100_000,
    32,
    "sha256",
  );
  database
    .prepare("INSERT INTO staging_users (id, role, active) VALUES (?, ?, ?)")
    .run(7001, "customer", 1);
  database
    .prepare(`INSERT INTO staging_credentials
      (user_id, email, password_hash, updated_at)
      VALUES (?, ?, ?, ?)`)
    .run(
      7001,
      "customer@example.test",
      `staging_pbkdf2$100000$${customerSalt.toString("hex")}$${customerDigest.toString("hex")}`,
      "2026-12-14",
    );
  database
    .prepare(`INSERT INTO staging_checkout_coupons
      (code, discount_paisa, minimum_paisa, active, per_customer_limit)
      VALUES (?, ?, ?, ?, ?)`)
    .run("SAVE10", 1000, 10000, 1, 1);
  database
    .prepare(
      "INSERT INTO catalog_stores (id, name, seller_code, active) VALUES (?, ?, ?, ?)",
    )
    .run(1, "Store One", "S-001", 1);
  database
    .prepare(
      "INSERT INTO catalog_stores (id, name, seller_code, active) VALUES (?, ?, ?, ?)",
    )
    .run(2, "Suspended Store", "S-002", 0);
  database
    .prepare(`UPDATE catalog_stores
      SET category = 'Books', about = 'Public store profile',
        created_at = '2026-01-01', avatar = 'avatar.webp', banner = 'banner.webp'
      WHERE id = 1`)
    .run();

  const insertProduct = database.prepare(`INSERT INTO catalog_products
    (id, product_code, store_id, name, category, description, price_paisa, stock, status, created_at, image_name)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  insertProduct.run(
    11,
    "P-011",
    1,
    "Approved item",
    "Books",
    "Description",
    12500,
    3,
    "approved",
    "2026-01-01",
    "item.webp",
  );
  database
    .prepare("UPDATE catalog_products SET brand = ?, slug = ? WHERE id = ?")
    .run("Press", "approved-item", 11);
  insertProduct.run(
    12,
    "P-012",
    1,
    "Pending item",
    "Books",
    "Hidden",
    13000,
    1,
    "pending",
    "2026-01-02",
    null,
  );
  insertProduct.run(
    13,
    "P-013",
    2,
    "Suspended seller item",
    "Books",
    "Hidden",
    14000,
    1,
    "approved",
    "2026-01-03",
    null,
  );

  database
    .prepare(`INSERT INTO catalog_images
      (id, product_id, image_name, position, is_primary, alt)
      VALUES (?, ?, ?, ?, ?, ?)`)
    .run(101, 11, "item.webp", 0, 1, "A useful book");
  database
    .prepare(`INSERT INTO catalog_variants
      (id, product_id, sku, size, color, price_paisa, stock, active, model)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(201, 11, "SKU-11", "M", "Blue", 12000, 3, 1, "Model A");
  database
    .prepare(`INSERT INTO catalog_variants
      (id, product_id, sku, size, color, price_paisa, stock, active, model)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(202, 11, "SKU-12", "L", "Red", 11000, 2, 0, "Inactive");
  database
    .prepare(`INSERT INTO catalog_reviews
      (id, target_type, target_id, fullname, rating, body, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(301, "seller", 1, "Public Reviewer", 5, "Excellent store", "2026-01-05");
  database
    .prepare(`INSERT INTO catalog_reviews
      (id, target_type, target_id, fullname, rating, body, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(302, "product", 11, "Product Reviewer", 4, "Useful item", "2026-01-06");
  database
    .prepare("INSERT INTO catalog_slug_history (product_id, slug) VALUES (?, ?)")
    .run(11, "old-approved-item");
  database
    .prepare(`INSERT INTO catalog_product_seo (product_id, title, description)
      VALUES (?, ?, ?)`)
    .run(11, "Product SEO title", "Product SEO description");

  for (const category of [
    [1, "Books", "Books", "◈", 10, null],
    [2, "Technical", "Technical books", "▣", 20, 1],
  ]) {
    database
      .prepare(`INSERT INTO catalog_categories
        (id, name, description, icon, position, parent_id)
        VALUES (?, ?, ?, ?, ?, ?)`)
      .run(...category);
  }

  return { database, env: { CATALOG: new LocalD1(database) } };
}

test("lists only approved products from active stores in the existing response shape", async () => {
  const { env } = createCatalog();
  const response = await worker.fetch(
    new Request("https://staging.example/api/products"),
    env,
  );

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    products: [
      {
        id: 11,
        product_code: "P-011",
        name: "Approved item",
        category: "Books",
        description: "Description",
        price_paisa: 12500,
        stock: 3,
        image_name: "item.webp",
        store_id: 1,
        store_name: "Store One",
        seller_code: "S-001",
      },
    ],
  });
});

test("returns only a public product and conceals pending and missing IDs", async () => {
  const { env } = createCatalog();
  const visible = await worker.fetch(
    new Request("https://staging.example/api/product?id=11"),
    env,
  );
  assert.equal(visible.status, 200);
  assert.deepEqual(await visible.json(), {
    product: {
      id: 11,
      product_code: "P-011",
      name: "Approved item",
      category: "Books",
      description: "Description",
      price_paisa: 12500,
      stock: 3,
      image_name: "item.webp",
      store_id: 1,
      store_name: "Store One",
      seller_code: "S-001",
      images: [
        {
          id: 101,
          image_name: "item.webp",
          position: 0,
          is_primary: 1,
          alt: "A useful book",
        },
      ],
      variants: [
        {
          id: 201,
          sku: "SKU-11",
          size: "M",
          color: "Blue",
          model: "Model A",
          price_paisa: 12000,
          stock: 3,
        },
      ],
    },
  });

  test("returns canonical product metadata only for publicly available products", async () => {
    const { env } = createCatalog();
    const response = await worker.fetch(
      new Request("https://staging.example/api/product/metadata?id=11"),
      env,
    );
    assert.equal(response.status, 200);
    const metadata = await response.json();
    assert.equal(metadata.canonical_path, "/p/11/approved-item");
    assert.equal(metadata.robots, "index,follow");
    assert.equal(metadata.title, "Product SEO title");
    assert.equal(metadata.description, "Product SEO description");
    assert.deepEqual(metadata.open_graph, {
      type: "product",
      title: "Product SEO title",
      description: "Product SEO description",
      image_path: "/uploads/item.webp",
    });
    assert.equal(metadata.structured_data.url, "/p/11/approved-item");
    assert.equal(metadata.structured_data.aggregateRating.reviewCount, 1);
    assert.equal(metadata.structured_data.offers[0].price, "120.00");

    const hidden = await worker.fetch(
      new Request("https://staging.example/api/product/metadata?id=12"),
      env,
    );
    assert.equal(hidden.status, 404);
    const invalid = await worker.fetch(
      new Request("https://staging.example/api/product/metadata?id=11&extra=1"),
      env,
    );
    assert.equal(invalid.status, 400);

    env.CATALOG.database
      .prepare(`INSERT INTO catalog_products
        (id, store_id, name, category, description, price_paisa, stock, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(14, 1, "নীল জামা", "Fashion", "Description", 5000, 1, "approved", "2026-01-04");
    const generatedSlug = await worker.fetch(
      new Request("https://staging.example/api/product/metadata?id=14"),
      env,
    );
    assert.equal(
      (await generatedSlug.json()).canonical_path,
      `/p/14/${encodeURIComponent("নীল-জামা")}`,
    );
  });

  test("serves canonical product URLs and redirects known historical slugs", async () => {
    const { env } = createCatalog();
    const canonical = await worker.fetch(
      new Request("https://staging.example/p/11/approved-item?variant=201&utm_source=mail"),
      env,
    );
    assert.equal(canonical.status, 200);
    assert.match(canonical.headers.get("content-type"), /text\/html/);
    const html = await canonical.text();
    assert.match(html, /<link rel="canonical" href="https:\/\/staging\.example\/p\/11\/approved-item">/);
    assert.match(html, /<meta name="robots" content="index,follow">/);
    assert.match(html, /Product SEO title/);
    assert.match(html, /4\.00 \/ 5 · 1 review/);
    assert.doesNotMatch(html, /<script>alert/);

    const oldSlug = await worker.fetch(
      new Request("https://staging.example/p/11/old-approved-item?variant=201&utm_source=mail&other=ignored"),
      env,
    );
    assert.equal(oldSlug.status, 301);
    assert.equal(
      oldSlug.headers.get("location"),
      "https://staging.example/p/11/approved-item?variant=201&utm_source=mail",
    );

    const unknownSlug = await worker.fetch(
      new Request("https://staging.example/p/11/not-a-known-slug"),
      env,
    );
    assert.equal(unknownSlug.status, 404);
    const invalidVariant = await worker.fetch(
      new Request("https://staging.example/p/11/approved-item?variant=999"),
      env,
    );
    assert.equal(invalidVariant.status, 404);

    env.CATALOG.database
      .prepare("UPDATE catalog_products SET name = ? WHERE id = ?")
      .run("<script>alert(1)</script>", 11);
    const escaped = await worker.fetch(
      new Request("https://staging.example/p/11/approved-item"),
      env,
    );
    const escapedHtml = await escaped.text();
    assert.match(escapedHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(escapedHtml, /<script>alert/);

    const head = await worker.fetch(
      new Request("https://staging.example/p/11/approved-item", { method: "HEAD" }),
      env,
    );
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
  });

  test("serves only currently public media references from the optional R2 bucket", async () => {
    const { env } = createCatalog();
    const name = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp";
    const bucket = new LocalMediaBucket();
    const bytes = new TextEncoder().encode("public webp bytes");
    bucket.objects.set(name, {
      bytes,
      httpEtag: '"test-etag"',
      uploaded: new Date("2026-01-01T00:00:00Z"),
    });
    env.PUBLIC_MEDIA = bucket;

    const unknown = await worker.fetch(
      new Request(`https://staging.example/uploads/${name}`),
      env,
    );
    assert.equal(unknown.status, 404);
    assert.deepEqual(bucket.reads, []);

    env.CATALOG.database
      .prepare(`INSERT INTO catalog_public_media
        (name, owner_type, owner_id, content_type) VALUES (?, ?, ?, ?)`)
      .run(name, "product", 11, "image/webp");
    env.CATALOG.database
      .prepare("UPDATE catalog_products SET image_name = ? WHERE id = ?")
      .run(name, 11);

    const unavailable = await worker.fetch(
      new Request(`https://staging.example/uploads/${name}`),
      { CATALOG: env.CATALOG },
    );
    assert.equal(unavailable.status, 503);

    const response = await worker.fetch(
      new Request(`https://staging.example/uploads/${name}`),
      env,
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/webp");
    assert.equal(response.headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.equal(response.headers.get("content-length"), String(bytes.length));
    assert.equal(
      new TextDecoder().decode(await response.arrayBuffer()),
      "public webp bytes",
    );

    const head = await worker.fetch(
      new Request(`https://staging.example/uploads/${name}`, { method: "HEAD" }),
      env,
    );
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    assert.deepEqual(bucket.heads, [name]);

    env.CATALOG.database
      .prepare("UPDATE catalog_images SET image_name = ? WHERE id = ?")
      .run(name, 101);
    const productPage = await worker.fetch(
      new Request("https://staging.example/p/11/approved-item"),
      env,
    );
    assert.match(await productPage.text(), /src="https:\/\/staging\.example\/uploads\/aaaaaaaa/);

    env.CATALOG.database
      .prepare("UPDATE catalog_products SET status = 'pending' WHERE id = ?")
      .run(11);
    const noLongerPublic = await worker.fetch(
      new Request(`https://staging.example/uploads/${name}`),
      env,
    );
    assert.equal(noLongerPublic.status, 404);
  });

  for (const id of ["12", "13", "999", "-1"]) {
    const hidden = await worker.fetch(
      new Request(`https://staging.example/api/product?id=${id}`),
      env,
    );
    assert.equal(hidden.status, 200);
    assert.deepEqual(await hidden.json(), { product: null });
  }
});

test("rejects malformed IDs and write methods", async () => {
  const { env } = createCatalog();
  const invalid = await worker.fetch(
    new Request("https://staging.example/api/product?id=1e2"),
    env,
  );
  assert.equal(invalid.status, 400);

  const write = await worker.fetch(
    new Request("https://staging.example/api/products", { method: "POST" }),
    env,
  );
  assert.equal(write.status, 405);
  assert.equal(write.headers.get("allow"), "GET, HEAD, POST");
});

test("lists visible categories and supports bounded catalog search", async () => {
  const { env } = createCatalog();
  const categories = await worker.fetch(
    new Request("https://staging.example/api/categories"),
    env,
  );
  assert.equal(categories.status, 200);
  assert.deepEqual(await categories.json(), {
    categories: [
      {
        id: 1,
        name: "Books",
        description: "Books",
        icon: "◈",
        position: 10,
        parent_id: null,
        image_name: "",
      },
      {
        id: 2,
        name: "Technical",
        description: "Technical books",
        icon: "▣",
        position: 20,
        parent_id: 1,
        image_name: "",
      },
    ],
  });

  test("renders the public homepage with only visible categories and approved products", async () => {
    const { env } = createCatalog();
    const response = await worker.fetch(
      new Request("https://staging.example/"),
      env,
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
    const html = await response.text();
    assert.match(html, /<html lang="bn">/);
    assert.match(html, /<meta name="robots" content="index,follow">/);
    assert.match(html, /<link rel="canonical" href="https:\/\/staging\.example\/">/);
    assert.match(html, /aria-label="প্রধান নেভিগেশন"/);
    assert.match(html, /<a class="brand" href="\/" aria-label="BongoraBD হোম">Bongo<b>raBD<\/b><\/a>/);
    assert.match(html, /category\.html\?cat=Books/);
    assert.match(html, /Approved item/);
    assert.doesNotMatch(html, /Pending item|Suspended seller item/);
    assert.doesNotMatch(html, /src="\/uploads\/item\.webp"/);
    assert.match(html, /"@type":"WebSite"/);

    const head = await worker.fetch(
      new Request("https://staging.example/index.html", { method: "HEAD" }),
      env,
    );
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
  });

  test("returns branded HTML 404s for browser routes but JSON for APIs and assets", async () => {
    const { env } = createCatalog();
    const browserError = await worker.fetch(
      new Request("https://staging.example/unknown-browser-page", {
        headers: { Accept: "text/html" },
      }),
      env,
    );
    assert.equal(browserError.status, 404);
    const browserHtml = await browserError.text();
    assert.match(browserHtml, /BONGORABD \/ 404/);
    assert.match(browserHtml, /<meta name="robots" content="noindex,nofollow">/);

    const browserHead = await worker.fetch(
      new Request("https://staging.example/unknown-browser-page", {
        method: "HEAD",
        headers: { Accept: "text/html" },
      }),
      env,
    );
    assert.equal(browserHead.status, 404);
    assert.equal(await browserHead.text(), "");

    const missingAsset = await worker.fetch(
      new Request("https://staging.example/missing-style.css", {
        headers: { Accept: "text/html" },
      }),
      env,
    );
    assert.equal(missingAsset.status, 404);
    assert.doesNotMatch(await missingAsset.text(), /BONGORABD \/ 404/);

    const missingApi = await worker.fetch(
      new Request("https://staging.example/api/missing", {
        headers: { Accept: "text/html" },
      }),
      env,
    );
    assert.equal(missingApi.status, 404);
    assert.match(missingApi.headers.get("content-type"), /application\/json/);
  });

  test("renders localized public information pages and FAQ structured data", async () => {
    const { env } = createCatalog();
    const privacy = await worker.fetch(
      new Request("https://staging.example/info.html?topic=privacy", {
        headers: { Cookie: "bongora_lang=bn" },
      }),
      env,
    );
    assert.equal(privacy.status, 200);
    const privacyHtml = await privacy.text();
    assert.match(privacyHtml, /<html lang="bn" dir="ltr">/);
    assert.match(privacyHtml, /Privacy &amp; Data/);
    assert.match(privacyHtml, /ফোন, ইমেইল/);
    assert.match(privacyHtml, /<meta name="robots" content="index,follow">/);
    assert.match(
      privacyHtml,
      /canonical" href="https:\/\/staging\.example\/info\.html\?topic=privacy"/,
    );

    for (const [language, phrase] of [
      ["en", "BongoraBD is a Bangladesh-focused"],
      ["hi", "BongoraBD बांग्लादेश-केंद्रित"],
    ]) {
      const localized = await worker.fetch(
        new Request("https://staging.example/info.html?topic=about", {
          headers: { Cookie: `bongora_lang=${language}` },
        }),
        env,
      );
      const localizedHtml = await localized.text();
      assert.equal(localized.status, 200);
      assert.match(localizedHtml, new RegExp(`<html lang="${language}"`));
      assert.ok(localizedHtml.includes(phrase));
    }

    const faq = await worker.fetch(
      new Request("https://staging.example/info.html?topic=faq", {
        headers: { Cookie: "bongora_lang=ar" },
      }),
      env,
    );
    const faqHtml = await faq.text();
    assert.equal(faq.status, 200);
    assert.match(faqHtml, /<html lang="ar" dir="rtl">/);
    assert.match(faqHtml, /"@type":"FAQPage"/);
    assert.match(faqHtml, /"@type":"Question"/);
    assert.match(faqHtml, /<details class="faq-item">/);

    const unknownTopic = await worker.fetch(
      new Request("https://staging.example/info.html?topic=unlisted"),
      env,
    );
    assert.equal(unknownTopic.status, 404);
    const emptyTopic = await worker.fetch(
      new Request("https://staging.example/info.html?topic="),
      env,
    );
    assert.equal(emptyTopic.status, 404);
    const duplicateTopic = await worker.fetch(
      new Request("https://staging.example/info.html?topic=about&topic=faq"),
      env,
    );
    assert.equal(duplicateTopic.status, 400);
  });

  test("provides a safe support landing page without a staging message inbox", async () => {
    const { env } = createCatalog();
    const response = await worker.fetch(
      new Request("https://staging.example/service-center.html"),
      env,
    );
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /Help &amp; Support/);
    assert.match(html, /private support inboxes and message submission are not enabled/);
    assert.match(html, /href="\/info\.html\?topic=faq"/);
    assert.match(html, /href="\/info\.html\?topic=shipping"/);
    assert.match(html, /<meta name="robots" content="index,follow">/);

    const head = await worker.fetch(
      new Request("https://staging.example/service-center.html", {
        method: "HEAD",
      }),
      env,
    );
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
  });

  test("renders published journal articles, historical slugs and sitemap pages", async () => {
    const { env, database } = createCatalog();
    database
      .prepare(`INSERT INTO catalog_articles
        (record_id, title, body, slug, published_at)
        VALUES (?, ?, ?, ?, ?)`)
      .run(
        1,
        "Public <Guide>",
        "First paragraph\n<script>alert(1)</script>\nThird paragraph",
        "public-guide",
        "2026-01-02",
      );
    database
      .prepare(
        "INSERT INTO catalog_article_slug_history (record_id, slug) VALUES (?, ?)",
      )
      .run(1, "old-public-guide");
    const insertArticle = database.prepare(`INSERT INTO catalog_articles
      (record_id, title, body, slug, published_at)
      VALUES (?, ?, ?, ?, ?)`);
    for (let id = 2; id <= 1001; id++) {
      insertArticle.run(id, `Journal ${id}`, "Published body", `journal-${id}`, "2026-01-03");
    }

    const index = await worker.fetch(
      new Request("https://staging.example/journal.html"),
      env,
    );
    assert.equal(index.status, 200);
    const indexHtml = await index.text();
    assert.match(indexHtml, /BongoraBD Journal/);
    assert.match(indexHtml, /Journal 1001/);
    assert.match(indexHtml, /journal\.html\?page=2/);
    assert.match(indexHtml, /CollectionPage/);

    const pageTwo = await worker.fetch(
      new Request("https://staging.example/journal.html?page=2"),
      env,
    );
    assert.equal(pageTwo.status, 200);
    assert.match(await pageTwo.text(), /Journal 976/);
    const badPage = await worker.fetch(
      new Request("https://staging.example/journal.html?page=42"),
      env,
    );
    assert.equal(badPage.status, 404);

    const article = await worker.fetch(
      new Request("https://staging.example/journal/1/public-guide"),
      env,
    );
    assert.equal(article.status, 200);
    const articleHtml = await article.text();
    assert.match(articleHtml, /Public &lt;Guide&gt;/);
    assert.match(articleHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(articleHtml, /<script>alert\(1\)<\/script>/);
    assert.match(articleHtml, /"@type":"BlogPosting"/);
    assert.match(articleHtml, /canonical" href="https:\/\/staging\.example\/journal\/1\/public-guide"/);

    const oldSlug = await worker.fetch(
      new Request("https://staging.example/journal/1/old-public-guide"),
      env,
    );
    assert.equal(oldSlug.status, 301);
    assert.equal(
      oldSlug.headers.get("location"),
      "https://staging.example/journal/1/public-guide",
    );
    const unknownSlug = await worker.fetch(
      new Request("https://staging.example/journal/1/not-a-slug"),
      env,
    );
    assert.equal(unknownSlug.status, 404);

    const sitemapIndex = await worker.fetch(
      new Request("https://staging.example/sitemap.xml"),
      env,
    );
    const sitemapIndexXml = await sitemapIndex.text();
    assert.match(sitemapIndexXml, /<sitemapindex/);
    assert.match(sitemapIndexXml, /sitemap-journal\.xml\?page=2/);
    const journalSitemap = await worker.fetch(
      new Request("https://staging.example/sitemap-journal.xml?page=2"),
      env,
    );
    const journalSitemapXml = await journalSitemap.text();
    assert.equal((journalSitemapXml.match(/<url>/g) ?? []).length, 1);
    assert.match(journalSitemapXml, /journal\/1\/public-guide/);
    const missingSitemapPage = await worker.fetch(
      new Request("https://staging.example/sitemap-journal.xml?page=3"),
      env,
    );
    assert.equal(missingSitemapPage.status, 404);
  });

  test("publishes robots guidance and public-only sitemap URLs", async () => {
    const { env } = createCatalog();
    const robots = await worker.fetch(
      new Request("https://staging.example/robots.txt"),
      env,
    );
    assert.equal(robots.status, 200);
    const robotsText = await robots.text();
    assert.match(robotsText, /Disallow: \/api\//);
    assert.match(robotsText, /Sitemap: https:\/\/staging\.example\/sitemap\.xml/);

    const sitemap = await worker.fetch(
      new Request("https://staging.example/sitemap.xml"),
      env,
    );
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.headers.get("content-type"), /application\/xml/);
    const xml = await sitemap.text();
    assert.match(xml, /https:\/\/staging\.example\/p\/11\/approved-item/);
    assert.match(xml, /category\.html\?cat=Books/);
    assert.match(xml, /info\.html\?topic=faq/);
    assert.match(xml, /service-center\.html/);
    assert.doesNotMatch(xml, /Pending item|Suspended seller item/);

    const invalid = await worker.fetch(
      new Request("https://staging.example/sitemap-products.xml?page=2"),
      env,
    );
    assert.equal(invalid.status, 404);
  });

  test("splits large product sitemaps into complete bounded pages", async () => {
    const { env, database } = createCatalog();
    const insert = database.prepare(`INSERT INTO catalog_products
      (id, store_id, name, category, description, price_paisa, stock, status, created_at)
      VALUES (?, 1, ?, 'Books', 'Synthetic sitemap item', 100, 1, 'approved', '2026-01-01')`);
    for (let id = 100; id <= 1100; id++) {
      insert.run(id, `Sitemap item ${id}`);
    }

    const index = await worker.fetch(
      new Request("https://staging.example/sitemap.xml"),
      env,
    );
    const indexXml = await index.text();
    assert.match(indexXml, /<sitemapindex/);
    assert.match(indexXml, /sitemap-pages\.xml/);
    assert.match(indexXml, /sitemap-products\.xml\?page=2/);

    const secondPage = await worker.fetch(
      new Request("https://staging.example/sitemap-products.xml?page=2"),
      env,
    );
    const secondPageXml = await secondPage.text();
    assert.equal((secondPageXml.match(/<url>/g) ?? []).length, 2);
    const missingPage = await worker.fetch(
      new Request("https://staging.example/sitemap-products.xml?page=3"),
      env,
    );
    assert.equal(missingPage.status, 404);
  });

  test("renders accessible product and category listing pages with server-side filters", async () => {
    const { env } = createCatalog();
    const listing = await worker.fetch(
      new Request("https://staging.example/products.html?brand=Press&color=Blue&size=M"),
      env,
    );
    assert.equal(listing.status, 200);
    const html = await listing.text();
    assert.match(html, /<meta name="robots" content="noindex,follow">/);
    assert.match(html, /<link rel="canonical" href="https:\/\/staging\.example\/products\.html">/);
    assert.match(html, /<h2><a href="\/p\/11\/approved-item">Approved item<\/a><\/h2>/);
    assert.match(html, /name="color"/);
    assert.match(html, /name="size"/);
    assert.match(html, /aria-label="Products"/);
    assert.doesNotMatch(html, /Pending item|Suspended seller item/);

    const sorted = await worker.fetch(
      new Request("https://staging.example/products.html?sort=low"),
      env,
    );
    assert.match(await sorted.text(), /<meta name="robots" content="noindex,follow">/);

    const category = await worker.fetch(
      new Request("https://staging.example/category.html?cat=Books"),
      env,
    );
    assert.equal(category.status, 200);
    const categoryHtml = await category.text();
    assert.match(categoryHtml, /Books products \| BongoraBD/);
    assert.match(categoryHtml, /<meta name="robots" content="index,follow">/);
    assert.match(categoryHtml, /name="cat"/);

    const invalid = await worker.fetch(
      new Request("https://staging.example/products.html?sort=cheapest"),
      env,
    );
    assert.equal(invalid.status, 400);
  });

  test("lists bounded facets only from public products and active variants", async () => {
    const { env } = createCatalog();
    const response = await worker.fetch(
      new Request("https://staging.example/api/catalog/facets"),
      env,
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      brand: ["Press"],
      color: ["Blue"],
      size: ["M"],
    });

    const invalid = await worker.fetch(
      new Request("https://staging.example/api/catalog/facets?brand=Press"),
      env,
    );
    assert.equal(invalid.status, 400);
  });

  test("returns only public products, store fields and reviews from a seller storefront", async () => {
    const { env } = createCatalog();
    const response = await worker.fetch(
      new Request("https://staging.example/api/business/storefront?id=1&category=Books&sort=low"),
      env,
    );
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body.store, {
      id: 1,
      name: "Store One",
      seller_code: "S-001",
      category: "Books",
      about: "Public store profile",
      created_at: "2026-01-01",
      avatar: "avatar.webp",
      banner: "banner.webp",
    });
    assert.deepEqual(body.products.map((product) => product.id), [11]);
    assert.deepEqual(body.categories, ["Books"]);
    assert.deepEqual(body.reviews, {
      reviews: [{
        id: 301,
        fullname: "Public Reviewer",
        rating: 5,
        body: "Excellent store",
        created_at: "2026-01-05",
        can_delete: false,
      }],
      count: 1,
      average: 5,
    });
    assert.equal("user_id" in body.store, false);

    const hiddenStore = await worker.fetch(
      new Request("https://staging.example/api/business/storefront?id=2"),
      env,
    );
    assert.equal(hiddenStore.status, 404);
  });

  test("renders active seller storefront pages with public products and review summaries", async () => {
    const { env } = createCatalog();
    const response = await worker.fetch(
      new Request("https://staging.example/store.html?id=1&category=Books"),
      env,
    );
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /Store One/);
    assert.match(html, /Public store profile/);
    assert.match(html, /Approved item/);
    assert.match(html, /1 review · 5\.00 \/ 5/);
    assert.match(html, /Excellent store/);
    assert.match(html, /<meta name="robots" content="noindex,follow">/);
    assert.doesNotMatch(html, /Pending item|Suspended seller item/);

    for (const query of ["sort=low", "page=2"]) {
      const sortedOrPaged = await worker.fetch(
        new Request(`https://staging.example/store.html?id=1&${query}`),
        env,
      );
      assert.equal(sortedOrPaged.status, 200);
      assert.match(
        await sortedOrPaged.text(),
        /<meta name="robots" content="noindex,follow">/,
      );
    }

    const suspended = await worker.fetch(
      new Request("https://staging.example/store.html?id=2"),
      env,
    );
    assert.equal(suspended.status, 404);
    const invalidSort = await worker.fetch(
      new Request("https://staging.example/store.html?id=1&sort=cheap"),
      env,
    );
    assert.equal(invalidSort.status, 400);
  });

  test("exposes public review reads without permitting mutation or invalid targets", async () => {
    const { env } = createCatalog();
    const response = await worker.fetch(
      new Request("https://staging.example/api/reviews?id=1&type=seller"),
      env,
    );
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.count, 1);
    assert.equal(body.reviews[0].fullname, "Public Reviewer");
    assert.equal(body.reviews[0].can_delete, false);

    const invalid = await worker.fetch(
      new Request("https://staging.example/api/reviews?id=2&type=seller"),
      env,
    );
    assert.equal(invalid.status, 404);
    const write = await worker.fetch(
      new Request("https://staging.example/api/reviews?id=1", { method: "DELETE" }),
      env,
    );
    assert.equal(write.status, 405);
  });

  const search = await worker.fetch(
    new Request("https://staging.example/api/catalog/search?q=Approved&sort=low&stock=1&color=Blue&size=M"),
    env,
  );
  assert.equal(search.status, 200);
  const body = await search.json();
  assert.equal(body.total, 1);
  assert.equal(body.pages, 1);
  assert.equal(body.products[0].id, 11);
  assert.equal(body.products[0].browse_price_paisa, 12000);
  assert.equal(body.products[0].available_stock, 3);
});

test("rejects invalid, duplicate and unknown catalog filters", async () => {
  const { env } = createCatalog();
  for (const url of [
    "https://staging.example/api/catalog/search?min=20&max=10",
    "https://staging.example/api/catalog/search?sort=lowest",
    "https://staging.example/api/catalog/search?page=0",
    "https://staging.example/api/catalog/search?q=a&q=b",
    "https://staging.example/api/catalog/search?cat=Unknown",
  ]) {
    const response = await worker.fetch(new Request(url), env);
    assert.equal(response.status, 400);
  }
});

test("supports HEAD without a body and exposes liveness only", async () => {
  const { env } = createCatalog();
  const head = await worker.fetch(
    new Request("https://staging.example/api/products", { method: "HEAD" }),
    env,
  );
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");

  const health = await worker.fetch(
    new Request("https://staging.example/healthz"),
    env,
  );
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok" });
});

test("reports staging migration completion without exposing live-cutover state", async () => {
  const { env, database } = createCatalog();
  const response = await worker.fetch(
    new Request("https://staging.example/api/staging/status"),
    env,
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    migration_complete: true,
    production_cutover: false,
    live_d1: false,
    live_r2: false,
    live_dns: false,
    write_routes: "staging_only",
    completed: ["catalog", "identity", "cart", "checkout", "financial_schema", "private_media_schema"],
    unavailable: ["live_import", "live_checkout", "production_deploy"],
  });

  const invalidWrite = await worker.fetch(
    new Request("https://staging.example/api/staging/status", { method: "POST" }),
    env,
  );
  assert.equal(invalidWrite.status, 405);
});

test("supports staging login, cart, quote, checkout and idempotency", async () => {
  const { env } = createCatalog();
  const login = await worker.fetch(
    new Request("https://staging.example/api/staging/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "customer@example.test",
        password: "TestPassword123",
      }),
    }),
    env,
  );
  assert.equal(login.status, 200);
  const setCookie = login.headers.get("set-cookie");
  assert.match(setCookie, /^bongora_staging_session=[a-f0-9]{64}/);
  const token = setCookie.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
  assert.ok(token);
  const auth = { Cookie: `bongora_staging_session=${token}` };

  const cart = await worker.fetch(
    new Request("https://staging.example/api/customer/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ items: [{ id: 11, quantity: 1, variant_id: 201 }] }),
    }),
    env,
  );
  assert.equal(cart.status, 200);
  assert.equal((await cart.json()).revision, 1);

  const quote = await worker.fetch(
    new Request("https://staging.example/api/cart/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({
        items: [{ id: 11, quantity: 1, variant_id: 201 }],
        delivery_zone: "dhaka",
        coupon_code: "SAVE10",
      }),
    }),
    env,
  );
  assert.equal(quote.status, 200);
  const quoteBody = await quote.json();
  assert.equal(quoteBody.subtotal_paisa, 12000);
  assert.equal(quoteBody.shipping_paisa, 6000);
  assert.equal(quoteBody.discount_paisa, 1000);
  assert.equal(quoteBody.total_paisa, 17000);

  const requestKey = "staging_checkout_key_123456";
  const orderRequest = {
    items: [{ id: 11, quantity: 1, variant_id: 201 }],
    delivery_confirmed: true,
    customer_name: "Test Customer",
    phone: "+8801700000000",
    delivery_address: "Test staging address",
    delivery_zone: "dhaka",
    payment_method: "cod",
    coupon_code: "SAVE10",
    request_key: requestKey,
  };
  const first = await worker.fetch(
    new Request("https://staging.example/api/orders/place", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify(orderRequest),
    }),
    env,
  );
  assert.equal(first.status, 201);
  const firstBody = await first.json();
  assert.equal(firstBody.total_paisa, 17000);

  const repeated = await worker.fetch(
    new Request("https://staging.example/api/orders/place", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify(orderRequest),
    }),
    env,
  );
  assert.equal(repeated.status, 200);
  assert.equal((await repeated.json()).already_placed, true);

  const history = await worker.fetch(
    new Request("https://staging.example/api/orders/history", {
      headers: auth,
    }),
    env,
  );
  assert.equal(history.status, 200);
  assert.equal((await history.json()).orders.length, 1);

  const logout = await worker.fetch(
    new Request("https://staging.example/api/staging/logout", {
      method: "POST",
      headers: auth,
    }),
    env,
  );
  assert.equal(logout.status, 200);
});

test("surfaces database failures as unavailable instead of an empty catalog", async () => {
  const previousError = console.error;
  console.error = () => {};
  try {
    const response = await worker.fetch(
      new Request("https://staging.example/api/products"),
      {
        CATALOG: {
          prepare() {
            throw new Error("test database unavailable");
          },
        },
      },
    );
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: "Catalog temporarily unavailable",
    });
  } finally {
    console.error = previousError;
  }
});

test("enforces catalog foreign keys and money/stock constraints", () => {
  const { database } = createCatalog();
  assert.throws(() =>
    database
      .prepare(`INSERT INTO catalog_products
        (id, store_id, name, category, description, price_paisa, stock, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(20, 404, "Invalid", "Books", "Description", 100, 1, "2026-01-04"),
  );
  assert.throws(() =>
    database
      .prepare(`INSERT INTO catalog_products
        (id, store_id, name, category, description, price_paisa, stock, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(21, 1, "Invalid", "Books", "Description", 0, 1, "2026-01-04"),
  );
});
