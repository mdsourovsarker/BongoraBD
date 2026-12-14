import { readFile, writeFile } from "node:fs/promises";
import { idempotentInsert, orderCategories } from "./migration_tools.mjs";

function emit(payload) {
  if (payload.format_version !== 3) throw new Error("Unsupported catalog export format");
  for (const key of ["stores", "categories", "products", "reviews", "articles", "media"]) {
    if (!Array.isArray(payload[key] ?? [])) throw new Error("Catalog sections must be arrays");
  }
  if (!payload.seo_templates || typeof payload.seo_templates !== "object") {
    throw new Error("SEO templates must be an object");
  }

  const statements = ["PRAGMA foreign_keys = ON;"];
  statements.push(idempotentInsert("catalog_seo_templates", ["id", "title", "description"], [1, payload.seo_templates.title, payload.seo_templates.description], ["id"]));

  for (const store of payload.stores) {
    statements.push(idempotentInsert("catalog_stores", ["id", "name", "seller_code", "active", "category", "about", "created_at", "avatar", "banner"], ["id", "name", "seller_code", "active", "category", "about", "created_at", "avatar", "banner"].map((key) => store[key]), ["id"]));
  }
  for (const category of orderCategories(payload.categories)) {
    statements.push(idempotentInsert("catalog_categories", ["id", "name", "description", "icon", "position", "visible", "parent_id", "image_name"], ["id", "name", "description", "icon", "position", "visible", "parent_id", "image_name"].map((key) => category[key]), ["id"]));
  }
  for (const product of payload.products) {
    statements.push(idempotentInsert("catalog_products", ["id", "product_code", "store_id", "name", "category", "description", "price_paisa", "stock", "status", "created_at", "image_name", "short_description", "brand", "slug"], ["id", "product_code", "store_id", "name", "category", "description", "price_paisa", "stock", "status", "created_at", "image_name", "short_description", "brand", "slug"].map((key) => product[key]), ["id"]));
    if (product.seo) {
      statements.push(idempotentInsert("catalog_product_seo", ["product_id", "title", "description"], [product.id, product.seo.title, product.seo.description], ["product_id"]));
    }
    for (const slug of product.old_slugs) {
      statements.push(idempotentInsert("catalog_slug_history", ["product_id", "slug"], [product.id, slug], ["product_id", "slug"]));
    }
    for (const image of product.images) {
      statements.push(idempotentInsert("catalog_images", ["id", "product_id", "image_name", "position", "is_primary", "alt"], [image.id, product.id, image.image_name, image.position, image.is_primary, image.alt], ["id"]));
    }
    for (const variant of product.variants) {
      statements.push(idempotentInsert("catalog_variants", ["id", "product_id", "sku", "size", "color", "price_paisa", "stock", "active", "model"], [variant.id, product.id, variant.sku, variant.size, variant.color, variant.price_paisa, variant.stock, 1, variant.model], ["id"]));
    }
  }
  for (const review of payload.reviews) {
    statements.push(idempotentInsert("catalog_reviews", ["id", "target_type", "target_id", "fullname", "rating", "body", "created_at", "deleted_at"], [review.id, review.target_type, review.target_id, review.fullname, review.rating, review.body, review.created_at, null], ["id"]));
  }
  for (const article of payload.articles) {
    statements.push(idempotentInsert("catalog_articles", ["record_id", "title", "body", "slug", "published_at"], [article.record_id, article.title, article.body, article.slug, article.published_at], ["record_id"]));
    for (const slug of article.old_slugs) {
      statements.push(idempotentInsert("catalog_article_slug_history", ["record_id", "slug"], [article.record_id, slug], ["record_id", "slug"]));
    }
  }
  for (const item of payload.media) {
    statements.push(idempotentInsert("catalog_public_media", ["name", "owner_type", "owner_id", "content_type"], [item.name, item.owner_type, item.owner_id, item.content_type], ["name", "owner_type", "owner_id"]));
  }
  return statements.join("\n");
}

const args = process.argv.slice(2);
const inputIndex = args.indexOf("--input");
const outputIndex = args.indexOf("--output");
let payload;
if (inputIndex >= 0) {
  payload = JSON.parse(await readFile(args[inputIndex + 1], "utf8"));
} else {
  payload = JSON.parse(await readFile(0, "utf8"));
}
const sql = emit(payload);
if (outputIndex >= 0) await writeFile(args[outputIndex + 1], sql + "\n", "utf8");
else process.stdout.write(sql + "\n");
