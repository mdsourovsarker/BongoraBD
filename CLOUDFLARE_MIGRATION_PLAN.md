# BongoraBD Cloudflare Staged Migration Plan

## Status

- Audit approved: 2026-12-12
- Phase 1 frontend gate: COMPLETED
- Phase 2 migration: IN PROGRESS
- Production deployment: NOT AUTHORIZED
- Live DNS or Cloudflare account changes: NOT AUTHORIZED
- Database mutation: NOT AUTHORIZED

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

## Initial Implementation Boundary

The next implementation step is tooling and scaffolding for local/staging-only
validation. It must not contain secrets, create live resources or modify runtime
database files.
