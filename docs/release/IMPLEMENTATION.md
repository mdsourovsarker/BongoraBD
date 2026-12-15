# BongoraBD 0.11.0 — verified development release

> Historical 0.11.0 release report; this is not the current implementation
> status. For BongoraBD 0.22.0, use the [current scope and status](./022/SCOPE_STATUS_BN.md),
> [security audit](./022/SECURITY_AUDIT_BN.md), and
> [test results](./022/TEST_RESULTS_BN.md). Keep this report as a historical
> baseline only.

This is a continuation of the uploaded 0.10.0 code, not a replacement storefront.
It is NOT approved for production. Existing data is deliberately excluded from
the update ZIP. Your original database, media, accounts and secrets remain local.

## Audit
- Python standard-library HTTP application, SQLite WAL, HTML/CSS/JavaScript.
- 29 existing database tables; integrity check passed before changes.
- 82 literal API route names discovered across the two existing backend modules;
  dynamic route expressions are also present. See AUDIT.json for the inventory.
- Existing Windows safe updater stages code, validates archives, backs up SQLite
  using its online backup API and rolls back failed code copies. Preserve it.
- Existing features include separate seller onboarding, admin approvals, image
  galleries, variants, COD checkout, reviews, support tickets, private chat,
  commission snapshots, collection/refund ledger and seller payouts.
- Baseline checkout checks passed; marketplace tracking test failed. Responses
  could be sent before connection context exit committed writes. Fixed by
  delaying POST JSON responses until all contexts exit; commit failure returns
  an error instead of acknowledging success.
- Baseline account-nav performed three /api/me fetches and could redirect after
  a failed sign-out. It now performs one fetch and verifies sign-out success.

## New/changed and tested
- Checkout idempotency keys bind to a normalized payload hash. Changed cart,
  address or recipient under an existing key returns 409. Valid retries reuse
  the order. Existing keys retain compatibility without a fabricated hash.
- Shared customer navbar rendered on the server, native search/cart links,
  session-aware controls, wishlist/support/orders/seller entry points.
- Inter Latin and Hind Siliguri Bengali WOFF2 subsets are now bundled locally,
  with display=swap, font preload, cache headers and included font licenses.
- Fluid 1536px content maximum, six-column desktop product grids; responsive CSS.
- Admin shortcuts moved from overlapping floating links to the sidebar.
- SEO/marketing workspace at /workspace.html: persistent keyword, campaign,
  task, manual ranking, outreach, content draft and internal-link planning records;
  optimistic revisions; admin record history and rollback; safe UTM generation.
- Separate seo_specialist and marketing_manager permission grants are stored in
  workspace_members. Admin assigns existing account IDs; grants do not change
  marketplace account roles or permit access to admin/customer financial APIs.
- Product SEO editor writes real title/description overrides used by product
  server rendering. Changes record prior values. Product SEO history does not
  yet have a restore UI; record rollback applies to planning records only.
- Local catalog checks: missing main image, short descriptions and exact
  normalized duplicate names. All are bounded SQL checks, not a remote crawler.
- Integration statuses are Not Connected. Collected revenue is ledger collections
  minus refunds, never order totals disguised as paid revenue.
- Health endpoint, 24-worker server bound, 20-second socket timeout, static
  caching, backup-first dry-run migration tool and staging VPS templates.

## Existing behavior retained
Customer/seller signup and authentication; admin seller/product approval;
visible categories; cart variant validation and totals; server-calculated COD
orders and atomic stock deduction; last-stock concurrency checks; order status
history/cancellation/restocking; verified reviews and access restrictions;
support/refund/dispute ownership; immutable financial ledger and snapshots;
manual collection/payout reconciliation; protected data during safe updates.

## Not implemented / not production-approved
The entire master specification is not complete. Important remaining work:
- Secure emailed password-reset delivery, complete address book, notification
  preferences/unread counters, ticket agent assignment and safe ticket attachments.
- Full seller reporting/export and all admin management workflows.
- Full category SEO studio, published blog/CMS lifecycle, redirect management,
  variant-aware SEO lifecycle and structured-data audit across all variants.
- Remote technical crawler/background scheduler, CWV telemetry, crawl budgets,
  live rankings/backlinks, Search Console/GA4 reporting and Merchant product feeds.
- Live advertising/attribution, newsletter sending, consent/unsubscribe delivery
  workflows, promotion attribution and automated reports or AI suggestions.
- All provider integrations, live payments/couriers and automated settlements.
- PostgreSQL backend, Redis/object-storage adapters, multi-instance operation.
- Independent security review, realistic load testing, production application
  server architecture, TLS/DNS, monitoring and verified offsite recovery.

Planning records support actual team work but do not imply those integrations,
automations or publishing systems are implemented. Do not launch on this report.
