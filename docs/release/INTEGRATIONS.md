# External integrations: all Not Connected

No live payment, courier, advertising, email, keyword-volume, ranking, backlink,
Search Console, GA4 or Merchant Center integration is enabled. Workspace planning
records and UTM links are functional without those services. There are no fake
traffic charts and no automatic email sends.

Owner setup requirements for a later implementation:
- Search Console: verified property, authorized OAuth/service account permissions.
- GA4: property, consent policy, authenticated reporting API and verified events.
- Merchant Center: verified domain/account, approved shipping/return policies,
  real variant-aware product identifiers and a tested feed implementation.
- Google Ads / Meta: business ownership, reviewed app permissions, OAuth/token
  storage, spending authorization and server-side conversion deduplication.
- Email: verified sender domain, SPF/DKIM/DMARC, authenticated provider, consent,
  unsubscribe/suppression processing, queue retries and delivery event verification.
- Rankings/backlinks: licensed provider credentials and documented measurement
  geography/device/date. Manual workspace observations are not provider data.
- Payment/courier: legitimate merchant account, sandbox credentials, signed
  webhooks, transaction reconciliation and failure/refund tests.

Store future credentials in host secrets, never workspace notes or frontend files.
This release exposes setup requirements only; it does not implement provider API
adapters or automatically connect when environment variables are supplied.
