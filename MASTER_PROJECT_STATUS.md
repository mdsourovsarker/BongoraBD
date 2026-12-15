# MASTER PROJECT STATUS

Project: BongoraBD multivendor e-commerce marketplace
Version: 0.22.0
Roadmap audit baseline: 2026-11-18
Current execution checkpoint: 2026-12-01
Repository: `sourovtest/MulitvendorEcommercesite`, branch `main`

## Current execution checkpoint — 2026-12-01

- Phase 1 frontend/UI/UX is reopened for a fresh Admin/Seller dashboard
  redesign. The previously implemented dashboard visual was rejected; its
  verified role-scoped reporting/API behavior may be retained, but its visual
  layout is not approved.
- The fresh dashboard implementation is now applied to both Admin and Seller
  routes with explicit light/dark theme loading, preserved verified data,
  390/768/1440px responsive coverage and passing browser regression.
- Verified: dashboard browser test, whole-site dark-theme contrast test and
  homepage UI regression all pass. Desktop/mobile dashboard previews were
  visually inspected.
- The owner's new homepage banner reference was implemented in the existing
  CMS-managed promotion slider. After the owner rejected the first hero
  approximation, the large homepage hero was replaced with the exact supplied
  image. The homepage responsive browser regression passed; the current
  contrast suite reports unrelated seller-dashboard contrast findings. The
  dashboard redesign remains outstanding.
- The dashboard redesign gate is complete. Future work resumes from the
  remaining approved roadmap tasks in `PROJECT_PROGRESS.md`; no new backend,
  database or API work was added by this checkpoint.
- Do not begin new backend, database, or API work until the redesigned
  frontend passes and records the Phase 1 completion gate.
- The 83% (101/121) overall figure and roadmap task counts below are the
  2026-11-18 audit baseline, not a recalculation of the current roadmap or the
  new redesign scope. See `PROJECT_PROGRESS.md` for current execution status.

## Status and percentage rules

- `[Done] 100%` means implemented and supported by project tests or direct
  verification.
- `[In Progress] 1-99%` is used only when implementation or verification is
  currently underway; phase percentages below are calculated from completed
  leaf tasks.
- `[Pending] 0%` means work is not complete and has no external blocker.
- `[Blocked] 0%` means required owner decisions, credentials, or host/provider
  access are unavailable.
- Each roadmap leaf task has equal weight. Overall progress is the number of
  verified `[Done]` leaf tasks divided by all listed leaf tasks; this is a
  checklist measure, not a production-readiness score. Displayed whole-number
  percentages round halves upward; the exact ratio is also recorded.
- Phase 1 had previously been accepted under a narrower frontend audit. It is
  reopened in the 2026-12-01 execution checkpoint because the interim
  dashboard visual was rejected and a fresh dashboard redesign is requested;
  the earlier 15/15 checklist does not include that redesign.

## Project overview and audited architecture

BongoraBD is an existing local-first marketplace for independent sellers and
customers in Bangladesh. It is not a replacement demo or a production-approved
deployment.

| Area | Audited implementation |
|---|---|
| Tracked project | 319 files: 76 Python, 80 JavaScript/CJS, 40 HTML, 17 CSS, 12 JSON, 1 SQL schema, plus docs, assets and launch/configuration files |
| Backend | Python standard library `http.server` / `ThreadingHTTPServer`; `backend/server.py` renders and dispatches requests to modular handlers under `backend/` |
| Frontend | Server-rendered HTML with vanilla JavaScript and CSS; no React/Vue/Angular or frontend build system |
| Database | SQLite with WAL, foreign keys, additive startup migrations in `backend/server.py`; `database/schema.sql` is a reference snapshot |
| Data model | Current database-copy audit found 107 tables, 96 indexes, one view and the schema's immutable-ledger triggers; no database contents are included here |
| Frontend design | Local Inter, Hind Siliguri and Bengali/Arabic/Devanagari fonts, shared CSS tokens/components, responsive rules, visible focus, skip link, reduced-motion handling, locale dictionaries for English/Bengali/Hindi/Arabic and Arabic RTL |
| Python dependencies | Required: Pillow (`requirements.txt`); optional PDF, encrypted backup, Redis and Gunicorn dependencies have separate requirement files |
| JavaScript dependency | Playwright 1.62.1, pinned in `package.json` / `package-lock.json`; Node test runner for unit/browser checks |
| Deployment | Windows/local launchers; WSGI/Gunicorn, Nginx, systemd and backup timer templates are candidates, not an accepted production deployment |

### Main code and documentation map

- `backend/server.py`: local HTTP/WSGI-compatible request handling, SSR pages,
  authentication checks, API dispatch, database initialization and local
  startup.
- `backend/marketplace_services.py`: shared marketplace validation, roles,
  review/ticket/finance operations.
- `backend/account_security.py`, `account_recovery.py`, `account_control.py`,
  `admin_mfa.py`: sessions, reauthentication, abuse controls, recovery, MFA and
  account status.
- `backend/business.py`, `experience.py`, `professional.py`, `team.py`,
  `seller_staff.py`: customer, seller, finance, support, employee and store
  workflows.
- `backend/discovery.py`, `catalog_browse.py`, `growth_tools.py`,
  `technical_seo.py`, `workspace_services.py`, `campaigns.py`,
  `editorial_links.py`, `marketing_local.py`: catalog discovery, local SEO,
  content, reports and offline campaign workflows.
- `backend/private_files.py`, `private_crypto.py`, `media_validation.py`:
  private attachments, optional encryption and image normalization.
- `frontend/`: 40 HTML pages, shared navigation/design assets and feature
  scripts/styles. Public routes are rendered through the existing server.
- `database/schema.sql`: reference schema; runtime migrations remain additive
  and are not replaced by this snapshot.
- `tests/`: Python HTTP/unit/migration tests, Node/Playwright browser suites,
  schema/source audit scripts and safe-update/backup checks.
- `AUTONOMOUS_AI_INSTRUCTIONS.md`: project rules. This master document keeps
  the dated roadmap audit; `PROJECT_PROGRESS.md` is the current execution
  checkpoint and next-task source of truth.
- Current 0.22 scope and security evidence: `docs/release/022/` and
  `docs/release/022/TEST_RESULTS_BN.md`. `docs/release/IMPLEMENTATION.md` is a
  0.11 historical report and must not be used as current 0.22 status.

### Git and local data audit

- `origin/main` was at `e06756039f246719fb1283ab4f5cbc110f5b9a2c` during this
  audit. The configured remote is the existing GitHub repository; it was
  previously verified private.
- The working tree contained only the ongoing `PROJECT_PROGRESS.md` checkpoint
  edit before this tracker was created. No user source changes were discarded.
- Local `backend/bongora.sqlite3` and 31 public uploads (3,669,163 bytes) exist.
  The private-upload directory was absent at audit time. Local databases,
  uploads, backup/report folders, setup keys and environment files are ignored
  or excluded; preserve them and never stage them as project source.
- `.env.example` contains configuration guidance, not live credentials. The app
  does not automatically load `.env`.
- Local audit runtime: Python 3.15.2, Node 26.13.1, npm 11.20.0, Pillow 13.0.0.
  The release docs identify Python 3.12 as the tested/canonical runtime; this
  audit does not certify native Windows or Python 3.11/3.15 production use.

## Overall progress

**Historical baseline (2026-11-18): 83% — 101 of 121 audited roadmap tasks
were verified complete.**

This percentage measures the equally weighted checklist below only. It does
not mean the application is production-ready, fully integrated, independently
audited, or ready to accept public orders.

| Phase | Status | Progress |
|---|---|---:|
| 1. Frontend development and UI/UX | In Progress* | Prior scope 100% (15/15) |
| 2. Backend development and API | In Progress** | 78% (7/9) |
| 3. Database architecture | In Progress | 80% (8/10) |
| 4. Authentication and authorization | In Progress | 90% (9/10) |
| 5. Product and inventory management | In Progress | 89% (8/9) |
| 6. Shopping cart and wishlist | Done | 100% (7/7) |
| 7. Checkout and payment gateway | In Progress | 50% (4/8) |
| 8. Order management | In Progress | 88% (7/8) |
| 9. Admin panel and dashboard | In Progress | 88% (7/8) |
| 10. Security and data protection | In Progress | 90% (9/10) |
| 11. SEO and performance optimization | In Progress | 78% (7/9) |
| 12. Testing and quality assurance | In Progress | 89% (8/9) |
| 13. Deployment and production | In Progress | 56% (5/9) |

* The earlier 15/15 audit predates the newly requested dashboard redesign and
does not represent completion of the current Phase 1 gate.
** Existing backend work remains in the roadmap; new backend work is held until
the current frontend gate is complete.

## Complete development roadmap

### Phase 1 — Frontend development and UI/UX

Status: **In Progress — current dashboard redesign not yet implemented**

Prior audit: **100% (15/15 verified leaf tasks in the narrower 2026-11-18
scope; the new redesign is not included in that count)**

- [Done] 100% — Audit existing brand, typography, colors, spacing and reusable
  UI foundation; local design system and font assets exist.
- [Done] 100% — Shared header/navigation, search, account/cart controls and
  responsive footer shell.
- [Done] 100% — Homepage hero, new-arrival/featured products, categories,
  admin-managed promotional banners and seller CTA.
- [Done] 100% — Best-seller section ranks currently available, approved
  products by delivered, non-refunded order quantity; hides when empty and
  exposes no customer information.
- [Done] 100% — Homepage testimonials use non-deleted product reviews backed
  by delivered purchases and currently available approved products; hide when
  no eligible reviews exist and omit customer identities.
- [Done] 100% — Owner-approved newsletter preview notice is shown in English,
  Bengali, Hindi and Arabic. It states no emails are collected, stored or sent;
  retention is 0 days. The disclosure contains no form, email field or submit
  action; no newsletter subscription or delivery is claimed.
- [Done] 100% — Owner-provided Instagram and Facebook profiles are linked from
  the shared public footer using HTTPS and safe new-tab attributes.
- [Done] 100% — Product listing/category navigation, search/filter/sort and
  pagination behavior.
- [Done] 100% — Product detail gallery, variants, price/stock, reviews, related
  products and cart actions.
- [Done] 100% — Cart management, wishlist interaction and COD checkout UI.
- [Done] 100% — Customer registration/sign-in, recovery/security, profile,
  addresses and order-history screens.
- [Done] 100% — Seller, staff, admin, finance, support and moderation screens
  have existing workflows and browser evidence.
- [Done] 100% — About, buying, FAQ, shipping, return, privacy and terms content,
  plus support contact workflow exist; content is still a development release.
- [Done] 100% — Dedicated FAQ and shipping-policy content and a branded,
  localized 404 experience, based only on verified project behavior.
- [Done] 100% — Automated responsive, keyboard/focus, reduced-motion,
  localization and RTL checks exist. On 2026-11-18, focused Chromium runs
  passed homepage search/reset, best sellers/testimonials, visible keyboard
  focus, staff localization/RTL, public/private SEO metadata, and localized
  help/404 behavior at mobile/tablet/desktop widths. This is not a claim of
  full human screen-reader or linguistic review.

### Phase 2 — Backend development and API

Status: **In Progress**

Progress: **78% (7/9 verified leaf tasks)**

- [Done] 100% — Existing HTTP server and modular service/route architecture
  audited; preserve it unless a demonstrated need justifies change.
- [Done] 100% — Core marketplace, seller, customer, staff, finance, content and
  support API behavior is implemented.
- [Done] 100% — Server-side validation, explicit API error responses and
  commit-safe deferred write acknowledgements are implemented.
- [Done] 100% — Existing frontend workflows call the backend APIs and are
  covered by HTTP/browser tests.
- [Done] 100% — Route/service behavior has targeted integration tests and
  role/ownership coverage.
- [Done] 100% — Authenticated chatbot handoffs create idempotent inquiry
  records; the Admin/Seller inbox enforces product/store scope and status
  updates, with focused identity, isolation, validation and browser tests.
- [Done] 100% — Added the maintained marketplace HTTP API reference covering
  exposed methods, roles, request/response behavior, validation, side effects,
  sensitive-operation reauthentication, disconnected providers, and
  non-JSON/internal-route boundaries; source-checked catalog filters,
  website-setting keys, bulk-import schema, and exact Admin/staff restrictions;
  linked it from the root README.
- [Blocked] 0% — Remote metrics, centralized monitoring and alert delivery;
  requires approved operational infrastructure.
- [Blocked] 0% — Real provider API adapters; payment, email, courier and
  analytics providers are not connected.

### Phase 3 — Database architecture

Status: **In Progress**

Progress: **80% (8/10 verified leaf tasks)**

- [Done] 100% — SQLite connection, WAL mode, schema and foreign-key enforcement.
- [Done] 100% — Additive migrations preserve existing data; dry-run/apply is
  backup-first.
- [Done] 100% — Relationships, uniqueness rules, state constraints and
  transaction boundaries cover the implemented workflows.
- [Done] 100% — Current schema includes catalog/order/session/finance/support/
  KYC/content/marketing tables and indexes.
- [Done] 100% — Query-plan checks verify representative wishlist/session/order
  lookups use indexes.
- [Done] 100% — Disposable-copy migration audit passed integrity, foreign-key,
  repeated-migration and original-record-preservation checks; original database
  bytes were unchanged.
- [Done] 100% — Safe-update, SQLite online backup and isolated restore workflows
  have existing tests.
- [Done] 100% — Financial snapshots, entries, receipts and reversals are
  protected by immutability constraints/triggers and tests.
- [Pending] 0% — Design and implement a PostgreSQL adapter and staged data
  cutover before any multi-instance deployment.
- [Blocked] 0% — Shared database/media quota coordination and production
  multi-instance write scaling depend on the adapter and hosting design.

### Phase 4 — Authentication and authorization

Status: **In Progress**

Progress: **70% (7/10 verified leaf tasks)**

- [Done] 100% — Customer/seller/admin sign-in and registration use server-side
  account roles and PBKDF2 password hashes.
- [Done] 100% — Admin, employee, seller staff and customer permissions use
  server-side allowlists and ownership boundaries.
- [Done] 100% — Hashed session tokens, expiry/idle limits, revocation and
  reauthentication rotation are implemented and tested.
- [Done] 100% — Local account recovery and secure password-change flows exist;
  they do not imply email delivery.
- [Done] 100% — TOTP/recovery support exists for privileged accounts and is
  covered by tests; enforcement is host-configurable.
- [Done] 100% — Persistent login/recovery abuse limits and proxy trust controls
  are implemented and tested.
- [Done] 100% — Recent authentication protects sensitive writes and selected
  downloads/exports.
- [Blocked] 0% — Email verification and customer password-reset delivery need
  a verified sender/provider and policy.
- [Done] 100% — Optional customer MFA is implemented with TOTP setup,
  enable/disable, replay protection, recovery codes and sign-in verification.
- [Done] 100% — Sensitive data downloads/exports require recent
  reauthentication; the central GET gate covers invoices, professional
  exports, private files, campaign drafts, Admin backups, seller inventory and
  PDF statements. Existing role and ownership checks remain in place.

### Phase 5 — Product and inventory management

Status: **In Progress**

Progress: **89% (8/9 verified leaf tasks)**

- [Done] 100% — Create, edit and delete seller products with ownership checks.
- [Done] 100% — Product review/approval and rejection lifecycle.
- [Done] 100% — Admin category management and seller category requests.
- [Done] 100% — Product variants, SKU, price, discounts and per-variant stock.
- [Done] 100% — Gallery/profile/store images are decoded, normalized and
  validated; public media has the published 5 GiB local aggregate cap.
- [Done] 100% — Atomic stock changes and order lifecycle prevent overselling.
- [Done] 100% — Seller inventory export and product publication are role-scoped.
- [Done] 100% — CSV/XLSX preview and atomic import of new pending products.
- [Pending] 0% — Bulk update of already-existing products; current importer
  intentionally supports new pending items only.

### Phase 6 — Shopping cart and wishlist

Status: **Done**

Progress: **100% (7/7 verified leaf tasks)**

- [Done] 100% — Add/remove items and edit quantities/variants in the browser cart.
- [Done] 100% — Server quote recalculates price, stock, delivery zone and totals.
- [Done] 100% — Cart persists locally in the browser; invalid/stale items are
  checked before order placement.
- [Done] 100% — Authenticated customers have server-synchronized cart state
  across sessions and devices.
- [Done] 100% — Authenticated wishlist add/remove/read is owner-scoped and
  idempotent.
- [Done] 100% — Product watch can track price and stock changes.
- [Done] 100% — Admin coupon creation/reporting and customer validation,
  checkout discount, redemption limits and idempotent order attribution exist.

### Phase 7 — Checkout and payment gateway

Status: **In Progress**

Progress: **50% (4/8 verified leaf tasks)**

- [Done] 100% — COD checkout captures customer name, phone, address and delivery
  area.
- [Done] 100% — Server recomputes the order total and validates products,
  variants, stock and shipping.
- [Done] 100% — Checkout request keys bind retries to the normalized payload;
  duplicate submissions are covered by concurrency tests.
- [Done] 100% — Cash on Delivery is the only currently enabled payment method;
  copy discloses this limitation.
- [Blocked] 0% — Online payment adapter; requires an owner-selected merchant
  provider and sandbox credentials.
- [Blocked] 0% — Provider verification and signed webhook/reconciliation flow;
  no successful payment may be simulated.
- [Blocked] 0% — Online payment decline, duplicate callback and refund tests;
  dependent on a real provider sandbox.
- [Blocked] 0% — Production payment acceptance and security review; depends on
  merchant, compliance and host setup.

### Phase 8 — Order management

Status: **In Progress**

Progress: **88% (7/8 verified leaf tasks)**

- [Done] 100% — Order creation, confirmation and item-level status lifecycle.
- [Done] 100% — Seller-entered courier/tracking details and shipment history.
- [Done] 100% — Order history, cancellation rules and stock restoration.
- [Done] 100% — Order-linked refund/dispute requests and manual refund ledger.
- [Done] 100% — Threshold financial actions require a distinct reviewer.
- [Done] 100% — In-app order/customer/seller notifications and privacy scoping.
- [Done] 100% — Order invoices, statements and status history have scoped
  exports and tests.
- [Blocked] 0% — Live courier booking/tracking integration; provider access and
  credentials are absent.

### Phase 9 — Admin panel and dashboard

Status: **In Progress**

Progress: **88% (7/8 verified leaf tasks)**

- [Done] 100% — Scoped business/order/collection dashboards use recorded data.
- [Done] 100% — Product, category, seller and order review/management workflows.
- [Done] 100% — Customer/admin account control, employee roles and seller staff.
- [Done] 100% — Finance ledger, manual receipts, payout requests and approval
  workflows.
- [Done] 100% — Support, moderation, KYC/private attachment workflows exist.
- [Done] 100% — Homepage banners and website configuration are admin-managed.
- [Done] 100% — Team permissions, audits, session and MFA controls have
  server-side enforcement.
- [Pending] 0% — Coupon administration and coupon reporting; no coupon-code
  feature exists in the audited source.

### Phase 10 — Security and data protection

Status: **In Progress**

Progress: **80% (8/10 verified leaf tasks)**

- [Done] 100% — Parameterized query practices, validated input, encoded output,
  safe URL handling and CSV formula defense have bounded test evidence.
- [Done] 100% — Session, role, owner-scope, origin and CSRF-relevant controls
  have automated regressions.
- [Done] 100% — Security headers, CSP nonce and private no-store responses have
  browser checks.
- [Done] 100% — Password hashing/policy, MFA, login limits and recovery controls
  have bounded tests.
- [Done] 100% — Image-only public/private upload validation, generated names,
  separate private storage and quotas are implemented.
- [Done] 100% — Backup/restore, optional encryption, key-separation and tamper
  checks have local evidence.
- [Done] 100% — Local security events and redacted authorization-failure audit
  are implemented; SQLite administrators can still edit local data/logs.
- [Done] 100% — On 2026-11-18, `pip-audit` and npm audit found no known
  advisories in the verified Python pins or JavaScript lockfile; monthly and
  pre-release checks are documented.
- [Done] 100% — Audited sensitive GET/export routes against the central
  reauthentication allowlist and tests. The seller bulk-import template is
  excluded because it contains no account or business data.
- [Blocked] 0% — Independent penetration test, host hardening and external
  immutable logging require independent reviewers and operational access.

### Phase 11 — SEO and performance optimization

Status: **In Progress**

Progress: **78% (7/9 verified leaf tasks)**

- [Done] 100% — Server-rendered product/category/store URLs, canonical metadata
  and redirect history.
- [Done] 100% — Robots, paginated XML sitemaps, feeds, social metadata and
  structured data have existing tests.
- [Done] 100% — Product SEO metadata, category metadata and published help/journal
  lifecycle exist.
- [Done] 100% — Image validation, WebP normalization, responsive renditions,
  lazy loading and optional immutable-media CDN rewrite.
- [Done] 100% — Local bounded technical SEO audit and internal-link approval
  workflows exist; no external crawler is claimed.
- [Done] 100% — Local font assets, caching, pagination/indexes and synthetic
  catalogue performance checks exist.
- [Done] 100% — Responsive/CLS-oriented browser checks and 5,001-product
  synthetic loopback benchmarks are documented; not production load evidence.
- [Pending] 0% — Field Core Web Vitals telemetry and monitored production
  performance.
- [Blocked] 0% — Search Console, GA4, Merchant Center, ranking/backlink and
  advertising integrations require verified properties, permissions and
  provider credentials.

### Phase 12 — Testing and quality assurance

Status: **In Progress**

Progress: **89% (8/9 verified leaf tasks)**

- [Done] 100% — On 2026-11-30, `node tests/dashboard.browser.cjs` passed with
  fresh verification of Admin/Seller KPIs, charts, pending-order reporting,
  unread-message routing, date filtering, CSV export, reduced motion and
  390/768/1440px layouts.
- [Done] 100% — The project-local `.venv` now has the declared
  `cryptography` and `reportlab` dependencies. On 2026-11-30, focused
  private-media encryption/tamper, PDF invoice/public-origin, and
  sensitive-download reauthentication tests passed. A 1,607-test broad run
  initially found environment-derived failures for those dependencies; those
  focused failures were verified resolved after installation.
- [Done] 100% — On 2026-11-30, the repaired project-local environment passed
  all `1,641` discovered Python tests; `3` platform skips remained and no
  failures or errors occurred.
- [Done] 100% — Historical 0.22 release evidence documents 156 unique Python
  methods, with inherited duplicate selection excluded.
- [Done] 100% — Separate encrypted-backup suite: 2 tests passed in the documented
  release run.
- [Done] 100% — JavaScript cart unit suite: 7 tests passed in the documented
  release run.
- [Done] 100% — Historical browser release report records 21 executable browser
  programs passed; it is not a fresh run from this audit.
- [Done] 100% — HTTP, authorization, concurrency, upload and data integrity
  regressions exist for the implemented local workflows.
- [Done] 100% — On 2026-11-18 all 76 tracked Python files and 80 JavaScript/CJS
  files passed syntax checks.
- [Done] 100% — On 2026-11-18 `tests/audit_source.py` and
  `tests/audit_schema.py` passed; the actual SQLite database bytes were
  unchanged by the schema-copy audit.
- [Done] 100% — On 2026-11-18, repository-wide
  `python -B -m unittest discover -s tests -v` completed with 1,507 tests and
  3 expected POSIX-only Gunicorn skips; no failures or errors.
- [Blocked] 0% — Independent cross-browser/native-host, screen-reader and human
  linguistic review needs external browser/device coverage and qualified
  reviewers not available in this environment.

### Phase 13 — Deployment and production

Status: **In Progress**

Progress: **56% (5/9 verified leaf tasks)**

- [Done] 100% — Local launchers, health endpoint and setup documentation exist.
- [Done] 100% — Backup-first safe updater, migration runner and isolated restore
  workflow are implemented and tested.
- [Done] 100% — WSGI adapter and single-worker/4-thread Gunicorn candidate have
  documented synthetic integration evidence.
- [Done] 100% — Nginx/systemd service and backup timer templates are present.
- [Done] 100% — Environment examples and deployment guidance explicitly keep
  secrets/data out of release artifacts.
- [Blocked] 0% — Domain, TLS certificates, reverse proxy, firewall and host
  acceptance require owner-controlled infrastructure.
- [Blocked] 0% — Payment/email/courier/provider integrations require real
  provider accounts, credentials and policy.
- [Blocked] 0% — Verified offsite backup destination and external alert/log
  transport are not configured.
- [Blocked] 0% — Production-scale capacity, monitoring and recovery drills need
  an actual target host and operator-run acceptance.

## Bugs and issue register

| ID | Severity | Affected area | Status | Evidence / resolution |
|---|---|---|---|---|
| QA-001 | Medium | `tests/` | [Done] 100% | The earlier 503 came from the validation environment missing the already-declared optional `cryptography` dependency in `requirements-backup.txt`. After installing that requirement, the private-media encryption/tamper test passed and the fresh 246-test `test_local_completion.py` run passed (2 platform skips). No application source or dependency manifest change was needed. |
| DOC-001 | Low | `docs/release/IMPLEMENTATION.md` | [Done] 100% | Added a prominent historical 0.11.0 notice linking readers to the current 0.22 scope, security and test documents; retained the report as a historical baseline. |
| EXT-001 | Medium | Payments/email/courier/analytics | [Blocked] 0% | Integrations are deliberately Not Connected; no simulated success or provider data is allowed. |
| OPS-001 | High | Production host/recovery | [Blocked] 0% | No real TLS, host firewall, offsite recovery drill, or production load acceptance has been performed. |

Missing Phase 1 homepage/help features are in the roadmap above, not treated as
bugs in existing behavior.

## Blocked tasks and dependencies

- Public newsletter collection/delivery remains intentionally disabled under
  the owner-approved preview-only notice; enabling real signup later requires
  separate owner policy approval and a configured authenticated provider.
- Online payments: owner-selected merchant provider, sandbox credentials,
  signed webhook configuration, settlement/refund policy and compliance review.
- Email verification/campaign delivery: provider credentials, SPF/DKIM/DMARC,
  suppression/unsubscribe handling and consent policy.
- Courier integration: provider account, API credentials and reconciliation
  policy.
- Production rollout: owner-controlled domain/host, TLS, firewall, service
  account, secret files, external backup destination and operator acceptance.
- Multi-instance deployment: PostgreSQL adapter and a shared media/storage
  quota design; SQLite-local quota serialization does not coordinate instances.
- External security/accessibility/linguistic/load reviews: independent
  reviewers and a target environment.

## Testing and verification record

| Date / scope | Result | Notes |
|---|---|---|
| 2026-11-19 official social links | Passed | Owner-provided Instagram/Facebook URLs rendered in shared footer with HTTPS and `noopener noreferrer`; homepage Chromium check passed. |
| 2026-11-19 newsletter preview UI | Passed | Exact owner-approved English disclosure and zero-day retention; no form controls; English/Bengali/Hindi/Arabic copy, responsive checks at 320/390/1440, homepage browser test passed. |
| 2026-11-19 cart/category UI regressions | Passed | `test:cart` 7/7; Chromium category menu navigation, mobile/tablet/desktop behavior, reduced motion, Escape/outside close, hidden categories and overflow checks passed. |
| 2026-11-18 focused Chromium UI/SEO/help checks | Passed | Homepage font, search, best sellers/testimonials, staff locales/RTL, visible keyboard focus, metadata, FAQ/404 and responsive layouts; no page errors. |
| 2026-11-18 repository-wide `unittest discover` | Passed | 1,507 tests, 3 expected POSIX-only Gunicorn skips; Windows/Python 3.15.2 run. |
| 2026-11-18 tracked-source syntax | Passed | 76 Python files parsed; `node --check` passed for 80 JS/CJS files. |
| 2026-11-18 `tests/audit_source.py` | Passed | Backend/frontend source syntax; emitted dynamic-query review candidates for manual review, not confirmed SQL injection. No full secret scan or penetration test. |
| 2026-11-18 `tests/audit_schema.py` | Passed | Integrity `ok`, zero FK issues, repeated migrations, existing records preserved on a disposable DB copy, original DB hash unchanged. |
| 2026-11-18 homepage rendering regressions | Passed | All 35 `test_release.py` tests passed; focused cases cover empty sections, cancelled/refunded sales, review visibility, deleted/unverified reviews and ranking. |
| 2026-11-18 homepage browser regression | Passed | Best-seller and verified-testimonial rendering, search hide/reset, 320/390/768/1440 layouts and no page errors. |
| 2026-11-18 homepage locale packs | Passed | Best-seller and testimonial labels match English, Bengali, Hindi and Arabic source/served dictionaries. |
| 2026-11-18 FAQ and branded 404 HTTP regressions | Passed | Server-rendered FAQ/shipping content, FAQPage structured data, canonical URLs, sitemap entries, browser 404 status, HEAD behavior, and unchanged API/asset error bodies; locale asset checks passed. |
| 2026-11-18 FAQ/404 browser regression | Passed | 320/390/768/1440 widths; keyboard-operable language selector, English/Bengali/Hindi/Arabic FAQ rendering, Arabic RTL, noindex metadata, and no page errors. |
| 2026-11-18 `test_local_completion.py` discovery | Passed on rerun | 246 tests, 2 expected platform skips; the initial FAQ assertion and missing optional `cryptography` dependency were resolved before rerunning. |
| 2026-11-17 public media quota focused tests | Passed | 5 targeted tests: concurrent quota, retained/orphaned file accounting, responsive rendition accounting and related image upload roles. |
| 2026-11-18 earlier full `unittest discover` | Superseded | Initial run was stopped; a later repository-wide run completed 1,507 tests with 3 expected skips and no failures. |
| Historical 0.22 release checks | Passed as documented | See `docs/release/022/TEST_RESULTS_BN.md`; not all suites were rerun in this audit. |
| Native Windows, real TLS, external provider, production load and offsite recovery | Not tested | Do not describe as passed. |

## Development documentation index

- Current progress/history: `PROJECT_PROGRESS.md`
- Project rules: `AUTONOMOUS_AI_INSTRUCTIONS.md`
- Agent resume point: `AGENT_HANDOFF.md`
- Current next task: fresh dashboard frontend redesign; see `PROJECT_PROGRESS.md`.
  `docs/PHASE_2_API_REFERENCE_HANDOFF.md` is a historical task brief; the API
  reference has already been completed.
- User/setup: `README.md`, `INSTALL_022_BN.md`, `PORTABLE_README_BN.txt`
- Operations/recovery: `docs/release/022/OPERATIONS_BN.md`,
  `SAFE_UPDATE_GUIDE_BN.md`, `docs/release/VPS_DEPLOYMENT.md`
- Current release scope/security/tests: `docs/release/022/SCOPE_STATUS_BN.md`,
  `SECURITY_AUDIT_BN.md`, `ASVS_MAPPING.md`, `TEST_RESULTS_BN.md`
- Permissions/integrations: `docs/release/022/PERMISSIONS.md`,
  `docs/release/INTEGRATIONS.md`
- Historical release implementation: `docs/release/IMPLEMENTATION.md` (0.11);
  not current 0.22 status.

## Git milestones

Recent `main` history (latest first):

- `20260f8` Add official social links to footer.
- `bfe2380` Add newsletter preview-only disclosure.
- `e34ccd7` Record category navigation regression.
- `389db63` Record cart test and clarify QA history.
- `d794c6a` Checkpoint end-of-day project state.
- `b283a66` Record homepage and locale browser checks.
- `e1e7ff6` Record focused frontend QA.
- `28b518d` Establish dependency advisory cadence.
- `897f7ff` Record external QA review blocker.
- `eb7830d` Record full quality suite results.
- `3ffda80` Clarify historical release report.
- `926cb2f` Record QA dependency resolution and gate.
- `4266deb` Add localized help content and branded 404.
- `3455d82` Add verified homepage testimonials.
- `e82c64d` Record homepage milestone publication.
- `9895a58` Add verified homepage best sellers and master audit roadmap.
- `e067560` Record public media quota publication.
- `61d3be8` Add 5 GiB public media quota.
- `c97f2d4` Record sensitive export protections publication.
- `784e78d` Require recent authentication for sensitive exports.
- `7149045` Complete frontend audit and advance Phase 2.
- `13b432c` Record Phase 1 update publication.
- `d834410` Polish homepage and extend SEO metadata.
- `d50c7f2` Fix category reduced-motion browser check.
- `56a629d` Initial commit with project files.
- `dbb097b` Add autonomous AI instructions.

New stable milestones must stage only reviewed source/docs/tests, include the
required co-author trailer, push to `origin/main`, and verify the remote SHA.
Never stage databases, uploads, private files, backups, reports or credentials.

## Next recommended task

Begin the fresh Admin/Seller dashboard frontend redesign described in
`PROJECT_PROGRESS.md`. Preserve the useful verified scoped reporting/API
behavior, replace the rejected interim visual, and keep new backend work on
hold until the Phase 1 completion gate is documented. The newsletter remains
preview-only with no collection, storage or delivery.
