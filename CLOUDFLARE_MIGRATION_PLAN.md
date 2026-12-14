# BongoraBD Cloudflare Staged Migration Plan

## Status

- Audit approved: 2026-12-12
- Phase 1 frontend gate: COMPLETED
- Phase 2 migration: IN PROGRESS
- Production deployment: NOT AUTHORIZED
- Live DNS or Cloudflare account changes: NOT AUTHORIZED
- Database mutation: NOT AUTHORIZED

## Published Free-Plan Limits Checked 2026-12-12

These are Cloudflare's published plan limits, not a check of the owner's
account, current usage, or future price changes:

| Service | Published Free allowance relevant to this plan |
|---|---|
| Workers | 100,000 requests/day; 10 ms CPU/request; 128 MB memory; 50 subrequests/request |
| D1 | 5 million rows read/day; 100,000 rows written/day; 5 GB total account storage; 500 MB/database; 10 databases |
| R2 Standard | 10 GB-month storage; 1 million Class A and 10 million Class B operations/month; egress free |
| Workers KV | 100,000 reads/day; 1,000 writes, deletes and list operations/day; 1 GB stored |

Important impact:

- D1 Free storage is capped at 500 MB per database and 5 GB for the account.
- D1 queries stop after daily read/write limits are reached; this is a service
  availability concern for order and account data, not just a performance limit.
- R2's Free tier applies to Standard storage; external services such as email,
  SMS, courier and payment providers can charge separately.
- Workers Free CPU is 10 ms per invocation; SSR and image processing should
  not be assumed to fit without measurement.

Sources: [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/),
[Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
[D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/),
[D1 limits](https://developers.cloudflare.com/d1/platform/limits/),
[R2 pricing](https://developers.cloudflare.com/r2/pricing/), and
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

- R2 public bucket: approved product/store/category assets.
- R2 private delivery: KYC and sensitive documents.
- Public objects require stable names and CDN-friendly cache behavior.
- Private objects require authenticated Worker delivery and no public bucket URL.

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
3. Add R2 public/private bindings.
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
3. Port private-media metadata and authorized delivery.
4. Run audit and reauthentication tests.

### Milestone 7: Shadow and cutover rehearsal

1. Import disposable staging data.
2. Compare baseline and staging response sets.
3. Rehearse rollback.
4. Do not alter production DNS or live data.
5. Obtain separate explicit authorization for any production cutover.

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
configuration with `workers_dev` disabled, D1 catalog projection migrations,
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
slugs redirect with 301. Public media delivery uses a D1 manifest allowlist and
an optional R2 binding, revalidating current product/store/category visibility
for every object name. The exporter lists only validated public media references
and a separate helper can copy only those names to a local folder; no upload or
local media copy has been run. Product purchases remain disabled. Local-only
export and SQL preparation preserve current/old slugs and public SEO fields, but
no import has been run. There is no production binding, secret, route mapping or
deployment.

Migration `0010_staging_transaction_projection.sql` adds disposable D1
projections for account state, sessions and reauthentication, customer carts,
COD order items and request keys, financial entries, payouts and approvals, and
private-media metadata. `/api/staging/status` reports the local staging state
without exposing credentials or live-cutover information. Checkout and mutation
routes are implemented only behind staging credentials and remain unavailable
for live checkout, live providers or production data.

The endpoint tests execute the real handler and migration against Node's
in-memory SQLite engine. This validates SQL and response behavior locally, but
is not a substitute for Cloudflare's `workerd` runtime or an account-level D1
test. The `workerd` test runtime failed to initialize in this Windows host due
to a runtime access violation and memory exhaustion.
