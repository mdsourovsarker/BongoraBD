# বাস্তব scope ও অবশিষ্ট সীমা — 0.22.0

এই package-এর local workflows এবং master brief-এর পূর্ণ enterprise wishlist এক বিষয় নয়। নিচে বাস্তব অবস্থাই দেওয়া হলো।

| অংশ | অবস্থা |
|---|---|
| Customer/seller/admin core | Registration/login, seller/product approval, variants/cart/COD/orders/status/cancel/return/review moderation, ownership, notices/support/unread, profile/address/media persistence: implemented এবং HTTP/browser regression |
| Store governance/team | Name/category change reason+pending approval/history; separate co-admin/SEO/Marketing/Support/Finance; seller delegated staff/catalogue/orders/support, temporary password, suspension: implemented/tested |
| Finance | 5% snapshot commission, collections/refunds/dues/manual receipts/reversals/payout requests/invoice PDF/PNG, scoped statement; independent threshold approval/idempotency: implemented/tested; bank verification Not Connected |
| KYC/private attachments | Image-only seller draft/submit/manual review/history; ticket/chat participation; authorized download/delete/quota; optional encryption; backup/restore tested. Government identity verification/malware scanning Not Connected |
| Bulk catalogue | CSV/XLSX template/preview/atomic new pending products+variants, batch expiry/idempotency: implemented/tested. Existing-product bulk overwrite deliberately unsupported |
| Security | See exact fixes, tests, ASVS map; no complete ASVS certification or universal penetration-test claim |
| UI/mobile/languages | Shared navbar/category dropdown/wishlist/PDP/profile/store/dashboard/order/support/finance checked; English default, Bangla/Hindi/Arabic RTL,720+ UI keys and lazy locale packs. User-authored names/content not auto-translated; unrecognized dynamic API messages can remain English; full linguistic review Not Tested |
| Local SEO | SSR essentials/meta/canonical/facets/noindex/schema/sitemap/feed/image optimization; published Journal/help; local bounded technical fetch audit; real catalogue keyword counts and product-link proposal/approval/lifecycle/history: implemented/tested |
| Marketing | UTM/consent/observed campaign attribution/tasks; campaign draft/primary approval/scheduled bounded local outbox/.eml/unsubscribe/retention command tested. No emails sent; abandoned-cart signals only consenting cart-page observations, not verified cart contents |
| Speed/source | Six retired files removed; non-English dictionaries fetched when selected; shared query indexes/pagination; loopback catalogue/browser benchmarks recorded. Minifying everything or removing live code is not a correctness goal |
| Data/deployment | Safe updater/backups/migration copies/restore/Gunicorn candidate verified locally; Linux service/Nginx/encryption templates prepared. Native Windows, live TLS, nginx -t, host firewall/remote recovery not executed here |

Not Connected: payment/email/SMS/Google Search Console/GA4/Merchant Center API/Ads/Meta/rank/backlink providers/Redis/CDN/object storage/external malware scanning/remote alert delivery. Local feed and .eml export work independently; they are not live connected integrations.

Genuine remaining engineering beyond this verified release: PostgreSQL application adapter/cutover and multi-instance write load; shared quota coordination across multiple app instances; remote immutable logs/alert transport; consistent recent authentication across sensitive GET APIs beyond invoice, CSV, private-file, and campaign-draft downloads; automatic competitor/backlink/ranking discovery; advanced multi-touch attribution; every one of27 SEO/marketing areas as independent enterprise-scale complete modules; full human translation/accessibility/penetration/load review. Public media has a local-instance 5 GiB hard cap; these are explicitly not hidden as merely missing API keys.
