import { DatabaseSync } from "node:sqlite";
import { resolve, extname, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeFile } from "node:fs/promises";
import { fallbackSlug, validatePublicMediaName, PUBLIC_MEDIA_TYPES } from "./migration_tools.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const DEFAULT_DATABASE = resolve(ROOT, "backend/bongora.sqlite3");
const DEFAULT_SEO = {
  title: "{name} | {category} | BongoraBD",
  description: "Shop {name} in {category} on BongoraBD. Price: BDT {price}. Sold by {seller}.",
};

export function exportPublicReviews(database, includePublicReviews = false) {
  if (!includePublicReviews) return [];
  return database.prepare(`
    SELECT r.id,r.target_type,r.target_id,u.fullname,r.rating,r.body,r.created_at,r.deleted_at
    FROM customer_reviews r
    LEFT JOIN users u ON u.id=r.author_id
    WHERE r.deleted_at IS NULL AND (
      (r.target_type='product' AND EXISTS (
        SELECT 1 FROM products p JOIN stores s ON s.id=p.store_id
        LEFT JOIN account_states a ON a.user_id=s.user_id
        WHERE p.id=r.target_id AND p.status='approved' AND COALESCE(a.active,1)=1))
      OR (r.target_type='seller' AND EXISTS (
        SELECT 1 FROM stores s LEFT JOIN account_states a ON a.user_id=s.user_id
        WHERE s.id=r.target_id AND COALESCE(a.active,1)=1))
    )
    ORDER BY r.id
  `).all();
}

export function exportCatalog(
  databasePath = DEFAULT_DATABASE,
  { includePublicReviews = false } = {},
) {
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const tableRows = database.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    const tableNames = new Set(tableRows.map((row) => row.name));
    const required = new Set([
      "account_states", "article_slugs", "customer_reviews", "discovery_products",
      "discovery_slugs", "discovery_config", "discovery_alts", "marketplace_categories",
      "product_images", "product_variants", "products", "product_seo",
      "public_articles", "stores", "store_branding", "users", "website_settings",
    ]);
    const missing = [...required].filter((name) => !tableNames.has(name)).sort();
    if (missing.length) throw new Error(`Database is missing required catalog tables: ${missing.join(", ")}`);

    const publicMedia = new Map();
    const addPublicMedia = (name, ownerType, ownerId) => {
      if (!name) return;
      if (!validatePublicMediaName(name)) throw new Error(`Invalid public media filename: ${JSON.stringify(name)}`);
      const contentType = PUBLIC_MEDIA_TYPES[extname(name).toLowerCase()];
      publicMedia.set(`${name}|${ownerType}|${ownerId}`, { name, owner_type: ownerType, owner_id: ownerId, content_type: contentType });
    };

    const stores = database.prepare(`
      SELECT s.id, s.name, s.seller_code, s.category, s.about, s.created_at,
             COALESCE(b.avatar, '') AS avatar, COALESCE(b.banner, '') AS banner,
             CASE WHEN COALESCE(a.active, 1) = 1 THEN 1 ELSE 0 END AS active
      FROM stores s
      LEFT JOIN account_states a ON a.user_id = s.user_id
      LEFT JOIN store_branding b ON b.store_id = s.id
      ORDER BY s.id
    `).all();
    for (const store of stores) {
      if (store.active) {
        addPublicMedia(store.avatar, "store", store.id);
        addPublicMedia(store.banner, "store", store.id);
      }
    }

    const hiddenRow = database.prepare("SELECT setting_value FROM website_settings WHERE setting_key='hidden_categories'").get();
    const hiddenNames = new Set((hiddenRow?.setting_value ?? "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean));
    let categories = database.prepare("SELECT id, name, description, icon, position, visible, parent_id, image_name FROM marketplace_categories ORDER BY position, name").all()
      .filter((category) => category.visible && !hiddenNames.has(category.name.toLowerCase()));
    const allowedIds = new Set(categories.map((category) => category.id));
    let changed = true;
    while (changed) {
      changed = false;
      for (const category of categories) {
        if (category.parent_id !== null && !allowedIds.has(category.parent_id)) {
          allowedIds.delete(category.id);
          changed = true;
        }
      }
    }
    categories = categories.filter((category) => allowedIds.has(category.id));
    for (const category of categories) addPublicMedia(category.image_name, "category", category.id);

    const seoTemplateRow = database.prepare("SELECT title, description FROM discovery_config WHERE id=1").get();
    const seoTemplates = seoTemplateRow ? { title: seoTemplateRow.title, description: seoTemplateRow.description } : DEFAULT_SEO;
    const products = [];
    const aliases = new Map();
    const slugRows = database.prepare(`
      SELECT d.product_id, d.slug FROM discovery_slugs d
      JOIN products p ON p.id=d.product_id
      JOIN stores s ON s.id=p.store_id
      LEFT JOIN account_states a ON a.user_id=s.user_id
      WHERE p.status='approved' AND COALESCE(a.active,1)=1
      ORDER BY d.product_id,d.slug
    `).all();
    for (const row of slugRows) {
      if (!aliases.has(row.product_id)) aliases.set(row.product_id, []);
      aliases.get(row.product_id).push(row.slug);
    }
    const seoOverrides = new Map(database.prepare(`
      SELECT seo.product_id,seo.title,seo.description FROM product_seo seo
      JOIN products p ON p.id=seo.product_id
      JOIN stores s ON s.id=p.store_id
      LEFT JOIN account_states a ON a.user_id=s.user_id
      WHERE p.status='approved' AND COALESCE(a.active,1)=1
    `).all().map((row) => [row.product_id, { title: row.title, description: row.description }]));

    const productRows = database.prepare(`
      SELECT p.id,p.product_code,p.store_id,p.name,p.category,p.description,p.short_description,
             p.price_paisa,p.stock,p.status,p.created_at,p.image_name,
             COALESCE(d.brand,'') AS brand,COALESCE(d.slug,'') AS slug,
             s.name AS store_name,s.seller_code
      FROM products p
      JOIN stores s ON s.id=p.store_id
      LEFT JOIN account_states a ON a.user_id=s.user_id
      LEFT JOIN discovery_products d ON d.product_id=p.id
      WHERE p.status='approved' AND COALESCE(a.active,1)=1
      ORDER BY p.id DESC LIMIT 100000
    `).all();
    for (const row of productRows) {
      addPublicMedia(row.image_name, "product", row.id);
      const slug = row.slug || fallbackSlug(row.name);
      const images = database.prepare(`
        SELECT i.id,i.image_name,i.position,i.is_primary,COALESCE(a.alt,'') AS alt
        FROM product_images i LEFT JOIN discovery_alts a ON a.image_id=i.id
        WHERE i.product_id=? ORDER BY i.is_primary DESC,i.position,i.id
      `).all(row.id);
      for (const image of images) addPublicMedia(image.image_name, "product", row.id);
      const variants = database.prepare("SELECT id,sku,size,color,model,price_paisa,stock FROM product_variants WHERE product_id=? AND active=1 ORDER BY id").all(row.id);
      products.push({
        ...row,
        slug,
        old_slugs: (aliases.get(row.id) ?? []).filter((oldSlug) => oldSlug && oldSlug !== slug),
        seo: seoOverrides.get(row.id) ?? null,
        images,
        variants,
      });
    }

    const reviews = exportPublicReviews(database, includePublicReviews);

    const articles = database.prepare("SELECT record_id,title,body,slug,published_at FROM public_articles WHERE visible=1 ORDER BY published_at DESC,record_id DESC").all()
      .map((article) => ({
        ...article,
        old_slugs: database.prepare("SELECT slug FROM article_slugs WHERE record_id=? ORDER BY slug").all(article.record_id).map((row) => row.slug).filter((slug) => slug !== article.slug),
      }));

    return {
      format_version: 3,
      stores,
      categories,
      products,
      reviews,
      articles,
      media: [...publicMedia.values()],
      seo_templates: seoTemplates,
    };
  } finally {
    database.close();
  }
}

const args = process.argv.slice(2);
const outputIndex = args.indexOf("--output");
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const databaseIndex = args.indexOf("--database");
  const includePublicReviews = args.includes("--include-public-reviews");
  const payload = exportCatalog(
    databaseIndex >= 0 ? resolve(args[databaseIndex + 1]) : DEFAULT_DATABASE,
    { includePublicReviews },
  );
  const json = JSON.stringify(payload, null, 2);
  if (outputIndex >= 0) await writeFile(args[outputIndex + 1], json + "\n", "utf8");
  else process.stdout.write(json + "\n");
}
