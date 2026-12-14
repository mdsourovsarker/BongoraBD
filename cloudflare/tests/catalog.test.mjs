import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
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
  database.exec(
    readFileSync(new URL("../migrations/0012_atomic_staging_checkout.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0013_customer_session_api.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0014_staging_auth_limits.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0015_staging_customer_profile.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0016_staging_order_history_and_cancel.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0017_staging_customer_wishlist.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0018_staging_customer_notifications.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0019_staging_customer_addresses.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0020_staging_verified_customer_reviews.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0021_staging_seller_applications.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0022_staging_admin_mfa.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0023_staging_recovery_support_finance.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0024_catalog_product_moderation.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0025_staging_homepage_content.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0026_store_identity_change_requests.sql", import.meta.url), "utf8"),
  );
  database.exec(
    readFileSync(new URL("../migrations/0027_staging_employee_management.sql", import.meta.url), "utf8"),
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
    .prepare("INSERT INTO staging_users (id, role, active, fullname) VALUES (?, ?, ?, ?)")
    .run(7001, "customer", 1, "Test Customer");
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

function stagingTotpForTest(secret, step = Math.floor(Date.now() / 30_000)) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let buffer = 0;
  let bits = 0;
  const keyBytes = [];
  for (const character of secret) {
    buffer = (buffer << 5) | alphabet.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      keyBytes.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
    buffer &= (1 << bits) - 1;
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", Buffer.from(keyBytes)).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  const value =
    ((digest[offset] & 127) << 24) |
    ((digest[offset + 1] & 255) << 16) |
    ((digest[offset + 2] & 255) << 8) |
    (digest[offset + 3] & 255);
  return String(value % 1_000_000).padStart(6, "0");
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

  test("provides a support landing page and gates the staging message inbox", async () => {
    const { env } = createCatalog();
    env.ASSETS = {
      async fetch() {
        return new Response("private support inbox");
      },
    };
    const response = await worker.fetch(
      new Request("https://staging.example/service-center.html"),
      env,
    );
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /Help &amp; Support/);
    assert.match(html, /signed-in customers can create support, refund and dispute requests/);
    assert.match(html, /href="\/support-inbox-staging\.html"/);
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

    const inbox = await worker.fetch(
      new Request("https://staging.example/support-inbox-staging.html"),
      env,
    );
    assert.equal(inbox.status, 302);
    assert.match(inbox.headers.get("location"), /\/signin\.html\?next=/);
  });

  test("serves only supported customer assets and protects authenticated pages", async () => {
    const { env } = createCatalog();
    const assetRequests = [];
    env.ASSETS = {
      async fetch(request) {
        assetRequests.push(new URL(request.url).pathname);
        return new Response("static asset", {
          headers: {
            "Content-Type": new URL(request.url).pathname.endsWith(".html")
              ? "text/html"
              : "text/javascript",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    };
    const protectedPage = await worker.fetch(
      new Request("https://staging.example/profile.html"),
      env,
    );
    assert.equal(protectedPage.status, 302);
    assert.match(protectedPage.headers.get("location"), /\/signin\.html\?next=/);
    assert.deepEqual(assetRequests, []);

    const adminPage = await worker.fetch(
      new Request("https://staging.example/admin.html", {
        headers: { Accept: "text/html" },
      }),
      env,
    );
    assert.equal(adminPage.status, 302);
    assert.match(adminPage.headers.get("location"), /\/admin-login\.html/);
    const unknownApiAsset = await worker.fetch(
      new Request("https://staging.example/api/secret.js"),
      env,
    );
    assert.equal(unknownApiAsset.status, 404);

    const signInPage = await worker.fetch(
      new Request("https://staging.example/signin.html"),
      env,
    );
    assert.equal(signInPage.status, 200);
    assert.equal(signInPage.headers.get("cache-control"), "private, no-store");
    assert.equal(signInPage.headers.get("x-robots-tag"), "noindex, nofollow");
    const signUpPage = await worker.fetch(
      new Request("https://staging.example/signup.html"),
      env,
    );
    assert.equal(signUpPage.status, 200);
    assert.equal(signUpPage.headers.get("cache-control"), "private, no-store");
    assert.equal(signUpPage.headers.get("x-robots-tag"), "noindex, nofollow");
    const sellerApplicationPage = await worker.fetch(
      new Request("https://staging.example/become-seller.html"),
      env,
    );
    assert.equal(sellerApplicationPage.status, 200);
    assert.equal(sellerApplicationPage.headers.get("cache-control"), "private, no-store");
    assert.equal(sellerApplicationPage.headers.get("x-robots-tag"), "noindex, nofollow");
    const signIn = await worker.fetch(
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
    const token = signIn.headers.get("set-cookie")
      ?.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
    assert.ok(token);
    const customerPage = await worker.fetch(
      new Request("https://staging.example/profile.html", {
        headers: { Cookie: `bongora_staging_session=${token}` },
      }),
      env,
    );
    assert.equal(customerPage.status, 200);
    assert.equal(customerPage.headers.get("cache-control"), "private, no-store");
    assert.equal(customerPage.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.ok(assetRequests.includes("/profile.html"));
    assert.ok(assetRequests.includes("/signup.html"));
    assert.ok(assetRequests.includes("/become-seller.html"));

    const script = await worker.fetch(
      new Request("https://staging.example/profile.js"),
      env,
    );
    assert.equal(script.status, 200);
    assert.equal(script.headers.get("cache-control"), "public, max-age=3600");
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
    completed: [
      "public_catalog",
      "staging_identity",
      "customer_signup",
      "seller_application_submission",
      "seller_application_review_api",
      "admin_auth_mfa",
      "admin_category_management",
      "admin_homepage_settings_and_text_banners",
      "seller_store_identity_change_approval",
      "seller_dashboard_and_manual_delivery",
      "seller_product_submission_and_admin_moderation",
      "customer_session_read_api",
      "staging_auth_rate_limits",
      "staging_cart",
      "staging_customer_profile",
      "staging_customer_order_history",
      "staging_customer_item_cancellation",
      "staging_customer_wishlist",
      "staging_customer_notifications",
      "staging_customer_address_book",
      "staging_verified_customer_reviews",
      "customer_frontend_assets",
      "atomic_staging_cod_checkout",
      "owner_assisted_account_recovery",
      "customer_support_tickets",
      "manual_refund_workflow",
      "manual_cod_collection_ledger",
      "seller_payout_workflow",
      "independent_financial_approvals",
      "financial_audit_trail",
      "private_media_metadata_schema",
    ],
    unavailable: [
      "live_import",
      "live_checkout",
      "automated_account_recovery_delivery",
      "employee_and_seller_team_permissions",
      "automated_payment_refunds",
      "payment_integrations",
      "courier_integrations",
      "private_media_delivery",
      "production_deploy",
    ],
  });

  database.prepare("DELETE FROM staging_migrations WHERE version=?")
    .run("0012_atomic_staging_checkout");
  const missingAtomicCheckout = await worker.fetch(
    new Request("https://staging.example/api/staging/status"),
    env,
  );
  assert.equal((await missingAtomicCheckout.json()).migration_complete, false);
  database.prepare("INSERT INTO staging_migrations(version,applied_at) VALUES(?,?)")
    .run("0012_atomic_staging_checkout", "2026-12-14");
  database.prepare("DELETE FROM staging_migrations WHERE version=?")
    .run("0023_staging_recovery_support_finance");
  const missingFinanceAndRecovery = await worker.fetch(
    new Request("https://staging.example/api/staging/status"),
    env,
  );
  assert.equal((await missingFinanceAndRecovery.json()).migration_complete, false);
  database.prepare("INSERT INTO staging_migrations(version,applied_at) VALUES(?,?)")
    .run("0023_staging_recovery_support_finance", "2026-12-14");
  database.prepare("DELETE FROM staging_migrations WHERE version=?")
    .run("0024_catalog_product_moderation");
  const missingProductModeration = await worker.fetch(
    new Request("https://staging.example/api/staging/status"),
    env,
  );
  assert.equal((await missingProductModeration.json()).migration_complete, false);
  database.prepare("INSERT INTO staging_migrations(version,applied_at) VALUES(?,?)")
    .run("0024_catalog_product_moderation", "2026-12-14");
  database.prepare("DELETE FROM staging_migrations WHERE version=?")
    .run("0025_staging_homepage_content");
  const missingHomepageContent = await worker.fetch(
    new Request("https://staging.example/api/staging/status"),
    env,
  );
  assert.equal((await missingHomepageContent.json()).migration_complete, false);
  database.prepare("INSERT INTO staging_migrations(version,applied_at) VALUES(?,?)")
    .run("0025_staging_homepage_content", "2026-12-14");
  database.prepare("DELETE FROM staging_migrations WHERE version=?")
    .run("0026_store_identity_change_requests");
  const missingStoreGovernance = await worker.fetch(
    new Request("https://staging.example/api/staging/status"),
    env,
  );
  assert.equal((await missingStoreGovernance.json()).migration_complete, false);

  const invalidWrite = await worker.fetch(
    new Request("https://staging.example/api/staging/status", { method: "POST" }),
    env,
  );
  assert.equal(invalidWrite.status, 405);
});

test("customer wishlist endpoints preserve frontend contracts and public-product boundaries", async () => {
  const { env, database } = createCatalog();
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
  const token = login.headers.get("set-cookie")
    ?.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
  assert.ok(token);
  const auth = { Cookie: `bongora_staging_session=${token}` };

  const anonymousStatus = await worker.fetch(
    new Request("https://staging.example/api/wishlist/status?ids=11,12"),
    env,
  );
  assert.deepEqual(await anonymousStatus.json(), {
    role: null,
    saved_ids: [],
  });
  const missingIds = await worker.fetch(
    new Request("https://staging.example/api/wishlist/status"),
    env,
  );
  assert.equal(missingIds.status, 400);
  const duplicateIds = await worker.fetch(
    new Request("https://staging.example/api/wishlist/status?ids=11&ids=12"),
    env,
  );
  assert.equal(duplicateIds.status, 400);
  const invalidIds = await worker.fetch(
    new Request("https://staging.example/api/wishlist/status?ids=11,0"),
    env,
  );
  assert.equal(invalidIds.status, 400);
  const anonymousList = await worker.fetch(
    new Request("https://staging.example/api/wishlist"),
    env,
  );
  assert.equal(anonymousList.status, 401);

  const initialStatus = await worker.fetch(
    new Request("https://staging.example/api/wishlist/status?ids=11,12", {
      headers: auth,
    }),
    env,
  );
  assert.deepEqual(await initialStatus.json(), {
    role: "customer",
    saved_ids: [],
  });
  const save = await worker.fetch(
    new Request("https://staging.example/api/wishlist/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_id: 11, saved: true }),
    }),
    env,
  );
  assert.deepEqual(await save.json(), { saved: true });
  const repeatSave = await worker.fetch(
    new Request("https://staging.example/api/wishlist/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_id: 11, saved: true }),
    }),
    env,
  );
  assert.deepEqual(await repeatSave.json(), { saved: true });
  const savedStatus = await worker.fetch(
    new Request("https://staging.example/api/wishlist/status?ids=11,12", {
      headers: auth,
    }),
    env,
  );
  assert.deepEqual(await savedStatus.json(), {
    role: "customer",
    saved_ids: [11],
  });
  const list = await worker.fetch(
    new Request("https://staging.example/api/wishlist", { headers: auth }),
    env,
  );
  assert.deepEqual((await list.json()).products, [{
    id: 11,
    name: "Approved item",
    category: "Books",
    price_paisa: 12500,
    stock: 3,
    image_name: "item.webp",
    store_name: "Store One",
  }]);

  const secondCredential = database.prepare(
    "SELECT password_hash FROM staging_credentials WHERE user_id=?",
  ).get(7001).password_hash;
  database.prepare("INSERT INTO staging_users (id,role,active,fullname) VALUES(?,?,?,?)")
    .run(7002, "customer", 1, "Other Customer");
  database.prepare(`INSERT INTO staging_credentials
    (user_id,email,password_hash,updated_at) VALUES(?,?,?,?)`)
    .run(7002, "other@example.test", secondCredential, "2026-12-14");
  const otherLogin = await worker.fetch(
    new Request("https://staging.example/api/staging/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "other@example.test",
        password: "TestPassword123",
      }),
    }),
    env,
  );
  const otherToken = otherLogin.headers.get("set-cookie")
    ?.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
  assert.ok(otherToken);
  const otherAuth = { Cookie: `bongora_staging_session=${otherToken}` };
  const otherList = await worker.fetch(
    new Request("https://staging.example/api/wishlist", { headers: otherAuth }),
    env,
  );
  assert.deepEqual((await otherList.json()).products, []);
  const otherRemove = await worker.fetch(
    new Request("https://staging.example/api/wishlist/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...otherAuth },
      body: JSON.stringify({ product_id: 11, saved: false }),
    }),
    env,
  );
  assert.deepEqual(await otherRemove.json(), { saved: false });
  const stillSaved = await worker.fetch(
    new Request("https://staging.example/api/wishlist/status?ids=11", {
      headers: auth,
    }),
    env,
  );
  assert.deepEqual((await stillSaved.json()).saved_ids, [11]);

  const hiddenProduct = await worker.fetch(
    new Request("https://staging.example/api/wishlist/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_id: 12, saved: true }),
    }),
    env,
  );
  assert.equal(hiddenProduct.status, 404);
  const suspendedStore = await worker.fetch(
    new Request("https://staging.example/api/wishlist/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_id: 13, saved: true }),
    }),
    env,
  );
  assert.equal(suspendedStore.status, 404);
  const invalidSave = await worker.fetch(
    new Request("https://staging.example/api/wishlist/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_id: "11", saved: true }),
    }),
    env,
  );
  assert.equal(invalidSave.status, 400);

  const remove = await worker.fetch(
    new Request("https://staging.example/api/wishlist/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_id: 11, saved: false }),
    }),
    env,
  );
  assert.deepEqual(await remove.json(), { saved: false });
  const repeatRemove = await worker.fetch(
    new Request("https://staging.example/api/wishlist/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_id: 11, saved: false }),
    }),
    env,
  );
  assert.deepEqual(await repeatRemove.json(), { saved: false });
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM staging_wishlists").get().count,
    0,
  );
});

test("customer notification feed, preferences, watches and read state stay private", async () => {
  const { env, database } = createCatalog();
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
  const token = login.headers.get("set-cookie")
    ?.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
  assert.ok(token);
  const auth = { Cookie: `bongora_staging_session=${token}` };

  const anonymous = await worker.fetch(
    new Request("https://staging.example/api/notifications"),
    env,
  );
  assert.equal(anonymous.status, 401);
  const initial = await worker.fetch(
    new Request("https://staging.example/api/notifications", { headers: auth }),
    env,
  );
  const initialBody = await initial.json();
  assert.deepEqual(initialBody.preferences, {
    product_alerts: 0,
    marketing_opt_in: 0,
  });
  assert.equal(initialBody.unread, 0);
  assert.deepEqual(initialBody.notifications, []);

  const unwishlistedWatch = await worker.fetch(
    new Request("https://staging.example/api/notifications/watch", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_id: 11, enabled: true }),
    }),
    env,
  );
  assert.equal(unwishlistedWatch.status, 409);

  await worker.fetch(
    new Request("https://staging.example/api/wishlist/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_id: 11, saved: true }),
    }),
    env,
  );
  const watch = await worker.fetch(
    new Request("https://staging.example/api/notifications/watch", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_id: 11, enabled: true }),
    }),
    env,
  );
  assert.equal(watch.status, 200);
  const invalidPreferences = await worker.fetch(
    new Request("https://staging.example/api/notifications/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_alerts: 1, marketing_opt_in: false }),
    }),
    env,
  );
  assert.equal(invalidPreferences.status, 400);
  const preferences = await worker.fetch(
    new Request("https://staging.example/api/notifications/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_alerts: true, marketing_opt_in: true }),
    }),
    env,
  );
  assert.equal(preferences.status, 200);
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM staging_notification_consent_history")
      .get().count,
    1,
  );

  database.prepare("UPDATE catalog_variants SET price_paisa=? WHERE id=?")
    .run(11000, 201);
  database.prepare("UPDATE catalog_products SET stock=? WHERE id=?").run(0, 11);
  database.prepare(`INSERT INTO staging_orders
    (id,customer_id,customer_name,phone,delivery_address,delivery_zone,payment_method,
     subtotal_paisa,shipping_paisa,discount_paisa,total_paisa,status,coupon_code,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(8101, 7001, "Test Customer", "", "", "outside", "cod", 11000, 0, 0,
      11000, "placed", "", "2026-12-14T00:00:00.000Z");
  database.prepare(`INSERT INTO staging_order_items
    (id,order_id,product_id,store_id,product_name,variant_id,variant_label,quantity,
     unit_price_paisa,line_total_paisa,status)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
    .run(9101, 8101, 11, 1, "Approved item", 201, "M Blue", 1, 11000, 11000, "placed");

  const changed = await worker.fetch(
    new Request("https://staging.example/api/notifications", { headers: auth }),
    env,
  );
  const changedBody = await changed.json();
  assert.equal(changedBody.unread, 2);
  assert.deepEqual(changedBody.watches, [{ product_id: 11, name: "Approved item" }]);
  assert.ok(changedBody.notifications.some((item) => item.title === "Price decreased: Approved item"));
  assert.ok(changedBody.notifications.some((item) => item.title === "Order #8101 · placed"));
  const priceAlert = changedBody.notifications.find((item) =>
    item.title === "Price decreased: Approved item",
  );
  const secondCredential = database.prepare(
    "SELECT password_hash FROM staging_credentials WHERE user_id=?",
  ).get(7001).password_hash;
  database.prepare("INSERT INTO staging_users (id,role,active,fullname) VALUES(?,?,?,?)")
    .run(7002, "customer", 1, "Other Customer");
  database.prepare(`INSERT INTO staging_credentials
    (user_id,email,password_hash,updated_at) VALUES(?,?,?,?)`)
    .run(7002, "other@example.test", secondCredential, "2026-12-14");
  const otherLogin = await worker.fetch(
    new Request("https://staging.example/api/staging/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "other@example.test",
        password: "TestPassword123",
      }),
    }),
    env,
  );
  const otherToken = otherLogin.headers.get("set-cookie")
    ?.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
  assert.ok(otherToken);
  const otherAuth = { Cookie: `bongora_staging_session=${otherToken}` };
  const otherMark = await worker.fetch(
    new Request("https://staging.example/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...otherAuth },
      body: JSON.stringify({ id: priceAlert.id }),
    }),
    env,
  );
  assert.equal(otherMark.status, 200);
  const unchanged = await worker.fetch(
    new Request("https://staging.example/api/notifications", { headers: auth }),
    env,
  );
  assert.equal((await unchanged.json()).unread, 2);

  const marked = await worker.fetch(
    new Request("https://staging.example/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ id: priceAlert.id }),
    }),
    env,
  );
  assert.deepEqual(await marked.json(), { message: "Marked as read" });
  const unread = await worker.fetch(
    new Request("https://staging.example/api/notifications", { headers: auth }),
    env,
  );
  assert.equal((await unread.json()).unread, 1);

  database.prepare("UPDATE catalog_products SET stock=? WHERE id=?").run(2, 11);
  const backInStock = await worker.fetch(
    new Request("https://staging.example/api/notifications", { headers: auth }),
    env,
  );
  assert.ok((await backInStock.json()).notifications.some(
    (item) => item.title === "Back in stock: Approved item",
  ));
  const unwatch = await worker.fetch(
    new Request("https://staging.example/api/notifications/watch", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ product_id: 11, enabled: false }),
    }),
    env,
  );
  assert.equal(unwatch.status, 200);
});

test("customer address book keeps one owned default in sync with checkout details", async () => {
  const { env, database } = createCatalog();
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
  const token = login.headers.get("set-cookie")
    ?.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
  assert.ok(token);
  const auth = { Cookie: `bongora_staging_session=${token}` };
  const initial = await worker.fetch(
    new Request("https://staging.example/api/experience/profile", { headers: auth }),
    env,
  );
  const initialBody = await initial.json();
  assert.deepEqual(initialBody.addresses, []);
  assert.deepEqual(initialBody.counts, { orders: 0, wishlist: 0 });

  const firstAddress = await worker.fetch(
    new Request("https://staging.example/api/experience/address", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({
        label: "Home",
        recipient: "Test Customer",
        phone: "1234567890",
        address: "123 Main Street, Unit 1",
        zone: "dhaka",
        is_default: false,
      }),
    }),
    env,
  );
  assert.equal(firstAddress.status, 200);
  const afterFirst = await worker.fetch(
    new Request("https://staging.example/api/experience/profile", { headers: auth }),
    env,
  );
  const firstModel = await afterFirst.json();
  const home = firstModel.addresses[0];
  assert.equal(home.is_default, 1);
  assert.equal(firstModel.profile.delivery_address, home.address);
  assert.equal(firstModel.profile.phone, home.phone);
  assert.equal(firstModel.profile.delivery_zone, "dhaka");

  const secondAddress = await worker.fetch(
    new Request("https://staging.example/api/experience/address", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({
        label: "Work",
        recipient: "Test Customer",
        phone: "+12345678901",
        address: "456 Work Avenue, Floor 2",
        zone: "outside",
        is_default: true,
      }),
    }),
    env,
  );
  assert.equal(secondAddress.status, 200);
  const afterSecond = await worker.fetch(
    new Request("https://staging.example/api/experience/profile", { headers: auth }),
    env,
  );
  const secondModel = await afterSecond.json();
  const work = secondModel.addresses.find((address) => address.label === "Work");
  assert.equal(work.is_default, 1);
  assert.equal(secondModel.addresses.filter((address) => address.is_default === 1).length, 1);
  assert.equal(secondModel.profile.delivery_address, work.address);
  assert.equal(secondModel.profile.delivery_zone, "outside");

  const secondCredential = database.prepare(
    "SELECT password_hash FROM staging_credentials WHERE user_id=?",
  ).get(7001).password_hash;
  database.prepare("INSERT INTO staging_users (id,role,active,fullname) VALUES(?,?,?,?)")
    .run(7002, "customer", 1, "Other Customer");
  database.prepare(`INSERT INTO staging_credentials
    (user_id,email,password_hash,updated_at) VALUES(?,?,?,?)`)
    .run(7002, "other@example.test", secondCredential, "2026-12-14");
  const otherLogin = await worker.fetch(
    new Request("https://staging.example/api/staging/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "other@example.test",
        password: "TestPassword123",
      }),
    }),
    env,
  );
  const otherToken = otherLogin.headers.get("set-cookie")
    ?.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
  assert.ok(otherToken);
  const otherDelete = await worker.fetch(
    new Request("https://staging.example/api/experience/address-delete", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `bongora_staging_session=${otherToken}`,
      },
      body: JSON.stringify({ id: home.id }),
    }),
    env,
  );
  assert.equal(otherDelete.status, 404);
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM staging_customer_addresses WHERE user_id=?")
      .get(7001).count,
    2,
  );

  await worker.fetch(
    new Request("https://staging.example/api/experience/address-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ id: work.id }),
    }),
    env,
  );
  const afterDelete = await worker.fetch(
    new Request("https://staging.example/api/experience/profile", { headers: auth }),
    env,
  );
  const deletedModel = await afterDelete.json();
  assert.equal(deletedModel.addresses.length, 1);
  assert.equal(deletedModel.addresses[0].is_default, 1);
  assert.equal(deletedModel.profile.delivery_address, home.address);
  await worker.fetch(
    new Request("https://staging.example/api/experience/address-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ id: home.id }),
    }),
    env,
  );
  const empty = await worker.fetch(
    new Request("https://staging.example/api/experience/profile", { headers: auth }),
    env,
  );
  const emptyModel = await empty.json();
  assert.deepEqual(emptyModel.addresses, []);
  assert.equal(emptyModel.profile.delivery_address, "");
  assert.equal(emptyModel.profile.delivery_zone, "outside");
});

test("customer reviews require delivered purchases and remain author-owned", async () => {
  const { env, database } = createCatalog();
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
  const token = login.headers.get("set-cookie")
    ?.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
  assert.ok(token);
  const auth = { Cookie: `bongora_staging_session=${token}` };
  const review = {
    target_type: "product",
    target_id: 11,
    rating: 5,
    body: "A useful, well-made product.",
  };
  const unverified = await worker.fetch(
    new Request("https://staging.example/api/reviews/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify(review),
    }),
    env,
  );
  assert.equal(unverified.status, 403);

  database.prepare(`INSERT INTO staging_orders
    (id,customer_id,customer_name,phone,delivery_address,delivery_zone,payment_method,
     subtotal_paisa,shipping_paisa,discount_paisa,total_paisa,status,coupon_code,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(8201, 7001, "Test Customer", "", "", "outside", "cod", 12000, 0, 0,
      12000, "placed", "", "2026-12-14T00:00:00.000Z");
  database.prepare(`INSERT INTO staging_order_items
    (id,order_id,product_id,store_id,product_name,variant_id,variant_label,quantity,
     unit_price_paisa,line_total_paisa,status)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
    .run(9201, 8201, 11, 1, "Approved item", 201, "M Blue", 1, 12000, 12000, "placed");
  database.prepare("UPDATE staging_order_items SET status='delivered' WHERE id=?")
    .run(9201);

  const saved = await worker.fetch(
    new Request("https://staging.example/api/reviews/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify(review),
    }),
    env,
  );
  assert.deepEqual(await saved.json(), { message: "Saved successfully" });
  const firstReview = database.prepare(
    "SELECT id FROM catalog_reviews WHERE author_id=? AND target_id=?",
  ).get(7001, 11);
  const updated = await worker.fetch(
    new Request("https://staging.example/api/reviews/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ ...review, rating: 4, body: "Updated after delivery." }),
    }),
    env,
  );
  assert.equal(updated.status, 200);
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM catalog_reviews WHERE author_id=?")
      .get(7001).count,
    1,
  );
  assert.equal(
    database.prepare("SELECT id FROM catalog_reviews WHERE author_id=? AND target_id=?")
      .get(7001, 11).id,
    firstReview.id,
  );

  const publicReviews = await worker.fetch(
    new Request("https://staging.example/api/reviews?type=product&id=11", {
      headers: auth,
    }),
    env,
  );
  const publicBody = await publicReviews.json();
  assert.equal(publicBody.count, 2);
  assert.equal(publicBody.average, 4);
  assert.ok(publicBody.reviews.some((entry) =>
    entry.fullname === "Test Customer" &&
    entry.body === "Updated after delivery." &&
    entry.can_delete === true,
  ));
  const profile = await worker.fetch(
    new Request("https://staging.example/api/experience/profile", { headers: auth }),
    env,
  );
  assert.ok((await profile.json()).reviews.some((entry) => entry.id === firstReview.id));

  const removed = await worker.fetch(
    new Request("https://staging.example/api/reviews/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ review_id: firstReview.id }),
    }),
    env,
  );
  assert.equal(removed.status, 200);
  const afterRemoval = await worker.fetch(
    new Request("https://staging.example/api/reviews?type=product&id=11", {
      headers: auth,
    }),
    env,
  );
  assert.equal((await afterRemoval.json()).count, 1);
  const republish = await worker.fetch(
    new Request("https://staging.example/api/reviews/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify(review),
    }),
    env,
  );
  assert.equal(republish.status, 409);
});

test("supports staging login, cart, quote, checkout and idempotency", async () => {
  const { env, database } = createCatalog();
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
  const me = await worker.fetch(
    new Request("https://staging.example/api/me", { headers: auth }),
    env,
  );
  assert.deepEqual((await me.json()).user, {
    id: 7001,
    fullname: "Test Customer",
    email: "customer@example.test",
    role: "customer",
  });

  const emptyProfile = await worker.fetch(
    new Request("https://staging.example/api/customer/profile", { headers: auth }),
    env,
  );
  assert.deepEqual((await emptyProfile.json()).profile, {
    fullname: "Test Customer",
    email: "customer@example.test",
    phone: "",
    delivery_address: "",
    delivery_zone: "outside",
  });
  const saveProfile = await worker.fetch(
    new Request("https://staging.example/api/customer/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({
        fullname: "Updated Customer",
        phone: "+8801700000000",
        delivery_address: "12 Example Road, Dhaka",
        delivery_zone: "dhaka",
      }),
    }),
    env,
  );
  assert.equal(saveProfile.status, 200);
  const savedProfile = await worker.fetch(
    new Request("https://staging.example/api/customer/profile", { headers: auth }),
    env,
  );
  assert.deepEqual((await savedProfile.json()).profile, {
    fullname: "Updated Customer",
    email: "customer@example.test",
    phone: "+8801700000000",
    delivery_address: "12 Example Road, Dhaka",
    delivery_zone: "dhaka",
  });

  const compatibleSignIn = await worker.fetch(
    new Request("https://staging.example/api/signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "customer@example.test",
        password: "TestPassword123",
      }),
    }),
    env,
  );
  assert.equal(compatibleSignIn.status, 200);
  assert.equal((await compatibleSignIn.json()).fullname, "Updated Customer");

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
  assert.equal(firstBody.order_id, 1);
  assert.equal(
    database.prepare("SELECT stock FROM catalog_variants WHERE id=201").get().stock,
    2,
  );
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM staging_coupon_redemptions").get().count,
    1,
  );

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
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM staging_orders").get().count,
    1,
  );
  assert.equal(
    database.prepare("SELECT stock FROM catalog_variants WHERE id=201").get().stock,
    2,
  );

  const reusedCoupon = await worker.fetch(
    new Request("https://staging.example/api/orders/place", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({
        ...orderRequest,
        request_key: "second_checkout_key_1234",
      }),
    }),
    env,
  );
  assert.equal(reusedCoupon.status, 409);
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM staging_orders").get().count,
    1,
  );

  const orderList = await worker.fetch(
    new Request("https://staging.example/api/orders", {
      headers: auth,
    }),
    env,
  );
  assert.equal(orderList.status, 200);
  const order = (await orderList.json()).orders[0];
  assert.equal(order.id, firstBody.order_id);
  assert.equal(order.status, "placed");
  assert.equal(order.items.length, 1);
  assert.equal(order.items[0].status, "placed");
  const itemId = order.items[0].id;

  const history = await worker.fetch(
    new Request(`https://staging.example/api/orders/history?item_id=${itemId}`, {
      headers: auth,
    }),
    env,
  );
  assert.equal(history.status, 200);
  assert.deepEqual((await history.json()).history.map((event) => event.new_status), ["placed"]);
  const historyWrite = await worker.fetch(
    new Request(`https://staging.example/api/orders/history?item_id=${itemId}`, {
      method: "POST",
      headers: auth,
    }),
    env,
  );
  assert.equal(historyWrite.status, 405);

  const secondCredential = database.prepare(
    "SELECT password_hash FROM staging_credentials WHERE user_id=?",
  ).get(7001).password_hash;
  database.prepare("INSERT INTO staging_users (id,role,active,fullname) VALUES(?,?,?,?)")
    .run(7002, "customer", 1, "Other Customer");
  database.prepare(`INSERT INTO staging_credentials
    (user_id,email,password_hash,updated_at) VALUES(?,?,?,?)`)
    .run(7002, "other@example.test", secondCredential, "2026-12-14");
  const otherLogin = await worker.fetch(
    new Request("https://staging.example/api/staging/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "other@example.test",
        password: "TestPassword123",
      }),
    }),
    env,
  );
  const otherToken = otherLogin.headers.get("set-cookie")
    ?.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
  assert.ok(otherToken);
  const otherAuth = { Cookie: `bongora_staging_session=${otherToken}` };
  const otherOrders = await worker.fetch(
    new Request("https://staging.example/api/orders", { headers: otherAuth }),
    env,
  );
  assert.deepEqual((await otherOrders.json()).orders, []);
  const otherHistory = await worker.fetch(
    new Request(`https://staging.example/api/orders/history?item_id=${itemId}`, {
      headers: otherAuth,
    }),
    env,
  );
  assert.equal(otherHistory.status, 404);
  const otherCancel = await worker.fetch(
    new Request("https://staging.example/api/orders/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...otherAuth },
      body: JSON.stringify({ item_id: itemId }),
    }),
    env,
  );
  assert.equal(otherCancel.status, 404);

  const cancel = await worker.fetch(
    new Request("https://staging.example/api/orders/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ item_id: itemId }),
    }),
    env,
  );
  assert.equal(cancel.status, 200);
  assert.equal(
    database.prepare("SELECT stock FROM catalog_variants WHERE id=201").get().stock,
    3,
  );
  const cancelledOrders = await worker.fetch(
    new Request("https://staging.example/api/orders", { headers: auth }),
    env,
  );
  const cancelledOrder = (await cancelledOrders.json()).orders[0];
  assert.equal(cancelledOrder.status, "cancelled");
  assert.equal(cancelledOrder.subtotal_paisa, 0);
  assert.equal(cancelledOrder.shipping_paisa, 0);
  assert.equal(cancelledOrder.total_paisa, 0);
  const repeatedCancel = await worker.fetch(
    new Request("https://staging.example/api/orders/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ item_id: itemId }),
    }),
    env,
  );
  assert.equal(repeatedCancel.status, 409);
  assert.equal(
    database.prepare("SELECT stock FROM catalog_variants WHERE id=201").get().stock,
    3,
  );

  const logout = await worker.fetch(
    new Request("https://staging.example/api/signout", {
      method: "POST",
      headers: auth,
    }),
    env,
  );
  assert.equal(logout.status, 200);
  const signedOutMe = await worker.fetch(
    new Request("https://staging.example/api/me", { headers: auth }),
    env,
  );
  assert.equal((await signedOutMe.json()).user, null);
});

test("accepts legacy PBKDF2 password hashes from the Python account store", async () => {
  const { env, database } = createCatalog();
  const salt = Buffer.alloc(16, 7);
  const digest = pbkdf2Sync("TestPassword123", salt, 600_000, 32, "sha256");
  database.prepare("UPDATE staging_credentials SET password_hash=? WHERE user_id=?")
    .run(`pbkdf2_sha256$600000$${salt.toString("hex")}$${digest.toString("hex")}`, 7001);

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

  const invalid = await worker.fetch(
    new Request("https://staging.example/api/staging/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "customer@example.test",
        password: "WrongPassword123",
      }),
    }),
    env,
  );
  assert.equal(invalid.status, 401);
});

test("generic staging sign-in cannot create admin sessions", async () => {
  const { env, database } = createCatalog();
  const customerCredential = database
    .prepare("SELECT password_hash,updated_at FROM staging_credentials WHERE user_id=7001")
    .get();
  const adminUser = database
    .prepare(`INSERT INTO staging_users(role,active,revision,fullname)
      VALUES('admin',1,0,'Staging Administrator')`)
    .run();
  database.prepare(`INSERT INTO staging_credentials(user_id,email,password_hash,updated_at)
    VALUES(?,?,?,?)`)
    .run(
      adminUser.lastInsertRowid,
      "admin@example.test",
      customerCredential.password_hash,
      customerCredential.updated_at,
    );

  for (const route of ["/api/staging/login", "/api/seller-signin"]) {
    const response = await worker.fetch(
      new Request(`https://staging.example${route}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "admin@example.test",
          password: "TestPassword123",
        }),
      }),
      env,
    );
    assert.equal(response.status, 403);
  }
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM staging_sessions WHERE user_id=?")
      .get(adminUser.lastInsertRowid).count,
    0,
  );
});

test("admin bootstrap is one-use and MFA-protected seller approval creates the owned store", async () => {
  const { env, database } = createCatalog();
  const bootstrapToken = randomBytes(32).toString("hex");
  env.ADMIN_BOOTSTRAP_TOKEN = bootstrapToken;
  const setupBody = {
    fullname: "Staging Administrator",
    email: "admin@example.test",
    password: "AdminPassword123",
    setup_key: bootstrapToken,
  };
  const setupStatus = await worker.fetch(
    new Request("https://staging.example/api/admin/setup-status"),
    env,
  );
  assert.deepEqual(await setupStatus.json(), {
    setup_available: true,
    bootstrap_configured: true,
  });
  const createAdmin = () => worker.fetch(
    new Request("https://staging.example/api/admin/first-setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(setupBody),
    }),
    env,
  );
  assert.equal((await createAdmin()).status, 201);
  assert.equal((await createAdmin()).status, 409);
  assert.equal(
    database.prepare("SELECT owner_user_id FROM staging_admin_bootstrap WHERE id=1")
      .get().owner_user_id,
    database.prepare("SELECT user_id FROM staging_credentials WHERE email=?")
      .get(setupBody.email).user_id,
  );

  const adminLogin = await worker.fetch(
    new Request("https://staging.example/api/admin-signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: setupBody.email,
        password: setupBody.password,
      }),
    }),
    env,
  );
  assert.equal(adminLogin.status, 200);
  const initialToken = adminLogin.headers.get("set-cookie")
    .match(/^bongora_staging_session=([a-f0-9]{64})/)[1];
  const initialAuth = { Cookie: `bongora_staging_session=${initialToken}` };
  const lockedApplications = await worker.fetch(
    new Request("https://staging.example/api/admin/applications", {
      headers: initialAuth,
    }),
    env,
  );
  assert.equal(lockedApplications.status, 403);
  assert.equal((await lockedApplications.json()).mfa_enrollment_required, true);

  const mfaSetup = await worker.fetch(
    new Request("https://staging.example/api/admin-mfa/setup", {
      method: "POST",
      headers: { ...initialAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ password: setupBody.password }),
    }),
    env,
  );
  assert.equal(mfaSetup.status, 200);
  const { secret, uri } = await mfaSetup.json();
  assert.match(uri, /^otpauth:\/\/totp\/BongoraBD%3Aadmin%40example\.test\?/);
  const enableMfa = await worker.fetch(
    new Request("https://staging.example/api/admin-mfa/enable", {
      method: "POST",
      headers: { ...initialAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        password: setupBody.password,
        code: stagingTotpForTest(secret),
      }),
    }),
    env,
  );
  assert.equal(enableMfa.status, 200);
  const { recovery_codes: recoveryCodes } = await enableMfa.json();
  assert.equal(recoveryCodes.length, 8);
  assert.equal(
    (await worker.fetch(
      new Request("https://staging.example/api/admin/applications", {
        headers: initialAuth,
      }),
      env,
    )).status,
    401,
  );

  const otp = stagingTotpForTest(secret, Math.floor(Date.now() / 30_000) + 1);
  const signInWithOtp = () => worker.fetch(
    new Request("https://staging.example/api/admin-signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: setupBody.email,
        password: setupBody.password,
        otp,
      }),
    }),
    env,
  );
  const authenticatedAdmin = await signInWithOtp();
  assert.equal(authenticatedAdmin.status, 200);
  assert.equal((await signInWithOtp()).status, 401);
  const adminToken = authenticatedAdmin.headers.get("set-cookie")
    .match(/^bongora_staging_session=([a-f0-9]{64})/)[1];
  const adminAuth = { Cookie: `bongora_staging_session=${adminToken}` };

  const defaultWebsiteSettings = await worker.fetch(
    new Request("https://staging.example/api/admin/website-settings", {
      headers: adminAuth,
    }),
    env,
  );
  assert.equal(defaultWebsiteSettings.status, 200);
  assert.equal(
    (await defaultWebsiteSettings.json()).settings.shipping_dhaka_paisa,
    "6000",
  );
  const homepageSettingsHead = await worker.fetch(
    new Request("https://staging.example/api/admin/website-settings", {
      method: "HEAD",
      headers: adminAuth,
    }),
    env,
  );
  assert.equal(homepageSettingsHead.status, 200);
  assert.equal(await homepageSettingsHead.text(), "");
  const bannerListHead = await worker.fetch(
    new Request("https://staging.example/api/admin/banners", {
      method: "HEAD",
      headers: adminAuth,
    }),
    env,
  );
  assert.equal(bannerListHead.status, 200);
  assert.equal(await bannerListHead.text(), "");
  const saveWebsiteSettings = (settings) => worker.fetch(
    new Request("https://staging.example/api/admin/website-settings", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    }),
    env,
  );
  assert.equal((await saveWebsiteSettings({
    hero_title: "<script>Staging headline</script>",
    show_categories: "0",
    featured_product_ids: "11",
    shipping_dhaka_paisa: "7000",
  })).status, 200);
  assert.equal((await saveWebsiteSettings({
    featured_product_ids: "999999",
  })).status, 400);
  const homepageAfterSettings = await worker.fetch(
    new Request("https://staging.example/"),
    env,
  );
  const homepageHtml = await homepageAfterSettings.text();
  assert.match(homepageHtml, /&lt;script&gt;Staging headline&lt;\/script&gt;/);
  assert.doesNotMatch(homepageHtml, /id="categories-title"/);

  const saveBanner = (banner) => worker.fetch(
    new Request("https://staging.example/api/admin/banners/save", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify(banner),
    }),
    env,
  );
  const bannerCreated = await saveBanner({
    title: "<script>Staging announcement</script>",
    description: "Text-only homepage banner.",
    button_label: "Browse",
    button_url: "/products.html",
    position: 10,
    visible: 1,
  });
  assert.equal(bannerCreated.status, 200);
  assert.equal((await saveBanner({
    title: "Unsafe destination",
    description: "",
    button_label: "Open",
    button_url: "https://example.test/",
    position: 20,
    visible: 1,
  })).status, 400);
  const homepageWithBanner = await worker.fetch(
    new Request("https://staging.example/"),
    env,
  );
  assert.match(await homepageWithBanner.text(), /&lt;script&gt;Staging announcement&lt;\/script&gt;/);
  const bannerList = await worker.fetch(
    new Request("https://staging.example/api/admin/banners", {
      headers: adminAuth,
    }),
    env,
  );
  assert.equal((await bannerList.json()).banners.length, 1);
  const bannerImageRejected = await saveBanner({
    title: "Image request",
    description: "",
    button_label: "Browse",
    button_url: "/products.html",
    image_base64: "data:image/png;base64,",
  });
  assert.equal(bannerImageRejected.status, 400);

  const secondAdmin = await worker.fetch(
    new Request("https://staging.example/api/admin/accounts", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        fullname: "Independent Reviewer",
        email: "reviewer@example.test",
        password: "ReviewerPassword123",
        current_password: setupBody.password,
      }),
    }),
    env,
  );
  assert.equal(secondAdmin.status, 201);
  assert.equal(
    database.prepare(`SELECT u.role,c.email FROM staging_users u
      JOIN staging_credentials c ON c.user_id=u.id WHERE c.email=?`)
      .get("reviewer@example.test").role,
    "admin",
  );
  const rejectedAdminCreation = await worker.fetch(
    new Request("https://staging.example/api/admin/accounts", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        fullname: "Unverified Admin",
        email: "unverified@example.test",
        password: "ReviewerPassword123",
        current_password: "WrongCurrentPassword",
      }),
    }),
    env,
  );
  assert.equal(rejectedAdminCreation.status, 403);

  const customerLogin = await worker.fetch(
    new Request("https://staging.example/api/signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "customer@example.test",
        password: "TestPassword123",
      }),
    }),
    env,
  );
  assert.equal(customerLogin.status, 200);
  const customerToken = customerLogin.headers.get("set-cookie")
    .match(/^bongora_staging_session=([a-f0-9]{64})/)[1];
  const shippingQuote = await worker.fetch(
    new Request("https://staging.example/api/cart/quote", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `bongora_staging_session=${customerToken}`,
      },
      body: JSON.stringify({
        items: [{ id: 11, quantity: 1 }],
        delivery_zone: "dhaka",
      }),
    }),
    env,
  );
  assert.equal(shippingQuote.status, 200);
  assert.equal((await shippingQuote.json()).shipping_paisa, 7000);
  const customerAccess = await worker.fetch(
    new Request("https://staging.example/api/admin/applications", {
      headers: { Cookie: `bongora_staging_session=${customerToken}` },
    }),
    env,
  );
  assert.equal(customerAccess.status, 403);

  env.ASSETS = { async fetch() { return new Response("admin dashboard asset"); } };
  const dashboardRedirect = await worker.fetch(
    new Request("https://staging.example/admin.html"),
    env,
  );
  assert.match(dashboardRedirect.headers.get("location"), /\/admin-login\.html$/);
  const protectedDashboard = await worker.fetch(
    new Request("https://staging.example/admin-dashboard.html", {
      headers: adminAuth,
    }),
    env,
  );
  assert.equal(protectedDashboard.status, 200);
  assert.equal(protectedDashboard.headers.get("cache-control"), "private, no-store");
  assert.equal(protectedDashboard.headers.get("x-robots-tag"), "noindex, nofollow");

  const sellerId = Number(database.prepare(`INSERT INTO staging_users
    (role,active,revision,fullname) VALUES('seller_pending',1,0,'Pending Seller')`)
    .run().lastInsertRowid);
  database.prepare(`INSERT INTO staging_credentials
    (user_id,email,password_hash,updated_at) VALUES(?,?,?,?)`)
    .run(sellerId, "seller@example.test", "unused", "2026-12-14");
  const applicationId = Number(database.prepare(`INSERT INTO staging_seller_applications
    (user_id,shop,phone,category,about,submitted_at)
    VALUES(?,?,?,?,?,?)`)
    .run(sellerId, "Seller Shop", "01234567890", "Books", "A seller application", "2026-12-14")
    .lastInsertRowid);

  const applications = await worker.fetch(
    new Request("https://staging.example/api/admin/applications", {
      headers: adminAuth,
    }),
    env,
  );
  assert.equal(applications.status, 200);
  assert.equal((await applications.json()).applications[0].id, applicationId);
  const approve = () => worker.fetch(
    new Request("https://staging.example/api/admin/review", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        application_id: applicationId,
        decision: "approved",
      }),
    }),
    env,
  );
  assert.equal((await approve()).status, 200);
  assert.equal((await approve()).status, 409);
  assert.equal(
    database.prepare("SELECT role FROM staging_users WHERE id=?").get(sellerId).role,
    "seller",
  );
  const store = database.prepare(`SELECT id,owner_user_id,name,category,about
    FROM catalog_stores WHERE owner_user_id=?`).get(sellerId);
  assert.equal(store.owner_user_id, sellerId);
  assert.equal(store.name, "Seller Shop");
  assert.equal(store.category, "Books");
  assert.equal(store.about, "A seller application");
  assert.equal(
    database.prepare(`SELECT COUNT(*) AS count FROM staging_audit_events
      WHERE actor_id=? AND event='seller_application_approved' AND target_id=?`)
      .get(Number(database.prepare("SELECT id FROM staging_users WHERE role='admin'").get().id), applicationId)
      .count,
    1,
  );

  const sellerSession = randomBytes(32).toString("hex");
  database.prepare(`INSERT INTO staging_sessions(id,user_id,expires_at,device)
    VALUES(?,?,?,'seller test')`)
    .run(
      createHash("sha256").update(sellerSession).digest("hex"),
      sellerId,
      Math.floor(Date.now() / 1000) + 3600,
    );
  const sellerAuth = { Cookie: `bongora_staging_session=${sellerSession}` };
  const sellerProductsBefore = await worker.fetch(
    new Request("https://staging.example/api/seller/products", {
      headers: sellerAuth,
    }),
    env,
  );
  assert.equal(sellerProductsBefore.status, 200);
  assert.deepEqual((await sellerProductsBefore.json()).products, []);
  const sellerStoreResponse = await worker.fetch(
    new Request("https://staging.example/api/seller/store", {
      headers: sellerAuth,
    }),
    env,
  );
  assert.equal(sellerStoreResponse.status, 200);
  assert.equal((await sellerStoreResponse.json()).store.name, "Seller Shop");
  const submitStoreChange = (data) => worker.fetch(
    new Request("https://staging.example/api/seller/store", {
      method: "POST",
      headers: { ...sellerAuth, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
    env,
  );
  const storeChange = await submitStoreChange({
    name: "Seller Shop Updated",
    category: "Books",
    about: "Updated seller store information.",
    reason: "The store name and description need correction.",
  });
  assert.equal(storeChange.status, 200);
  const storeChangeId = (await storeChange.json()).request_id;
  assert.equal(
    database.prepare("SELECT name FROM catalog_stores WHERE id=?").get(store.id).name,
    "Seller Shop",
  );
  assert.equal((await submitStoreChange({
    name: "Duplicate Request",
    category: "Books",
    about: "A second change request.",
    reason: "A duplicate request must be blocked.",
  })).status, 409);
  const sellerStoreChanges = await worker.fetch(
    new Request("https://staging.example/api/store-changes?status=pending", {
      headers: sellerAuth,
    }),
    env,
  );
  assert.equal((await sellerStoreChanges.json()).requests[0].id, storeChangeId);
  const adminStoreChanges = await worker.fetch(
    new Request("https://staging.example/api/store-changes?summary=1", {
      headers: adminAuth,
    }),
    env,
  );
  assert.equal((await adminStoreChanges.json()).pending, 1);
  const reviewStoreChange = (decision, note) => worker.fetch(
    new Request("https://staging.example/api/store-changes/review", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ request_id: storeChangeId, decision, note }),
    }),
    env,
  );
  assert.equal((await reviewStoreChange("approved", "")).status, 200);
  assert.equal(
    database.prepare("SELECT name,about FROM catalog_stores WHERE id=?")
      .get(store.id).name,
    "Seller Shop Updated",
  );
  const rejectedStoreChange = await submitStoreChange({
    name: "Rejected Store Name",
    category: "Books",
    about: "Proposed description for review.",
    reason: "Requesting a second identity review.",
  });
  assert.equal(rejectedStoreChange.status, 200);
  const rejectedStoreChangeId = (await rejectedStoreChange.json()).request_id;
  const rejectStoreChange = (note) => worker.fetch(
    new Request("https://staging.example/api/store-changes/review", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        request_id: rejectedStoreChangeId,
        decision: "rejected",
        note,
      }),
    }),
    env,
  );
  assert.equal((await rejectStoreChange("No")).status, 400);
  assert.equal((await rejectStoreChange("Please keep your current approved identity.")).status, 200);
  const withdrawnStoreChange = await submitStoreChange({
    name: "Withdrawn Store Name",
    category: "Books",
    about: "Another proposed store description.",
    reason: "I would like to submit a temporary request.",
  });
  assert.equal(withdrawnStoreChange.status, 200);
  const withdrawnId = (await withdrawnStoreChange.json()).request_id;
  const withdrawn = await worker.fetch(
    new Request("https://staging.example/api/store-changes/withdraw", {
      method: "POST",
      headers: { ...sellerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ request_id: withdrawnId }),
    }),
    env,
  );
  assert.equal(withdrawn.status, 200);

  const submitProduct = (data) => worker.fetch(
    new Request("https://staging.example/api/seller/product-create", {
      method: "POST",
      headers: { ...sellerAuth, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
    env,
  );
  const invalidProduct = await submitProduct({
    name: "Invalid product",
    category: "Hidden category",
    description: "A test description",
    price_paisa: 2500,
    stock: 5,
  });
  assert.equal(invalidProduct.status, 400);
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM catalog_products WHERE store_id=?")
      .get(store.id).count,
    0,
  );
  const productSubmission = await submitProduct({
    name: "Seller-created book",
    category: "Books",
    description: "A seller-submitted product description.",
    short_description: "A seller-created test listing.",
    brand: "Test Press",
    price_paisa: 2500,
    stock: 7,
  });
  assert.equal(productSubmission.status, 201);
  const submittedProduct = await productSubmission.json();
  assert.equal(submittedProduct.status, "pending");
  assert.equal(
    database.prepare("SELECT store_id,status FROM catalog_products WHERE id=?")
      .get(submittedProduct.product_id).store_id,
    store.id,
  );

  const pendingPublic = await worker.fetch(
    new Request("https://staging.example/api/product?id=" + submittedProduct.product_id),
    env,
  );
  assert.equal((await pendingPublic.json()).product, null);
  const productQueue = await worker.fetch(
    new Request("https://staging.example/api/admin/products", {
      headers: adminAuth,
    }),
    env,
  );
  assert.equal(productQueue.status, 200);
  assert.ok((await productQueue.json()).products.some(
    (product) => product.id === submittedProduct.product_id,
  ));
  const saveCategory = (data) => worker.fetch(
    new Request("https://staging.example/api/admin/categories/save", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
    env,
  );
  const categoryCreate = await saveCategory({
    name: "Admin Test Category",
    description: "Test-only category",
    icon: "▣",
    position: 90,
    visible: 1,
    parent_id: null,
  });
  assert.equal(categoryCreate.status, 200);
  const categoryId = (await categoryCreate.json()).category_id;
  assert.equal((await saveCategory({
    name: "books",
    description: "",
    icon: "◈",
    position: 100,
    visible: 1,
  })).status, 409);
  assert.equal((await saveCategory({
    id: 1,
    name: "Renamed books",
    description: "Products already use this category",
    icon: "◈",
    position: 10,
    visible: 1,
  })).status, 409);
  const childCategory = await saveCategory({
    name: "Admin Test Child",
    description: "",
    icon: "◈",
    position: 91,
    visible: 1,
    parent_id: categoryId,
  });
  assert.equal(childCategory.status, 200);
  const childCategoryId = (await childCategory.json()).category_id;
  const hideCategory = await saveCategory({
    id: categoryId,
    name: "Admin Test Category",
    description: "Hidden parent",
    icon: "▣",
    position: 90,
    visible: 0,
    parent_id: null,
  });
  assert.equal(hideCategory.status, 200);
  const publicCategories = await worker.fetch(
    new Request("https://staging.example/api/categories"),
    env,
  );
  assert.equal(
    (await publicCategories.json()).categories.some(
      (category) => category.id === childCategoryId,
    ),
    false,
  );
  const blockedCategoryDelete = await worker.fetch(
    new Request("https://staging.example/api/admin/categories/delete", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ id: categoryId }),
    }),
    env,
  );
  assert.equal(blockedCategoryDelete.status, 409);
  for (const id of [childCategoryId, categoryId]) {
    const deleted = await worker.fetch(
      new Request("https://staging.example/api/admin/categories/delete", {
        method: "POST",
        headers: { ...adminAuth, "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      }),
      env,
    );
    assert.equal(deleted.status, 200);
  }
  const reviewProduct = () => worker.fetch(
    new Request("https://staging.example/api/admin/product-review", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        product_id: submittedProduct.product_id,
        decision: "approved",
      }),
    }),
    env,
  );
  assert.equal((await reviewProduct()).status, 200);
  assert.equal((await reviewProduct()).status, 409);
  const approvedPublic = await worker.fetch(
    new Request("https://staging.example/api/product?id=" + submittedProduct.product_id),
    env,
  );
  assert.equal((await approvedPublic.json()).product.name, "Seller-created book");
  const crossStoreUpdate = await worker.fetch(
    new Request("https://staging.example/api/seller/product-update", {
      method: "POST",
      headers: { ...sellerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        product_id: 11,
        name: "Unauthorized edit",
        category: "Books",
        description: "An unauthorized seller edit.",
        price_paisa: 2500,
        stock: 7,
      }),
    }),
    env,
  );
  assert.equal(crossStoreUpdate.status, 404);
  const updateProduct = await worker.fetch(
    new Request("https://staging.example/api/seller/product-update", {
      method: "POST",
      headers: { ...sellerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        product_id: submittedProduct.product_id,
        name: "Updated seller book",
        category: "Books",
        description: "Updated seller-submitted product description.",
        short_description: "Updated test listing.",
        brand: "Test Press",
        price_paisa: 3000,
        stock: 6,
      }),
    }),
    env,
  );
  assert.equal(updateProduct.status, 200);
  assert.equal(
    database.prepare("SELECT status,reviewed_at,rejection_reason FROM catalog_products WHERE id=?")
      .get(submittedProduct.product_id).status,
    "pending",
  );
  assert.equal(
    database.prepare("SELECT reviewed_at FROM catalog_products WHERE id=?")
      .get(submittedProduct.product_id).reviewed_at,
    null,
  );
  assert.equal((await reviewProduct()).status, 200);
  assert.ok(
    database.prepare("SELECT reviewed_at FROM catalog_products WHERE id=?")
      .get(submittedProduct.product_id).reviewed_at,
  );
  const historicalSlug = await worker.fetch(
    new Request(
      `https://staging.example/p/${submittedProduct.product_id}/seller-created-book`,
    ),
    env,
  );
  assert.equal(historicalSlug.status, 301);
  assert.equal(
    historicalSlug.headers.get("location"),
    `https://staging.example/p/${submittedProduct.product_id}/updated-seller-book`,
  );
  const updatedPublic = await worker.fetch(
    new Request("https://staging.example/api/product?id=" + submittedProduct.product_id),
    env,
  );
  assert.equal((await updatedPublic.json()).product.name, "Updated seller book");
  const productOptions = (productId) => worker.fetch(
    new Request(`https://staging.example/api/seller/product-options?id=${productId}`, {
      headers: sellerAuth,
    }),
    env,
  );
  assert.equal((await productOptions(11)).status, 404);
  const optionsResponse = await productOptions(submittedProduct.product_id);
  assert.equal(optionsResponse.status, 200);
  assert.deepEqual((await optionsResponse.json()).variants, []);
  const saveVariants = (variants) => worker.fetch(
    new Request("https://staging.example/api/seller/product-variants", {
      method: "POST",
      headers: { ...sellerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        product_id: submittedProduct.product_id,
        variants,
      }),
    }),
    env,
  );
  const variantRows = [
    { sku: "book-small", size: "S", color: "Blue", price_paisa: 3000, stock: 2 },
    { sku: "book-large", size: "L", color: "Blue", price_paisa: 3200, stock: 3 },
  ];
  assert.equal((await saveVariants([
    variantRows[0],
    { ...variantRows[1], sku: "BOOK-SMALL" },
  ])).status, 400);
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM catalog_variants WHERE product_id=?")
      .get(submittedProduct.product_id).count,
    0,
  );
  assert.equal((await saveVariants(variantRows)).status, 200);
  assert.equal(
    database.prepare("SELECT stock,status FROM catalog_products WHERE id=?")
      .get(submittedProduct.product_id).stock,
    5,
  );
  assert.equal(
    database.prepare("SELECT status FROM catalog_products WHERE id=?")
      .get(submittedProduct.product_id).status,
    "pending",
  );
  assert.equal((await reviewProduct()).status, 200);
  const savedOptions = await productOptions(submittedProduct.product_id);
  const activeVariants = (await savedOptions.json()).variants;
  assert.deepEqual(activeVariants.map((variant) => variant.sku), ["BOOK-SMALL", "BOOK-LARGE"]);
  const keepOneVariant = await saveVariants([variantRows[0]]);
  assert.equal(keepOneVariant.status, 200);
  const removedVariant = database.prepare(`SELECT id,active,stock
    FROM catalog_variants WHERE product_id=? AND sku='BOOK-LARGE'`)
    .get(submittedProduct.product_id);
  assert.equal(removedVariant.active, 0);
  assert.equal(removedVariant.stock, 0);
  assert.equal(
    database.prepare("SELECT stock FROM catalog_products WHERE id=?")
      .get(submittedProduct.product_id).stock,
    2,
  );
  const deleteVariant = await worker.fetch(
    new Request("https://staging.example/api/seller/product-variants", {
      method: "POST",
      headers: { ...sellerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        product_id: submittedProduct.product_id,
        action: "delete",
        variant_id: activeVariants[0].id,
      }),
    }),
    env,
  );
  assert.equal(deleteVariant.status, 200);
  assert.equal(
    database.prepare("SELECT stock FROM catalog_products WHERE id=?")
      .get(submittedProduct.product_id).stock,
    0,
  );
  const sellerProductsAfter = await worker.fetch(
    new Request("https://staging.example/api/seller/products", {
      headers: sellerAuth,
    }),
    env,
  );
  assert.deepEqual(
    (await sellerProductsAfter.json()).products.map((product) => product.id),
    [submittedProduct.product_id],
  );
  const removeSubmission = await submitProduct({
    name: "Seller removed book",
    category: "Books",
    description: "A seller product that will be removed.",
    price_paisa: 2500,
    stock: 3,
  });
  const removeProductId = (await removeSubmission.json()).product_id;
  const removeProduct = await worker.fetch(
    new Request("https://staging.example/api/seller/product-delete", {
      method: "POST",
      headers: { ...sellerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ product_id: removeProductId }),
    }),
    env,
  );
  assert.equal(removeProduct.status, 200);
  assert.equal(
    database.prepare("SELECT status FROM catalog_products WHERE id=?")
      .get(removeProductId).status,
    "rejected",
  );
  const secondSubmission = await submitProduct({
    name: "Seller rejection book",
    category: "Books",
    description: "A second seller product for moderation feedback.",
    price_paisa: 2500,
    stock: 7,
  });
  assert.equal(secondSubmission.status, 201);
  const secondProductId = (await secondSubmission.json()).product_id;
  const rejectWithoutReason = await worker.fetch(
    new Request("https://staging.example/api/admin/product-review", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ product_id: secondProductId, decision: "rejected" }),
    }),
    env,
  );
  assert.equal(rejectWithoutReason.status, 400);
  const rejectPending = await worker.fetch(
    new Request("https://staging.example/api/admin/product-review", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        product_id: secondProductId,
        decision: "rejected",
        reason: "Listing information is incomplete",
      }),
    }),
    env,
  );
  assert.equal(rejectPending.status, 200);
  assert.equal(
    database.prepare("SELECT status,rejection_reason FROM catalog_products WHERE id=?")
      .get(secondProductId).status,
    "rejected",
  );
  assert.equal(
    database.prepare("SELECT status,rejection_reason FROM catalog_products WHERE id=?")
      .get(secondProductId)
      .rejection_reason,
    "Listing information is incomplete",
  );
  const sellerRejectedProduct = await worker.fetch(
    new Request("https://staging.example/api/seller/products", {
      headers: sellerAuth,
    }),
    env,
  );
  assert.equal(
    (await sellerRejectedProduct.json()).products.find(
      (product) => product.id === secondProductId,
    ).rejection_reason,
    "Listing information is incomplete",
  );

  database.prepare(`INSERT INTO catalog_products
    (id,product_code,store_id,name,category,description,price_paisa,stock,status,created_at,image_name)
    VALUES(999,'SELLER-999',?,'Seller item','Books','Test item',10000,5,'approved','2026-12-14',NULL)`)
    .run(store.id);
  const orderId = Number(database.prepare(`INSERT INTO staging_orders
    (customer_id,customer_name,phone,delivery_address,delivery_zone,payment_method,
     subtotal_paisa,shipping_paisa,discount_paisa,total_paisa,coupon_code,created_at)
    VALUES(?,?,?,?,?,'cod',10000,0,0,10000,'','2026-12-14')`)
    .run(7001, "Test Customer", "01234567890", "Test address", "outside")
    .lastInsertRowid);
  const itemId = Number(database.prepare(`INSERT INTO staging_order_items
    (order_id,product_id,store_id,product_name,variant_label,quantity,
     unit_price_paisa,line_total_paisa,status)
    VALUES(?,999,?,'Seller item','Standard',1,10000,10000,'placed')`)
    .run(orderId, store.id)
    .lastInsertRowid);
  const sellerDashboard = await worker.fetch(
    new Request("https://staging.example/api/seller/dashboard", {
      headers: sellerAuth,
    }),
    env,
  );
  assert.equal(sellerDashboard.status, 200);
  assert.equal((await sellerDashboard.json()).pending_items, 1);
  const itemStatus = (status) => worker.fetch(
    new Request("https://staging.example/api/orders/item-status", {
      method: "POST",
      headers: { ...sellerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: itemId, status }),
    }),
    env,
  );
  assert.equal((await itemStatus("processing")).status, 200);
  const earlyTracking = await worker.fetch(
    new Request("https://staging.example/api/orders/tracking", {
      method: "POST",
      headers: { ...sellerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: itemId, courier_name: "Courier", tracking_number: "TRACK-1" }),
    }),
    env,
  );
  assert.equal(earlyTracking.status, 409);
  assert.equal((await itemStatus("shipped")).status, 200);
  const tracking = await worker.fetch(
    new Request("https://staging.example/api/orders/tracking", {
      method: "POST",
      headers: { ...sellerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: itemId, courier_name: "Manual Courier", tracking_number: "TRACK-1" }),
    }),
    env,
  );
  assert.equal(tracking.status, 200);
  assert.equal((await itemStatus("delivered")).status, 200);
  const customerHistory = await worker.fetch(
    new Request(`https://staging.example/api/orders/history?item_id=${itemId}`, {
      headers: { Cookie: `bongora_staging_session=${customerToken}` },
    }),
    env,
  );
  assert.equal(customerHistory.status, 200);
  assert.equal((await customerHistory.json()).shipments[0].tracking_number, "TRACK-1");
});

test("owner-assisted account recovery issues an expiring one-time token and revokes sessions", async () => {
  const { env, database } = createCatalog();
  const passwordHash = database.prepare(`SELECT password_hash
    FROM staging_credentials WHERE user_id=7001`).get().password_hash;
  const adminId = Number(database.prepare(`INSERT INTO staging_users
    (role,active,revision,fullname) VALUES('admin',1,0,'Recovery Admin')`)
    .run().lastInsertRowid);
  database.prepare(`INSERT INTO staging_credentials
    (user_id,email,password_hash,updated_at) VALUES(?,?,?,?)`)
    .run(adminId, "recovery-admin@example.test", passwordHash, "2026-12-14");
  database.prepare(`INSERT INTO staging_admin_mfa
    (user_id,secret,enabled,last_step,created_at) VALUES(?,?,1,-1,?)`)
    .run(adminId, "JBSWY3DPEHPK3PXP", "2026-12-14");
  const adminSession = randomBytes(32).toString("hex");
  database.prepare(`INSERT INTO staging_sessions(id,user_id,expires_at,device)
    VALUES(?,?,?,'recovery test')`)
    .run(
      createHash("sha256").update(adminSession).digest("hex"),
      adminId,
      Math.floor(Date.now() / 1000) + 3600,
    );
  const adminAuth = { Cookie: `bongora_staging_session=${adminSession}` };

  const requestRecovery = (email) => worker.fetch(
    new Request("https://staging.example/api/account/reset-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }),
    env,
  );
  const eligible = await requestRecovery("customer@example.test");
  const unknown = await requestRecovery("missing@example.test");
  assert.equal(eligible.status, 200);
  assert.deepEqual(await eligible.json(), await unknown.json());
  const requestId = database.prepare(`SELECT id FROM staging_recovery_requests
    WHERE user_id=7001 AND status='pending'`).get().id;
  const pending = await worker.fetch(
    new Request("https://staging.example/api/account/recovery-requests?page=1", {
      headers: adminAuth,
    }),
    env,
  );
  assert.equal(pending.status, 200);
  assert.equal((await pending.json()).requests[0].id, requestId);

  const issue = await worker.fetch(
    new Request("https://staging.example/api/account/reset-issue", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        request_id: requestId,
        current_password: "TestPassword123",
        identity_verified: true,
      }),
    }),
    env,
  );
  assert.equal(issue.status, 200);
  const { token } = await issue.json();
  assert.match(token, /^[a-f0-9]{64}$/);

  const customerSession = randomBytes(32).toString("hex");
  const customerSessionHash = createHash("sha256").update(customerSession).digest("hex");
  database.prepare(`INSERT INTO staging_sessions(id,user_id,expires_at,device)
    VALUES(?,?,?,'must revoke')`)
    .run(customerSessionHash, 7001, Math.floor(Date.now() / 1000) + 3600);
  const reset = () => worker.fetch(
    new Request("https://staging.example/api/account/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, new_password: "NewPassword123" }),
    }),
    env,
  );
  assert.equal((await reset()).status, 200);
  assert.equal((await reset()).status, 400);
  assert.ok(database.prepare("SELECT revoked_at FROM staging_sessions WHERE id=?")
    .get(customerSessionHash).revoked_at);
  const newPasswordLogin = await worker.fetch(
    new Request("https://staging.example/api/signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "customer@example.test",
        password: "NewPassword123",
      }),
    }),
    env,
  );
  assert.equal(newPasswordLogin.status, 200);
});

test("support tickets stay owner-scoped and admin replies/status transitions are auditable", async () => {
  const { env, database } = createCatalog();
  const passwordHash = database.prepare(`SELECT password_hash
    FROM staging_credentials WHERE user_id=7001`).get().password_hash;
  const adminId = Number(database.prepare(`INSERT INTO staging_users
    (role,active,revision,fullname) VALUES('admin',1,0,'Support Admin')`)
    .run().lastInsertRowid);
  database.prepare(`INSERT INTO staging_credentials
    (user_id,email,password_hash,updated_at) VALUES(?,?,?,?)`)
    .run(adminId, "support-admin@example.test", passwordHash, "2026-12-14");
  database.prepare(`INSERT INTO staging_admin_mfa
    (user_id,secret,enabled,last_step,created_at) VALUES(?,?,1,-1,?)`)
    .run(adminId, "JBSWY3DPEHPK3PXP", "2026-12-14");
  const adminSession = randomBytes(32).toString("hex");
  database.prepare(`INSERT INTO staging_sessions(id,user_id,expires_at,device)
    VALUES(?,?,?,'support admin')`)
    .run(
      createHash("sha256").update(adminSession).digest("hex"),
      adminId,
      Math.floor(Date.now() / 1000) + 3600,
    );
  const adminAuth = { Cookie: `bongora_staging_session=${adminSession}` };
  const customerLogin = await worker.fetch(
    new Request("https://staging.example/api/signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "customer@example.test",
        password: "TestPassword123",
      }),
    }),
    env,
  );
  const customerToken = customerLogin.headers.get("set-cookie")
    .match(/^bongora_staging_session=([a-f0-9]{64})/)[1];
  const customerAuth = { Cookie: `bongora_staging_session=${customerToken}` };

  const createTicket = await worker.fetch(
    new Request("https://staging.example/api/tickets/create", {
      method: "POST",
      headers: { ...customerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "support",
        subject: "Delivery question",
        body: "Please help me understand the delivery timing.",
      }),
    }),
    env,
  );
  assert.equal(createTicket.status, 201);
  const { ticket_id: ticketId } = await createTicket.json();
  const ownerList = await worker.fetch(
    new Request("https://staging.example/api/tickets", { headers: customerAuth }),
    env,
  );
  assert.equal((await ownerList.json()).tickets[0].id, ticketId);

  const otherId = Number(database.prepare(`INSERT INTO staging_users
    (role,active,revision,fullname) VALUES('customer',1,0,'Other Customer')`)
    .run().lastInsertRowid);
  database.prepare(`INSERT INTO staging_credentials
    (user_id,email,password_hash,updated_at) VALUES(?,?,?,?)`)
    .run(otherId, "other@example.test", passwordHash, "2026-12-14");
  const otherToken = randomBytes(32).toString("hex");
  database.prepare(`INSERT INTO staging_sessions(id,user_id,expires_at,device)
    VALUES(?,?,?,'other customer')`)
    .run(
      createHash("sha256").update(otherToken).digest("hex"),
      otherId,
      Math.floor(Date.now() / 1000) + 3600,
    );
  const otherAuth = { Cookie: `bongora_staging_session=${otherToken}` };
  assert.equal(
    (await worker.fetch(
      new Request("https://staging.example/api/tickets", { headers: otherAuth }),
      env,
    )).status,
    200,
  );
  assert.equal(
    (await (await worker.fetch(
      new Request("https://staging.example/api/tickets", { headers: otherAuth }),
      env,
    )).json()).tickets.length,
    0,
  );
  const unauthorizedReply = await worker.fetch(
    new Request("https://staging.example/api/tickets/reply", {
      method: "POST",
      headers: { ...otherAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ ticket_id: ticketId, body: "Unauthorized message" }),
    }),
    env,
  );
  assert.equal(unauthorizedReply.status, 403);

  const adminList = await worker.fetch(
    new Request("https://staging.example/api/tickets", { headers: adminAuth }),
    env,
  );
  assert.equal((await adminList.json()).tickets.length, 1);
  const reply = await worker.fetch(
    new Request("https://staging.example/api/tickets/reply", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ ticket_id: ticketId, body: "We will check the delivery schedule." }),
    }),
    env,
  );
  assert.equal(reply.status, 200);
  const resolve = await worker.fetch(
    new Request("https://staging.example/api/tickets/status", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ ticket_id: ticketId, status: "resolved" }),
    }),
    env,
  );
  assert.equal(resolve.status, 200);
  const closedReply = await worker.fetch(
    new Request("https://staging.example/api/tickets/reply", {
      method: "POST",
      headers: { ...customerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ ticket_id: ticketId, body: "A late follow-up" }),
    }),
    env,
  );
  assert.equal(closedReply.status, 409);
  assert.equal(
    database.prepare(`SELECT COUNT(*) AS count FROM staging_audit_events
      WHERE actor_id=? AND event='ticket_resolved' AND target_id=?`)
      .get(adminId, ticketId).count,
    1,
  );

  const refundOrderId = Number(database.prepare(`INSERT INTO staging_orders
    (customer_id,customer_name,phone,delivery_address,delivery_zone,payment_method,
     subtotal_paisa,shipping_paisa,discount_paisa,total_paisa,coupon_code,created_at)
    VALUES(7001,'Test Customer','01234567890','Test address','outside','cod',
      12500,0,0,12500,'','2026-12-14')`)
    .run().lastInsertRowid);
  const refundItemId = Number(database.prepare(`INSERT INTO staging_order_items
    (order_id,product_id,store_id,product_name,variant_label,quantity,
     unit_price_paisa,line_total_paisa,status)
    VALUES(?,11,1,'Approved item','Standard',1,12500,12500,'delivered')`)
    .run(refundOrderId).lastInsertRowid);
  database.prepare(`INSERT INTO staging_sale_snapshots
    (item_id,store_id,gross_paisa,commission_bps,commission_paisa,net_paisa,created_at)
    VALUES(?,?,12500,500,625,11875,'2026-12-14')`)
    .run(refundItemId, 1);
  database.prepare(`INSERT INTO staging_financial_entries
    (store_id,item_id,kind,gross_paisa,commission_paisa,net_paisa,reference,created_at)
    VALUES(?,?,'collection',12500,625,11875,'cash-receipt-refund-item','2026-12-14')`)
    .run(1, refundItemId);
  const refundRequest = await worker.fetch(
    new Request("https://staging.example/api/tickets/create", {
      method: "POST",
      headers: { ...customerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "refund",
        item_id: refundItemId,
        subject: "Refund for delivered item",
        body: "The delivered item was damaged and needs a refund.",
      }),
    }),
    env,
  );
  assert.equal(refundRequest.status, 201);
  const { ticket_id: refundTicketId } = await refundRequest.json();
  const updateRefund = (status, reference = "") => worker.fetch(
    new Request("https://staging.example/api/tickets/status", {
      method: "POST",
      headers: { ...adminAuth, "Content-Type": "application/json" },
      body: JSON.stringify({ ticket_id: refundTicketId, status, reference }),
    }),
    env,
  );
  assert.equal((await updateRefund("investigating")).status, 200);
  assert.equal((await updateRefund("approved")).status, 200);
  assert.equal((await updateRefund("resolved", "manual-refund-001")).status, 200);
  const refundEntry = database.prepare(`SELECT gross_paisa,reference
    FROM staging_financial_entries WHERE item_id=? AND kind='refund'`)
    .get(refundItemId);
  assert.equal(refundEntry.gross_paisa, 12500);
  assert.ok(refundEntry.reference.startsWith("ticket-" + refundTicketId));
  assert.equal(
    database.prepare("SELECT refund_reference FROM staging_support_tickets WHERE id=?")
      .get(refundTicketId).refund_reference,
    "manual-refund-001",
  );
});

test("manual COD ledger, seller payout and independent financial approval remain idempotent", async () => {
  const { env, database } = createCatalog();
  const passwordHash = database.prepare(`SELECT password_hash
    FROM staging_credentials WHERE user_id=7001`).get().password_hash;
  const makeAdmin = (name, email) => {
    const userId = Number(database.prepare(`INSERT INTO staging_users
      (role,active,revision,fullname) VALUES('admin',1,0,?)`)
      .run(name).lastInsertRowid);
    database.prepare(`INSERT INTO staging_credentials
      (user_id,email,password_hash,updated_at) VALUES(?,?,?,?)`)
      .run(userId, email, passwordHash, "2026-12-14");
    database.prepare(`INSERT INTO staging_admin_mfa
      (user_id,secret,enabled,last_step,created_at) VALUES(?,?,1,-1,?)`)
      .run(userId, "JBSWY3DPEHPK3PXP", "2026-12-14");
    const token = randomBytes(32).toString("hex");
    database.prepare(`INSERT INTO staging_sessions(id,user_id,expires_at,device)
      VALUES(?,?,?,'finance test')`)
      .run(
        createHash("sha256").update(token).digest("hex"),
        userId,
        Math.floor(Date.now() / 1000) + 3600,
      );
    return { id: userId, headers: { Cookie: `bongora_staging_session=${token}` } };
  };
  const initiator = makeAdmin("Finance Initiator", "finance-a@example.test");
  const reviewer = makeAdmin("Finance Reviewer", "finance-b@example.test");
  database.prepare("UPDATE staging_admin_bootstrap SET owner_user_id=? WHERE id=1")
    .run(initiator.id);
  const sellerId = Number(database.prepare(`INSERT INTO staging_users
    (role,active,revision,fullname) VALUES('seller',1,0,'Finance Seller')`)
    .run().lastInsertRowid);
  database.prepare(`INSERT INTO staging_credentials
    (user_id,email,password_hash,updated_at) VALUES(?,?,?,?)`)
    .run(sellerId, "finance-seller@example.test", passwordHash, "2026-12-14");
  database.prepare("UPDATE catalog_stores SET owner_user_id=? WHERE id=1").run(sellerId);
  const sellerToken = randomBytes(32).toString("hex");
  database.prepare(`INSERT INTO staging_sessions(id,user_id,expires_at,device)
    VALUES(?,?,?,'finance seller')`)
    .run(
      createHash("sha256").update(sellerToken).digest("hex"),
      sellerId,
      Math.floor(Date.now() / 1000) + 3600,
    );
  const sellerAuth = { Cookie: `bongora_staging_session=${sellerToken}` };

  const orderId = Number(database.prepare(`INSERT INTO staging_orders
    (customer_id,customer_name,phone,delivery_address,delivery_zone,payment_method,
     subtotal_paisa,shipping_paisa,discount_paisa,total_paisa,coupon_code,created_at)
    VALUES(7001,'Test Customer','01234567890','Test address','outside','cod',
      12500,0,0,12500,'','2026-12-14')`)
    .run().lastInsertRowid);
  const itemId = Number(database.prepare(`INSERT INTO staging_order_items
    (order_id,product_id,store_id,product_name,variant_label,quantity,
     unit_price_paisa,line_total_paisa,status)
    VALUES(?,11,1,'Approved item','Standard',1,12500,12500,'placed')`)
    .run(orderId).lastInsertRowid);
  database.prepare("UPDATE staging_order_items SET status='delivered' WHERE id=?")
    .run(itemId);

  const collect = await worker.fetch(
    new Request("https://staging.example/api/finance/collect", {
      method: "POST",
      headers: { ...initiator.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: itemId, reference: "cash-receipt-1" }),
    }),
    env,
  );
  assert.equal(collect.status, 200);
  assert.equal(database.prepare(`SELECT gross_paisa FROM staging_financial_entries
    WHERE item_id=? AND kind='collection'`).get(itemId).gross_paisa, 12500);
  assert.equal(database.prepare("SELECT commission_paisa FROM staging_sale_snapshots WHERE item_id=?")
    .get(itemId).commission_paisa, 625);
  assert.equal(
    (await worker.fetch(
      new Request("https://staging.example/api/finance/collect", {
        method: "POST",
        headers: { ...initiator.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ item_id: itemId, reference: "cash-receipt-1" }),
      }),
      env,
    )).status,
    409,
  );
  const payoutRequest = () => worker.fetch(
    new Request("https://staging.example/api/finance/payout-request", {
      method: "POST",
      headers: { ...sellerAuth, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount_paisa: 5000,
        request_key: "seller-payout-request-001",
      }),
    }),
    env,
  );
  const createdPayout = await payoutRequest();
  assert.equal(createdPayout.status, 201);
  const { payout_id: payoutId } = await createdPayout.json();
  assert.equal((await payoutRequest()).status, 200);
  const sellerFinance = await worker.fetch(
    new Request("https://staging.example/api/finance", { headers: sellerAuth }),
    env,
  );
  assert.equal(sellerFinance.status, 200);
  assert.equal((await sellerFinance.json()).balances[0].available_paisa, 6875);

  const policy = await worker.fetch(
    new Request("https://staging.example/api/financial-approvals/policy", {
      method: "POST",
      headers: { ...initiator.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        revision: 0,
        refund_threshold_paisa: 1000,
        payout_threshold_paisa: 1000,
      }),
    }),
    env,
  );
  assert.equal(policy.status, 200);
  const nonOwnerPolicyUpdate = await worker.fetch(
    new Request("https://staging.example/api/financial-approvals/policy", {
      method: "POST",
      headers: { ...reviewer.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        revision: 1,
        refund_threshold_paisa: 100,
        payout_threshold_paisa: 100,
      }),
    }),
    env,
  );
  assert.equal(nonOwnerPolicyUpdate.status, 403);

  const updatePayout = (admin, status, reference = "") => worker.fetch(
    new Request("https://staging.example/api/finance/payout-status", {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ payout_id: payoutId, status, reference }),
    }),
    env,
  );
  const waiting = await updatePayout(initiator, "approved");
  assert.equal(waiting.status, 202);
  const approvalId = (await waiting.json()).approval_required;
  const selfReview = await worker.fetch(
    new Request("https://staging.example/api/financial-approvals/review", {
      method: "POST",
      headers: { ...initiator.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        approval_id: approvalId,
        revision: 0,
        status: "approved",
        reason: "Self approval is not permitted",
      }),
    }),
    env,
  );
  assert.equal(selfReview.status, 409);
  const review = await worker.fetch(
    new Request("https://staging.example/api/financial-approvals/review", {
      method: "POST",
      headers: { ...reviewer.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        approval_id: approvalId,
        revision: 0,
        status: "approved",
        reason: "Verified payout request and available balance",
      }),
    }),
    env,
  );
  assert.equal(review.status, 200);
  assert.equal((await updatePayout(initiator, "approved")).status, 200);
  assert.equal(database.prepare("SELECT status FROM staging_seller_payouts WHERE id=?")
    .get(payoutId).status, "approved");
  assert.equal((await updatePayout(initiator, "approved")).status, 409);

  const waitingForTransfer = await updatePayout(initiator, "paid", "bank-transfer-2026-001");
  assert.equal(waitingForTransfer.status, 202);
  const transferApprovalId = (await waitingForTransfer.json()).approval_required;
  const transferReview = await worker.fetch(
    new Request("https://staging.example/api/financial-approvals/review", {
      method: "POST",
      headers: { ...reviewer.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        approval_id: transferApprovalId,
        revision: 0,
        status: "approved",
        reason: "Verified external transfer details against the payout request",
      }),
    }),
    env,
  );
  assert.equal(transferReview.status, 200);
  assert.equal(
    (await updatePayout(initiator, "paid", "bank-transfer-2026-001")).status,
    200,
  );
  const paidPayout = database.prepare(`SELECT status,reference
    FROM staging_seller_payouts WHERE id=?`).get(payoutId);
  assert.equal(paidPayout.status, "paid");
  assert.equal(paidPayout.reference, "bank-transfer-2026-001");
});

test("high-value refunds require independent approval before ledger posting", async () => {
  const { env, database } = createCatalog();
  const passwordHash = database.prepare(`SELECT password_hash
    FROM staging_credentials WHERE user_id=7001`).get().password_hash;
  const makeAdmin = (name, email) => {
    const userId = Number(database.prepare(`INSERT INTO staging_users
      (role,active,revision,fullname) VALUES('admin',1,0,?)`)
      .run(name).lastInsertRowid);
    database.prepare(`INSERT INTO staging_credentials
      (user_id,email,password_hash,updated_at) VALUES(?,?,?,?)`)
      .run(userId, email, passwordHash, "2026-12-14");
    database.prepare(`INSERT INTO staging_admin_mfa
      (user_id,secret,enabled,last_step,created_at) VALUES(?,?,1,-1,?)`)
      .run(userId, "JBSWY3DPEHPK3PXP", "2026-12-14");
    const token = randomBytes(32).toString("hex");
    database.prepare(`INSERT INTO staging_sessions(id,user_id,expires_at,device)
      VALUES(?,?,?,'refund approval test')`)
      .run(
        createHash("sha256").update(token).digest("hex"),
        userId,
        Math.floor(Date.now() / 1000) + 3600,
      );
    return { id: userId, headers: { Cookie: `bongora_staging_session=${token}` } };
  };
  const initiator = makeAdmin("Refund Initiator", "refund-a@example.test");
  const reviewer = makeAdmin("Refund Reviewer", "refund-b@example.test");
  database.prepare("UPDATE staging_admin_bootstrap SET owner_user_id=? WHERE id=1")
    .run(initiator.id);
  const policy = await worker.fetch(
    new Request("https://staging.example/api/financial-approvals/policy", {
      method: "POST",
      headers: { ...initiator.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        revision: 0,
        refund_threshold_paisa: 1000,
        payout_threshold_paisa: 1000,
      }),
    }),
    env,
  );
  assert.equal(policy.status, 200);

  const customerToken = randomBytes(32).toString("hex");
  database.prepare(`INSERT INTO staging_sessions(id,user_id,expires_at,device)
    VALUES(?,?,?,'refund customer')`)
    .run(
      createHash("sha256").update(customerToken).digest("hex"),
      7001,
      Math.floor(Date.now() / 1000) + 3600,
    );
  const orderId = Number(database.prepare(`INSERT INTO staging_orders
    (customer_id,customer_name,phone,delivery_address,delivery_zone,payment_method,
     subtotal_paisa,shipping_paisa,discount_paisa,total_paisa,coupon_code,created_at)
    VALUES(7001,'Test Customer','01234567890','Test address','outside','cod',
      12500,0,0,12500,'','2026-12-14')`)
    .run().lastInsertRowid);
  const itemId = Number(database.prepare(`INSERT INTO staging_order_items
    (order_id,product_id,store_id,product_name,variant_label,quantity,
     unit_price_paisa,line_total_paisa,status)
    VALUES(?,11,1,'Approved item','Standard',1,12500,12500,'delivered')`)
    .run(orderId).lastInsertRowid);
  database.prepare(`INSERT INTO staging_sale_snapshots
    (item_id,store_id,gross_paisa,commission_bps,commission_paisa,net_paisa,created_at)
    VALUES(?,?,12500,500,625,11875,'2026-12-14')`)
    .run(itemId, 1);
  database.prepare(`INSERT INTO staging_financial_entries
    (store_id,item_id,kind,gross_paisa,commission_paisa,net_paisa,reference,created_at)
    VALUES(?,?,'collection',12500,625,11875,'cash-receipt-high-refund','2026-12-14')`)
    .run(1, itemId);
  const ticketResponse = await worker.fetch(
    new Request("https://staging.example/api/tickets/create", {
      method: "POST",
      headers: {
        Cookie: `bongora_staging_session=${customerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        kind: "refund",
        item_id: itemId,
        subject: "High-value refund request",
        body: "Please review the delivered item for a refund.",
      }),
    }),
    env,
  );
  assert.equal(ticketResponse.status, 201);
  const { ticket_id: ticketId } = await ticketResponse.json();
  const updateTicket = (status, reference = "") => worker.fetch(
    new Request("https://staging.example/api/tickets/status", {
      method: "POST",
      headers: { ...initiator.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ ticket_id: ticketId, status, reference }),
    }),
    env,
  );
  const review = (approvalId, reason) => worker.fetch(
    new Request("https://staging.example/api/financial-approvals/review", {
      method: "POST",
      headers: { ...reviewer.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        approval_id: approvalId,
        revision: 0,
        status: "approved",
        reason,
      }),
    }),
    env,
  );

  assert.equal((await updateTicket("investigating")).status, 200);
  const approvalStep = await updateTicket("approved");
  assert.equal(approvalStep.status, 202);
  const firstApprovalId = (await approvalStep.json()).approval_required;
  assert.equal(
    database.prepare("SELECT status FROM staging_support_tickets WHERE id=?")
      .get(ticketId).status,
    "investigating",
  );
  assert.equal((await review(firstApprovalId, "Independent review of refund eligibility")).status, 200);
  assert.equal((await updateTicket("approved")).status, 200);
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM staging_financial_entries WHERE item_id=? AND kind='refund'")
      .get(itemId).count,
    1,
  );
  assert.equal((await updateTicket("resolved", "manual-refund-high-001")).status, 200);
});

test("rate-limits staging sign-in by hashed email and client address", async () => {
  const { env, database } = createCatalog();
  const makeRequest = () => new Request("https://staging.example/api/signin", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "CF-Connecting-IP": "198.51.100.40",
    },
    body: JSON.stringify({
      email: "customer@example.test",
      password: "IncorrectPassword123",
    }),
  });

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await worker.fetch(makeRequest(), env);
    assert.equal(response.status, 401);
  }
  const blocked = await worker.fetch(makeRequest(), env);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("Retry-After"), "900");
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM staging_auth_attempts").get().count,
    2,
  );
  const hashes = database.prepare("SELECT subject_hash FROM staging_auth_attempts").all();
  assert.equal(hashes.length, 2);
  assert.ok(hashes.every(({ subject_hash }) => /^[a-f0-9]{64}$/.test(subject_hash)));
  assert.ok(hashes.every(({ subject_hash }) =>
    subject_hash !== "customer@example.test" && subject_hash !== "198.51.100.40",
  ));
});

test("supports customer signup with atomic PBKDF2 credentials and generic duplicate responses", async () => {
  const { env, database } = createCatalog();
  const signupRequest = (overrides = {}) => new Request(
    "https://staging.example/api/signup",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullname: "New Customer",
        email: "newcustomer@example.test",
        password: "CustomerPassword123",
        ...overrides,
      }),
    },
  );

  const created = await worker.fetch(signupRequest(), env);
  assert.equal(created.status, 201);
  const responseBody = await created.json();
  assert.deepEqual(responseBody, {
    message: "Continue with customer Sign In or account recovery.",
  });
  assert.equal(created.headers.get("set-cookie"), null);

  const credential = database.prepare(`SELECT c.user_id,c.password_hash,u.role,u.active,u.fullname
    FROM staging_credentials c JOIN staging_users u ON u.id=c.user_id
    WHERE c.email=?`).get("newcustomer@example.test");
  assert.equal(credential.role, "customer");
  assert.equal(credential.active, 1);
  assert.equal(credential.fullname, "New Customer");
  assert.match(
    credential.password_hash,
    /^pbkdf2_sha256\$600000\$[a-f0-9]{32}\$[a-f0-9]{64}$/,
  );

  const signin = await worker.fetch(
    new Request("https://staging.example/api/signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "newcustomer@example.test",
        password: "CustomerPassword123",
      }),
    }),
    env,
  );
  assert.equal(signin.status, 200);

  const duplicate = await worker.fetch(signupRequest(), env);
  assert.equal(duplicate.status, 201);
  assert.deepEqual(await duplicate.json(), responseBody);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM staging_users").get().count, 2);

  const invalid = await worker.fetch(
    signupRequest({ fullname: "A", email: "not-an-email", password: "short" }),
    env,
  );
  assert.equal(invalid.status, 400);
});

test("rate-limits customer account signup by hashed email and client address", async () => {
  const { env, database } = createCatalog();
  const makeRequest = () => new Request("https://staging.example/api/signup", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "CF-Connecting-IP": "198.51.100.41",
    },
    body: JSON.stringify({
      fullname: "Existing Customer",
      email: "customer@example.test",
      password: "CustomerPassword123",
    }),
  });

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await worker.fetch(makeRequest(), env);
    assert.equal(response.status, 201);
  }
  const blocked = await worker.fetch(makeRequest(), env);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("Retry-After"), "900");
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM staging_users").get().count, 1);
  const subjects = database.prepare("SELECT subject_hash FROM staging_auth_attempts").all();
  assert.equal(subjects.length, 2);
  assert.ok(subjects.every(({ subject_hash }) => /^[a-f0-9]{64}$/.test(subject_hash)));
});

test("stores seller applications atomically without activating seller accounts", async () => {
  const { env, database } = createCatalog();
  env.ASSETS = {
    async fetch() {
      return new Response("seller asset", {
        headers: { "Content-Type": "text/html" },
      });
    },
  };
  const body = {
    fullname: "Prospective Seller",
    email: "seller@example.test",
    password: "SellerPassword123",
    shop: "Handmade Goods",
    phone: "+8801700000000",
    category: "Handmade",
    about: "A small handmade goods shop.",
  };
  const request = () => new Request("https://staging.example/api/seller-register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const response = await worker.fetch(request(), env);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), {
    message: "Continue with Seller Sign In or account recovery. Eligible applications require marketplace approval.",
  });
  const application = database.prepare(`SELECT u.role,u.active,a.shop,a.phone,a.category,
    a.about,a.status FROM staging_seller_applications a
    JOIN staging_users u ON u.id=a.user_id`).get();
  assert.deepEqual({ ...application }, {
    role: "seller_pending",
    active: 1,
    shop: "Handmade Goods",
    phone: "+8801700000000",
    category: "Handmade",
    about: "A small handmade goods shop.",
    status: "pending",
  });
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM staging_users").get().count, 2);

  const signIn = await worker.fetch(
    new Request("https://staging.example/api/seller-signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: body.email, password: body.password }),
    }),
    env,
  );
  assert.equal(signIn.status, 200);
  const token = signIn.headers.get("set-cookie")
    ?.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
  assert.ok(token);
  const status = await worker.fetch(
    new Request("https://staging.example/api/seller-status", {
      headers: { Cookie: `bongora_staging_session=${token}` },
    }),
    env,
  );
  assert.equal(status.status, 200);
  const statusBody = await status.json();
  assert.deepEqual(
    {
      shop: statusBody.application.shop,
      status: statusBody.application.status,
    },
    { shop: body.shop, status: "pending" },
  );

  const pendingPage = await worker.fetch(
    new Request("https://staging.example/seller-pending.html", {
      headers: { Cookie: `bongora_staging_session=${token}` },
    }),
    env,
  );
  assert.equal(pendingPage.status, 200);
  assert.equal(pendingPage.headers.get("cache-control"), "private, no-store");
  assert.equal(pendingPage.headers.get("x-robots-tag"), "noindex, nofollow");
  const anonymousPage = await worker.fetch(
    new Request("https://staging.example/seller-pending.html"),
    env,
  );
  assert.equal(anonymousPage.status, 302);
  assert.match(anonymousPage.headers.get("location"), /\/seller-signin\.html\?next=/);
  const sellerSignInPage = await worker.fetch(
    new Request("https://staging.example/seller-signin.html"),
    env,
  );
  assert.equal(sellerSignInPage.status, 200);
  assert.equal(sellerSignInPage.headers.get("cache-control"), "private, no-store");
  assert.equal(sellerSignInPage.headers.get("x-robots-tag"), "noindex, nofollow");

  const customerSignIn = await worker.fetch(
    new Request("https://staging.example/api/seller-signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "customer@example.test",
        password: "TestPassword123",
      }),
    }),
    env,
  );
  assert.equal(customerSignIn.status, 403);

  const duplicate = await worker.fetch(request(), env);
  assert.equal(duplicate.status, 201);
  assert.deepEqual(await duplicate.json(), {
    message: "Continue with Seller Sign In or account recovery. Eligible applications require marketplace approval.",
  });
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM staging_seller_applications").get().count, 1);

  const invalid = await worker.fetch(
    new Request("https://staging.example/api/seller-register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, phone: "123" }),
    }),
    env,
  );
  assert.equal(invalid.status, 400);
});

test("rolls back the entire staging checkout when a stock write fails", async () => {
  const { env, database } = createCatalog();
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
  const token = login.headers.get("set-cookie")
    ?.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
  assert.ok(token);
  const previousError = console.error;
  console.error = () => {};
  database.exec(`CREATE TRIGGER fail_variant_stock_update
    BEFORE UPDATE OF stock ON catalog_variants
    BEGIN SELECT RAISE(ABORT, 'test stock write failure'); END`);

  let response;
  try {
    response = await worker.fetch(
      new Request("https://staging.example/api/orders/place", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `bongora_staging_session=${token}`,
        },
        body: JSON.stringify({
          items: [{ id: 11, quantity: 1, variant_id: 201 }],
          delivery_confirmed: true,
          customer_name: "Test Customer",
          phone: "+8801700000000",
          delivery_address: "Test staging address",
          delivery_zone: "dhaka",
          payment_method: "cod",
          coupon_code: "SAVE10",
          request_key: "atomic_checkout_key_1234",
        }),
      }),
      env,
    );
  } finally {
    console.error = previousError;
  }

  assert.equal(response.status, 503);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM staging_orders").get().count, 0);
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM staging_order_items").get().count,
    0,
  );
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM staging_order_request_keys").get().count,
    0,
  );
  assert.equal(
    database.prepare("SELECT COUNT(*) AS count FROM staging_coupon_redemptions").get().count,
    0,
  );
  assert.equal(
    database.prepare("SELECT value FROM staging_order_sequences WHERE name='orders'").get().value,
    0,
  );
});

test("does not expose customer order history to seller accounts", async () => {
  const { env, database } = createCatalog();
  database.prepare("UPDATE staging_users SET role='seller' WHERE id=?").run(7001);
  const customerSignIn = await worker.fetch(
    new Request("https://staging.example/api/signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "customer@example.test",
        password: "TestPassword123",
      }),
    }),
    env,
  );
  assert.equal(customerSignIn.status, 403);

  const login = await worker.fetch(
    new Request("https://staging.example/api/seller-signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "customer@example.test",
        password: "TestPassword123",
      }),
    }),
    env,
  );
  const token = login.headers.get("set-cookie")
    ?.match(/^bongora_staging_session=([a-f0-9]{64})/)?.[1];
  assert.ok(token);

  const response = await worker.fetch(
    new Request("https://staging.example/api/orders/history", {
      headers: { Cookie: `bongora_staging_session=${token}` },
    }),
    env,
  );
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "Customer login required" });
  const profile = await worker.fetch(
    new Request("https://staging.example/api/customer/profile", {
      headers: { Cookie: `bongora_staging_session=${token}` },
    }),
    env,
  );
  assert.equal(profile.status, 403);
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

test("staging demo seed creates clearly labeled public products and is rerunnable", async () => {
  const { database, env } = createCatalog();
  const seedSql = readFileSync(
    new URL("../tools/seed_staging_demo_catalog.sql", import.meta.url),
    "utf8",
  );
  database.exec(seedSql);
  database.exec(seedSql);

  const products = database
    .prepare(`SELECT p.id,p.name,p.description,p.category,p.stock,p.price_paisa
      FROM catalog_products p JOIN catalog_stores s ON s.id=p.store_id
      WHERE p.id BETWEEN 900000001 AND 900000004
        AND p.status='approved' AND s.active=1
      ORDER BY p.id`)
    .all();
  assert.equal(products.length, 4);
  assert.ok(products.every((product) => product.name.startsWith("DEMO ONLY -")));
  assert.ok(products.every((product) => product.description.includes("Synthetic staging data only")));

  const response = await worker.fetch(
    new Request("https://staging.example/api/product?id=900000001"),
    env,
  );
  assert.equal(response.status, 200);
  const { product } = await response.json();
  assert.equal(product.name, "DEMO ONLY - Cotton Panjabi (Staging)");
  assert.equal(product.image_name, null);
  assert.equal(product.variants.length, 2);
});

test("primary admin can create and govern employee accounts", async () => {
  const { env, database } = createCatalog();
  const bootstrapToken = randomBytes(32).toString("hex");
  env.ADMIN_BOOTSTRAP_TOKEN = bootstrapToken;
  const setup = await worker.fetch(
    new Request("https://staging.example/api/admin/first-setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullname: "Primary Administrator",
        email: "owner@example.test",
        password: "OwnerPassword123",
        setup_key: bootstrapToken,
      }),
    }),
    env,
  );
  assert.equal(setup.status, 201);
  const ownerId = database.prepare(
    "SELECT user_id FROM staging_credentials WHERE email=?",
  ).get("owner@example.test").user_id;
  database.prepare(
    "INSERT INTO staging_admin_mfa(user_id,secret,enabled,last_step,created_at) VALUES(?,?,?,?,?)",
  ).run(ownerId, "JBSWY3DPEHPK3PXP", 1, -1, "2026-12-14");

  const login = await worker.fetch(
    new Request("https://staging.example/api/admin-signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "owner@example.test",
        password: "OwnerPassword123",
        otp: stagingTotpForTest("JBSWY3DPEHPK3PXP"),
      }),
    }),
    env,
  );
  assert.equal(login.status, 200);
  const ownerToken = login.headers.get("set-cookie").match(
    /^bongora_staging_session=([a-f0-9]{64})/,
  )[1];
  const ownerAuth = { Cookie: `bongora_staging_session=${ownerToken}` };

  const create = await worker.fetch(
    new Request("https://staging.example/api/team/create", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...ownerAuth },
      body: JSON.stringify({
        fullname: "Support Employee",
        email: "employee@example.test",
        password: "Temporary123",
        staff_role: "support_agent",
        title: "Support Specialist",
        department: "Customer Care",
        permissions: [],
      }),
    }),
    env,
  );
  assert.equal(create.status, 201);
  const created = await create.json();
  assert.equal(
    database.prepare("SELECT role FROM staging_users WHERE id=?").get(created.user_id).role,
    "employee",
  );

  const employeeLogin = await worker.fetch(
    new Request("https://staging.example/api/employee-signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "employee@example.test",
        password: "Temporary123",
      }),
    }),
    env,
  );
  assert.equal(employeeLogin.status, 200);
  const employeeToken = employeeLogin.headers.get("set-cookie").match(
    /^bongora_staging_session=([a-f0-9]{64})/,
  )[1];
  const employeeAuth = { Cookie: `bongora_staging_session=${employeeToken}` };

  const locked = await worker.fetch(
    new Request("https://staging.example/api/team/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...employeeAuth },
      body: JSON.stringify({ fullname: "Support Employee", phone: "+8801712345678" }),
    }),
    env,
  );
  assert.equal(locked.status, 403);

  const changed = await worker.fetch(
    new Request("https://staging.example/api/account/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...employeeAuth },
      body: JSON.stringify({
        current_password: "Temporary123",
        new_password: "EmployeePassword123",
      }),
    }),
    env,
  );
  assert.equal(changed.status, 200);

  const relogin = await worker.fetch(
    new Request("https://staging.example/api/employee-signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "employee@example.test",
        password: "EmployeePassword123",
      }),
    }),
    env,
  );
  assert.equal(relogin.status, 200);
  const reToken = relogin.headers.get("set-cookie").match(
    /^bongora_staging_session=([a-f0-9]{64})/,
  )[1];
  const reAuth = { Cookie: `bongora_staging_session=${reToken}` };
  const self = await worker.fetch(
    new Request("https://staging.example/api/team/self", { headers: reAuth }),
    env,
  );
  assert.equal(self.status, 200);
  const body = await self.json();
  assert.equal(body.owner, false);
  assert.equal(body.employee.staff_role, "support_agent");
  assert.deepEqual(body.employee.permissions, ["support"]);
});
