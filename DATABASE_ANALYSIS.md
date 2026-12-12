# BongoraBD Database Analysis

## Existing Database

- Engine: SQLite.
- Runtime database: `backend/bongora.sqlite3`.
- Schema authority: runtime migrations in Python are identified by
  `database/schema.sql` as additive migration authority.
- Reference schema: `database/schema.sql`.
- Runtime inventory: 111 application tables and 56 named indexes were observed
  in the local database, excluding SQLite internal indexes. Counts do not imply
  all tables contain data.
- Foreign keys: enabled in the SQL migration reference.

## Major Table Domains

| Domain | Representative tables |
|---|---|
| Identity and sessions | users, sessions, session_activity, session_metadata, admin_mfa, recovery_requests/tokens |
| Accounts and employees | account_states, employees, team_audit, seller_staff |
| Stores and catalog | stores, marketplace_categories, products, product_images, product_variants |
| Discovery and SEO | discovery_products, discovery_slugs, discovery_alts, product_seo, category_seo, public_articles |
| Cart and checkout | customer_carts, orders, order_items, order_request_keys, marketplace_coupons, coupon_redemptions |
| Orders and shipping | order_status_history, shipment_history, sale_snapshots |
| Financial | financial_entries, seller_payouts, financial_policy, financial_approvals, commission_receipts/reversals |
| Reviews/support | customer_reviews, support_tickets, ticket_messages, conversations, chat_messages |
| Notifications/preferences | notifications, notification_preferences, analytics_consent, marketing_events |
| Private files/KYC | private_files, kyc_cases, kyc_history, identity_media_history |
| Admin/audit | audit_events, security_events, workspace_history, account_state_history |
| Marketing/campaign | email_campaigns, email_outbox, unsubscribe_tokens, order_attribution |

## Relationships and Constraints

The schema uses integer primary keys, foreign keys, uniqueness constraints,
status check constraints and domain-specific composite keys. Examples include:

- users owning seller applications, customer profiles, carts and sessions;
- stores owning products and seller financial records;
- orders owning order items and status history;
- products owning variants and images;
- conversation/support ownership and scoped message reads;
- customer reviews and wishlists;
- commission and payout idempotency keys.

Financial amounts use integer paisa fields, not floats. The schema includes
triggers or named constraints preventing update/delete of ledger/snapshot data
in selected areas. Exact trigger and migration behavior should be verified before
export.

## Data Dependencies

The following dependencies require migration ordering and referential validation:

1. users before sessions, profiles, employees and account state;
2. users/stores before applications and seller relationships;
3. stores/categories before products;
4. products before images, variants, catalog discovery and reviews;
5. users/orders before order items and history;
6. order items before shipment, sale, refund and financial entries;
7. stores before commissions, receipts, reversals and payouts;
8. support conversations/tickets before messages and private links;
9. workspace records before public articles and editorial links.

## Existing Database Problems and Risks

- SQLite is a local, single-writer design, not a distributed transaction store.
- Runtime database state and schema SQL may differ because migrations are
  additive and local data is mutable.
- No Cloudflare D1 migration is currently present.
- Backup/restore and referential integrity need exact repeatable export tests.
- The database can contain operator-trusted private setup and audit-adjacent data.
- Large JSON or text fields may include legacy/migrated payloads.
- 111 tables create a high migration surface and need per-domain cutovers.
- Trigger behavior and views, if present, must be exported separately.

## Proposed D1 Architecture

The proposed D1 architecture should retain domain boundaries but avoid cloning
every migration/version table unless required for operational compatibility.

Recommended core groups:

- identity/sessions/RBAC;
- stores/vendor governance;
- categories/brands/products/variants/images;
- cart/wishlist;
- orders/order items/status/shipment;
- money/ledger/refunds/payout/approval;
- reviews/support/chat;
- SEO/content/editorial;
- marketing/consent/campaign;
- notifications/audit/security.

Money fields should remain integer minor units. Foreign keys and indexes should
be explicitly declared. D1 batch/transaction behavior must be used for stock,
coupon, order and ledger operations.

## D1 Migration Risks

- SQLite-to-D1 export may miss triggers or migration-only constraints.
- D1 transaction and size limits differ from local long-running Python writes.
- Multi-step stock/coupon/order placement cannot rely on Python memory state.
- Foreign-key validation must run after each batch.
- Idempotency keys must be preserved exactly.
- Session revocation and password changes must be authoritative in D1.
- Private files cannot migrate merely because database records exist; storage
  objects and authorization metadata must move together.

## Required Pre-Migration Steps

1. Export table/column/trigger/index inventories from a disposable copy.
2. Record row counts and foreign-key check results.
3. Identify enum/status values and legacy NULL/empty conventions.
4. Build domain-specific migration plans.
5. Use staging-only D1 instances.
6. Do not modify or migrate the local runtime database during audit.
