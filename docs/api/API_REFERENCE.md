# BongoraBD HTTP API reference

This reference describes the marketplace HTTP API as implemented in the
current local source tree. It is not a promise of API stability or production
availability. The source files and tests listed at the end remain authoritative
if behavior changes.

## Scope and conventions

- The marketplace API is served by the Python `http.server` application. It
  uses `GET` and `POST`; `HEAD` follows the corresponding `GET` route but
  suppresses the response body. There is no general `PUT`, `PATCH`, `DELETE`,
  or `OPTIONS` API contract.
- Query parameters are URL-encoded. JSON writes require
  `Content-Type: application/json`, a JSON object body, and an `Origin` exactly
  matching the configured public URL or local Host-derived origin. When no
  public URL is configured, POST is restricted to loopback hosts.
- JSON request bodies are limited to 2,000,000 bytes. Malformed JSON, a
  non-object JSON value, or an invalid/missing body returns `400`.
- Successful JSON responses use UTF-8 JSON and `Cache-Control: no-store`.
  Most failures use `{"error":"..."}`. Binary/HTML endpoints are identified
  below.
- Prices and financial amounts are integer Bangladeshi paisa (100 paisa = BDT
  1). Timestamps are returned in the format used by the relevant subsystem;
  they are not uniformly normalized.
- IDs are database identifiers, not credentials. The caller's identity and
  store scope are derived from the session; clients must not send a user ID as
  proof of ownership.
- Unless a row says otherwise, a successful read returns `200`; ordinary
  writes return `200`. The specific `201`, `202`, `405`, `410`, and file
  responses are called out explicitly.

### Authentication and roles

Unauthenticated reads are available only where stated. Sign-in sets an
HttpOnly, `SameSite=Strict` `bongora_session` cookie; HTTPS deployments add
`Secure`. Do not copy session cookies into examples, logs, or integrations.

Role labels used below:

- **Customer** — signed-in customer; customer records and orders are scoped to
  that account.
- **Seller** — approved store owner; seller records and write operations are
  scoped to that owner's store.
- **Admin** — signed-in administrator. Employee accounts do not automatically
  inherit Admin access; route-specific team permissions are required.
- **Primary admin** — the original administrator, excluding delegated
  employees. Required for recovery-token issuance, account suspension, and
  other explicitly owner-only controls.
- **Workspace role** — Admin or a user granted a relevant workspace role or
  employee permission (SEO, marketing, support, finance, and related
  capabilities). Per-route restrictions still apply.
- **Store staff** — delegated seller staff; exact product/order/support
  permission and store scope are checked server-side.

Customers can access only their own orders, addresses, wishlist, notifications,
and conversations. Sellers and store staff are restricted to their store.
Admins can read only the support-kind customer conversations in the standard
chat inbox; seller conversations remain scoped to the owning store. The
separate `/api/experience/inquiries` reporting view has its own Admin/Seller
scope and does not change chat-message access.

### Common failures and elevated checks

- `400` — invalid JSON, query, field, state, or validation input.
- `401` — sign-in is required or the session is no longer valid.
- `403` — the account is signed in but lacks the required role, permission,
  ownership, origin, or current-password proof.
- `404` — the requested resource is absent or intentionally concealed by an
  ownership-scoped handler.
- `405` — the path exists but does not support the requested method.
- `409` — a state transition, duplicate, stale revision, stock, idempotency, or
  other conflict; refresh or start a new operation as described by the route.
- `428` — recent password confirmation is required for the sensitive
  operations listed below. `{"reauth_required":true}` is included.
- `429` — a documented authentication/recovery attempt limit was reached.
- `500` / `503` — an unexpected server failure or unavailable optional/runtime
  dependency. Retry only when the operation's idempotency rules make it safe.

`POST /api/account/reauth` verifies the current password (and a fresh MFA code
when MFA is enabled), rotates the session cookie, and grants a five-minute
reauthentication window. The server requires this confirmation for sensitive
administrative writes and these sensitive reads/downloads:

- Reads: `/api/invoice`, `/api/pro/export`, `/api/private-files/download`,
  `/api/workspace/campaigns/download.eml`, `/api/admin/backup`,
  `/api/seller/inventory.csv`, and PDF-format
  `/api/business/statement?format=pdf`.
- Writes: financial collection/payout/rate/receipt and ticket-status
  operations; private KYC review; seller-staff create/update; team create,
  update, reset and revoke; financial approval review/policy; professional
  receipt reversal, triage, return inspection and control; selected
  publication, rollback and audit-cancel operations; and other Admin writes.

Reauthentication does not replace the endpoint's normal role, ownership, or
permission check. Optional MFA is enforced at sign-in when enabled. Setting
`BONGORA_REQUIRE_STAFF_MFA=1` additionally requires enrollment before
privileged employee/Admin and store-staff tools, subject to the safe enrollment
and account-security routes.

## Identity, sessions, MFA, and recovery

| Method and path | Access | Request | Success and effects |
|---|---|---|---|
| `GET /api/me` | Public | None | `200` with `user` (or `null`) and applicable employee/store-staff context. |
| `POST /api/signup` | Public | `fullname` (2–100 chars), `email` (5–254 chars, must contain `@`), `password` (8–128 chars and password policy). | `201` generic next-step message. Creates a customer; duplicate-email outcomes use the same message. |
| `POST /api/seller-register` | Public | `fullname`, `email`, `password`, `shop`, `phone`, `category`, `about`; respectively 2–100, 5–254 with email shape, 8–128, 2–100, 10–18, 1–80, and 10–500 chars. | `201` generic approval-required message. Creates a pending seller application; duplicate-email outcomes do not disclose the existing account. |
| `POST /api/signin`, `/api/seller-signin`, `/api/admin-signin` | Public | `email`, `password`; optional `otp` when MFA is enabled. | `200` plus session cookie and `fullname`. Wrong credentials: `401`; wrong sign-in role, inactive account, or MFA failure: `403`/`401`. Role-specific endpoint must match the account type. |
| `POST /api/signout` | Public (clears caller cookie) | None | `200`; deletes the matching server session when present and expires the cookie. |
| `POST /api/seller-apply` | Public | Any JSON object. | `410`; legacy route is retired. Use seller registration and Admin review instead. |
| `POST /api/admin/first-setup` | Local loopback only; disabled after an Admin exists | `fullname`, `email`, `password`, `setup_key`. Password must pass policy; setup key is read from the local setup-key file. | `201`; creates the first Admin and audits the bootstrap. Remote origin, missing/invalid key, or an existing Admin is rejected. |
| `GET /api/admin/setup-status` | Public | None | `200 {"setup_available": boolean}`. |
| `POST /api/account/change-password` | Signed-in account | `current_password`, `new_password` (8–128 chars, different from current, password policy). | `200`; updates password, revokes all sessions, and expires the current cookie. |
| `GET /api/account/sessions` | Signed-in account | None | `200 {"sessions":[...],"limit":100}`. Returns only the caller's active sessions; omits tokens and token hashes and marks the current session. |
| `POST /api/account/revoke-session` | Signed-in account | `id` (session row ID). | `200`; revokes only a session belonging to the caller. Missing/foreign ID: `404`. |
| `POST /api/account/revoke-all` | Signed-in account | `current_password`. | `200`; revokes every session for that account. Incorrect password: `403`. |
| `POST /api/account/reauth` | Signed-in account | `password`; optional `otp` when MFA is enabled. | `200`; rotates the current session and confirms identity for five minutes. Password/MFA/session mismatch is rejected. |
| `POST /api/account/mfa` | Signed-in Customer or privileged account where supported | `action` (`setup`, `enable`, `disable`), `password`; `code` for enable/disable. | `200`; setup returns an authenticator secret/URI, enable returns one-use recovery codes, and disable revokes sessions. Customer MFA is optional. |
| `POST /api/admin-mfa/setup`, `/enable`, `/disable` | Admin | `password`; enable/disable also use `code`. | Setup returns a TOTP secret and `otpauth` URI. Enable returns one-time recovery codes and revokes sessions. Disable requires a current authenticator/recovery code and revokes sessions. |
| `POST /api/team/mfa`, `/api/seller-staff/mfa` | Employee or store staff | `action` and MFA fields required by the MFA handler (`password`, `code` as applicable). | Delegates to MFA setup/enable/disable; the account owner and supported action are checked. |
| `POST /api/account/reset-request` | Public | `email` (3–254 chars). | `200` generic response whether or not an eligible customer/seller account exists. Records at most one pending request per account; email delivery is **Not Connected**. |
| `GET /api/account/recovery-requests` | Primary admin | Optional `page` (1–10,000). | `200 {"requests":[...],"page":...,"delivery":"Not Connected..."}`; 50 records/page. |
| `POST /api/account/reset-issue` | Primary admin | `request_id`, `current_password`, `identity_verified:true`. | `200` returns a single-use token and expiry for private, verified delivery. No email is sent. |
| `POST /api/account/reset` | Public | `token` (32–128 chars), `new_password` (8–128 chars and password policy). | `200`; consumes the token and revokes every session for that account. Tokens expire after 15 minutes and cannot be reused. |

Sign-in attempts are rate-limited per IP and email; recovery has persistent
per-IP/account limits. Do not retry `429` responses until the indicated waiting
period has elapsed.

## Public catalog, discovery, reviews, and wishlist

| Method and path | Access | Query/body | Response and behavior |
|---|---|---|---|
| `GET /api/version` | Public | None | `200` version metadata; states customer sign-in and seller-registration behavior. |
| `GET /api/catalog` | Public | Optional `q`, `min`, `max`, `page`, `sort`, `stock`, `brand`, `color`, `size`, `cat`, and `reset`; exact constraints below. | `200` JSON with server-rendered listing `html`, `canonical`, and `robots`; it is not a product JSON list. |
| `GET /api/products` | Public | None | `200 {"products":[...]}`; approved products, newest first, bounded to 1,000. |
| `GET /api/product?id={product_id}` | Public | Required integer `id`. | `200 {"product":...}` with approved product, store, images, and variants; an unknown/unapproved product is `{"product":null}`. Invalid ID: `400`. |
| `GET /api/chatbot/business-info` | Public | None | `200 {"owner":...,"about_url":...}` from verified About content. Returns `503` if verified owner content is unavailable. |
| `GET /api/chatbot/catalog?q={term}&product_id={id}&browse={true}&limit={n}` | Public | Supply a search `q` (trimmed to 100 chars), positive `product_id`, or `browse=true` to list approved products; `limit` defaults to 5 and must be 1–10. | `200 {"products":[...],"alternatives":[...]}`; only approved catalog content. Invalid request: `400`. |
| `GET /api/business/storefront?id={store_id}` | Public | Required `id`; optional `page` (clamped to 1–100,000), `q` (100 chars), `category` (90 chars), `sort` (`new`, `low`, `high`). | `200` with store, up to 24 approved products/page, totals/categories, and public reviews. Missing/unavailable store: `404`. |
| `GET /api/reviews?type={product\|seller}&id={id}` | Public | `type` defaults to `product`; positive target `id`. | `200` reviews, count, average, and `can_delete` for the current signed-in author/Admin. Invalid or missing target is an error. |
| `POST /api/reviews/save` | Customer | `target_type` (`product` or `seller`), `target_id`, `rating` (1–5), `body` (5–2,000 chars). | `200`; requires a delivered purchase of the target. Creates/updates the caller's review and audits it. |
| `POST /api/reviews/delete` | Review author or Admin | `review_id`. | `200`; soft-deletes the review. Removed reviews cannot be republished. |
| `GET /api/wishlist/status?ids={comma-separated-ids}` | Public | 1–100 positive numeric product IDs. | `200 {"role":...,"saved_ids":[...]}`; unauthenticated/non-customer users receive no saved IDs. |
| `GET /api/wishlist` | Customer | None | `200 {"products":[...]}`; only caller's saved, approved products. |
| `POST /api/wishlist/toggle` | Customer | `product_id` (positive integer). | `200 {"saved":boolean}`; toggles an approved product. |
| `POST /api/wishlist/save` | Customer | `product_id`, `saved` (boolean). | `200 {"saved":boolean}`; explicit-state, retry-safe set/unset. |
| `GET /api/discovery/config` | Admin or SEO-authorized employee | None | `200` current title/description template. |
| `POST /api/discovery/config` | Admin or SEO-authorized employee | `title` (plain text, max 200), `description` (plain text, max 400). | `200`; saves the global discovery template and writes an audit event. |
| `GET /api/discovery/product?id={id}` | Seller (own product), Admin, or mapped staff | Positive product ID. | `200` metadata preview, URL, brand/slug, and image alt values. Wrong-store or missing product: `404`. |
| `POST /api/discovery/product` | Seller (own product), Admin, or mapped staff | `product_id`; optional `brand`, `slug`, `alts` (array, max 8; each has owned `image_id` and plain-text `alt`, max 180). | `200` refreshed preview. Saves discovery metadata and image alts; product returns to pending moderation. |

`GET /api/catalog` rejects duplicate or unknown query keys. `q` is trimmed and
limited to 100 characters; `min` and `max` are BDT amounts (0–10,000,000,000,
at most two decimal places) and must be ordered; `page` is 1–100,000; `sort` is
`new`, `low`, or `high`. `brand`, `color`, `size`, and `cat` are each limited
to 100 characters. `cat` must exactly match a visible category and includes its
descendants; color/size match active variants; brand matches discovery
metadata. `stock=1`, `stock=on`, and `stock=true` enable the in-stock filter.
Any non-empty `reset` value clears the other filters. Invalid filters return
`400`; an out-of-range page returns `404`.

## Cart, checkout, orders, and invoices

| Method and path | Access | Request | Response and side effects |
|---|---|---|---|
| `POST /api/cart/quote` | Customer | `items`: 1–30 objects, each with integer `id`, `quantity` 1–20, optional positive integer `variant_id`; optional `delivery_zone` (`dhaka` or `outside`) and `coupon_code`. Duplicate product/variant pairs are invalid. | `200` itemized quote with `subtotal_paisa`, `shipping_paisa`, `discount_paisa`, `total_paisa`, normalized `coupon_code`, and zone. Read-only; verifies approved product/variant, current stock and coupon limits. |
| `POST /api/orders/place` | Customer | Same `items`; required `request_key` (16–100 `[A-Za-z0-9_-]` chars), `delivery_confirmed:true`, `customer_name` (2–100), `phone` (`+` optional, 10–15 digits), `delivery_address` (10–400), `delivery_zone`, `payment_method:"cod"`, and optional `coupon_code`. | First placement: `201` with order ID, subtotal, shipping, discount and total. Repeating the same key and normalized payload returns `200` with `already_placed:true`; reusing it for different details returns `409`. Decrements stock atomically, records status/sales, snapshots prices and records coupon redemption once. |
| `GET /api/customer/cart` | Customer | None | `200 {"items":[...],"revision":n,"updated_at":unix}`. Returns the caller's server-synchronized cart. |
| `POST /api/customer/cart` | Customer | `items`: 0–30 objects containing positive `id`, quantity `1–20`, and optional positive `variant_id`; duplicate variants are rejected. | `200 {"items":[...],"revision":n}`. Replaces the caller's synchronized cart and increments its revision. |
| `POST /api/coupons/validate` | Customer | `code` (4–40 alphanumeric characters), `subtotal_paisa` non-negative integer. | `200` with `valid`, normalized `code`, and `discount_paisa`, or `400` for expiry, minimum, or usage limits. |
| `GET /api/orders` | Signed-in Customer, Seller, Admin; staff requires `orders_read` | None | `200 {"orders":[...]}`. Customer receives own orders; seller gets own-store line items; Admin and authorized order staff get a bounded cross-store view. |
| `GET /api/orders/history?item_id={id}` | Customer who owns item, owning Seller, Admin, or authorized order staff | Required positive item ID. | `200 {"history":[...],"shipments":[...]}`; unauthorized IDs are denied. |
| `POST /api/orders/cancel` | Customer who owns item | `item_id` integer. | `200`; only placed/processing items can be cancelled. Stock is restored and order totals/status recalculated. Otherwise `404`/`409`. |
| `POST /api/orders/item-status` | Owning Seller, Admin, or mapped order staff | `item_id`, `status` (`processing`, `shipped`, `delivered`, `cancelled`). | `200`; only the defined forward transitions are accepted. Cancellation restores stock; status history is recorded. Invalid transition: `409`. |
| `POST /api/orders/tracking` | Owning Seller, Admin, or mapped order staff | `item_id`; optional `courier_name` and `tracking_number` (each max 100; a number requires a courier). | `200`; only shipped/delivered items accept tracking. Stores current tracking and shipment history. |
| `GET /api/invoice?order_id={id}&format={pdf\|png}` | Owning Customer, Seller (store-scoped copy), Admin, or authorized orders-read staff | Positive `order_id`; format defaults to `pdf`. | `200` downloadable private PDF/PNG; seller copy contains only that seller's items and excludes shared order shipping. Recent reauthentication required. Missing render dependencies: `503`. |
| `GET /api/customer/profile` | Customer | None | `200 {"profile":{...}}` with name, email, phone, delivery address and zone. |
| `POST /api/customer/profile` | Customer | `fullname` (2–100), optional `phone` (10–15 digits with optional `+`), `delivery_address` (max 400), `delivery_zone` (`dhaka` or `outside`). | `200`; updates caller's profile. |
| `GET /api/personalization` | Customer | None | `200 {"enabled":boolean,"searches":[...]}`; latest 30 searches. |
| `POST /api/personalization/enable` | Customer | `enabled` (only boolean `true` enables). | `200 {"enabled":boolean}`. |
| `POST /api/personalization/clear` | Customer | Empty or ignored JSON object. | `200`; deletes caller's saved searches/interests. |
| `POST /api/personalization/event` | Customer | When enabled: `kind:"search"` with 2–100-char `term`, or `kind:"view"` with integer `product_id`. | `200 {"saved":boolean}`; stores bounded first-party interests only when the user opted in. |

Checkout accepts **Cash on Delivery only**. Shipping is configured per delivery
zone; this prototype does not authorize or capture an online payment. Quote and
place revalidate inventory server-side; clients must treat quote values as
estimates until order placement succeeds.

## Seller catalog and Admin moderation

| Method and path | Access | Request/query | Response and important behavior |
|---|---|---|---|
| `GET /api/seller/products` | Approved Seller or product-read staff | None | `200 {"products":[...]}` for the caller's store (max 1,000). |
| `GET /api/seller/product-options?id={id}` | Seller/product-read staff, own product | Product ID. | `200` product, images, variants; wrong store/missing product is denied. |
| `GET /api/seller/categories` | Seller/product-read staff | None | `200 {"categories":[...]}` of visible categories. |
| `GET /api/seller/category-requests` | Seller/product-read staff | None | `200 {"requests":[...]}` for the caller's seller account (max 100). |
| `POST /api/seller/category-request` | Seller/product-manage staff | `name` (3–70 chars), `parent_id` (visible top-level category). | `200` request ID; duplicate/existing pending request returns `409`. |
| `POST /api/seller/product-create` | Approved Seller/product-manage staff | `name` (3–120), `category` (2–80), `description` (10–1,000), optional `short_description` (max 200), `price_paisa` (positive, bounded), `stock` (0–1,000,000). | `201` with product ID/code. Product is pending Admin review. |
| `POST /api/seller/product-edit` | Seller/product-manage staff, own product | `product_id`, same product fields as create. | `200`; returns edited product to pending review. Variant-managed stock is derived from active variants. |
| `POST /api/seller/product-delete` | Seller/product-manage staff, own product | `product_id`. | `200`; soft-removes from public listing while retaining moderation/history. |
| `POST /api/seller/product-image` | Seller/product-manage staff, own product | `product_id`, `image_base64` (decoded image accepted by image validator). | `200` with image name; changes primary image and returns product to pending review. |
| `POST /api/seller/product-gallery` | Seller/product-manage staff, own product | `product_id`, `action` (`upload`, `delete`, `primary`, `position`, `reorder`); action-specific `image_base64`, `image_id`, `position` (0–100), or complete `image_ids` order. | `200`; max 8 images. Changes require Admin review; invalid ownership/order/action returns `400`/`404`/`409`. |
| `POST /api/seller/product-variants` | Seller/product-manage staff, own product | `product_id`; for save, `variants` array of 1–30 objects with unique `sku` (1–40), at least one of `size`/`color`/`model` (each max 60), `price_paisa` (positive, bounded), `stock` (0–1,000,000). For delete, `action:"delete"` and `variant_id`. | `200`; save requeues product for Admin review. Delete deactivates the variant and sets stock to zero, retaining order history. |
| `GET /api/seller-status` | Signed-in seller/pending account | None | `200` application/account status for current user. |
| `GET /api/seller/store` | Approved Seller | None | `200 {"store":...}` for the caller's store. |
| `POST /api/seller/store` | Seller | Proposed `name` (2–100), `category` (2–90), `about` (10–500), and `reason` (10–500). | `200` with request ID; store identity changes remain unapplied until review. |
| `GET /api/admin/products` | Admin or products-read staff | None | `200 {"products":[...]}` moderation queue, max 100. |
| `POST /api/admin/product-review` | Admin or products-manage staff | `product_id`, `decision` (`approved` or `rejected`); rejection requires `reason` (at least 5 chars, max 500). | `200`; only pending products can be reviewed; stale/nonpending item: `409`. |
| `GET /api/admin/applications` | Admin or sellers-read staff | None | `200 {"applications":[...]}`, max 100. |
| `POST /api/admin/review` | Admin or sellers-manage staff | `application_id`, `decision` (`approved` or `rejected`). | `200`; approval promotes the eligible applicant and creates their store. Already-reviewed/ineligible application: `409`. |
| `GET /api/admin/sellers` | Admin or sellers-read staff | None | `200 {"sellers":[...]}`, max 200. |
| `GET /api/admin/category-requests` | Admin | None | `200 {"requests":[...]}`, max 200. |
| `POST /api/admin/category-request-review` | Admin | `id`, `decision` (`approve` or `reject`). | `200`; approval creates the category. Only a pending request can be reviewed. |
| `GET /api/admin/categories` | Admin | None | `200 {"categories":[...]}`. |
| `POST /api/admin/categories/save` | Admin | Optional `id` (0 creates), `name` (2–80), `description` (max 250), `icon` (max 8), `position` (0–9,999), `visible` (0/1), optional `parent_id`, optional `image_base64`. | `200`; validates parent and uniqueness. Conflicting name: `409`; missing update target: `404`. |
| `POST /api/admin/categories/delete` | Admin | `id`. | `200`; refuses deletion where category has products or children (`409`). |
| `GET /api/admin/banners` | Admin | None | `200 {"banners":[...]}`. |
| `POST /api/admin/banners/save` | Admin | Optional `id`; `title` (2–120), `description` (max 500), `button_label` (1–40), safe local `button_url`, `position` (0–9,999), `visible` (0/1), optional `image_base64`. | `200`; at most 8 visible banners. |
| `POST /api/admin/banners/delete` | Admin | `id`. | `200`; missing banner: `404`. |
| `GET /api/admin/website-settings` | Admin | None | `200 {"settings":{...}}`. |
| `POST /api/admin/website-settings` | Admin | JSON object containing one or more existing setting keys; values must be strings. Supported keys and constraints are listed below. | `200` updated settings; unknown keys, invalid values, or empty updates are `400`. |
| `GET /api/admin/website-products` | Admin | None | `200 {"products":[...]}` approved website products, max 200. |
| `GET /api/admin/support/users?q={term}&role={role}` | Primary Admin | Optional `q` (max 80) and role (`customer`, `seller`, `seller_pending`, `admin`, or empty). | `200 {"users":[...]}` with active-session expiry and order counts, max 100. Employees are not included. |
| `GET /api/admin/support/audit` | Primary Admin | None | `200 {"events":[...]}` latest 100 local audit events. |
| `GET /api/admin/backup` | Admin, with recent reauthentication | None | `200` ZIP attachment containing an online SQLite backup and eligible public images; private files are not included. Setup-key inclusion follows the local setup-file state. |
| `GET /api/seller/inventory.csv` | Seller, recent reauthentication | None | `200` UTF-8 CSV attachment, max 10,000 products. Spreadsheet formula-leading cells are escaped. |

Website-setting keys returned by `GET /api/admin/website-settings` are
`hero_title`, `hero_description`, `announcement`, `featured_title`,
`recommendation_title`, `homepage_meta_title`, `homepage_meta_description`,
`show_featured`, `show_categories`, `show_recommendations`,
`featured_product_ids`, `hidden_categories`, `category_order`,
`category_section_title`, `hero_button_text`, `flash_product_ids`,
`flash_discount_percent`, `flash_start_utc`, `flash_end_utc`,
`shipping_dhaka_paisa`, and `shipping_outside_paisa`. All values are strings;
text is limited to 250 characters except `hero_description` (500). The three
`show_*` values are `0` or `1`; shipping amounts are 0–500,000 paisa.
`featured_product_ids` and `flash_product_ids` are comma-separated IDs of
approved products (at most 12); featured IDs may repeat, while flash IDs must
be unique. `flash_discount_percent` is an integer from 0 to 90. When either
flash timestamp is supplied, both must be timezone-aware ISO timestamps and
the end must follow the start; a positive discount with selected products
requires both timestamps. `category_order` accepts at most 100 unique
comma-separated names.

### Store identity changes

| Method and path | Access | Request/query | Result |
|---|---|---|---|
| `GET /api/store-changes` | Seller (own requests), store-review employee, or Admin | Optional `page`, `status`, `q`; `summary=1` returns a pending count. | `200` scoped request page (50/page) or `{"pending":n}`. |
| `POST /api/store-changes` and `POST /api/store-changes/review` | Admin or store-review employee | `request_id`, `decision` (`approved` or `rejected`); optional `note` (rejection requires 5–500 chars). | Both paths currently reach the review handler and return `200`; the UI uses `/review`. Stale/nonpending requests return `409`. Approval applies the proposal only if the underlying store has not changed. |
| `POST /api/store-changes/withdraw` | Requesting Seller | `request_id`. | `200`; marks the seller's pending request withdrawn. |

## Chat, support tickets, and inquiry reporting

| Method and path | Access | Query/body | Response and side effects |
|---|---|---|---|
| `GET /api/chat/stores` | Customer | None | `200 {"stores":[...]}`, max 300. |
| `GET /api/chat/conversations` | Signed-in customer, seller, or admin | None | `200 {"conversations":[...]}`; filtered using existing chat access rules. |
| `GET /api/chat/messages?conversation_id={id}` | Conversation participant under existing chat rules | Required conversation ID. | `200 {"messages":[...]}`, latest 100 in chronological order. |
| `POST /api/chat/start` | Customer | `kind` (`seller` or `support`); seller chat also requires integer `store_id`. | `200 {"conversation_id":...}`; reuses an existing matching customer/store conversation. |
| `POST /api/chat/send` | Authorized chat participant | `conversation_id` integer; `body` (1–2,000 non-whitespace chars). | `201 {"message":"Sent","message_id":...}`; stores message and updates inquiry activity. |
| `POST /api/chat/handoff` | Customer | `summary` (max 3,500 chars), `chat_session_id` and `handoff_key` (UUIDs); optional `product_id` or `order_item_id` (positive integer; mutually exclusive). | `200` with inquiry/conversation IDs, recipient, subject and message ID. Identity is session-derived. Product/order context is verified; contact-like data is scrubbed and summary is capped. Same customer + key + same request is idempotent; changed payload with reused key is `409`. General handoff routes to Admin; product/order handoff routes to that product's Seller. |
| `GET /api/experience/inbox` | Customer, Seller, Admin; support staff where mapped | None | `200 {"conversations":[...]}`; customers see their own tickets/chats, sellers see their store chats and owned tickets, and Admin sees support tickets/support-kind chats. |
| `GET /api/experience/unread` | Customer, Seller, Admin; support staff where mapped | None | `200 {"unread":n}` for the caller's permitted conversations. |
| `GET /api/experience/messages?kind={ticket\|chat}&id={id}&before={message_id}` | Authorized conversation participant | `kind` defaults to `ticket`; `id` required; `before` defaults to max cursor. | `200` messages (up to 100), conversation metadata, and `older_before` cursor. |
| `POST /api/experience/read` | Authorized conversation participant | `kind`, conversation `id`, `last_id` (nonnegative, not beyond history). | `200`; advances caller's read position monotonically. |
| `GET /api/experience/inquiries` | Admin or Seller; support-enabled staff where authorized | Optional `store`, `status` (`new`, `in_progress`, `resolved`), `q` (100 chars), `page` (1–100,000), `limit` (1–100). `id` selects detail. | List: `200` with viewer role, scoped inquiry rows, totals/pages. Detail: `200` inquiry and handoff-summary message. Seller sees only own product/order inquiries; general inquiries are Admin-only. Out-of-scope detail is `404`. |
| `POST /api/experience/inquiry-status` | Admin, Seller, or support-enabled staff within scope | `inquiry_id`, `status` (`new`, `in_progress`, `resolved`). | `200` updated ID/status/timestamp. Repeating the current status is safe and does not create another state change. |
| `GET /api/tickets` | Customer, Seller, Admin; staff requires support permission | None | `200 {"tickets":[...]}`; customers/sellers see their own tickets, while Admin and support-enabled staff see all. Messages are bounded to 100/ticket. |
| `POST /api/tickets/create` | Customer or Seller | `kind` (`support`, `refund`, `dispute`), `subject` (5–140), `body` (10–4,000); refund/dispute also require caller-owned `item_id`. | `200` saved; refund requires a delivered item. Tickets are stored locally. |
| `POST /api/tickets/reply` | Ticket owner or Admin/support staff | `ticket_id`, `body` (1–4,000). | `200`; closed tickets cannot be replied to. |
| `POST /api/tickets/status` | Admin | `ticket_id`, allowed `status` transition; refund resolution may require `reference`. | `200` or `202` when a separate financial approval is pending. Writes ticket/financial state only after validation and required approval. |
| `POST /api/pro/triage` | Admin | `ticket_id`, `priority` (`low`, `normal`, `high`, `urgent`), optional valid `agent_id`. | `200`; assigns local triage metadata, not an external ticketing provider. |

Chatbot AI conversations remain in the chatbot service. Marketplace handoff
stores only a minimized summary and an opaque UUID reference; it does not merge
chatbot credentials, transcripts, or databases. Anonymous AI chat is separate
from signed-in human handoff.

## Customer experience and notifications

| Method and path | Access | Request/query | Result |
|---|---|---|---|
| `GET /api/experience/profile` | Customer | None | `200` customer profile/media, addresses, undeleted reviews, and order/wishlist counts. |
| `POST /api/experience/media` | Customer | `kind` (`avatar` or `cover`), `image_base64`; optional `expected_image` for conflict detection. | `200`; decoded/re-encoded image, max 1 MB. Stale image state is `409`; invalid image is `400`. |
| `POST /api/experience/address` | Customer | Optional `id` to update; `label` (1–40), `recipient` (2–100), `phone` (10–15 digits with optional `+`), `address` (10–400), `zone` (`dhaka`/`outside`), optional `is_default` boolean. | `200`; max 20 addresses; first address defaults. Updating a default keeps it default and syncs checkout defaults. |
| `POST /api/experience/address-delete` | Customer | `id` belonging to caller. | `200`; if deleting the default, selects another address when available. |
| `GET /api/experience/orders` | Seller or Admin; staff requires orders-read | Optional `store`, `from`, `to` (`YYYY-MM-DD`), `status`, `q` (100), `page`. | `200` 20 order items/page, totals and summary, scoped to own seller store unless Admin. |
| `GET /api/experience/finance` | Seller or Admin; staff requires finance-read | Optional `store`, `from`, `to` (`YYYY-MM-DD`). | `200` summary and up to 500 entries; merchandise excludes shipping. Admin also receives store options. |
| `GET /api/experience/translations?product_id={id}` | Admin | Product ID. | `200 {"translations":[...]}`. |
| `POST /api/experience/translation` | Admin | `product_id`, `lang` (`en`, `bn`, `hi`, `ar`), `name` (1–120), `description` (1–4,000). | `200`; upserts product translation and records audit. |
| `GET /api/notifications` | Customer, Seller, Admin | None | `200` caller notifications (latest 100), unread count, preferences and watches. Feed is evaluated on open/refresh; no email/SMS is sent. |
| `POST /api/notifications/preferences` | Customer, Seller, Admin | Explicit booleans `product_alerts`, `marketing_opt_in`. | `200`; records consent history. Turning marketing off withdraws queued local drafts. |
| `POST /api/notifications/watch` | Customer | `product_id`, explicit boolean `enabled`. | `200`; enabling requires an approved wishlisted product. Max 100 watches. |
| `POST /api/notifications/read` | Customer, Seller, Admin | `id` notification ID. | `200`; marks only the caller's notification read. |

## Business, finance, and operational reports

| Method and path | Access | Query/body | Result and caveats |
|---|---|---|---|
| `GET /api/business/dashboard` | Seller or Admin; seller staff follows delegated scope | Optional `store` for Admin. | `200` product/order counts; Admin also sees seller and pending-application counts. |
| `GET /api/business/insights?days={7\|30\|90}` | Seller or Admin | `days` is 7, 30 (default), or 90; optional `store` for Admin. | `200` daily series, period and previous-period summaries, top products/categories, recent order summaries, pending-order count and up to five oldest pending-order summaries, approved low-stock product/variant rows (stock `<=5`), and available balance. Pending rows include order/date, active statuses, total item count/net merchandise amount, and pending item count/amount; customer contact details are not returned. Seller item counts and amounts are limited to that seller's store. Admin may scope to one store or the marketplace. Order-date windows use Bangladesh time and include both endpoints. Merchandise sales exclude shipping and cancelled items and deduct recorded refunds; average order value divides this net merchandise amount by non-cancelled orders. Collection/commission figures are posted ledger records, not transfers. Available balances are all-time. |
| `GET /api/business/overview` | Seller or Admin | Optional `store`, `from`, `to` (`YYYY-MM-DD`), `category`, `status`, `payment` (`due`, `paid`, `partial`). | `200` store/group/category counts, commission summaries and receipts. Seller is restricted to own store. Order-date filters use Bangladesh date; commission/receipt figures are all-time. |
| `GET /api/business/notices` | Seller or Admin | None | `200 {"notices":[...]}`; sellers see notices addressed to their store; Admin sees recipient/read counts. |
| `POST /api/business/notice` | Admin or notices-authorized employee | `title` (3–160), `body` (3–4,000), optional `reference` (max 120), and `stores:"all"` or 1–1,000 store IDs. | `200`; creates in-site seller notice and recipient rows. No external message is sent. |
| `POST /api/business/notice-read` | Seller | `notice_id`. | `200`; marks only the caller store's recipient row read. |
| `POST /api/business/branding` | Seller (own store) or Admin with selected scope | `store_id` when Admin; `kind` (`avatar` or `banner`); `image_base64`; optional `expected_image`. | `200`; valid image under 1 MB, auditable replacement history. |
| `POST /api/business/profile-media` | Admin | `kind` (`avatar` or `cover`), `image_base64`; optional `expected_image`. | `200`; updates Admin profile media. |
| `POST /api/business/receipt` | Admin with recent reauthentication | `store_id`, positive `amount_paisa`, `payment_date` (`YYYY-MM-DD`, not future), `method` (2–60), `reference` (3–120), `request_key` (16–100). | `200`; records a manually received commission receipt; same key/same payload is idempotent, changed payload is `409`. This records an external payment reference; it does not transfer money. |
| `GET /api/business/statement?store={id}&page={n}&format={html\|pdf}` | Seller (own store) or Admin | Required store scope; page defaults to 1. `format=pdf` opts into PDF. | HTML statement by default; PDF attachment when requested. PDF requires recent reauthentication and optional invoice dependency. It is a commission statement, not a tax invoice. |
| `GET /api/finance` | Seller or Admin; finance-read staff | None | `200` balances, payouts, ledger entries, uncollected delivered items and fixed commission basis points. Seller sees only own store. |
| `POST /api/finance/rate` | Admin, recent reauthentication | `commission_bps` (0–5,000; implementation accepts only the fixed 500 basis points). | `200`; records fixed 5% commission setting. |
| `POST /api/finance/collect` | Admin or finance-manage staff, recent reauthentication | `item_id` delivered item, `reference` (3–120). | `200`; records COD collection in the local ledger, once per item. It does not collect money. |
| `POST /api/finance/payout-request` | Seller, recent reauthentication | `amount_paisa`; optional `request_key` (12–100 chars). | `200` payout ID; key retries are idempotent. Rejects insufficient balance or unsettled refund/dispute. No money is transferred. |
| `POST /api/finance/payout-status` | Admin or finance-manage staff, recent reauthentication | `payout_id`, `status` (`approved`, `rejected`, or `paid` according to current state); `reference` required for paid. | `200` or `202` if second-person approval is pending. Status transitions, available balance, and unsettled tickets are checked. |
| `GET /api/financial-approvals/policy` | Finance-manage or finance-approve permission | None. | `200` thresholds, revision and owner flag. |
| `POST /api/financial-approvals/policy` | Primary Admin | `revision`, `refund_threshold_paisa`, `payout_threshold_paisa` (100–10^12 each). | `200`; revision-checked policy update. Stale revision: `409`. |
| `GET /api/financial-approvals/requests?page={n}&status={pending\|approved\|rejected\|consumed}` | Finance-manage or finance-approve permission | Optional page/status; defaults to page 1/pending. | `200` 25/page; includes whether caller may review. |
| `POST /api/financial-approvals/review` | Finance-approve permission | `approval_id`, `revision`, `status` (`approved` or `rejected`), `reason` (10–500). | `200`; reviewer must differ from initiator. Approval does not execute the operation; the original requester must retry the unchanged operation. |
| `GET /api/pro/control` | Seller or Admin | Optional `store` for Admin. | `200` bounded low-stock, ticket and local backup/inspection observations. |
| `GET /api/pro/audit?q={term}&page={n}` | Admin | Optional `q` (max 100), page defaults to 1. | `200` up to 100 audit events/page. |
| `GET /api/pro/sessions` | Seller or Admin | None | `200` current user's session IDs and expiry only. |
| `POST /api/pro/session-revoke` | Seller or Admin | `id` belonging to current user. | `200`; revokes only caller's session. |
| `GET /api/pro/export?kind={orders\|receipts}&store={id}&from={date}&to={date}&status={status}&category={category}` | Seller or Admin; recent reauthentication | `kind` defaults to orders. Seller scope cannot be overridden. | `200` CSV attachment, max 10,000 rows, formula-safe cells. Invalid kind/filter is `400`. |
| `POST /api/pro/receipt-reverse` | Admin, recent reauthentication | `receipt_id`, `reason` (10–500). | `200`; adds an immutable reversal record. Duplicate or reserved-credit reversal is `409`. |
| `POST /api/pro/return-inspect` | Admin, recent reauthentication | `ticket_id`, `restock` boolean, `reason` (10–500). | `200`; requires an approved/resolved refund and can restock only the original product/variant. Inspection is one-time. |
| `GET /api/security/overview` | Primary Admin | None | `200` bounded local authentication/privileged-change/large-finance observations and backup-verification status. Email/SMS alerts are Not Connected; this is not remote monitoring. |

All finance values are local ledger/status records. Commission receipt references
represent payments made outside the app; collection, payout request, payout
approval, and “paid” state do not call a bank or payment provider.

## Staff, workspace, content, and marketing operations

| Method and path | Access | Request/query | Result |
|---|---|---|---|
| `GET /api/team/self` | Admin or employee | None | `200` user, employee permissions, permission labels, media, MFA and owner flags. |
| `GET /api/team/users?q={term}&page={n}` | Primary Admin | Optional search and page. | `200` up to 25 employees/page with role/permission definitions. |
| `GET /api/team/audit` | Primary Admin | None | `200` latest 100 team audit events. |
| `POST /api/team/create` | Primary Admin, recent reauthentication | `fullname`, valid `email`, policy-compliant temporary `password`; optional staff role, permission list, title, department. | `200` created employee/user ID; temporary-password change is required. |
| `POST /api/team/update` | Primary Admin, recent reauthentication | `user_id`, staff role/permissions; optional `title`, `department`, `active` boolean, `fullname`, `phone`. | `200`; revokes employee sessions and audits changes. |
| `POST /api/team/reset-password` | Primary Admin, recent reauthentication | `user_id`, policy-compliant `password` (8–128). | `200`; revokes sessions and requires password change. |
| `POST /api/team/revoke` | Primary Admin, recent reauthentication | `user_id`. | `200`; revokes employee sessions. |
| `POST /api/team/profile` | Employee | `fullname` (2–100), optional `phone` (7–15 digits with optional `+`). | `200`; updates employee's own profile. |
| `POST /api/team/media` | Employee | `kind` allowed by the media helper; `image_base64`, optional `expected_image`. | `200`; stores validated employee media and audit history. |
| `GET /api/seller-staff/self` | Seller or store staff | None | `200` caller/store/member context and role/permission labels. |
| `GET /api/seller-staff/list` | Store owner | None | `200` up to 20 store staff and latest 100 staff-history rows. |
| `POST /api/seller-staff/create` | Store owner, recent reauthentication | `fullname`, `email`, valid `staff_role`, optional permission array, policy-compliant `password`. | `200`; max 20 staff/store, password change required; credentials must be shared privately (email delivery is not connected). |
| `POST /api/seller-staff/update` | Store owner, recent reauthentication | `user_id`, `revision`, `staff_role`, permissions, `active` boolean, `fullname`. | `200`; revision-checked update revokes staff sessions. |
| `POST /api/seller-staff/profile` | Store staff | `fullname`; optional `image_base64`. | `200`; edits own profile. |
| `GET /api/workspace/overview` | Workspace user | None | `200` local records/catalog checks and configured integration statuses; only Admin sees collected-less-refunds totals. |
| `GET /api/workspace/records?kind={kind}&before={id}` | Workspace user allowed that record kind | Optional kind (defaults to task) and cursor. | `200` up to 100 records and next cursor. |
| `POST /api/workspace/save` | Workspace user allowed that record kind | `kind`, `title` (max 160), `details` (max 4,000), safe `url` (max 1,500), `status`; edits require `id` and `revision`. | `200`; create/update, history, and audit. Stale revision: `409`. |
| `GET /api/workspace/history` | Admin | None | `200` latest 100 changes. |
| `POST /api/workspace/rollback` | Admin | `history_id`. | `200`; restores an earlier record snapshot as a new revision. |
| `GET /api/workspace/products` | Admin/SEO workspace | None | `200` up to 100 products and SEO metadata. |
| `POST /api/workspace/product-seo` | Admin/SEO workspace | `product_id`, nonempty `title` (max 70), nonempty `description` (max 170). | `200`; saves metadata, history and audit. |
| `GET /api/workspace/roles` | Admin | None | `200 {"members":[...]}`. |
| `POST /api/workspace/roles` | Admin | `user_id`, role (`seo_specialist`, `marketing_manager`, or `remove`). | `200`; assigns/removes workspace role. Employee permissions are managed through Team. |
| `GET /api/workspace/tools/categories?q={term}&page={n}` | Admin/SEO workspace | Optional query (max 100), page. | `200` 50 categories/page with current SEO revision. |
| `GET /api/workspace/tools/category-history?category_id={id}` | Admin/SEO workspace | Category ID. | `200` up to 50 metadata history records. |
| `GET /api/workspace/tools/audits` | Admin/SEO workspace | None | `200` latest 30 bounded local audit jobs. |
| `GET /api/workspace/tools/content?page={n}` | Admin/SEO workspace | Optional page. | `200` 50 local content drafts/page. |
| `GET /api/workspace/tools/feed` | Admin/SEO workspace | None | `200` feed counts, page sizing, URL and Not Connected status. |
| `POST /api/workspace/tools/category-seo` | Admin/SEO workspace | `category_id`, expected `revision`, `title` (max 70), `description` (max 170). | `200`; revision-checked metadata/history update. |
| `POST /api/workspace/tools/category-rollback` | Primary Admin | `category_id`, `revision`, `history_id`. | `200`; revision-checked restoration. |
| `POST /api/workspace/tools/audit-start` | Admin/SEO workspace | Optional `after_id` (nonnegative integer, defaults to 0). | `200` queued job; only one audit may run at once (`409`). |
| `POST /api/workspace/tools/audit-cancel` | Primary Admin | `job_id`. | `200`; cancels/clears an active or stale job. |
| `POST /api/workspace/tools/publish` | Primary Admin | `record_id`, current `revision`. | `200`; publishes an 80+ character content snapshot; stale draft: `409`. Repeating matching publication is safe. |
| `POST /api/workspace/tools/unpublish` | Primary Admin | `record_id`, current `revision`. | `200`; hides the published snapshot; stale draft: `409`. Repeating an already-hidden snapshot is safe. |
| `GET /api/workspace/technical/jobs` | Admin/SEO workspace | None | `200` latest 20 fixed-local-path audit jobs. |
| `POST /api/workspace/technical/start` | Admin/SEO workspace | Empty JSON object. | `200` queued local audit; concurrent active job: `409`. |
| `POST /api/workspace/technical/cancel` | Primary Admin | `job_id`. | `200`; cancels an active audit. |
| `GET /api/workspace/editorial/ideas` | Admin/SEO workspace | None | `200` bounded local catalog/content ideas, not search-volume data. |
| `GET /api/workspace/editorial/links?page={n}` | Admin/SEO workspace | Optional page. | `200` 50 internal-link records/page. |
| `POST /api/workspace/editorial/propose` | Admin/SEO workspace | `article_id` (published article), `product_id` (available approved product), `label` (3–100). | `200` proposal ID; max 20 pending/approved links per article; duplicate: `409`. |
| `POST /api/workspace/editorial/review` | Primary Admin | `link_id`, `revision`, `status` (`approved`, `rejected`, `withdrawn`), `reason` (10–500). | `200`; only allowed pending/approved transitions; stale transition: `409`. |
| `GET /api/workspace/marketing-report?days={7\|30\|90}&page={n}` | Admin/marketing workspace | `days` defaults to 30; `page` defaults to 1. | `200` first-party campaign/event report; no external ad attribution or message delivery. |
| `GET /api/workspace/campaigns/list?page={n}` | Admin/marketing workspace | Optional page. | `200` 25 local campaign drafts/page; delivery is Not Connected. |
| `GET /api/workspace/campaigns/outbox?campaign_id={id}&page={n}` | Admin/marketing workspace | Campaign ID and optional page. | `200` 50 metadata rows/page; no email body is sent. |
| `GET /api/workspace/campaigns/download.eml?id={id}` | Admin/marketing workspace, recent reauthentication | Queued draft ID with current marketing consent. | `200` `.eml` local draft attachment marked unsent. Consent withdrawn/unavailable: `403`. |
| `POST /api/workspace/campaigns/save` | Admin/marketing workspace | `title`, templated `subject`/`body`, `segment` (`newsletter` or `cart_followup`), timezone-aware `scheduled_at`; edits require `id`/`revision`. | `200` saved draft; Admin approval is required. Draft updates withdraw old queued copies. |
| `POST /api/workspace/campaigns/approve` | Primary Admin, recent reauthentication | `campaign_id`, `revision`. | `200`; approves only an unchanged draft for local outbox preparation. No email sent. |
| `POST /api/workspace/campaigns/prepare` | Admin/marketing workspace | `campaign_id`, `after_user_id` (nonnegative integer). | `200` prepares local consent-filtered drafts. It does not deliver email. |
| `POST /api/marketing/consent` | Customer | `enabled` boolean. | `200`; records opt-in/out and consent history. Opt-out deletes derived analytics data. |
| `GET /api/marketing/consent` | Customer | None | `200` consent state and scope. |
| `POST /api/marketing/event` | Customer with analytics consent | `event` (`product_view`, `cart_view`, `checkout_view`, `catalogue_view`), `event_key` (16–100 chars), optional approved `product_id`, and optional UTM `source`/`medium`/`campaign` (each max 120). | `200`; deduplicates by event key, caps at 1,000 events/user/day (`429`), and records limited local analytics, not third-party tracking. |
| `POST /api/marketing/unsubscribe` | Public, valid one-time link token | `token` (provided by the local message link). | `200`; withdraws marketing consent and queued drafts. No email is sent by this application. |

Workspace and marketing routes are local authoring/reporting tools. External
search, analytics, email, campaign scheduling, and merchant-feed registration
are **Not Connected**.

## Private files, KYC, and account controls

| Method and path | Access | Request/query | Result |
|---|---|---|---|
| `GET /api/private-files/kyc-list?page={n}&status={...}` | Seller (own store) or Primary Admin | Optional page and status (`draft`, `pending`, `approved`, `rejected`). | `200` 25 cases/page; scanner is Not Connected. |
| `POST /api/private-files/kyc-open` | Seller | Empty JSON object. | `200 {"case_id":...}`; returns/creates the seller's current draft or pending case. |
| `POST /api/private-files/kyc-submit` | Seller, own draft | `case_id`, current `revision`, `reason` (10–500); requires at least one active attachment. | `200` pending case with next revision. |
| `POST /api/private-files/kyc-review` | Primary Admin, recent reauthentication | `case_id`, `revision`, `status` (`approved` or `rejected`), `reason` (10–500). | `200`; only pending cases can be reviewed; stale case: `409`. |
| `GET /api/private-files/list?kind={context}&reference_id={id}` | Authorized owner/participant or mapped support staff | Context kind/reference ID required. | `200` private file metadata and upload capability; no file bytes are returned. |
| `POST /api/private-files/upload` | Authorized uploader for the referenced support/KYC context | `kind`, `reference_id`, `image_base64`. | `200` file ID; image is decoded/re-encoded, encrypted, and stored privately. Only supported static images; max 10/context and 20 MB/user. File scanner is Not Connected. |
| `GET /api/private-files/download?id={id}` | Context-authorized participant/staff; recent reauthentication | File ID. | `200` private WebP attachment; `404` if unavailable; `503` if private media key/authentication is unavailable. |
| `POST /api/private-files/delete` | Original uploader, context still writable | `file_id`. | `200`; marks attachment deleted and removes the private file. |
| `GET /api/admin/accounts?q={term}&role={role}&page={n}` | Primary Admin | Optional term (max 100), role (`customer`, `seller`, `seller_pending`), page. | `200` 50/page with account state and revision; employees/Admins are excluded. |
| `POST /api/admin/accounts/state` | Primary Admin, recent reauthentication | `user_id`, expected `revision`, explicit `active` boolean, `reason` (10–500). | `200` with next revision; revokes account and store-staff sessions. Account data/history are retained. Stale revision: `409`. |

Private upload/download routes are distinct from public `/uploads/{image}`.
Never put private file contents, storage names, encryption keys, or recovery
tokens in API examples.

## Non-JSON routes and exclusions

These are deliberately not described as JSON API operations:

- `GET /healthz` is an operational health check returning `{"status":"ok",
  "version":...}` or `503`; it is not under `/api/`.
- `GET /api/invoice`, `/api/admin/backup`, `/api/seller/inventory.csv`,
  `/api/pro/export`, `/api/private-files/download`,
  `/api/workspace/campaigns/download.eml`, and
  `/api/business/statement` are included above as file/HTML responses, not JSON.
- `GET /merchant-feed.xml`, `/sitemap*.xml`, `/robots.txt`, `/journal.html`,
  `/journal/{id}/{slug}`, `/p/{id}/{slug}`, `/products.html`, `/product.html`,
  `/store.html`, `/category.html`, `/info.html`, `/uploads/{name}`, and static
  frontend assets are public pages, feeds, metadata, or media routes rather than
  API operations. They retain their own HTML/XML/binary response contracts.
- `/api/seller/bulk/template.xlsx` is a private Excel template download and is
  included with the bulk-product routes below. It is not JSON.

## Bulk seller product import

The base is `/api/seller/bulk/`; the action is the final path segment.

| Method and path | Access | Request | Result |
|---|---|---|---|
| `GET /api/seller/bulk/template.xlsx` | Seller | None | `200` blank XLSX template attachment. |
| `POST /api/seller/bulk/preview` | Seller | `format` (`csv` or `xlsx`), `file_base64` (base64 file bytes; decoded file 1–1,000,000 bytes). CSV must be UTF-8; XLSX must be a standard first-sheet workbook without formulas, macros, external links, or embedded objects. | `200 {"batch_id":...,"products":[...],"message":...}`. Preview creates no products; limit 10 previews/hour. |
| `POST /api/seller/bulk/commit` | Seller, same owner/store as preview | `batch_id`. | `200` imported product IDs/codes; creates new pending products only, never overwrites existing products. Preview expires after 30 minutes. Repeating a committed batch returns its stored result. |

The spreadsheet has a header row and 1–100 data rows. Required columns are
`name`, `category`, `description`, `price_bdt`, and `stock`; optional columns
are `product_key`, `short_description`, `sku`, `size`, `color`, `model`,
`variant_price_bdt`, `variant_stock`, and `brand`. Headers are
case-insensitive and must be unique. Each product requires a 3–120 character
name, visible 2–80 character category, 10–1,000 character description,
positive BDT price up to 100,000,000 with at most two decimals, and integer
stock from 0 to 1,000,000. Optional product key is at most 80 characters; a
shared key groups variant rows, which must agree on product details. Each
variant needs a 1–40 character SKU unique within that product, at least one
size/color/model value (each at most 60 characters), valid optional price and
stock, and there may be at most 30 variants per product. The preview response
contains normalized products with
`price_paisa`, `stock`, `brand`, and a `variants` array; it creates no products.
If a batch is expired, missing, belongs to another account/store, or references
a category that is no longer available, refresh the preview instead of
retrying the stale batch.

## Routes not exposed as operations

The seller-staff permission map contains legacy entries for
`/api/seller/product-image-action` and
`/api/seller/product-variant-delete`, but neither path is dispatched by the
current request handlers. They fall through to the unknown-endpoint response
and are not supported API operations. Use `/api/seller/product-gallery` and
`/api/seller/product-variants` instead.

## Source and test map

Primary request handling, authentication, cookies, origin checks, checkout, and
direct marketplace routes are in [`backend/server.py`](../../backend/server.py).
Modular handlers include:

- Identity and staff: `account_security.py`, `account_recovery.py`,
  `admin_mfa.py`, `team.py`, `seller_staff.py`, `account_control.py`.
- Catalog and seller operations: `discovery.py`, `bulk_products.py`,
  `store_governance.py`, `business.py`.
- Support/customer workflows: `experience.py`, `marketplace_services.py`,
  `notifications.py`, `private_files.py`.
- Finance and reporting: `financial_approvals.py`, `professional.py`.
- Workspace/content/marketing: `workspace_services.py`, `growth_tools.py`,
  `technical_seo.py`, `editorial_links.py`, `campaigns.py`,
  `marketing_local.py`.
 - Cart/coupon features: `account_security.py` owns server-synchronized customer
   carts; `coupons.py` owns coupon creation, validation, redemption and reporting.

Focused source-backed regressions include
[`tests/test_marketplace.py`](../../tests/test_marketplace.py),
[`tests/test_checkout.py`](../../tests/test_checkout.py),
[`tests/test_experience.py`](../../tests/test_experience.py),
[`tests/test_account_security.py`](../../tests/test_account_security.py),
[`tests/test_business.py`](../../tests/test_business.py),
[`tests/test_professional.py`](../../tests/test_professional.py),
[`tests/test_release.py`](../../tests/test_release.py), and the workspace,
private-file, notification, governance, and bulk-import tests in `tests/`.
