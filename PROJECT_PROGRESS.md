# BongoraBD Project Progress

Last updated: 2026-12-15

## Local storage safeguards and provider review — IMPLEMENTED

- Added persistent, privacy-safe daily counters for public/private media
  uploads, reads and private-file deletions; added the admin-only
  `GET /api/admin/storage-usage` report.
- Public and private uploads now fail closed when combined local media would
  exceed 4 GiB or a proposed upload would leave less than 512 MiB free on the
  host volume. Existing public serialization, image validation, private
  encryption/access checks and per-owner quota remain in place.
- Added focused tests for admin authorization, upload/read metering, and
  suspension without a file write.
- Tigris is not approved: public pricing says no card is needed to start its
  free tier, but billing documentation says a valid card is required for
  billing and monthly invoices are automatically charged. No provider-enforced
  free-quota stop was established.
- Local filesystem storage is the only implemented provider option, and is
  only potentially zero-additional-cost when an actual host includes persistent
  disk. The deployment candidate and its billing/backups are not verified.
  Supabase, Cloudinary and Backblaze remain evaluation-only; no provider
  credentials, deployment, staging change or production data migration was
  performed.

## Tigris storage evaluation — BLOCKED on strict-$0 billing verification — 2026-12-15

- Reviewed Tigris's official pricing, account, IAM, AWS JavaScript SDK,
  presigned-URL and bucket-settings documentation. The public free tier
  advertises 5 GiB Standard storage, 10,000 Class A requests, 100,000 Class B
  requests per month and zero egress; usage beyond the free allowance is
  metered.
- No provider-enforced hard spend cap or stop-at-free-quota control was
  established from the reviewed public documentation. Tigris is not approved
  for live storage while BongoraBD requires a guaranteed $0 ceiling.
- The owner's specific Tigris organization and billing setup were not
  verified. No Tigris CLI config or Tigris/S3 credential environment variable
  names were present in this workspace process.
- Updated the migration report and active Cloudflare migration docs with the
  conditional Tigris architecture, compatibility constraints and usage-control
  plan. No storage credentials, live staging resources, deployment or
  production data were changed.
- Next gate: obtain provider/account-level confirmation that usage stops before
  charges, then verify the account and run a disposable-bucket Worker
  compatibility test. If the billing guarantee cannot be verified, do not
  activate Tigris.

## Cloudflare migration hardening — IMPLEMENTED — 2026-12-14

- Added employee permission enforcement for product, seller, support and
  finance operations, preserving primary-admin ownership of team management.
- Added optional AES-GCM envelope encryption for admin TOTP secrets; plain
  secrets remain a migration fallback until `ADMIN_MFA_KEY` is configured.
- Added a separate production Wrangler template, an explicit production deploy
  guard, a demo-catalog removal SQL script and catalog reconciliation tooling.
- R2, payment, courier, email/SMS and real account/catalog import require
  separate credentials or owner-approved providers and remain blocked.
- Verification: Cloudflare tests pass 47/47 and TypeScript typecheck passes.

## Cloudflare staging live deployment — DEPLOYED — 2026-12-14

- Deployed the reviewed Worker and static assets to the safe staging hostname
  `https://staging.bongorabd.com`.
- Wrangler authentication and account resources were verified. Remote staging D1
  migration `0027_staging_employee_management.sql` was applied; Wrangler reports
  no pending migrations.
- Live smoke checks passed: `/healthz` returned HTTP 200, `/api/staging/status`
  returned HTTP 200, and the Bengali homepage returned HTTP 200.
- The Employee/Team management API, password-change lifecycle and primary-admin
  ownership checks were added and covered by a focused Node test.
- Verification: Cloudflare tests passed **47/47**, TypeScript typecheck passed,
  and Wrangler dry-run bundled successfully.
- This deployment is staging-only. The production apex, production D1, real
  account/catalog data import and DNS cutover remain gated. R2 and external
  payment/courier/email/SMS integrations remain unavailable.

## Cloudflare admin homepage content — IMPLEMENTED; STAGING SCHEMA APPLIED

- Added MFA-protected website settings and text-only homepage banner APIs with
  audit events, validation, safe local links and an eight-visible-banner cap.
  The admin dashboard can edit homepage text, category visibility/order,
  featured product IDs and delivery fees; the homepage and staging checkout
  use those values.
- Added additive D1 migration `0025_staging_homepage_content.sql`. No images or
  external media storage are used. Applied it to the configured remote staging
  D1 and verified Wrangler reports no pending migrations and both tables exist.
- Local regression tests passed **46/46**, TypeScript typecheck and dashboard
  JavaScript syntax checks passed, and Wrangler `deploy --dry-run` bundled.
  No Worker deployment, production migration, commit or push was performed.
- The broader Python-to-Cloudflare migration remains IN PROGRESS; no production
  deployment or DNS change is authorized by this work.

## Cloudflare seller store identity governance — IMPLEMENTED; STAGING MIGRATION APPLIED

- Added seller-scoped store profile reads and approval-based identity change
  requests. Sellers can view request history and withdraw pending changes; only
  MFA-protected admins can approve or reject, with stale-profile checks and
  audit events.
- Added the admin review queue and seller submission/history UI. No identity
  change becomes public before approval.
- Added migration `0026_store_identity_change_requests.sql` and applied it to
  the configured remote staging D1. Regression tests passed **46/46**,
  TypeScript typecheck and both dashboard JavaScript syntax checks passed, and
  Wrangler `deploy --dry-run` bundled. No Worker deployment occurred.
- Employee/seller-staff delegation, private-media delivery and remaining
  Python business modules are still not ported; overall parity stays in progress.

## Cloudflare seller product management and moderation — IMPLEMENTED; STAGING SCHEMA APPLIED

- Added seller-scoped product listing, creation, editing, soft removal and
  variants, plus an MFA-protected admin review queue. Products remain private
  while pending; approval publishes them, while rejection requires a reason
  that the seller can see. Seller edits and variant changes return listings to
  pending review.
- Added D1 migration `0024_catalog_product_moderation.sql` for review timestamp
  and rejection feedback. Applied it to the configured remote staging D1 and
  verified the columns exist and Wrangler reports no pending migrations. No
  Worker deployment, production migration, commit or push was performed.
- Added MFA-protected category listing, editing, creation and deletion, with
  safeguards for product/child references and hidden-parent visibility.
- Image uploads and the rest of the unported Python
  workflows remain outstanding. Full Python-to-Cloudflare
  parity remains IN PROGRESS; no real source store/product inventory was
  available to import.

## Cloudflare staging admin, seller, support and finance workflows — IMPLEMENTED

- Added one-use admin bootstrap, MFA-enforced admin operations, owner-only
  financial-policy changes, a separately authenticated additional-admin flow,
  seller application review and seller order/tracking/payout dashboards.
- Added owner-assisted account recovery, customer support/refund tickets,
  manual COD collection/refund ledger entries, payout status and external
  reference recording, and independent MFA-admin approval for high-value
  financial actions. These flows record manual operator actions and do not
  transfer money or call payment, courier, email or SMS providers.
- Applied remote staging D1 migrations 0022 and 0023 to the configured
  `bongora-catalog-staging` database. `wrangler d1 migrations list CATALOG
  --remote` reports no pending migrations. Production D1/DNS and Worker deploy
  were not changed.
- Local verification: Cloudflare tests **46/46 passed**, TypeScript typecheck
  passed, dashboard JavaScript syntax checks passed, Wrangler `deploy --dry-run`
  bundled successfully, and targeted `git diff --check` passed.
- Setup still requires an operator to configure the secret
  `ADMIN_BOOTSTRAP_TOKEN`; no secret was created or committed. TOTP secrets are
  currently stored in staging D1, so do not onboard real admin accounts until
  encryption at rest is added and reviewed. Paid provider integrations and
  private-media delivery remain deferred; they do not block these manual
  staging workflows.

## Cloudflare staging demo catalog — COMPLETED — 2026-12-14

- Added a staging-only, rerunnable SQL seed for one explicitly synthetic demo
  store and four demo products across existing categories. Names/descriptions
  state that listings are staging-only and must not be fulfilled; no images or
  real inventory were added.
- Added a regression test that applies the seed twice and verifies the products
  appear through the public product API. Applied it to remote staging and
  verified 41 categories, one demo store, four demo products, four variants,
  and zero reviews/articles/media. No production data was changed.
- Verification: `npm test` passed 41/41, typecheck passed, and
  `git diff --check` passed.

## Cloudflare auth boundary and migration documentation — COMPLETED — 2026-12-14

- Restricted generic staging login to customer accounts, so future admin roles
  cannot obtain a session through the customer endpoint. Seller sign-in remains
  on its dedicated route. Added regression coverage for admin rejection and
  confirmed seller order-history isolation through seller sign-in.
- Corrected the Cloudflare README and migration plan to reflect the actual
  staging import (41 categories only), the owner's no-R2 decision, and the
  current media/data-parity blockers.
- Verification: `npm test` passed 40/40, typecheck passed, and Wrangler
  `deploy --dry-run` bundled successfully. No deployment or production change
  was made.
- No source files were deleted: legacy Python/data files remain the behavior
  baseline, and no other project files were confirmed as disposable. Temporary
  catalog export/SQL files had already been removed.

## Cloudflare customer signup slice — COMPLETED — 2026-12-14

- Added staging-only `POST /api/signup` with input validation, 15-minute
  hashed-email/IP rate limiting, Python-compatible PBKDF2-SHA256 hashes and
  atomic customer/credential insertion. Duplicate email responses do not reveal
  account existence and do not leave orphan rows.
- Routed the public signup asset through the Worker with no-store/noindex
  headers and adjusted its preview notice and network-error message.
- `npm test` passed 36/36 tests and typecheck passed. A temporary isolated
  `workerd` D1 runtime verified signup returns 201 and the new account can sign
  in with 200; the temporary database was removed afterward.

## Cloudflare seller application submission — COMPLETED — 2026-12-14

- Added migration `0021_staging_seller_applications.sql` and staging-only
  `POST /api/seller-register`. Seller credentials and pending application data
  are written atomically; duplicate emails stay generic and new applicants
  remain `seller_pending` pending marketplace review.
- Routed the public application form through the Worker with no-store/noindex
  headers and a staging-only data warning. Set Static Assets HTML handling to
  `none` so existing `.html` paths are served instead of redirected to
  unhandled extensionless paths.
- Applied migration 0021 to the remote staging D1; Wrangler reports no pending
  migrations. Local `workerd` returned 201 for an application and 200 for the
  application page with the expected private caching and noindex headers.
- `npm test` passed 37/37, typecheck passed, and Wrangler dry-run bundled.
  At that milestone, seller sign-in, application review/approval and seller
  dashboards remained incomplete; no production route or data was changed.

## Cloudflare pending seller access — IMPLEMENTED — 2026-12-14

- Added seller sign-in for seller and pending-seller roles, an authenticated
  `/api/seller-status` response, and private/no-store access to the existing
  pending application status page. Customer credentials are rejected by the
  seller sign-in route.
- Added tests for pending status retrieval, role isolation, page protection,
  and seller sign-in page caching. Application review/approval and seller
  dashboards remain blocked on their respective admin/seller workflows.
- Verification after this slice: `npm test` passed 37/37, typecheck passed,
  Wrangler deployment dry-run bundled successfully (231.22 KiB / 45.24 KiB
  gzip), and `git diff --check` passed. No Worker deployment or data import
  was performed.

## Cloudflare GitHub checks — IMPLEMENTED — 2026-12-14

- Added a GitHub Actions workflow for Node 24 tests, typecheck and Wrangler
  dry-run on pushes/pull requests to `main`. It does not deploy or change DNS.
- Local commits `ed88890`, `28f4e09` and `78c31ed` contain the reviewed
  migration package, staging checks and privacy-safe catalog import work.
- Changed `origin` to the owner-provided public repository
  `mdsourovsarker/BongoraBD`. After GitHub authentication, pushed the local
  migration history to `origin/cloudflare-migration`; remote SHA matches local
  commit `9b22c39`.
- The existing remote `main` initial commit is untouched. Its history has no
  common ancestor with local `main`, so migration code remains on the new
  branch; no force push or PR merge was performed.
- GitHub Actions validation has not run: the workflow is scoped to `main`
  pushes and pull requests targeting `main`. Production auto-deployment remains
  disabled.
- Production auto-deployment remains gated on parity, data migration, rollback
  rehearsal and explicit production readiness. No live service was changed.

## Cloudflare public catalog data — IN PROGRESS — 2026-12-14

- Fixed Windows CLI detection in the read-only catalog exporter and added a
  privacy-safe default that omits customer reviews (names and free text).
  Added parent-first category import ordering with missing-parent/cycle checks.
- Read-only local export contained 41 categories and zero active stores,
  products, articles, reviews or media. Imported only those 41 public
  categories into remote staging; no account/review data was moved. A separate
  synthetic seed now supplies the demo store/products; it is not source data.
- Export and SQL intermediate files are local-only and ignored; the temporary
  files used for the staging import were removed. Full public catalog parity is
  blocked on the source DB having no active stores/products/articles/media.
- Latest migration-tool validation: `npm test` passed 41/41 and typecheck
  passed. Remote verification confirms 41 categories, one demo store, four
  demo products and four variants; reviews, articles and media remain empty.

## Cloudflare staging checkout reliability — COMPLETED — 2026-12-14

- Added migration `0012_atomic_staging_checkout.sql` with a transactional order
  sequence and database guards for current public product/variant price,
  availability, stock, coupon state and per-customer coupon limits.
- Checkout now writes the order, order items, stock changes, idempotency key and
  coupon redemption in one D1 batch. Replayed idempotency keys are checked
  before quoting, so a valid retry still succeeds after its coupon is redeemed.
- Customer order history is now restricted to customer sessions; seller/admin
  workflows remain explicitly unavailable instead of returning empty results.
- Staging status requires migrations 0010-0021 and labels
  finance/private-media tables as schema-only rather than implying those
  workflows are implemented.
- Staging password verification recognizes the existing Python
  `pbkdf2_sha256$600000$...` format. This enables a later controlled account
  migration; no local account/password data has been exported or imported.
- Added `/api/signin`, `/api/signout`, and `/api/me` with customer-only
  sign-in role checking and the existing frontend response shape. At this
  milestone, signup and seller application submission were still pending; both
  were later ported in the completed slices above. Recovery, seller/admin
  authentication and MFA remain pending. Customer profile data is available
  through the staging profile API.
- Added a 15-minute, five-attempt D1 sign-in limiter keyed by one-way hashes of
  normalized email and Cloudflare client IP; raw addresses are not stored.
- Added customer-owned profile read/update endpoints for name, phone, address
  and delivery zone, matching the existing checkout/profile request contract.
- Added customer-owned order listing and item status-history endpoints.
  Cancellable COD items restore product/variant stock once, record the status
  event and recalculate shipping/discount/total in database triggers.
- Added customer-owned wishlist list/status/save endpoints matching the
  existing frontend contract and active-store/public-product boundaries.
- Added customer-only in-site notification feeds, product alert watches,
  explicit consent history and owner-scoped read state. Email/SMS delivery and
  flash-discount pricing are not migrated.
- Added the customer profile read model and up-to-20-address CRUD APIs; one
  default address is maintained and synced to checkout delivery details.
- Added customer review create/update/delete with delivered-order verification
  and owner-only removal.
- Added a Workers Static Assets binding for customer sign-in/signup/cart/order/
  profile/wishlist/notification pages and the seller application form. Private
  customer pages require an active customer session; seller/admin dashboard
  pages remain unserved.
- `npm.cmd test` passed 34/34 tests at this milestone, including legacy hash verification,
  sign-in throttling, transactional rollback, idempotency, coupon limits,
  wishlist/notification ownership and role isolation. Typecheck passed and the
  Wrangler dry-run bundled without upload.
- After installing the Microsoft VC++ x64 runtime and restarting Windows,
  `npm run d1:migrate:local` applied the local D1 migrations successfully.
  `wrangler dev --local` started, and `/healthz` returned HTTP 200.
- Wrangler browser login completed and `wrangler whoami` verified
  authentication. Initial read-only inventory found no staging D1 and reported
  R2 disabled. After owner approval, created the empty
  `bongora-catalog-staging` D1 database in APAC and updated the Wrangler binding.
  Local D1 migrations succeeded again with the real binding, and Wrangler
  `deploy --dry-run` bundled successfully. After separate approval, remote D1
  migrations were applied; `wrangler d1 migrations list CATALOG --remote`
  confirmed there are no migrations left to apply.
- R2 setup is paused: Cloudflare requires a subscription with usage-based
  charges above free limits and possible payment preauthorization. The owner
  declined that subscription, so no R2 subscription or bucket was created.
- No production data, DNS or Worker deployment has been changed.
- Production readiness remains unverified.
- This is a staging reliability milestone, not production readiness. No live
  D1/R2 data, DNS or Worker deployment was changed.

## ব্র্যান্ড নাম পরিবর্তন — COMPLETED — 2026-12-13

- Marketplace, chatbot, customer-facing text, SEO metadata, translated content,
  user documentation and matching tests now use **BongoraBD**.
- Existing technical identifiers and formats remain unchanged where renaming
  could break compatibility or access to existing data: environment-variable
  names, cookies/storage keys, cache keys, CSS selectors, encryption envelope,
  database and deployment paths, repository URL, and backup format.

## এখনকার অগ্রগতি

- **Cloudflare staging migration:** read-only catalog এবং staging foundation
  কার্যত সম্পন্ন। Identity/session, cart/order এবং finance/private-media
  D1 projection schema যোগ হয়েছে। Staging COD checkout atomicity সম্পন্ন;
  live credential validation, identity/role parity এবং operational rehearsal
  এখনও বাকি।
- **Frontend gate:** সম্পন্ন।
- **Backend/API staging:** read-only catalog, storefront, review, facets,
  product SEO metadata ও allowlisted public media route তৈরি ও পরীক্ষিত।
- **Customer session APIs:** customer-only sign-in, signout, session lookup এবং
  Python-এর 600,000-round PBKDF2 hash verification আছে; account import, signup,
  recovery ও MFA এখনও নেই। Profile and delivery-contact update is available;
  sign-in attempts use hash-only D1 rate limiting.
- **Customer COD orders:** order list, item status history and cancellable
  placed/processing items are available in staging; returns/refunds and courier
  integrations remain unavailable.
- **Customer wishlist:** staging list/status/save endpoints preserve customer
  ownership and only expose approved products from active stores.
- **Customer notifications:** staging in-site order/price/stock updates and
  preference/watch APIs are customer-scoped; external delivery is unavailable.
- **Customer address book:** up to 20 customer-owned addresses, one default,
  and checkout profile synchronization are available in staging.
- **Customer reviews:** verified-delivery review submission and customer-owned
  edits/removal are available in staging; admin moderation is not.
- **Transaction projection:** 0010 migration-এ users, sessions, reauth, carts,
  COD orders, request keys, financial entries, payouts, approvals এবং private
  media metadata schema যোগ হয়েছে।
- **Staging transaction code:** 0011 migration-এ credentials/coupon schema এবং
  staging login, cookie session, cart, quote, COD checkout ও idempotent order
  routes যোগ হয়েছে। 0012 migration D1 batch-এ order, stock, request key এবং
  coupon redemption atomic করে। Checkout write routes staging-only এবং live
  providers/data ব্যবহার করে না।
- **এখনো বাকি:** অনুমোদিত staging data import/তুলনা, live D1/R2 credential
  rehearsal, signup/recovery, seller/admin API parity,
  rollback rehearsal এবং production cutover।
- **Live অবস্থা:** কোনো production deploy, DNS পরিবর্তন বা data import করা হয়নি.
  Owner 2026-12-14-এ production cutover অনুমোদন করেছেন; readiness gates এখনও
  পূরণ হয়নি।
- Staging config থেকে live-domain route সরানো হয়েছে; production route/resource
  configuration আলাদা readiness gate-এ যোগ হবে।

### Staging transaction projection — 2026-12-14

- Added `cloudflare/migrations/0010_staging_transaction_projection.sql`.
- The projection covers users/account state, sessions/reauth, carts, COD
  orders/request keys, financial ledgers, payouts/approvals and private-media
  metadata. Password hashes and private media objects are not exported.
- Added `/api/staging/status`; write routes are staging-only.
- `npm.cmd test` passed 25/25 tests.
- `npm.cmd run typecheck` passed.
- `npx.cmd wrangler deploy --dry-run` bundled successfully without upload.
- Live D1/R2, DNS, credentialed runtime, disposable source-data import and
  production rehearsal remain unperformed.

## Cloudflare migration approved — IN PROGRESS — 2026-12-12

- Owner approved the completed repository audit and Cloudflare migration plan.
- Added the migration baseline reports:
  [MIGRATION_REPORT.md](MIGRATION_REPORT.md),
  [TECH_STACK_ANALYSIS.md](TECH_STACK_ANALYSIS.md),
  [DATABASE_ANALYSIS.md](DATABASE_ANALYSIS.md),
  [FEATURE_INVENTORY.md](FEATURE_INVENTORY.md),
  [SEO_AUDIT.md](SEO_AUDIT.md), and
  [SECURITY_AUDIT.md](SECURITY_AUDIT.md).
- Migration findings preserve the existing Python/SQLite application as the
  behavior and data baseline. Cloudflare Workers, D1, R2 and Pages/Workers
  Static Assets remain target migration components, not approved production
  deployment actions.
- No database records, live Cloudflare configuration, DNS, source architecture,
  package versions or production deployment were changed during the audit.
- **Phase 1 frontend/UI/UX is COMPLETED for migration entry**, with focused
  dashboard, homepage, theme, SEO, navigation and experience browser evidence
  recorded below.
- **Phase 2 backend/database/API migration is IN PROGRESS** in the isolated
  `cloudflare/` staging package; production and data cutover remain unauthorized.
- Next implementation priority: map the remaining public static frontend assets
  and prepare a safe local staging-data comparison; do not create live R2
  resources or import production data.
- No public deployment, paid service activation or live-domain cutover is
  authorized by this approval.

### Cloudflare Worker catalog scaffold — IN PROGRESS — 2026-12-12

- Added an isolated `cloudflare/` package with Wrangler, TypeScript, a
  local-only D1 catalog schema and no production credentials.
- Added read-only `GET`/`HEAD /api/products`, `/api/product?id=...`, and
  liveness-only `/healthz`; added visible category reads and bounded catalog
  search by text, category tree, paisa price, brand, variant, stock, sorting
  and pagination. Added active seller storefront, public review reads and
  bounded brand/colour/size facets from active public records. Writes and
  unknown routes are rejected.
- Catalog reads expose only approved products from active stores, return active
  product image/variant details, and retain the existing marketplace response
  fields and 1,000-item maximum.
- Added a read-only public-catalog exporter and ID-based SQL preparation tool;
  neither has been run against the local catalog nor applied to D1.
- No write API, secret, production binding, DNS route or deploy was added.
- Cloudflare published Free-plan limits checked against official docs on
  2026-12-12 are recorded in `CLOUDFLARE_MIGRATION_PLAN.md`; no account-specific
  usage was inspected.
- `npm.cmd test` passed all 16 Worker tests after the current catalog,
  storefront, public-review and migration changes, using the actual TypeScript
  handler, actual SQL migrations and an isolated in-memory SQLite database.
- `python -B -m unittest discover -s cloudflare\tests -p test_catalog_tools.py`
  passed all 4 export/import-preparation tests, including public-record/media
  filtering, SQL escaping, repeatable ID-based upserts and safe media copying.
- `npm.cmd run typecheck` passed with the bounded-memory TypeScript check.
- `0006_public_catalog_facet_indexes.sql` adds bounded-query indexes for public
  brand, colour and size facet lookups; the Worker test harness applies it.
- `0007_product_seo_and_slug_history.sql` adds safe projections for product SEO
  overrides and legacy slugs. The read-only metadata API builds canonical paths
  (including Unicode fallback slugs), Open Graph fields and Product JSON-LD.
- Canonical `/p/{id}/{slug}` paths now render a small read-only HTML product
  page; recognized historical slugs return 301 redirects. Tests cover SEO tags,
  variants, query allowlisting, redirects, HTML escaping and HEAD responses.
- Added a public-media manifest migration and `/uploads/{name}` read route. It
  validates strict generated filenames, consults the D1 allowlist, and checks
  that the object is still referenced by an approved product, active store, or
  visible category before reading optional R2. Private or stale media is hidden;
  no R2 bucket or live account resource has been created.
- Catalog export now includes validated public media references; a separate
  helper copies only those files to a new local directory without overwrite.
  Tests cover manifest filtering, filename rejection and safe local copying.
- Product images appear in the read-only page only when the optional public R2
  binding is configured. The R2 route returns 503 when not configured and
  checks the allowlist/current ownership before accessing the bucket.
  Purchases, R2 upload, private media, and full legacy frontend parity remain
  unavailable.
- Added server-rendered `/products.html`, `/category.html` and `/store.html`
  pages with responsive product cards, search/price/category/facet/stock/sort
  filters, pagination, canonical/robots metadata and accessible GET forms.
  Store pages show public seller reviews and exclude suspended stores.
- Added Bengali server-rendered `/` and `/index.html` homepage routes with
  category discovery, approved-product cards, GET search navigation, responsive
  layout and public SEO metadata. Product imagery remains hidden unless the
  optional public R2 binding is configured.
- Added `/robots.txt`, `/sitemap.xml`, `/sitemap-pages.xml` and bounded
  `/sitemap-products.xml?page=...` responses; sitemap URLs include only visible
  categories and approved products in active stores. Large product catalogs are
  split into 1,000-URL pages.
- Added read-only `/info.html?topic=...` rendering using the existing
  `backend/info-content.json` source for English, Bengali, Hindi and Arabic;
  Arabic pages use RTL and FAQ pages expose FAQ structured data. These public
  information topics are now included in the XML sitemap.
- Added branded HTML `404` handling for unknown browser routes while preserving
  JSON 404 responses for unknown API routes and plain 404 responses for assets.
  Browser 404s are marked `noindex,nofollow` and support `HEAD` without a body.
- Added `/service-center.html` so existing Help & Support links resolve to
  self-help topics instead of 404. The page clearly states the private inbox and
  message submission are unavailable; it collects/sends no messages.
- Added the public `/journal.html` index and canonical article pages with known
  historical-slug redirects. Article body text is HTML-escaped and the index,
  article, and JSON-LD output use published records only.
- Added migration `0009_public_journal.sql` and extended the read-only exporter
  and SQL preparation tool to include published articles and their historical
  slugs; hidden articles are not exported. The importer does not delete stale
  article rows, so use a fresh disposable local D1 database for imports.
- Added paginated `/sitemap-journal.xml?page=...` documents and sitemap-index
  entries, with up to 1,000 public article URLs per document.
- After the journal addition, `npm.cmd test` passed all 23 Worker tests;
  `npm.cmd run typecheck` passed;
  `python -B -m unittest discover -s cloudflare\\tests -p test_catalog_tools.py`
  passed all 4 exporter/converter tests; `wrangler deploy --dry-run` bundled
  successfully without uploading. The D1 projection remains empty and source
  data comparison/import is blocked until an intended populated dataset exists.
- Read-only local catalog inspection found 41 categories but 0 stores, 0
  products, 0 reviews and 0 public-media references (the source database also
  has 0 product/store rows). Catalog comparison/import is therefore blocked
  until an intended populated source dataset is available; no export file or
  D1 import was created.
- Filtered, sorted and paginated listing/store URLs are marked `noindex,follow`
  while canonical links remain on the base public route.
- `npm.cmd test` passed all 22 Worker tests, including homepage, localized
  information-page behavior, robots/sitemap output and pagination, listing/store
  SEO directives, missing media binding, and HEAD response behavior.
- `wrangler deploy --dry-run` bundled the Worker successfully (135.19 KiB,
  28.79 KiB gzip) and exited before upload; this only validates bundling, not a
  Cloudflare runtime or live deployment.
- `git diff --check` passed; only existing LF/CRLF normalization warnings were
  emitted for unrelated modified files.
- The latest TypeScript check could not complete because Node.js exhausted its
  heap during startup (`FATAL ERROR: NewSpace::EnsureCurrentCapacity Allocation
  failed`); no TypeScript diagnostics were emitted.
- `npm.cmd test` passed all 16 Worker tests after adding listing and store HTML
  routes, including the final catalogue filter change.
- TypeScript typecheck passed after the listing/storefront implementation; a
  subsequent repeat was blocked by Node heap exhaustion in the shared Windows
  environment. Since the passing check, only the listing-query helper signature
  and `noindex` condition were simplified; latest Worker tests still pass.
- The 4 Python catalog/media export tests passed earlier in this task; exporter
  code did not change in the later page-only slice. A final rerun was blocked by
  PowerShell CLR paging errors.
- `git diff --check` passed; Git emitted only existing LF/CRLF normalization
  warnings for unrelated modified files.
- Earlier attempts to start Cloudflare's local `workerd` runtime failed with an
  access violation/stack overflow and WebAssembly memory exhaustion. After the
  VC++ runtime installation and Windows restart, local D1 migrations and
  `wrangler dev --local` succeeded on 2026-12-14.
- No local product/customer data was imported; D1 contains a fresh catalog
  projection only.
- The test suite verifies local SQLite SQL behavior but does not certify a
  Cloudflare account or remote D1/R2 behavior. The local `workerd` runtime has
  since been verified with `wrangler dev --local`.
- No local media was copied, no R2 object uploaded, and no catalog data imported.
- No local catalog export was run, no data was imported into D1, and no
  production resource, DNS route or deployment was changed.

### Phase 1 migration gate verification — COMPLETED — 2026-12-12

- `node tests/dashboard.browser.cjs` passed at 390px, 768px and 1440px for
  Admin and Seller dashboards, KPIs, charts, unread routing, reduced motion,
  date filtering and CSV export.
- `node tests/homepage-ui.browser.cjs` passed for responsive layouts, homepage
  SEO, search/reset, testimonials and localized newsletter disclosure.
- `node tests/theme-contrast.browser.cjs` passed for dark-mode text contrast
  across public, customer, Seller and Admin routes.
- `node tests/seo-metadata.browser.cjs` passed canonical, robots, Open Graph,
  Twitter metadata and private-route noindex behavior.
- `node tests/navbar.browser.cjs` passed at 390px, 768px, 1536px and 1711px
  with account controls and no horizontal overflow or page errors.
- `node tests/experience.browser.cjs` passed mobile/tablet/desktop layouts,
  customer and support workflows, Admin/Seller routes, four languages, RTL,
  persistence and no JavaScript page errors.
- Phase 1 frontend/UI/UX is therefore recorded as COMPLETED for the migration
  gate. These browser checks are evidence, not a complete production-readiness
  certification.
- Phase 2 backend/database/API migration is now eligible to begin. Work remains
  staging-only: no database modification, live DNS change, deployment or paid
  Cloudflare feature activation is authorized.

## Grounded chatbot catalog answers — IN PROGRESS — 2026-12-10

- Reproduced the screenshot query `Ki ki product ache jante pari`: language
  detection returned `banglish`, intent detection returned `product_or_order`,
  and the broad question incorrectly went through exact-term search.
- The live marketplace currently returns zero approved products. The chatbot
  must report that verified empty catalog honestly rather than imply products
  exist or ask for an exact name.
- Added Banglish/Bengali/English collection-question routing, verified catalog
  browsing and product-card responses; empty/unavailable catalog responses
  remain explicit. Focused chatbot API tests (35) and marketplace catalog tests
  (16) passed. Browser/API verification after restart is pending.

## One-click Windows local launcher — COMPLETED — 2026-12-10

- Updated `Start_Bongora.bat` to reuse an already-running BongoraBD server,
  start the marketplace and integrated chatbot when needed, wait for the
  marketplace health endpoint, and open the homepage in the default browser.
  Set the chatbot API URL before starting the marketplace so the homepage
  includes the chat widget; detect older servers missing the widget and give
  the owner clear restart instructions.
- Removed the hard-coded Python 3.12 runtime probe that printed a misleading
  missing-runtime error when a supported newer Python was installed. Python
  3.11+ is accepted; Python 3.12 remains the tested version.
- Verified a clean launch and a repeat launch with the marketplace at
  `http://127.0.0.1:5500/`, chatbot health `ok`, database `ok`, and the
  browser homepage loaded. Confirmed the widget appears at the bottom-right,
  opens, and reports a connected support server. Repeat launch reused the
  running server without a lock error.
- `python -B -m unittest discover -s tests -p test_release.py` passed all 43
  tests before the widget-order regression was added; the focused suite was
  rerun after the fix. `git diff --check` passed.

## GitHub source publication — COMPLETED — 2026-12-07

- Published the complete current marketplace and chatbot source to
  `sourov107/Bongora` on `main` in commit
  `6c59e9bedd50e558f5d0ff4017e93201fd2594fa` (374 files).
- The local `main` and `origin/main` commit IDs matched after push, and the
  root worktree was clean.
- Local databases, uploads, private files, setup keys, chatbot `.env`, local
  demo credentials, virtual environments, generated browser binaries and the
  chatbot's nested `.git` metadata were excluded. The nested chatbot checkout
  remains intact locally with its pre-existing uncommitted work.
- The project release secret scan and a limited scan of staged text files found
  no known credential signatures. This source-publication task did not rerun
  the application test suites and is not a production-readiness certification.

## Current handoff — marketplace frontend redesign queued — 2026-12-01

- The fresh Admin/Seller dashboard frontend implementation is now in place.
  The existing verified KPI, chart, recent-order, pending-order, unread-message
  and export behavior is preserved behind a new compact premium shell:
  224px desktop navigation, mobile navigation, an ordered KPI rail, separated
  chart and finance cards, and distinct action panels.
- Added explicit whole-site theme stylesheet/script loading for both dashboard
  routes. Theme switching is mounted in the dashboard account area and persists
  through `bongora-theme`.
- Verified the redesigned dashboard with
  `node tests/dashboard.browser.cjs` at 390px, 768px and 1440px for Admin and
  Seller. The browser test passed after the implementation, including theme
  persistence, RTL overflow, reduced motion, data scoping, CSV export and
  existing destination routes. Captured desktop/mobile preview screenshots.
- The redesign is visually implemented and verified:
  - `node tests/dashboard.browser.cjs` passed for Admin and Seller at
    390px, 768px and 1440px.
  - `node tests/theme-contrast.browser.cjs` passed across public, customer,
    Seller and Admin routes in dark mode.
  - `node tests/homepage-ui.browser.cjs` passed after the homepage CTA
    contrast correction.
- Desktop/mobile preview screenshots were captured and visually inspected.
- **Status: COMPLETED** for the fresh dashboard redesign and reopened Phase 1
  dashboard acceptance gate. No new backend/database/API work is started.

- The homepage banner refresh was implemented and verified in this checkpoint;
  the owner then clarified that the large homepage hero is the target too, and
  the initial approximation was rejected. The hero has now been rebuilt from
  the supplied HTML/CSS direction; the separate Admin/Seller dashboard redesign
  remains queued.
- The previous dashboard overview is an unapproved interim visual. Keep its
  verified role-scoped reporting/API behavior where useful, but do not treat
  the old layout as accepted.
- The next task is to begin a fresh Admin/Seller dashboard design using the
  approved reference direction and requirements in the section below. The
  redesign must also preserve the whole-site light/dark theme behavior and
  existing workflows.
- The owner's Dec 1 banner reference is now applied to homepage promotional
  banners: dark forest-green text panel, warm-gold/ivory diagonal accents,
  large right-side image on desktop, and stacked image/content on mobile.
- Phase 1 frontend/UI/UX is reopened for this redesign. Do not start new
  backend, database, or API work until the frontend completion gate is recorded.
- The Nov 30 browser and Python test results below are historical evidence;
  they were not rerun as part of this documentation update.

## Homepage hero rebuilt from supplied HTML — COMPLETED — 2026-12-01

- Rebuilt the large homepage hero as visible, responsive HTML/CSS with the
  forest-green panel, diagonal edge, gold accents, brand mark, eyebrow, heading
  and CTA. The existing locally stored banner image is cropped to provide the
  right-side model visual without adding an external image dependency.
- Preserved admin-managed heading/description, product destinations, the
  existing accessible labels, and English/Bengali/Hindi/Arabic CTA and eyebrow
  translations. Mirrored the layout for Arabic RTL and stacked the visual below
  the copy on mobile.
- Updated the focused homepage browser regression for the split hero and
  translation labels. It passed once after the structural/CSS changes; a later
  rerun was blocked by Node.js memory exhaustion in the shared environment.
  The desktop and 390px mobile previews were visually checked, and editor
  diagnostics reported no errors in the updated frontend files.

## Homepage promotional-banner visual refresh — COMPLETED — 2026-12-01

- Restyled the existing CMS-managed homepage promotion slider to follow the
  owner's supplied visual direction: premium dark-green/ivory/gold palette,
  bold headline and CTA, angled image seam, and a large cropped image.
- Preserved admin-managed copy, uploaded image, destination link, slide order
  and previous/next controls. Mobile banners stack the image above the copy;
  hover motion is limited to users who have not requested reduced motion.
- The reference image itself, its logo, wording and people were not copied into
  the site; existing CMS banner content remains the source of the displayed
  material.
- Verified the focused homepage-rendering regression and
  `node tests/homepage-ui.browser.cjs`; responsive overflow and page-error
  checks passed. The dedicated dashboard redesign remains the next task.

## Previous homepage hero approximation — SUPERSEDED — 2026-12-01

- The first split-banner approximation used the fashion-category image. The
  owner rejected it and explicitly requested the exact supplied banner image.

## Previous homepage hero — exact supplied banner — SUPERSEDED — 2026-12-01

- Replaced the rejected approximation with the owner's supplied 1416 × 606 PNG
  in `frontend/assets/homepage-hero-premium.png`; the original attachment was
  left untouched. The full image scales responsively without cropping.
- Kept a semantic accessible heading and description, a keyboard-operable
  product link with a visible focus outline, and the settings-driven link label.
  Added the image to the explicit static-asset allowlist and served it as PNG.
- `node tests/homepage-ui.browser.cjs` passed, including intrinsic image-size,
  product-link, accessible-label, and responsive overflow assertions.
- The focused `test_release` homepage-rendering case passed. The restarted local
  preview served the homepage and exact image with HTTP 200 (`image/png`); the
  open browser preview was refreshed and inspected.
- `python -B -m py_compile backend/server.py` and
  `node --check tests/homepage-ui.browser.cjs` passed.
- The current `node tests/theme-contrast.browser.cjs` run reports existing
  contrast failures on `/seller.html`; those dashboard findings are outside
  this homepage hero change and remain to be addressed with the dashboard
  redesign.

## Local seller/catalog reset and homepage product coverage — COMPLETED — 2026-11-30

- Removed the 2 seller accounts, their 2 stores and all 82 demo products from
  the local marketplace database. The products were all demo-labelled; there
  were no orders or order items. Admin, employee and customer accounts remain.
- Removed product image/discovery metadata associated with those products.
  Uploaded files were left untouched; no replacement photos have been provided
  yet, and unreferenced files were not assumed to be safe to remove.
- Updated homepage catalog rendering to include every approved, publicly
  available product instead of stopping at 1,000. Pending/rejected products
  remain hidden until approval.
- Verified the database has no seller accounts, stores, products or
  foreign-key violations; order counts remain zero. `tests/test_release.py`
  passed all 43 tests, including a 1,002-product homepage regression, and
  `tests/homepage-ui.browser.cjs` passed with no browser errors.
- New seller accounts and real product photos are still to be supplied by the
  owner. The workspace is not a Git repository, so no commit or push was made.

## Dark-theme readability — verified — 2026-11-30

- Added dark surfaces and readable muted/primary text for growth-workspace cards
  and their catalog metrics.
- Added a browser contrast regression across public, customer, seller and Admin
  routes; it reports no low-contrast text in the audited pages.
- Updated the experience browser test to wait for the theme background
  transition before checking its final color.
- `tests/theme-contrast.browser.cjs`, `tests/experience.browser.cjs`, and
  `tests/dashboard.browser.cjs` all passed.

## First-run environment setup — 2026-11-23

- Added `Setup_Bongora.py` and `requirements-local.txt`: Windows/local launch
  now creates a project-local `.venv`, installs the pinned marketplace Pillow
  dependency, and verifies the runtime. `Start_Bongora.bat` and
  `START_CHECK.bat` use that environment; the chatbot launcher can fall back to
  `python` when the Windows Python Launcher is unavailable.
- Setup does not replace the database, uploads, private files, setup key or
  environment configuration. A fresh PC still needs an installed Python
  3.11+ runtime and internet for first install. MySQL, chatbot credentials and
  API keys are deliberately not installed/copied automatically; without its
  private config the marketplace can run while the chatbot remains offline.
  Windows automation is documented; a tested universal setup for every OS is
  not claimed.
- Added next-AI guidance to edit workspace files directly and verify saves.
  VS Code/host “Keep” prompts cannot safely be disabled from project code; no
  editor trust or approval settings were changed.
- Verified the bootstrap with isolated preservation tests (3/3), launcher
  regression module (42/42), and a real project-local Python 3.15.1/Pillow
  13.0.0 install plus backend CLI import check. Python 3.12 remains the
  documented tested/canonical runtime; Python 3.15 setup works locally but is
  not certified as the production runtime.

## Dashboard overview and whole-site themes — INTERIM VISUAL REJECTED; REDESIGN QUEUED — 2026-12-01

### Fresh verification — 2026-11-30

- `node tests/dashboard.browser.cjs` passed. The current Admin/Seller dashboard
  was verified at 390px, 768px and 1440px for KPI values, charts, pending-order
  panels, unread-message routing, silent-by-default sound, date filtering,
  CSV export, reduced motion and horizontal overflow.
- Installed the declared project-local `cryptography` and `reportlab`
  dependencies in `.venv`. Focused private-media encryption/tamper,
  public-origin/PDF invoice, and sensitive-download reauthentication regressions
  all passed after the missing-dependency condition was resolved.
- A fresh broad discovery run exercised 1,607 tests. It was not a clean pass:
  34 errors and 1 failure were initially associated with missing
  `cryptography`/`reportlab`; isolated reruns passed after installing those
  declared requirements.
- A complete repaired-environment run passed `1,641` tests with `3` platform
  skips. No failures or errors remained.
- Added server-synchronized authenticated customer carts, coupon
  administration/validation/reporting, and optional customer TOTP MFA.
  Focused cart/coupon and customer-MFA tests passed.
- This is fresh browser evidence for the scoped pending-order dashboard work.
  Remaining tasks and external-provider blockers are tracked below.

### Interim frontend and scoped pending-order reporting — functionality retained; visual not approved

- Replaced the rejected dashboard overview with a responsive KPI rail, top-category
  donut, animated daily-sales bars, full-width Recent Orders table, ranked
  products, sales/balance summary, and distinct Pending Orders / Needs Attention
  and unread-message panels. Existing Admin/Seller navigation and actions remain
  in place.
- Added a shared light/dark preference controller and late-loaded site-wide
  theme stylesheet. The preference persists across reloads/routes; before a
  saved choice, the OS preference is used. Shared design tokens cover common
  navigation, forms, cards, tables, dialogs, status chips, product, profile,
  order, finance and support surfaces.
- Reduced-motion users receive complete final chart values without animation;
  enabled-motion users get animated SVG/bar charts and KPI count-up. No charting
  dependency was added.
- Verified with `node tests/dashboard.browser.cjs` and
  `node tests/experience.browser.cjs`: Admin/Seller at 390/768/1440px; public
  and authenticated routes; saved theme reload/route persistence; keyboard
  focus; reduced-motion and enabled-motion charts; four languages/RTL; existing
  profile, support, finance and dashboard workflows; no JavaScript page errors.
  Captured and inspected the dashboard browser previews.
- Extended `/api/business/insights` with up to five oldest pending order
  summaries, including active statuses and both total and pending item counts
  and net merchandise amounts. Seller rows remain scoped to that seller's
  store; Admin can view marketplace-wide or select a store. No buyer contact
  details are exposed in this summary. The panel links into the existing order
  management workflow.
- Added API regression coverage for pending orders and cross-store isolation;
  the focused `test_business.BusinessTests.test_dashboard_insights_metrics_and_store_isolation`
  passed. The dashboard browser test passed before the latest UI assertions,
  and the new UI shows pending status/item count.
- A later attempt to rerun browser/syntax suites hit host `OutOfMemoryException`
  and Node/Python memory allocation failures after tests were launched in
  parallel. The earlier completed browser runs remain valid for the earlier
  UI; rerun the updated dashboard and whole-site checks serially when the host
  has enough memory. Treat final regression verification as pending.

The owner reviewed the interim dashboard preview and said the design was not
good and did not match the requested look. Treat the current dashboard
implementation as an unapproved interim visual, not as acceptance of the
design. The owner has directed that frontend design begin after this progress
update. Implement the requirements below; preserve the useful, verified scoped
reporting/API behavior where it supports the new layout, and replace the
unapproved overview visual.

### Approved design direction for the next implementation

- Use the owner-provided light and dark dashboard screenshots as the structural
  reference: a compact side navigation and top bar; a clear KPI area; category
  distribution and time-series chart panels; a prominent recent-orders table;
  and lower ranked-product and finance/earnings summaries. Adapt the layout to
  BongoraBD's features and brand; do not copy the reference product's name,
  branding, sample values, or unrelated modules.
- Provide both premium dark (near-black/navy) and light themes, switchable by
  the user. Theme choice must work across the **whole website**, including
  storefront, customer, Admin, Seller, support, and other existing pages—not
  just the dashboards—and persist consistently. Prefer the system theme only
  before the user has made a choice. Keep text, controls, charts and statuses
  legible in either theme.
- Make the design feel premium, clear, comfortable, and responsive rather than
  dense or generic. Preserve all existing Admin and Seller navigation and
  workflows; the dashboard is an additive overview.
- Use polished but restrained effects: KPI numbers count from zero to the real
  value; line/bar/donut charts visibly build from zero to their real values;
  cards and loading states transition smoothly. Motion must not delay access
  to the data or actions, and must respect `prefers-reduced-motion`.
- Keep startup and route loading fast. Prefer lightweight CSS/SVG and existing
  project assets/patterns over introducing a heavy charting dependency without
  evidence it is needed. Avoid blocking theme rendering, needless API calls,
  oversized assets, and long decorative animations. Measure relevant loading
  behavior rather than claiming an unmeasured improvement.
- Make the public storefront SEO-friendly: preserve/verify semantic structure,
  page titles, descriptions, canonical/structured data and crawl behavior.
  Authenticated Admin/Seller pages remain private and `noindex`; do not expose
  dashboard data to search engines.
- Preserve keyboard operation, visible focus, contrast, mobile usability,
  supported English/Bengali/Hindi/Arabic text and RTL behavior, and accessible
  labels. Sound alerts remain optional and silent by default.

### Admin overview and existing Admin capabilities

The Admin overview is marketplace-wide and should provide:

- KPI cards for net merchandise sales, placed orders, average order value, and
  recorded COD collections. Show recorded refunds, commission/settlement
  summaries, and all-time available seller balances with a clear warning that
  balances/ledger entries do not mean money was transferred.
- Date range and previous-period comparisons; readable sales/order trends and
  category distribution; top products/categories; recent order summaries.
- A distinct pending-work area for orders requiring action, seller
  applications, products awaiting review, and low stock.
- A prominent authorized unread customer-message area with useful conversation
  links and unread counts; optional opt-in sound.
- Quick links and data export where supported.

Preserve all existing Admin work: seller lists and application review; approved,
pending and rejected product review; website/content management; COD order
actions; support inbox, messages and chatbot inquiries; subcategory approvals;
account/security, user support, SEO/marketing, finance and payout approvals,
moderation, business profile/notices, verification documents, user/seller
access, account recovery, security observations, team management, and store
change requests.

### Seller overview and existing Seller capabilities

The Seller overview is restricted to that Seller's own store and should provide:

- The corresponding period KPIs and trends for the Seller's own store, plus
  recorded collections/refunds/commission and clearly labeled all-time
  available balance (not a completed transfer).
- Recent orders and a separate pending-orders/action-needed count with status,
  date, item count and merchandise amount; links open the existing authorized
  order workflow.
- Pending/rejected product work, approved low-stock products/variants, top
  products/categories, and high-priority unread messages belonging to that
  Seller's store.
- Quick actions and CSV export where supported.

Preserve Product Studio/basic listing; approved, pending and rejected product
views/actions; own-store profile/notices and change requests; COD orders and
tracking; support inbox/messages/chatbot inquiries; financial balances and
payout requests; account security; inventory CSV and bulk import; store
staff/permissions; and verification documents.

### Recent orders, pending orders, data integrity and acceptance gates

- Show **Recent Orders** and **Pending Orders / Needs action** as distinct
  panels, not as one ambiguous list. Recent orders include order ID/date/status,
  item count and scoped merchandise amount. Pending work identifies statuses
  and the next action; do not imply that every non-final status is overdue.
- Admin sees marketplace-wide records. Seller sees only their own store's
  records. Preserve server-side authorization for orders, products, inbox,
  finance, exports and every destination.
- Use verified application data only. Do not fabricate website visits,
  revenue, sample customers, chart points or missing activity. Keep date ranges,
  comparison baselines, order statuses, refund treatment and money definitions
  visible and consistent.
- Before marking the future redesign complete, run responsive browser checks,
  verify the light/dark toggle across representative public and authenticated
  routes, chart/count-up motion and reduced motion, keyboard/focus and contrast,
  supported locales/RTL, SEO metadata, loading performance, all existing
  feature destinations, data scoping, and browser/API regression tests.
- No promise of zero bugs: record only demonstrated results and remaining
  limitations. These acceptance checks are for the redesign completion gate;
  they have not been run for the new design.

### Interim implementation evidence (not approval of the visual design)

- The earlier implementation added a scoped `/api/business/insights` endpoint
  and an overview with KPIs, trend, recent orders, pending work, low stock,
  unread messages, optional sound and CSV export. Its API metric definitions
  remain documented in `docs/api/API_REFERENCE.md`.
- The focused dashboard browser test and reporting role/data tests passed.
  Existing marketplace browser checks passed. Broader Business, Experience and
  Polish test runs each hit the same optional invoice PDF `503` because
  `reportlab` from `requirements-invoice.txt` is not installed; no dashboard
  assertion failed.
- The owner rejected the interim visual after preview. Keep its useful
  role-scoped data and working behavior only if it supports the new approved
  design; do not assume the previous cards/layout/theme satisfy the new brief.

## Admin sign-in visibility — 2026-11-23

- Removed the Admin Sign In link from the public Account menu. The direct local
  Admin login route still works for administrators and is already served with
  `noindex,nofollow`; this is discoverability only, not an access-control
  change.
- The focused Chromium Admin login test passed: public menu link absent,
  customer Sign In still present, existing 8-character Admin password accepted,
  and direct login redirected to the Admin dashboard.
- The owner confirmed Customer Sign In should remain in the Account menu.
- **BLOCKED — seller identity-data collection:** existing KYC attachments may
  be stored without encryption when the optional private-media key is unset;
  the owner chose to pause real-document collection and use synthetic test files
  only until encryption and a retention policy are approved. The malware
  scanner is also not connected.

## Sensitive-download reauthentication audit — 2026-11-23

- Source-audited the central recent-auth gate against all data-bearing download
  handlers: invoices, professional exports, private files, campaign drafts,
  Admin backups, seller inventory and PDF statements. The seller bulk-import
  template is excluded because it contains no account or business data.
- Focused recent-auth regressions passed (2/2); the API reference already
  documents the current behavior. No backend changes were needed.
- Marked the matching Authentication and Security roadmap checks verified:
  98/121 overall, Authentication 8/10 and Security 9/10. Other pending and
  externally blocked work remains in the master tracker.

## Password minimum-length update — 2026-11-23

- Changed the minimum for new customer, seller, Admin setup, account change and
  recovery, employee/store-staff password flows from 12 to 8 characters;
  maximum remains 128. Existing passwords and sign-in behavior are unchanged.
- Updated password forms, English/Bengali/Hindi/Arabic copy, API documentation,
  offline Admin recovery guidance, and the dated security-audit addendum.
- Preserved the common/compromised-password blocklist. Focused HTTP regression
  verified eight-character customer/seller/staff passwords, password change and
  recovery, and rejected seven-character values. Offline Admin recovery on a
  disposable database copy also passed. Locale JSON parsing passed.
- No local account or database data was changed; no commit or push was made.

## Maintained API reference — 2026-11-22

- Added [`docs/api/API_REFERENCE.md`](docs/api/API_REFERENCE.md), documenting
  the marketplace API surface across identity, catalog, checkout, seller/admin,
  support, finance, staff, workspace, private-file, and reporting workflows.
- Audited the route literals and dynamic action handlers in `backend/` against
  the reference; undocumented permission-map-only product aliases are
  explicitly identified as undispatched. Described JSON origin/body rules,
  roles, recent-auth gates, validation, state changes, retry behavior, file
  responses, and provider limitations.
- Completed a detailed source pass for catalog filters, every website-setting
  key and validation rule, and the CSV/XLSX bulk-preview payload/row schema.
  Corrected three operations whose employee permission maps do not grant
  access: ticket status, finance-rate changes, and professional triage are
  Admin-only.
- Linked the reference from the root README. Documentation links and route
  inventory checks passed; no runtime source, database, or dependencies changed.
- Updated the master tracker to Phase 2 at 7/9 (78%) and 96/121 overall.
  External metrics/alert infrastructure and provider adapters remain blocked.
- No commit or push was made.

## Chatbot inquiry reporting — 2026-11-22 15:14 (+06:00)

- Implemented the Admin/Seller inquiry inbox and authenticated marketplace API:
  server-derived customer identity, canonical product/store ownership,
  idempotent handoffs, role-scoped listing/detail/status endpoints, search,
  status filters, pagination, and links to the existing authorized conversation.
- Seller results and status changes are restricted to their own product
  inquiries; general inquiries are Admin-only. Employee and store-staff support
  permissions are explicit. Existing chat access checks are unchanged.
- Focused marketplace experience tests passed (43/43), marketplace API tests
  passed (16/16), chatbot widget Chromium QA passed, and isolated inquiry UI
  Chromium checks passed search/status/safe-text/navigation and 390/768/1440px
  layouts with no browser errors.
- Opaque chatbot UUIDs are references only; no chatbot authentication or
  provider data is stored, and the two databases remain separate. Anonymous AI
  chat remains available; human handoff requires a signed-in marketplace
  customer.
- No production database, remote service, commit, or push was changed.

## Latest chatbot reliability checkpoint — 2026-11-22

- Connected owner questions to the marketplace's verified About content and
  added deterministic collection links, including contextual “ha din” replies.
  The widget renders only structured links for approved same-origin routes;
  unresolved AI link placeholders now fall back safely.
- Verified 33 chatbot API tests, 16 marketplace endpoint tests, widget
  Playwright QA, and JavaScript syntax. A live local chat returned the verified
  owner in Banglish with a working About link; both local services returned
  HTTP 200 and the widget showed online.
- No commit or push was made.

## Latest checkpoint — 2026-11-22 — Local demo catalog preview

- Added one approved demo seller and published two clearly demo-only sample
  products in each of the 41 visible categories (82 total), with distinct
  locally generated illustrations, public product codes, and image alt text.
  Store copy, descriptions, prices, and stock explicitly state that they are
  illustrative and not real offers or fulfillment.
- Fixed the category-page renderer's whitespace-sensitive section replacement;
  selected categories now render their complete product listing. The focused
  listing and category-metadata regressions passed (2/2).
- Verified SQLite integrity, exactly two approved products per category, all
  82 public PNG image URLs, and the seller credential hash. Browser preview is
  open on `/products.html` with 24/24 first-page images loaded; a category page
  also showed both sample products.
- The temporary seller password was returned to the owner, not stored here.
  No commit or push was made.

## Latest checkpoint — 2026-11-22 — Local chatbot visibility fix

- Found why the widget was missing: the currently running marketplace page
  did not include `/chatbot-widget.js`, and no chatbot API was listening.
- Updated the Windows marketplace launcher to configure the local chatbot API
  URL and start the chatbot service without opening a second preview tab.
  Chatbot CORS now includes its configured marketplace origin while preserving
  the explicitly configured origins.
- Updated the integration guide. Focused marketplace widget/launcher checks
  passed (3/3), chatbot CORS configuration tests passed (5/5), and syntax
  checks passed.
- The already-running server on port 5500 was not stopped. It must be restarted
  with `Start_Bongora.bat` for the widget to appear; the floating button will
  be at the bottom-right of eligible public/customer pages.

## Latest checkpoint — 2026-11-22 — Unified support and catalog implementation

- Implemented the unified customer-facing support flow and marketplace handoff:
  product/order-item requests route to the owning seller, general requests to
  BongoraBD support, and human replies continue in the same widget. Existing
  recipient-level access checks remain in force; AI and marketplace databases
  were not merged.
- Added server-generated stable seller/product codes with additive backfill,
  catalog-grounded AI product replies/cards, live variant-aware availability,
  verified in-stock alternatives, and varied stock-out wording that makes no
  unverified restock promise.
- Kept customer contact details out of handoff summaries, disabled the signed-
  out support composer, and corrected the checkout path to avoid an invalid
  seller lookup.
- Verification passed: marketplace/experience backend tests (53/53),
  chatbot API/config tests (34/34), focused support-agent authorization tests
  (2/2), marketplace browser experience QA, chatbot widget Playwright QA, and
  Python/JavaScript syntax checks. Chromium and the declared optional invoice
  test dependency were installed locally; no dependency manifests changed.
- Updated `SUPPORT_AUDIT_ISSUES.md`; `SUP-UI-001`, `SUP-QA-001`, and
  `SUP-QA-002` are closed based on the passing checks. Live production
  connectivity still requires environment/origin configuration and HTTPS
  verification. No commit or push was made; this workspace is not a Git repo.

## Latest checkpoint — 2026-11-22 — Public About page details

- Updated the About page copy with the owner and website developer credits
  supplied by the owner, plus their explicitly public email, phone number, and
  location. The content is available in English, Bengali, Hindi, and Arabic.
- The supplied Facebook profile already matched the public footer link, so no
  duplicate social link was added.
- The focused all-locale About-page regression passed (1/1), and
  `backend/info-content.json` passed JSON parsing. The selected test environment
  was missing the project's declared Pillow dependency; it was installed in the
  local virtual environment, with no project dependency-manifest changes. The
  full test suite was not run.

## Latest checkpoint — 2026-11-22 — Support audit issue log

- Recorded the read-only support-system audit in `SUPPORT_AUDIT_ISSUES.md`:
  one confirmed signed-out composer UX bug and two test-verification follow-ups.
- Added the owner-requested unified-support recommendation to the same issue
  log: one customer-facing experience with seller/admin routing and private
  recipient-specific threads. This is a proposal only; no implementation was
  authorized or performed.
- Recorded the product-code recommendation there as well: retain internal
  product IDs, add a separate stable public code that identifies the seller,
  and keep seller authorization based on database ownership. Format remains
  illustrative and no code or data was changed.
- Recorded the requested stock-out response style: warm Bengali wording,
  context-sensitive variation without repetitive canned replies, and no
  unverified availability, restock, or alternative-product claims. This is a
  future behavior requirement; no code was changed.
- Synthetic ticket/chat/refund checks passed. The signed-out inbox's 401 was
  expected; support-agent authorization could not be rerun because the selected
  Python 3.15.1 environment lacks Pillow. No source code or application data
  changed.

## Latest checkpoint — 2026-11-21 — Chatbot website integration

- Integrated the chatbot widget into public marketplace and customer pages,
  served from the existing `chatbot/frontend/widget.js`. The integration is
  opt-in through `BONGORA_CHATBOT_API_URL`; the configured API origin is added
  to the Content Security Policy, with HTTPS required outside loopback
  development.
- Kept the widget off administration pages. The chatbot receives the page path
  and message only; customer identity, catalog, orders, and seller records
  remain unintegrated.
- Added setup instructions in `chatbot/INTEGRATION_GUIDE.md`. Focused chatbot
  integration regressions passed (2/2), the marketplace release suite passed
  (37/37), Python compilation passed, and the widget JavaScript syntax check
  passed.
- Live integration remains unverified until the API origin and exact website
  origin are configured in the marketplace environment and chatbot
  `ALLOWED_ORIGINS`; no public deployment was performed.

## Latest checkpoint — 2026-11-19 — Agent handoff reports

- Added `AGENT_HANDOFF.md` with the verified resume point, architecture,
  latest tests, publication state and non-negotiable project constraints.
- Added `docs/PHASE_2_API_REFERENCE_HANDOFF.md` as a bounded next-task brief
  grounded in the roadmap and current source layout.
- These are documentation handoffs only; no application behavior changed.
  At creation, `main` was clean and synchronized with `origin/main` at
  `3d12ea1`.

## Latest checkpoint — 2026-11-19 — Phase 1 social links complete

- Added the owner-provided Instagram and Facebook profiles to the shared footer
  using HTTPS links with safe new-tab attributes.
- Extended the homepage browser regression to verify both exact URLs, target,
  and `rel` attributes. Newsletter preview remains notice-only and collects no
  email data.
- Phase 1 is 15/15 (100%) and overall checklist progress is 94/120 (78%).
  Phase 2 is now unblocked by the frontend gate; existing external-service and
  production blockers remain unchanged.
- Committed as `20260f8` and pushed to `origin/main`.

## Latest checkpoint — 2026-11-19 — Newsletter preview-only UI

- Implemented the owner's exact disclosure in the shared public footer:
  “Newsletter signup is currently in preview mode; no emails are collected,
  stored, or sent.” Added the approved 0-day retention statement.
- This is a notice only: no email input, subscription form, submit control,
  storage or send request exists. It does not claim a working newsletter.
- Added Bengali, Hindi and Arabic translations and automated browser checks for
  all four languages, no form controls, mobile/desktop widths and no page errors.
  Homepage Chromium test, shared-navbar browser test, focused footer HTTP test,
  locale JSON validation and syntax checks passed.
- Phase 1 is now 14/15 (93%) and overall checklist progress 93/120 (78%). The
  only remaining Phase 1 item is official social URLs (or owner confirmation
  that the links should remain absent). The Phase 2 gate remains closed.
- Committed as `bfe2380` and pushed to `origin/main`.

## Latest checkpoint — 2026-11-19 — Frontend completion blocker audit

- Rechecked the actual public homepage footer and marketing capabilities. The
  footer had no newsletter signup or social links; internal campaign drafts/
  outbox are not public subscriptions and do not send email.
- Updated the master tracker with the precise remaining social URL dependency.
  No signup, profile URL or legal wording was fabricated.

## Latest checkpoint — 2026-11-19 — Small frontend regression checks

- Ran `npm.cmd run test:cart`: all 7 shopping-cart unit tests passed.
- Ran `npm.cmd run test:categories`: Chromium confirmed category-menu
  navigation, responsive mobile/tablet/desktop behavior, hidden-category
  filtering, reduced-motion transitions, Escape/outside close and no overflow
  or page errors.
- No source/dependency changes were needed. Corrected the master QA table to
  record these results and show the passing reruns and repository-wide suite
  as current evidence rather than leaving earlier failed attempts as latest.
- Phase 1 remains 13/15 (87%) with newsletter behavior and social URLs deferred;
  Phase 2 API/backend work remains gated. This small, low-cost task does not
  change roadmap completion percentages.

## End-of-day checkpoint — 2026-11-18 19:50 (+06:00)

- Published verification milestones through `b283a66`; the worktree and
  `origin/main` were clean and matched at that revision before this handoff
  documentation update. No application source or runtime data changed today.
- Current verified totals: 92/120 overall (77%), Phase 1 13/15 (87%),
  Phase 10 8/10 (80%), and Phase 12 8/9 (89%).
- Full Python discovery passed 1,507 tests with 3 POSIX-only skips. Focused
  Chromium homepage, keyboard-focus, SEO, localized help/404, staff locale and
  RTL checks passed. Python and npm advisory scans reported no known
  vulnerabilities; the monthly/pre-release cadence is documented.
- The tagged backup launcher and its underlying backup path were reviewed and
  tested only with temporary project copies; no backup was created from live
  project data.
- Resume from `MASTER_PROJECT_STATUS.md`. Newsletter behavior and official
  social URLs were deferred by the owner; do not invent them. Phase 2 API/
  backend work remains gated until Phase 1 completion is recorded. Independent
  screen-reader, cross-browser/native-host and human linguistic review still
  needs qualified reviewers and external test environments.

## Latest checkpoint — 2026-11-18 — Focused Chromium UI QA

- `node tests/focus-ui.browser.cjs` passed: keyboard-visible 3px focus for the
  homepage search and a CMS card.
- `node tests/seo-metadata.browser.cjs` passed: canonical, robots, Open Graph
  and Twitter metadata across public pages; sign-in remains noindex and the
  sitemap is advertised.
- `node tests/help-notfound.browser.cjs` passed at 320/390/768/1440 widths,
  across English, Bengali, Hindi and Arabic/RTL, with HTTP 404 preserved and no
  browser page errors.
- `node tests/homepage-ui.browser.cjs` passed: local Bengali font, homepage SEO,
  best sellers/testimonials, search/reset and 320/390/768/1440 layouts.
- `node tests/staff-localization.browser.cjs` passed for English/Bengali/Hindi/
  Arabic labels, Arabic RTL and 320/390/1440 layouts.
- These are focused Chromium checks, not independent browser, screen-reader or
  human linguistic review. Phase 1 remains 13/15 (87%) while newsletter and
  social-link decisions are deferred.

## Latest checkpoint — 2026-11-18 — Dependency advisory review

- Ran `pip-audit 2.10.1` against `requirements-verified-022.txt`; no known
  vulnerabilities were reported in the pinned Python dependencies or resolved
  transitive packages.
- Ran `npm audit 11.20.0` against the full lockfile; zero vulnerabilities were
  reported.
- Documented monthly and pre-release scan cadence in the current security
  evidence. The audit tool was installed only in the local validation
  environment; no application dependency manifest changed.
- Updated the master tracker: Phase 10 is 8/10 (80%) and overall progress is
  92/120 (77%). This is bounded advisory evidence, not a penetration test.

## Latest checkpoint — 2026-11-18 — Repository-wide QA complete

- `python -B -m unittest discover -s tests -v` passed all 1,507 discovered
  tests; 3 POSIX-only Gunicorn checks were expected skips on Windows. The run
  completed without failures or errors.
- Updated the master tracker: Phase 12 is now 8/9 (89%) and overall checklist
  progress is 91/120 (76%). Independent cross-browser/native-host, screen-reader
  and human linguistic review is blocked pending external browser/device
  coverage and qualified reviewers.
- Phase 1 remains 13/15 (87%) with newsletter behavior and official social URLs
  still deferred; the Phase 2 API/backend gate remains closed.

## Latest checkpoint — 2026-11-18 — Clarify historical release report

- Marked `docs/release/IMPLEMENTATION.md` prominently as the historical 0.11.0
  report and linked it to the current 0.22.0 scope, security and test documents.
  The archived report remains available as a baseline without presenting its
  old implementation gaps as current status.
- Updated DOC-001 in the master tracker.
- Phase 1 remains gated on owner-provided newsletter and social-link decisions;
  no Phase 2 API or backend work has started.

## Latest checkpoint — 2026-11-18 — QA and backup regression follow-up

- Reviewed the tagged `Backup_Now.bat`, its `Safe_Update.backup()` implementation,
  isolated regression tests and backup/restore operations guidance. The launcher
  was not run against live project data; no backup behavior change was indicated.
- `python -B tests/test_safe_update.py` passed all 12 tests using temporary
  project copies, including WAL-consistent snapshots, data preservation and
  rollback behavior.
- Resolved QA-001: the earlier private-media 503 was caused by the validation
  environment missing the already-declared optional `cryptography` package
  (`requirements-backup.txt`). After installing that existing requirement,
  the focused encryption/tamper test passed.
- Reran `python -B -m unittest discover -s tests -p test_local_completion.py
  -v`: all 246 tests passed, with 2 expected skips for POSIX-only Gunicorn
  coverage. This is not a full repository-wide `unittest discover` run; the
  broader QA task and independent human review remain pending.
- Phase 1 remains 13/15 (87%) due to the missing newsletter consent/provider
  decision and official social URLs. Corrected the master tracker's next-task
  guidance: Phase 2 API documentation remains gated until Phase 1 completion
  is recorded, as required by `AUTONOMOUS_AI_INSTRUCTIONS.md`.
- No application code or dependency manifest changed.

## Latest checkpoint — 2026-11-18 — FAQ, shipping and branded 404

- The master tracker now records 90/120 verified checklist tasks complete
  (75%), with Phase 1 at 13/15 (87%). The earlier 88-task master total was
  inconsistent with the phase counts and has been corrected.
- Added four-language FAQ and shipping-policy topics based on verified checkout,
  order-status, COD and configured shipping behavior. No delivery time, courier
  integration, refund approval, or online-payment capability is promised.
- Added FAQ semantic disclosure panels, localized help navigation/footer links,
  FAQPage structured data, and sitemap/technical-SEO coverage.
- Added a branded 404 page with localized language selection, responsive
  styling, and `noindex,nofollow`. Browser HTML `GET`/`HEAD` responses retain
  HTTP 404; API and asset errors retain their existing response bodies.
- Three focused HTTP regressions passed for localized help and locale packs,
  canonical/sitemap output, browser 404 status/HEAD behavior, and unchanged
  API/asset error handling. The Playwright check passed at 320/390/768/1440
  widths, across English, Bengali, Hindi and Arabic/RTL, including keyboard
  selection and no page errors. Python/JavaScript syntax, locale JSON and
  `git diff --check` passed. Mobile layouts were visually inspected.
- `python -m unittest discover -s tests -p test_local_completion.py` completed
  246 tests with 2 skipped and 2 failures. The new FAQ failure was traced to
  the pre-existing template selector not matching formatted HTML; that root
  cause was fixed and the focused regressions now pass. One separate private
  media external-key test returned HTTP 503; see QA-001. The full run is not
  reported as passing.
- Newsletter delivery and social links remain blocked on approved consent/
  provider details and official account URLs. All other currently implementable
  Phase 1 tasks are verified; the next independent task is the Phase 2 API
  reference. Phase 1 must not be reported 100% while those owner inputs are
  missing.
- Committed as `4266deb` and pushed to `origin/main`; the remote full SHA
  matched `4266debf2b55de81e13631bfa80f26cbdb4ac1d4`.

## Previous checkpoint — 2026-11-18 — homepage best sellers and testimonials

- Created `MASTER_PROJECT_STATUS.md` as the current roadmap and task source of
  truth; this file remains the dated execution history. The audit had recorded
  89/120 verified checklist tasks complete (74.17%, displayed as 74%), with
  Phase 1 at 12/15 (80%).
- Audited the existing 319-file project, its Python/SQLite/server-rendered
  architecture, frontend assets and test/deployment setup. All 76 Python and
  80 JavaScript/CJS tracked source files passed syntax checks; source and
  disposable-copy schema audits passed. Local database and upload data were
  preserved.
- Implemented homepage best sellers from available, approved products with
  delivered, non-refunded order items only. Cancelled, refunded, out-of-stock,
  inactive-seller and hidden-category items are excluded; the section is
  omitted when there are no eligible sales and reveals no buyer details.
- Added English, Bengali, Hindi and Arabic labels; search/filter hides the
  curated section. The 34 release regressions passed, including ranked real
  fixture orders and refunded/cancelled exclusions. Homepage browser checks
  passed at 320, 390, 768 and 1440 pixels with no page errors.
- Added homepage testimonials using only non-deleted product reviews backed by
  delivered purchases for currently available approved products. Customer names
  are omitted; deleted, unverified and unavailable-product reviews do not
  appear. The section hides when empty and during catalog filtering.
- The full release regression file passed (35 tests), covering real verified
  review rendering, hidden empty/deleted/unverified cases, search/reset, locale
  packs and homepage layouts. Browser checks passed at 320, 390, 768 and 1440
  pixels without page errors.
- Next eligible Phase 1 tasks at that checkpoint: FAQ, shipping-policy content
  and branded 404 experience.
- Committed as `9895a58` and pushed to `origin/main`; the remote full SHA
  matched `9895a58457796137fd6d3277e323c8823a81aa28`.
- The commit-history/progress record was committed as `e82c64d` and pushed;
  its remote SHA matched `e82c64dd7b547e8ee899315356e24037bf8ddca5`.
- The testimonial feature and current tracker update were committed as
  `3455d82` and pushed; the remote SHA matched
  `3455d8287f1df4f1d7dc0749969a84a34a1e7497`.

## Previous checkpoint — 2026-11-18, 16:01 (+06:00)

- The 5 GiB public-media quota implementation and related release-note updates
  were committed as `61d3be8` and pushed to private `origin/main`; the full
  remote SHA matched and the worktree was clean.
- Focused upload regressions passed (5 tests), as did Python compilation and
  `git diff --check`.
- A fresh full unittest discovery run was started on 2026-11-18, then stopped at
  the owner's request for a checkpoint. It did not finish or produce a test
  summary; its partial output is retained outside the repository at
  `C:\Users\UESR\.copilot\session-state\3f4a5035-06c0-477b-b3af-76349c4ce281\files\quota-full-unittest.log`.
- At that checkpoint, the published branch was `origin/main` at
  `e067560`; only this progress checkpoint is currently modified.
- Do not treat the full suite as
  passing; resume by reviewing the saved partial output and rerunning or
  narrowing tests.

## Latest checkpoint — 2026-11-17, 19:29 (+06:00)

- Implemented the selected **5 GiB hard cap** for all files in public uploads,
  including responsive renditions and retained/orphaned files. Private
  attachments remain in their separate quota/storage flow.
- All upload entry points now pass their active SQLite connection; quota checks
  and writes serialize through the write transaction. Quota exhaustion returns
  HTTP 409 without writing a partial upload or changing media references.
- Focused upload regressions passed: aggregate/concurrent quota, image validation,
  business branding, customer profile media, and employee profile media (5 tests).
  Python compilation and `git diff --check` passed.
- This is a local-instance filesystem limit; shared coordination across multiple
  application instances remains pending with PostgreSQL/multi-instance work.

## Latest checkpoint — 2026-11-17, 19:18 (+06:00)

- Commit `7149045` completed the accepted Phase 1 audit and workflow update;
  pushed to private `origin/main`, and remote SHA verification matched.
- Phase 1 is **COMPLETED** with the owner's explicit acceptance of the
  automated audit. Phase 2 is **IN PROGRESS**; preview/visual acceptance is not
  a workflow gate.
- The queued `backend/account_control.py` behavior was already implemented.
  Reviewed its primary-admin restriction, session revocation, available-product
  filtering, and order rejection; the targeted test and all 106
  `CompletionTests` passed. No additional account-control code change was needed.
- Extended recent-authentication to the admin backup ZIP, seller inventory CSV,
  and business statement PDF. Added download confirmation/retry behavior and
  tests for the new paths, including duplicate `format` parameters. Two focused
  backend tests and `test:reauth-download` passed; `git diff --check` passed.
- Commit `784e78d` pushed to private `origin/main`; remote SHA verification
  matched. The next Phase 2 task was the public-media quota review.

## Latest checkpoint — 2026-11-17, 19:08 (+06:00)

- The owner explicitly approved the current frontend changes and accepted the
  automated coverage as sufficient. Phase 1 is **COMPLETED**; manual preview is
  not a workflow blocker. Phase 2 is now **IN PROGRESS**.
- The previous SEO assertion issue is fixed: URL assertions compare parsed URL
  components and decoded query parameters, and short storefront descriptions
  receive a descriptive fallback. `test:seo` passed.
- The Windows cart browser test now waits for Chrome's DevTools port file to be
  readable, retrying only expected startup `ENOENT`/`EBUSY` errors. Cart unit
  tests (7) and the separate cart browser suite passed; browser checks covered
  320/390/768/1024/1440 pixels and checkout behavior.
- Fresh browser validation passed: `test:browser`, `test:experience`,
  `test:polish`, `test:seo`, `test:focus-ui`, homepage UI, discovery, and CSP
  routes. Coverage included responsive layouts, keyboard/focus and Escape
  behavior, reduced motion, four languages, RTL and persistence, storefront
  search/filtering, checkout, and 34 routes under enforced CSP; the suites
  reported no page errors or CSP violations.
- Visually spot-checked the homepage using an isolated test fixture at mobile
  and desktop sizes; the hero and navigation rendered without visible clipping.
  The fixture was stopped afterward and did not use the project database.
- The first Phase 2 task is to inspect the queued `backend/account_control.py`
  work, then implement only after tracing its authorization scope and tests.
- Adopted the owner's permanent workflow: verify, document, commit, push, then
  continue to the next task without waiting for preview or acceptance.
- The five reviewed changes are being prepared for commit and push to the
  verified private `origin/main`; exact staged paths will be checked first.

## Latest checkpoint — 2026-11-17, 17:11 (+06:00)

- Phase 1 remains **IN PROGRESS**; frontend acceptance is still pending, and
  Phase 2 backend/business work remains **HOLD**.
- Updated the homepage hero with a BongoraBD monogram and a more distinctive
  forest/ivory visual treatment. The homepage UI suite passed at 320, 390, 768,
  and 1440 pixels.
- Extended server-rendered Open Graph and Twitter metadata for public homepage,
  category, store, info, and journal pages; `robots.txt` now advertises the
  sitemap. No business rules, API behavior, or database data were changed.
- Python syntax checks passed for the touched SEO renderers. Responsive category,
  experience/language/RTL, CSP route, discovery, polish, keyboard focus, and
  navbar browser suites all passed.
- At this checkpoint, the SEO URL assertion issue was still being investigated;
  it was resolved and the suite passed in the later 18:27 checkpoint above.
- The browser checks used isolated test fixtures; no customer database or
  uploaded/private files were changed. Full visual review and owner preview
  remain outstanding.
- Published the reviewed 10-file update as commit `d834410` to private
  `origin/main`. GitHub reported the same full commit SHA as the local branch;
  the worktree was clean at verification.

## Latest checkpoint — 2026-11-17, 16:38 (+06:00)

- GitHub repository visibility verified as **private**, with authenticated push
  access. Commit `56a629d` was pushed successfully to `origin/main`.
- The commit contains 317 reviewed project/source files. Runtime databases,
  uploads/private files, backups, `reports/` (including secrets audit output),
  dependencies, caches, and `.env` files were excluded by ignore rules;
  `.env.example` is included.
- Removed trailing whitespace from the three authorized files. The staged
  whitespace check passed before commit.
- Limited secret scan found no high-confidence credential signatures in 170
  backend/frontend/deployment source/config files; this is not a comprehensive
  guarantee against every secret format.
- Investigated the previous category timeout: the rendered category links use
  `.category-card`, while the new reduced-motion assertion searched for
  `.category-tile`. Corrected the test selector; `test:categories` now passes.
- Phase 1 frontend work is active again. Phase 2 remains **HOLD**.

## Latest checkpoint — 2026-11-16, 19:48 (+06:00)

- Checkpoint saved with Phase 1 **IN PROGRESS**, frontend approval **PENDING**,
  and Phase 2 **HOLD**.
- Homepage visual refinements are in `frontend/website-v087.css`; `test:browser`
  and `test:experience` passed after the change.
- A fresh visual confirmation of the updated styling is still pending. Repeated
  VS Code browser refresh actions were interrupted by active user input; do not
  treat the earlier narrow-screen screenshot as sign-off for the new CSS.
- Current development server: `http://127.0.0.1:5500/`.
- Owner's project goal: complete the existing BongoraBD application end-to-end
  while keeping it private. The owner reports that the two instruction files
  were pushed to the provided GitHub repository after manual authentication;
  that remote push and repository visibility have not been independently
  verified here.
- Work remains in this local workspace; local machine access controls are
  outside this project checkpoint and cannot be guaranteed here.
- Created and verified `AUTONOMOUS_AI_INSTRUCTIONS.md` and
  `.github/copilot-instructions.md`.
- Local Git commit `dbb097b` contains exactly those two instruction files;
  GitHub publication is recorded as owner-reported, not independently verified.

## Project overview

BongoraBD is an existing local-first marketplace application, currently at
version 0.22.0. This workspace is the established application and its existing
SQLite data; it is not a new-project scaffold. Preserve the database, uploads,
private files, setup key, environment, and separate encryption keys.

## Technology stack

- Backend: Python HTTP server, SQLite, server-rendered HTML, optional WSGI/Gunicorn.
- Frontend: HTML, CSS, and vanilla JavaScript; npm is used for Node/Playwright tests.
- Required Python runtime dependency: Pillow (`requirements.txt`).
- Documented tested runtime: Python 3.12. Python 3.15 was present during this
  session; Windows/native production acceptance is not established by that fact.

## Existing architecture

- `backend/server.py` is the HTTP application entry point and coordinates
  marketplace workflows with focused backend modules.
- `backend/*.py` contains account/security, catalog, orders, finance, support,
  private files, SEO/marketing, governance, and related services.
- `backend/bongora.sqlite3` is the existing local database; `database/schema.sql`
  and `Migrate.py` support schema management.
- `frontend/` contains the server-served pages and client-side assets.
- `tests/` contains Python, Node, and Playwright coverage. `deploy/` contains
  deployment and scheduled-job templates; templates are not a live deployment.

## Main features

The 0.22 release documentation reports tested customer/seller/admin
marketplace workflows, catalog and order management, COD/manual finance,
support, staff/governance, private image documents, multilingual UI, local SEO
and marketing workflows, safe update/backup/restore tooling, and browser
regressions. External payment, messaging, analytics, search-provider, and
malware-scanning integrations remain Not Connected.

## Completed

- Existing 0.22 release and its reported regression/security evidence reviewed.
- Local server startup issue investigated: the homepage initially failed because
  Pillow was absent. Installed the declared dependency from `requirements.txt`;
  the local homepage then returned HTTP 200.
- Added a Pillow preflight to `Start_Bongora.bat` so a missing required runtime
  dependency now produces an actionable install command instead of a later
  homepage traceback. Both launcher command paths successfully imported Pillow;
  the batch itself was not rerun because the existing server already occupies
  its fixed port.
- Added five-minute recent-identity checks to invoice, professional CSV,
  private-file, and campaign-draft downloads, with browser-side confirmation
  and retry after session rotation.
- Frontend-only accessibility fixes: restored visible focus indicators for the
  homepage search and CMS cards, and added a localized skip-to-main link across
  pages that expose a main landmark.
- Extended frontend browser validation across category navigation, admin sign-in,
  business and professional dashboards, notifications, wishlist, and services;
  all targeted checks passed. Cart unit tests also passed.
- Live homepage QA at 360px, 768px, and 1440px found no horizontal overflow;
  reduced-motion emulation disables transitions and animations as expected.
- Visual inspection of the live homepage at a narrow mobile viewport showed the
  navigation, search, hero, CTA, and product cards rendering without obvious
  clipping before the latest visual refinement; this is not sign-off for the
  updated styling or other routes.
- Homepage visual refinement: strengthened the hero gradient and depth,
  clarified heading and eyebrow styling, added desktop-only card/CTA hover
  feedback, and tightened the mobile hero spacing and type scale.
- Corrected the category reduced-motion browser assertion to target the
  rendered `.category-card` markup; the focused category browser test passed.
- Created `AUTONOMOUS_AI_INSTRUCTIONS.md` with the owner-provided project
  workflow, UI/UX, SEO, privacy, QA, and anti-loop requirements.
- Created `.github/copilot-instructions.md` with the requested Copilot project
  instructions.
- Added GitHub specialist responsibilities to the project role list.
- Configured root `.gitignore` to exclude local secrets, databases, private
  uploads, backups, reports, dependencies, and caches; verified ignore behavior.
- Cleaned authorized trailing whitespace, committed 317 reviewed project files,
  and pushed commit `56a629d` to the verified private `origin/main`.
- Created this progress record; no database or customer data was changed.

## Ongoing

- **IN PROGRESS** — Phase 2 backend/API work; the maintained API reference is
  complete. Remaining Phase 2 items require approved remote monitoring
  infrastructure or external payment/email/courier/analytics providers.

## Pending

- **PENDING** — Design a PostgreSQL adapter and staged data cutover before any
  multi-instance deployment.
- **PENDING** — Choose external infrastructure and operational policy for
  remote immutable logs/alerts, TLS, offsite backups, and recovery drills.
- **PENDING** — Schedule external human accessibility/translation,
  independent-penetration, production-load, and host-level reviews; these are
  broader release-assurance tasks and are not represented as automated test
  coverage or production acceptance.
- **PENDING** — Review the GitHub collaborator list if broader access-control
  assurance is required; repository visibility is verified as private.

## Known limitations and risks

- The application is local-first and uses SQLite; multi-instance write scaling
  and PostgreSQL cutover are not implemented.
- External integrations and remote alert delivery are not connected.
- Public media has a 5 GiB local aggregate cap; shared coordination across
  multiple application instances is not implemented. Recent authentication
  across every sensitive read is also not implemented. Recent authentication
  now covers the invoice, professional CSV, private-file, email-draft, admin-backup,
  seller-inventory, and business-statement-PDF downloads/exports.
- Native Windows, real TLS/reverse-proxy/firewall, offsite recovery, and
  production load acceptance are not established by the release test evidence.
- Phase 1 is 87% (13/15) under the expanded roadmap; only newsletter delivery
  and official social URLs remain owner-blocked. The phase is not marked
  complete. The current help/404 mobile views were visually inspected; a
  human route-by-route screen-reader and translation review is not claimed.
- The release's documented tests are historical evidence; they were not all
  rerun in this session.

## Technical decisions

- Preserve the existing marketplace, SQLite database, media, and deployment
  assumptions; do not replace the architecture without a demonstrated need.
- Do not enable external integrations, migrate production data, or deploy
  publicly without explicit owner approval and environment-specific validation.
- Preserve the owner's privacy requirement: verify repository visibility before
  publishing. This repository is verified private, but no broader collaborator
  list audit has been performed.
- Keep launch dependency handling explicit: report missing packages and their
  install command; do not silently install packages from a startup script.
- Finish all unblocked Phase 1 tasks before starting backend work. If remaining
  frontend work is externally blocked, document the blocker and continue with
  independent work without claiming Phase 1 completion.
- Treat the verified 0.22 release evidence as bounded evidence, not a claim of
  complete production readiness or full ASVS certification.

## Current development phase

- **PHASE 1 — FRONTEND/UI/UX: IN PROGRESS** — the earlier 13/15 checklist and
  2026-11-17 acceptance predate the newly requested dashboard redesign and do
  not approve its interim visual. The next task is the fresh dashboard design.
- **PHASE 2 — BACKEND/LOGIC: HOLD for new work** until the Phase 1 frontend
  completion gate is recorded. The maintained API reference is already
  complete; it is not the next task.

## Testing status

- Local server smoke check: **PASSED** — `http://127.0.0.1:5500/` returned HTTP
  200 after Pillow was installed.
- Launcher Pillow import check: **PASSED** for both `py -3` and `python`
  command paths. The full batch launch was not repeated because it would collide
  with the already-running server on port 5500.
- Original sensitive-download backend regression: **PASSED** — the initial four
  routes return `428` without recent confirmation; reauthentication allows the
  scoped CSV export.
- Account-control regression: **PASSED** — targeted suspension test and all
  106 `CompletionTests` passed; the suite emitted non-fatal Python resource
  warnings from existing fixture cleanup.
- Expanded sensitive-download regression: **PASSED** — admin backup, seller
  inventory, and statement PDF require recent auth; two focused backend tests
  and `test:reauth-download` passed.
- Public-media quota regressions: **PASSED** — a concurrent-upload test verifies
  the 5 GiB policy boundary, retained-file accounting, responsive rendition
  accounting, and that rejected uploads create no files or media references.
  Four related upload-role regressions also passed.
- Latest `test_local_completion.py` discovery: **FAILED** — 246 tests completed,
  2 skipped; a FAQ assertion failure was fixed and its focused tests now pass.
  One separate private-media external-key test returned HTTP 503; see QA-001.
  The earlier quota-era discovery remains incomplete from the saved checkpoint.
- FAQ/shipping and branded 404 HTTP regressions: **PASSED** — canonical pages,
  sitemap entries, GET/HEAD 404 behavior, unchanged API/asset error bodies, and
  locale-pack responses.
- FAQ/404 browser regression: **PASSED** — 320/390/768/1440 layouts,
  English/Bengali/Hindi/Arabic copy, RTL, keyboard language selection, noindex
  metadata, and no JavaScript page errors.
- Python completion suite: **PASSED** — 193 tests on the available Python 3.15
  interpreter with `BONGORA_PORT=5501`; the local server was stopped at the
  owner's request before the pause.
- Frontend browser regressions: **PASSED** — `test:browser`, `test:experience`,
  `test:navbar`, `test:polish`, `test:focus-ui`, `test:categories`,
  `test:admin-login`, `test:business`, `test:professional`,
  `test:notifications`, `test:wishlist`, and `test:services`.
- Frontend cart unit tests: **PASSED** — `test:cart` (7 tests).
- Homepage visual-refinement regressions: **PASSED** — `test:browser` and
  `test:experience` after the styling update; responsive layouts, language/RTL,
  and browser interactions remained clean.
- Live homepage responsive/reduced-motion check: **PASSED** — no horizontal
  overflow at mobile, tablet, and desktop viewport widths; reduced-motion
  preference yields zero transition duration and no image animation.
- Narrow-screen visual spot check: **PASSED** — the live homepage's primary
  sections render without obvious clipping; this is not full visual sign-off.
- 0.22 release regression results: documented as passing in
  `docs/release/022/TEST_RESULTS_BN.md`; not rerun in this session.
- Git publication: **PASSED** — commit `56a629d` pushed to private
  `sourovtest/MulitvendorEcommercesite`, branch `main`; 317 files. Runtime
  databases, private uploads, backups, reports, dependencies, and caches were
  excluded. A limited high-confidence scan found no matches in 170 source/config
  files; it is not a comprehensive secret guarantee.

## Next recommended actions

1. Begin the approved fresh Admin/Seller dashboard design; use the detailed
   requirements and acceptance gates in the dashboard section above.
2. Keep new backend/database/API tasks on hold until the frontend gate is
   recorded; retain existing scoped reporting behavior where appropriate.
3. After the redesign, run and record its responsive, theme, accessibility,
   locale/RTL, SEO, performance, workflow, authorization-scope and regression
   checks before marking Phase 1 complete.
