# BongoraBD Feature Inventory

## Status Scale

- **Implemented**: present in source with tests or implementation evidence.
- **Partially Implemented**: source exists but external delivery or enterprise
  scope is incomplete.
- **Not Implemented**: no verified implementation in repository evidence.
- **Requires Verification**: source evidence exists but current runtime behavior
  was not rerun as part of this audit.

## Customer Features

| Feature | Status | Evidence |
|---|---|---|
| Signup/signin/signout/password/MFA | Implemented | account and session APIs, account-security tests |
| Product catalog/search/filter/sort | Implemented | public catalog API and Playwright/Python tests |
| Product detail, variants, reviews | Implemented | product and review routes |
| Server-synchronized cart and COD quote/place | Implemented | cart/order APIs and checkout tests |
| Wishlist | Implemented | wishlist API/pages and focused tests |
| Profile/address | Implemented | customer profile/address routes |
| Orders/history/cancel | Implemented | order APIs and status tests |
| Invoices PDF/PNG | Implemented locally | private reauthenticated download behavior |
| Support chat | Implemented | conversation/message routes |
| Personalization/consent | Implemented | opt-in preference APIs |
| Notifications | Implemented | notification pages/APIs |

## Vendor Features

| Feature | Status | Evidence |
|---|---|---|
| Seller registration/application | Implemented | public seller registration/Admin application review |
| Store/profile/settings | Implemented | seller store and governance routes |
| Product create/edit/delete/gallery/variants | Implemented | seller product APIs |
| Product approval lifecycle | Implemented | pending/approved/rejected moderation |
| Bulk product import | Implemented/partial external scope | CSV/XLSX preview/import with bounded tests |
| Category requests | Implemented | seller/admin category request APIs |
| Inventory/export | Implemented | seller inventory API/CSV |
| Orders/status/tracking/cancel handling | Implemented | seller-scoped order routes |
| Sales/finance/commission | Implemented | finance modules and invoice/statement routes |
| Payout requests/refunds | Implemented locally | approval and idempotency tests |
| Store staff delegation/MFA | Implemented | seller-staff routes/tests |
| KYC/private documents | Implemented locally | KYC/private-file workflow |

## Super Admin and Employee Features

| Feature | Status | Evidence |
|---|---|---|
| First-admin setup | Implemented locally | loopback setup API |
| Admin/customer/seller management | Implemented | account control/Admin APIs |
| Product/category application moderation | Implemented | moderation routes |
| Homepage banners and website settings | Implemented | admin content APIs |
| Team/employee permissions | Implemented | team modules and tests |
| Support inbox and audit | Implemented | support APIs |
| Finance approvals/policies | Implemented | financial approval routes |
| Security/audit events | Implemented | security center modules |
| SEO/marketing workspace | Implemented locally | growth/technical SEO modules |
| Full reporting dashboards | Implemented/Requires Verification | UI and role-scoped reports have browser tests |

## Catalog and Commerce

| Feature | Status |
|---|---|
| Category hierarchy | Implemented |
| Brands/discovery metadata | Implemented |
| Coupons | Implemented |
| COD checkout | Implemented |
| Online payment | Not Implemented |
| Shipping/courier provider | Partial; local tracking fields, external provider Not Connected |
| Stock reservations | Partial/atomic placement behavior implemented; no distributed reservation |
| Returns/inspection | Implemented locally |
| Tax calculation | Not Verified |
| Refund and payout ledger | Implemented locally |

## Integrations

| Integration | Status |
|---|---|
| Email delivery | Not Connected; local .eml/outbox |
| SMS | Not Connected |
| Payment gateway | Not Connected; COD only |
| Google Search Console | Not Connected |
| GA4 | Not Connected |
| Merchant Center API | Not Connected; local feed export |
| Redis/CDN/object storage | Not Connected |
| External malware scan | Not Connected |
| Remote alerts | Not Connected |

## Main Verified Feature Problem

The broad feature set is substantial, but feature completion is local-workflow
completion. External production integrations and distributed infrastructure
remain explicitly incomplete.
