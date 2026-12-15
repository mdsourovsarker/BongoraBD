# BongoraBD Cloudflare Staging Worker

Live staging deployment: `https://staging.bongorabd.com`. This hostname uses
the staging D1 database and synthetic data; it is not a production cutover.

This package is the TypeScript/Workers migration target. Legacy Python files
remain in the repository only as a read-only behavior/data baseline and are not
used by the live Cloudflare package. The package does not contain production
bindings or credentials.

## Local setup

Requires Node.js 24 and npm. The tests use Node's built-in SQLite engine and
TypeScript type stripping; Node 24.24.0 was used for current local verification.

```powershell
Set-Location cloudflare
npm ci
npm run typecheck
npm test
```

Tests execute the actual TypeScript handler using an in-memory SQLite adapter
and apply the same SQL migration. They do not connect to a Cloudflare account
and do not certify `workerd` runtime behavior.
The information-page content is imported from the repository's
`backend/info-content.json`, which remains the shared source of truth for its
four supported languages.

## Local Worker

```powershell
Set-Location cloudflare
npm run d1:migrate:local
npm run dev
```

The local D1 database remains empty until an owner intentionally runs the
documented local import. The remote staging D1 contains the 41 categories noted
below. Do not import `backend/bongora.sqlite3` directly.
Remote migrations must target the owner-approved staging database; never run
them against production without an explicit production migration procedure.
On Windows, ensure the Microsoft VC++ x64 runtime is installed and restart if it
was just installed. Local migrations and `wrangler dev --local` were verified
after that restart. The remote staging schema is migrated and contains the
41 public catalog categories exported from the local database and a separate
synthetic demo store with four demo products for staging tests. There are no
source-backed store/product rows, reviews, articles or media. No production data
or deployment has been tested.

The public-catalog exporter omits customer reviews by default because their
display names and free text can contain personal information. Only use
`--include-public-reviews` after the owner has explicitly approved that data
transfer.

Tigris is being evaluated as an S3-compatible storage candidate. Its published
free limits are verified, but charges beyond those limits and a provider-side
hard $0 spending cap are not resolved. Do not configure credentials, enable
storage writes or deploy a storage change until the billing gate passes. Public
media has not been transferred; the current local export contains no media
references. Private document delivery remains unavailable.

## GitHub validation

The `.github/workflows/cloudflare-checks.yml` workflow runs tests, typecheck and
a Wrangler dry-run for pushes and pull requests to `main`. It does not deploy a
Worker or change DNS. Production auto-deployment remains disabled until parity,
data migration and release-readiness gates pass.

## Implemented endpoints

- Worker Static Assets serves customer sign-in/signup, cart, orders, profile,
  wishlist and notifications pages, plus the public seller application page and
  required static files. It also serves the staged admin, seller, recovery and
  support pages behind role/session checks.
  Private customer pages require an active customer session, and the seller
  application-status page requires a seller session. Existing `.html` paths
  are retained.
- `GET`/`HEAD /healthz`: Worker liveness only; it does not claim D1 readiness.
- `GET`/`HEAD /api/products`: at most 1,000 approved products from active stores.
- `GET`/`HEAD /api/product?id={id}`: one approved product, or `null` when not
  publicly available. Includes public image and active variant details.
- `GET`/`HEAD /api/product/metadata?id={id}`: approved product canonical path,
  SEO title/description, Open Graph fields and Product JSON-LD data.
- `GET`/`HEAD /p/{id}/{slug}`: server-rendered, read-only product page for the
  canonical slug; known historical slugs return a `301` to the canonical path.
- `GET`/`HEAD /` and `/index.html`: Bengali server-rendered homepage with
  visible categories and approved products.
- `GET`/`HEAD /info.html?topic={topic}`: public help, FAQ and policy pages from
  the existing four-language source; FAQ pages include `FAQPage` structured data.
- `GET`/`HEAD /service-center.html`: public self-help links and staging inbox
  link. Inbox pages require an active signed-in customer, seller or admin.
- `GET`/`HEAD /journal.html` and `/journal/{id}/{slug}`: paginated public article
  index and server-rendered published article pages; known historical slugs
  redirect to their canonical URL.
- `GET`/`HEAD /robots.txt`: blocks API crawling and advertises the sitemap.
- Unknown browser page routes return branded HTML `404` responses; unknown API
  routes and asset paths retain JSON or plain 404 behavior.
- `GET`/`HEAD /sitemap.xml`: canonical public pages/categories and approved
  products, or a sitemap index when product URLs need pagination.
- `GET`/`HEAD /sitemap-pages.xml` and `/sitemap-products.xml?page={page}`:
  page and bounded 1,000-product sitemap documents.
- `GET`/`HEAD /sitemap-journal.xml?page={page}`: bounded 1,000-article sitemap
  documents, included in the sitemap index when public articles exist.
- `GET`/`HEAD /products.html`: responsive public product listing with GET-based
  search, price, category, brand, colour, size, stock, sort and pagination.
- `GET`/`HEAD /category.html`: category discovery and category-filtered listing.
- `GET`/`HEAD /store.html?id={id}`: active seller storefront, searchable public
  products, category links and public review summary/details.
- `GET`/`HEAD /api/categories`: visible categories with hidden-parent descendants
  excluded.
- `GET`/`HEAD /api/catalog/facets`: up to 100 public brands, colours and sizes
  from approved products and active variants.
- `GET`/`HEAD /api/catalog/search`: bounded text, category, price, brand, variant,
  stock, sort and pagination filters.
- `GET`/`HEAD /api/business/storefront?id={id}`: active seller storefront, public
  approved products, categories, pagination, bounded search/sort and public
  seller reviews.
- `GET`/`HEAD /api/reviews?id={id}&type={product|seller}`: public reviews for
  an approved product or active seller. Anonymous callers cannot delete reviews.
- `POST /api/staging/login` and `/api/staging/logout`: staging-only customer
  session endpoints. The generic staging login rejects non-customer roles;
  seller accounts must use `/api/seller-signin`. Login verifies both the staging
  PBKDF2 format and the existing Python `pbkdf2_sha256` format; this does not
  mean local accounts have been exported or imported.
- `POST /api/signup`: customer-only account creation with legacy-compatible
  PBKDF2 hashing, generic duplicate-email responses and hashed-subject rate
  limiting. Accounts are not automatically signed in.
- `POST /api/seller-register`: creates a `seller_pending` staging account and
  pending seller application atomically. `POST /api/seller-signin` accepts
  seller and pending-seller accounts; `GET /api/seller-status` returns the
  signed-in applicant's review status. MFA-protected admins can review
  applications; approved sellers get a store-scoped order, manual tracking,
  payout-request dashboard and `GET /api/seller/products`,
  `GET /api/seller/product-options?id={id}` and
  `POST /api/seller/product-variants`. Variant stock is synchronized to the
  parent listing and removed variants are deactivated so order snapshots stay
  intact. `POST /api/seller/product-create` submits a product with a visible
  category, validated price/stock and a bounded description;
  `POST /api/seller/product-update` edits a store-owned product and sends it
  for review again. `POST /api/seller/product-delete` soft-removes a product
  while retaining its record. All new/edited listings remain pending until
  admin review.
- `GET /api/admin/products` and `POST /api/admin/product-review`: MFA-protected
  product listing and approve/reject actions for pending products. Rejections
  require a reason, which is returned privately to the owning seller. Product
  image uploads are not yet migrated.
- `GET /api/admin/categories`, `POST /api/admin/categories/save` and
  `POST /api/admin/categories/delete`: MFA-protected category management with
  visible-parent validation and protection against deleting categories still
  used by products or child categories. Category image uploads are unavailable
  without a media storage provider.
- `GET`/`POST /api/admin/website-settings`, `GET /api/admin/banners`,
  `POST /api/admin/banners/save` and `POST /api/admin/banners/delete`:
  MFA-protected homepage text, visibility/order, featured-product and shipping
  settings plus text-only local-link banners. External banner destinations and
  image uploads are rejected. Homepage and checkout consume the supported
  settings; no media storage provider is required.
- `GET`/`POST /api/seller/store`, `GET /api/store-changes`,
  `POST /api/store-changes/review` and `POST /api/store-changes/withdraw`:
  sellers submit store name/category/description changes for review while the
  approved identity stays public; MFA-protected admins approve or reject with
  an auditable decision, and sellers can withdraw pending requests.
- `POST /api/signin` and `/api/signout`, plus `GET /api/me`: customer session
  endpoints matching the existing frontend contract. Admin sign-in, TOTP MFA
  enrollment/recovery codes, one-use bootstrap and additional-admin creation
  are available in staging. Initial bootstrap requires the operator-configured
  `ADMIN_BOOTSTRAP_TOKEN` Worker secret.
  The first bootstrapped admin is the financial-policy owner; additional admins
  can review high-value requests but cannot change approval thresholds.
  TOTP secrets are stored in the staging D1 database; do not use this draft
  workflow for real administrator accounts until secret-at-rest protection is
  added and reviewed.
  Sign-in attempts are limited by hashed email and Cloudflare
  client IP subjects; raw addresses are not stored in the limiter.
- `GET`/`POST /api/customer/cart`, `POST /api/cart/quote`, and
  `POST /api/orders/place`: staging-only customer cart and COD checkout.
  Order, item, stock, idempotency and coupon-redemption writes use one D1 batch;
  coupon redemption limits and current product/variant prices are checked in
  the database.
- `GET`/`POST /api/customer/profile`: customer-owned name and delivery-contact
  details used by the checkout form.
- `GET /api/experience/profile`, `POST /api/experience/address` and
  `POST /api/experience/address-delete`: customer-owned profile read model and
  address book, capped at 20 entries with one checkout-synchronized default.
- `POST /api/reviews/save` and `/api/reviews/delete`: customer-only verified
  purchase reviews, requiring a delivered item; authors can update or remove
  their own review. Admin moderation is not yet migrated.
- `GET /api/orders`: customer-owned staging order list with item status,
  pricing and tracking fields.
- `GET /api/orders/history?item_id={id}` and
  `POST /api/orders/cancel`: customer-owned item status history and
  cancellable COD-item handling. Cancellation atomically changes status,
  restores stock and recalculates the order total. Sellers can update allowed
  order statuses and record manual courier/tracking references; no courier
  provider is connected.
- `POST /api/account/reset-request`, `GET /api/account/recovery-requests`,
  `POST /api/account/reset-issue` and `POST /api/account/reset`: owner-assisted
  account recovery with explicit identity-verification attestation, expiry,
  one-use token and session revocation. No email/SMS delivery or automated
  identity verification is configured.
- `/api/tickets/*`: customer-owned support/refund/dispute requests, threaded
  replies and admin status handling. Refunds require a confirmed COD collection;
  high-value refunds require a separate MFA-enabled admin review.
- `/api/finance/*` and `/api/financial-approvals/*`: manual COD collection
  ledger, seller payout reservation/status tracking, external payment reference
  recording, and independent review for high-value refunds/payouts. These
  endpoints record operator actions only; they do not move money or invoke a
  payment provider. Policy thresholds and the action audit trail are stored in
  D1.
- `GET /api/wishlist` and `GET /api/wishlist/status?ids={id,...}`, plus
  `POST /api/wishlist/save`: customer-owned wishlist reads and idempotent save
  state updates matching the existing frontend contract. Only approved products
  from active stores can be saved or listed.
- `GET /api/notifications`, plus `POST /api/notifications/preferences`,
  `/api/notifications/watch` and `/api/notifications/read`: customer-only
  in-site order/price/stock updates, explicit preference history and
  ownership-scoped read state. Email/SMS delivery and scheduled flash-discount
  pricing are not implemented.
- `GET /api/staging/status`: reports required staging migrations and explicitly
  distinguishes implemented manual finance workflows from unavailable
  payment/courier integrations and private media.

Any unlisted writes and routes are unavailable. The staging mutations do not use
live providers or production data. The response fields follow the existing
public catalog API. Amounts remain integer paisa.
The metadata API returns canonical and image paths; the product page resolves
its canonical URL against the request origin. Promotion pricing is not included.
Product images are served only when a configured media source is available;
currently no media source is configured, so a clear placeholder is shown.
Public pages remain read-only; the COD checkout routes are isolated to the
staging projection and are not live purchase functionality.

Migrations `0022_staging_admin_mfa.sql`,
`0023_staging_recovery_support_finance.sql` and
`0024_catalog_product_moderation.sql` are required for these workflows.
All three have been applied to the configured remote staging D1; Wrangler
reports no pending migrations and the new moderation columns are present. The
Worker has not been deployed, and no production migration has been performed.

## Data projection and local import preparation

The D1 schema uses `catalog_products` and `catalog_stores` rather than reusing
production table names. `tools/export_catalog.mjs` opens the legacy SQLite
database read-only and exports public categories/products/articles and
validated media references. It omits customer reviews by default because those
include customer names and free text. `tools/catalog_to_sql.mjs` converts the
JSON export into ID-based upserts and orders categories parent-first. The local
export contained 41 categories and no stores, products, articles, reviews or
media. Those 41 categories were imported from the source into the remote
staging D1. A separate staging-only seed adds one synthetic store, four demo
products and four variants; these are not source-backed inventory. Reviews,
articles and media remain empty. No account data was exported. Generated SQL
does not clear stale records; source deletions require a fresh projection or a
separately reviewed cleanup. The media manifest contains names/content types
only, not image bytes.
Published journal articles and historical article slugs are included in the
read-only catalog export and local SQL preparation. Hidden articles are excluded.
The local projection does not remove stale article rows; use a fresh, disposable
local D1 database for an import, as with the rest of the catalog projection.

The source database has no product/store rows. For staging UI and flow testing
only, `tools/seed_staging_demo_catalog.sql` adds one clearly labeled synthetic
store and four demo products (without images). Apply it only to the remote
staging D1; it is not an export of real inventory and must never be applied to
production:

```powershell
npm.cmd exec -- wrangler d1 execute CATALOG --remote --file .\tools\seed_staging_demo_catalog.sql
```

The seed uses reserved high IDs and `INSERT OR IGNORE`, so it is safe to rerun.
Remove these demo rows from staging before importing a real catalog.

From `cloudflare/`, prepare and apply only to the local D1 database:

```powershell
npm.cmd run catalog:export -- --output .\catalog-export.json
npm.cmd run catalog:sql -- --input .\catalog-export.json --output .\catalog-import.sql
npm.cmd exec wrangler d1 execute CATALOG --local --file .\catalog-import.sql
```

The first two commands only create local export/SQL files; the third changes
local D1 data. Keep generated files out of version control. The local import
command is only for disposable local D1 databases; remote imports require their
own review and verification.

`catalog:media-copy` copies only manifest-listed public media into a local
folder and performs no upload. It is not currently used because the local export
has no media references and the storage-provider billing gate is unresolved. Do not copy
`backend/uploads/` wholesale. Do not upload images or private documents to a
third-party provider without explicit approval.

## Deployment safety

`workers_dev` is disabled and the staging config has no production route. Its
D1 binding targets the owner-approved staging database; it has no object-storage
binding, production route or production secrets.
Do not run `wrangler deploy` until a separate production config has verified
account resources, migrations, data comparison and rollback controls. A
dry-run only bundles code; it does not validate account resources or production
behavior.

Production cutover was authorized on 2026-12-14 but remains gated. No live
deployment, DNS change or production data import has been performed. The
staging D1 has the 41 public categories noted above. Authorization does not
bypass migration stop conditions, feature parity or rollback gates.
