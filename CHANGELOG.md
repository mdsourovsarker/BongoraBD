# BongoraBD changelog

## V0.10.0 — Permissions, Safe Recovery and Marketplace Operations
- Deny pending sellers access to orders and privileged APIs; enforce object ownership.
- Validate update/restore ZIP paths, preserve protected data case-insensitively, capture
  consistent SQLite backups, lock the running project and roll back failed copies.
- Unify category visibility, show empty visible categories, apply catalog discounts,
  connect wishlist/reviews and remove overlapping dashboard shortcuts.
- Add verified-purchase product/store reviews, author/admin soft deletion and audit.
- Add private support/refund/dispute tickets, commission snapshots, immutable money
  entries and manual COD collection/payout references. No external transfers.
- Add HTTPS-origin configuration, secure cookies, auth throttling and a read-only
  readiness report. Independent production acceptance and external setup remain required.
- All implementation tests use synthetic data and temporary databases/project copies.

## V0.7.5 — Marketplace UI, Product Details and Opt-in Recommendations
- Homepage: compact new arrivals section (no fake discounts), dynamic categories, responsive multi-column Just For You cards. Approved products continue to load in initial HTML.
- Product details: responsive three-column layout, image + thumbnail (one existing uploaded image per product), actual price, stock, quantity, local-device demo cart buttons, seller/delivery information with clear placeholders, related products and product structured data.
- Seller/Admin dashboards: new dark-sidebar/light-content workspace style. Existing product moderation, seller approval, store editing and image upload functions retained. Orders and payments explicitly marked as not launched.
- Customer recommendation preferences: opt-in only; customer search and viewed-product categories stored in SQLite; user can turn off tracking or clear saved history. No tracking of anonymous visitors.
- SQLite additive migrations only; no existing tables or rows dropped.
- Security: server continues binding to localhost; prototype not ready for internet exposure.

## V0.7.4 — Dynamic homepage
- Approved seller products appear on homepage.

## V0.7.3 — Admin setup
- First admin setup and seller approval.

## V0.7.2 — Seller registration
- Seller registration without customer sign-in.

## V0.7.6 — Distinct Admin & Seller Workspaces (2026-10-25)
- Replaced Seller Dashboard with clean, premium, responsive, dedicated sidebar views: Overview, Add Product, Approved/Pending/Rejected Products, My Store and future Orders & Payments notice.
- Replaced Admin Dashboard with different navigation: Overview, Seller List, Pending Seller Applications, Approved/Pending/Rejected Products and future Orders & Payments notice.
- Added searchable product tables, live database summary counts, status badges, image thumbnails, and confirmation for moderation actions.
- Added admin-only `GET /api/admin/sellers` endpoint for approved store list.
- Added optional `products.rejection_reason` column via additive migration; rejected product reason visible to seller. Re-edits/image updates clear the reason and resubmit for approval.
- Existing account, product, upload and session data are not packaged or overwritten.
- Cart/checkout, order management, payout, analytics, multi-image gallery, and real chat are not implemented; no fake data is shown.

## V0.7.7 — Website Management & Product Card Spacing
- Added admin-only Website Management with persistent SQLite settings (additive migration).
- Editable homepage announcement, hero heading and description, featured and recommendation headings.
- Admin controls visibility of three homepage sections, hides selected categories and selects up to 12 approved featured products.
- Editable homepage SEO title/description; automatic OG metadata updated.
- Product cards now have consistent image-to-text and title-to-price spacing, including mobile.
- No demo payments, flash-sale discounts, shipping or order claims were added.

## V0.7.8 — Website Management: Category Layout Controls (first work batch)
- Admin Website Management now supports custom category display order, category section heading, and hero CTA button label.
- Category ordering is applied to real approved-product categories on the homepage; hidden category settings remain available.
- Existing product/customer/seller/auth flows preserved.
- Tested Python syntax, JS syntax, local server startup, homepage HTML, version API and admin-only settings endpoint.
- Remaining roadmap: real image banners and carousel, full category CRUD/images, timed flash sales/discounts, checkout/order system, shipping/payments, reviews, chat, payouts/refunds, production hardening.

## V0.7.9 — Timed Flash Sale
- Admin-configured real promotion windows and discount percentage for up to 12 approved products.
- Consistent sale prices on homepage, product details and Product JSON-LD.
- Reject invalid dates, percentages and unapproved product IDs.
- No order/payment integration yet.

## V0.8.0 — Cart, COD Checkout & Order Management
- Server-side quote and COD order creation with atomic stock updates.
- Customer order history, Seller-specific order management, Admin-wide order monitoring.
- Browser cart and mobile-responsive checkout pages.
- Shipping/payment/courier integrations are NOT implemented.

## V0.8.1 — Shipping + Customer Profile + Order Tracking
- COD checkout shipping fee, total, profile defaults, success notification, signup/login redirects.
- Customer profile and per-item order status/cancel with server-side shipped cancellation block.
- Flat demo delivery zones (Dhaka ৳60 / outside ৳120), no real courier integration.

## V0.8.2 — Shipping, Confirmation, Chat
- Admin shipping rate controls; checkout profile prefill and explicit confirmation; server-enforced confirmation.
- Customer–Seller and Customer–Support chat with authenticated persistent messages and polling.
- Courier name and tracking number entry for shipped/delivered items; customer tracking display.

## V0.8.4 — Customer Support Navigation
- Visible homepage and customer-page support shortcuts.
- Support deep-link auto-opens authenticated BongoraBD Support conversation.
- Clarified recovery of missing seller products requires original database backup.

## V0.8.8 — Advanced Product Studio
- 4-step responsive Product Studio with product edit, gallery, variants and preview.
- Product gallery: up to 8 uploaded photos, primary image, reorder and delete.
- Product variants: SKU, size, color, model, variant price, stock, active flags.
- Public product page: selectable gallery thumbnails and mandatory variant selection.
- Variant-aware cart, server-side quotes, COD orders, stock deduction and cancellation restoration.
- Low stock seller dashboard badge and safe additive SQLite migrations.
- Verified Python/JS syntax and local HTTP integration tests. Production readiness not claimed.
