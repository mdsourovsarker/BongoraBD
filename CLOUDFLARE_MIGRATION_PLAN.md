# BongoraBD Cloudflare Staged Migration Plan

## Status

- Audit approved: 2026-12-12
- Phase 1 frontend gate: COMPLETED
- Phase 2 migration: IN PROGRESS
- Production cutover: AUTHORIZED by owner on 2026-12-14; NOT EXECUTED
- Live DNS/Cloudflare resource changes: authorized but gated; none performed
- Production data migration: authorized but gated; no data has been written

## Published Free-Plan Limits Checked 2026-12-12

These are Cloudflare's published plan limits, not a check of the owner's
account, current usage, or future price changes:

| Service | Published Free allowance relevant to this plan |
|---|---|
| Workers | 100,000 requests/day; 10 ms CPU/request; 128 MB memory; 50 subrequests/request |
| D1 | 5 million rows read/day; 100,000 rows written/day; 5 GB total account storage; 500 MB/database; 10 databases |
| Workers KV | 100,000 reads/day; 1,000 writes, deletes and list operations/day; 1 GB stored |

Important impact:

- D1 Free storage is capped at 500 MB per database and 5 GB for the account.
- D1 queries stop after daily read/write limits are reached; this is a service
  availability concern for order and account data, not just a performance limit.
- Workers Free CPU is 10 ms per invocation; SSR and image processing should
  not be assumed to fit without measurement.
- Tigris has a separate published free allowance and usage-based overages; its
  strict-$0 billing behavior is not yet verified. See the Tigris evaluation in
  `MIGRATION_REPORT.md`; no storage provider may be enabled before that gate.

Sources: [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/),
[Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
[D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/),
[D1 limits](https://developers.cloudflare.com/d1/platform/limits/),
[KV pricing](https://developers.cloudflare.com/kv/platform/pricing/).

## Baseline

The existing Python application remains the behavior and data reference.
Migration work must preserve URLs, authorization, inventory, financial
definitions and private-media controls.

## Staging Architecture

### Static and public frontend

- Preserve existing HTML/CSS/JavaScript routes initially.
- Serve static assets through Cloudflare Pages or Workers Static Assets.
- Preserve canonical URLs and 301 mappings.
- Keep authenticated dashboard routes private and `noindex,nofollow`.
- Convert public HTML to SSR/prerendered pages only after route parity is proven.

### API

- Use Cloudflare Workers with TypeScript and a small route module.
- Introduce Hono only if it reduces validation and route complexity.
- Preserve existing origin and mutation validation.
- Preserve role, ownership and store-scope checks on every route.
- Do not expose D1 credentials or allow public mutation bypass.

### Database

- Use D1 as the staged relational database.
- Model identity, catalog, cart, orders and finance first.
- Preserve integer paisa money values.
- Preserve idempotency keys and stock/coupon/ledger invariants.
- Port triggers or application invariants explicitly.
- Use D1 batches/transactions for grouped writes.

### Object storage

- Tigris is the evaluated S3-compatible candidate, not an approved live
  dependency. Its free allowance is documented, but charges are metered beyond
  that allowance and a provider-enforced $0 hard stop has not been verified.
- Keep media reads/writes disabled until account eligibility, no-charge behavior
  and Worker integration are verified. No Tigris credentials or live bucket
  should be configured before this gate passes.
- If approved, keep public and private buckets private and proxy both through
  Worker routes. Preserve `/uploads/{name}` URLs, validate the public media
  manifest and current catalog reference, and retain authenticated,
  ownership-scoped private-file delivery.
- Do not use D1/KV as an unreviewed substitute for object storage.

### Cache

- KV only for cache-safe public configuration and read-heavy catalog metadata.
- Never use KV for carts, sessions, stock, money or order state.

## Cutover Sequence

### Milestone 1: Contract freeze

1. Freeze public URL inventory.
2. Freeze API request/response contracts.
3. Freeze status enums, role permissions and money definitions.
4. Record migration-only acceptance tests.

### Milestone 2: Staging foundation

1. Add TypeScript/Workers tooling and staging configuration.
2. Add D1 binding names and migration directories.
3. Keep media storage disabled pending the Tigris billing/account gate.
4. Add local unit/API tests.
5. Do not connect production credentials.

### Milestone 3: Read-only catalog

1. Port categories and approved product reads.
2. Port product detail/storefront pages.
3. Port discovery/search/listing metadata.
4. Compare output, canonical and robots behavior against the Python baseline.
5. Keep write routes unavailable or explicitly disabled.

### Milestone 4: Identity and sessions

1. Export port requirements for password, MFA and recovery behavior.
2. Implement staging-only session and role tests.
3. Verify HttpOnly/Secure/SameSite behavior behind staging TLS.
4. Port customer, seller, employee and admin authorization independently.

### Milestone 5: Cart and checkout

1. Port validated quote behavior.
2. Port cart synchronization.
3. Port idempotent COD order placement.
4. Verify stock, coupon, order and request-key consistency.
5. Do not enable live payment providers.

### Milestone 6: Financial and private data

1. Port sale snapshots and financial entries.
2. Port refunds, payouts and independent approvals.
3. Keep private-media delivery disabled until Tigris passes the strict-$0
   billing gate and a disposable-bucket integration test; preserve authorization
   requirements.
4. Run audit and reauthentication tests.

### Milestone 7: Shadow and cutover rehearsal

1. Import disposable staging data.
2. Compare baseline and staging response sets.
3. Rehearse rollback.
4. Do not alter production DNS or live data.
5. Confirm the explicit owner authorization for production cutover (received
   2026-12-14); authorization does not waive the migration stop conditions.

## Migration Stop Conditions

Stop and report rather than continue if:

- referential integrity or record counts fail;
- private-media authorization cannot be preserved;
- role or store isolation fails;
- stock, coupon or financial totals diverge;
- Cloudflare live quotas or credentials are unknown;
- a live DNS, database or deployment command would be required.

## Implemented local foundation

The `cloudflare/` folder now contains a separate Worker package, Wrangler
configuration with `workers_dev` disabled and no production route, D1 catalog projection migrations,
and read-only `/api/products`, `/api/product`, `/api/categories`,
`/api/catalog/facets`, `/api/catalog/search`, `/api/business/storefront`,
`/api/product/metadata`, `/api/reviews`, `/p/{id}/{slug}` and `/healthz`
handlers. `/products.html`, `/category.html` and `/store.html?id=...` provide
read-only SSR listing, category and seller-store pages with responsive
GET-based filters; `/` and `/index.html` render the Bengali public homepage
from visible categories and approved products. `/robots.txt` and bounded,
public-only XML sitemaps expose canonical category and approved product URLs.
The public journal index and article pages preserve known historical-slug
redirects; journal records and slug history are exported only for published
articles, and their sitemap is paginated at 1,000 URLs per document.
`/info.html?topic=...` renders the existing localized help and policy content.
`/service-center.html` provides public self-help links and states that private
inboxes/message submission are not enabled in the catalog-only preview.
Unknown browser paths render a branded, `noindex,nofollow` 404; API and asset
paths keep their non-browser 404 behavior.
The product metadata read returns canonical paths, SEO
overrides/templates, Open Graph fields and Product JSON-LD for approved
products. Canonical product paths render a read-only HTML page; known historical
slugs redirect with 301. Public media has no configured source; no object is
served while the approved media reference is absent. No storage provider is
configured, and the current local export has no media references. Product
purchases remain staging-only. A read-only catalog export found 41 public
categories and no stores, products, articles, reviews or media; customer review
data is excluded by default. The 41 source categories were imported into
staging and verified; no account or review data was imported. A separate
staging-only seed adds one clearly labeled synthetic store, four demo products
and four variants for UI/flow testing; remote verification confirms these are
the only store and product rows. They are not real inventory and must be
removed before importing a real catalog.

Migration `0010_staging_transaction_projection.sql` adds disposable D1
projections for account state, sessions and reauthentication, customer carts,
COD order items and request keys, financial entries, payouts and approvals, and
private-media metadata. `/api/staging/status` reports the local staging state
without exposing credentials or live-cutover information. Checkout and mutation
routes are implemented only behind staging credentials and remain unavailable
for live checkout, live providers or production data.

Migration `0012_atomic_staging_checkout.sql` adds the staging order sequence and
database triggers that validate current product/variant status, price and stock
and enforce coupon eligibility/redemption limits. The Worker now batches order
creation, item snapshots, stock changes, request-key insertion and coupon
redemption atomically. Idempotent retries are resolved before quote validation,
and order history is customer-only until seller/admin workflows are migrated.
The staging status endpoint requires migrations 0010-0021 and distinguishes
schema-only finance/private-media work from implemented APIs. The local suite
passes 41/41 tests, typecheck passes, and Wrangler dry-run bundles successfully.
After installing the Microsoft VC++ x64 runtime and restarting Windows, local
D1 migrations applied successfully;
`wrangler dev --local` started and `/healthz` returned HTTP 200. These checks do
not validate remote D1, object storage or production. Wrangler browser login is now
authenticated (`wrangler whoami` succeeded). Initial read-only inventory found
no configured staging D1. After owner approval, the
empty `bongora-catalog-staging` D1 database was created in APAC and the
Wrangler binding was updated. Local migrations and a Wrangler dry-run passed
with that binding. After separate approval, remote D1 migrations were applied;
`wrangler d1 migrations list CATALOG --remote` reports no migrations to apply.
No production data has been written. No object-storage provider was configured.
Existing SQLite user credentials have not been exported or imported.

Migration `0013_customer_session_api.sql` adds the customer display name field.
The Worker supports customer-only `/api/signup`, `/api/signin`, `/api/signout`
and `/api/me` contract routes in the staging package and verifies/creates the
legacy Python PBKDF2 hash format. Signup is rate-limited and duplicate-email
responses are generic. Account recovery, MFA, seller/admin authentication and
account projection/import remain incomplete.

Migration `0014_staging_auth_limits.sql` adds a 15-minute, five-attempt staging
sign-in limiter keyed by SHA-256 email and Cloudflare client-IP subjects. Raw
email addresses and IP addresses are not stored in the limiter.

Migration `0015_staging_customer_profile.sql` adds customer-owned profile and
delivery fields. The Worker exposes validated `GET`/`POST /api/customer/profile`
routes for checkout prefill and profile updates; these are staging APIs only.

Migration `0016_staging_order_history_and_cancel.sql` adds item history and
tracking fields. Customer order listing/history is ownership-scoped; item
cancellation restores stock and recalculates order totals through database
triggers; repeated cancellation is rejected without restoring stock again.
Migration `0017_staging_customer_wishlist.sql` adds the customer-owned wishlist
table and the existing status/list/save API contracts, restricted to products
that are currently public in an active store. Refunds, returns and courier
workflows remain unavailable.

Migration `0018_staging_customer_notifications.sql` adds customer-only in-site
notifications, read state, product watches, and auditable notification
preferences. Feed generation evaluates recent order items and watched-product
price/stock on read. External email/SMS delivery and scheduled flash-discount
pricing are not included in the staging projection.

Migration `0019_staging_customer_addresses.sql` adds the customer address book
with a 20-address limit and single-default constraint. The profile read model
and address save/delete routes are customer-owned; changing or deleting a
default synchronizes the checkout delivery profile without changing existing
order snapshots.

Migration `0020_staging_verified_customer_reviews.sql` associates customer
reviews with staging identities while preserving imported public-review rows.
Customer submissions require a delivered purchase, edits keep one review per
author/target, and removal is author-scoped. Seller/admin moderation remains
unavailable until those role workflows are migrated.

Migration `0021_staging_seller_applications.sql` adds the seller application
projection. `POST /api/seller-register` creates the `seller_pending` identity
and application atomically, preserves the Python validation/response contract,
and does not activate a store. `POST /api/seller-signin` supports seller and
pending-seller accounts; `GET /api/seller-status` returns the signed-in
applicant's review state. Review/approval, admin workflows and seller
dashboards remain unavailable. The migration is applied to the empty staging
D1.

The Worker Static Assets binding includes the existing frontend directory, but
only the customer sign-in/signup/cart/order/profile/wishlist/notification pages,
the public seller application page and static resources are routed from this
Worker. Private customer pages require an active customer session, and the
seller application status page requires a seller session; private pages are
marked private/no-store/noindex. Seller/admin dashboard pages are intentionally
not served until their APIs and authorization are migrated. Static Assets use
`html_handling: none` to preserve the app's existing `.html` URLs.

The endpoint tests execute the real handler and migrations against Node's
in-memory SQLite engine. This validates SQL and response behavior locally, but
is not a substitute for account-level D1 testing. The Windows `workerd` runtime
is now available after the VC++ x64 runtime installation and restart; local
D1 migrations, signup/seller registration routes and static page handling have
been verified. The remote staging schema is migrated, but no production data or
deployment has been tested.

The GitHub Actions validation workflow runs tests, typecheck and Wrangler
dry-run on pushes and pull requests to `main`; it does not deploy or change DNS.
Production auto-deployment must wait for workflow parity, privacy-reviewed data
import, rollback rehearsal and explicit production cutover readiness.

The catalog exporter defaults to excluding customer review names and free text.
Do not include those fields in a Cloudflare transfer without explicit owner
approval; no account or review data has been imported. The read-only local
catalog export contained 41 categories and no active stores/products, articles,
reviews or media. Those categories alone were imported from the source; a
separate staging seed provides synthetic demo listings. No other local catalog
rows were present to transfer.
