import { readFileSync } from "node:fs";

const input = process.argv.find((arg) => arg.startsWith("--export="));
if (!input) {
  console.error("Usage: node tools/reconcile_catalog.mjs --export=catalog-export.json");
  process.exit(1);
}

const path = input.slice("--export=".length);
const exported = JSON.parse(readFileSync(path, "utf8"));
const categories = exported.categories ?? [];
const products = exported.products ?? [];
const articles = exported.articles ?? [];
const media = exported.media ?? [];

const ids = new Set(categories.map((category) => category.id));
const invalidParents = categories.filter((category) =>
  category.parent_id !== null && !ids.has(category.parent_id),
);
const missingCategoryProducts = products.filter((product) =>
  product.category_id !== undefined && !ids.has(product.category_id),
);

const report = {
  source: {
    categories: categories.length,
    products: products.length,
    articles: articles.length,
    media: media.length,
  },
  checks: {
    invalid_category_parents: invalidParents.length,
    products_with_missing_category: missingCategoryProducts.length,
  },
  pass: invalidParents.length === 0 && missingCategoryProducts.length === 0,
};

console.log(JSON.stringify(report, null, 2));
if (!report.pass) process.exit(2);
