# Permission matrix — 0.22.0

Primary Admin is the existing database `admin` role. There is no new Owner promotion API. Co-admin is an employee preset, never an alias that bypasses the allowlist. All controls below are server-side.

| Actor | Allowed scope | Explicit restrictions |
|---|---|---|
| Primary Admin | Marketplace review, team, finance, security, account suspension, recovery issuance, publication | Current password/recent authentication for sensitive writes; no ability to read passwords |
| Co-admin employee | Products/orders/sellers/store-change review/support/notices preset | No employee creation, role grants, security overview or primary-admin recovery; finance not in default preset |
| Seller | Own store/products/stock/order items/financial statement/support | Cannot publish own approval-required edits, change someone else's store, approve identity changes, alter ledger totals |
| Customer | Own profile/address/cart/orders/invoice/reviews/conversations/consent | Other users' records and staff APIs denied |
| SEO employee | SEO templates/product metadata/drafts/local audits/category SEO | No financial totals, receipts, KYC, team grants; final publication/rollback is primary Admin |
| Marketing employee | Manual campaigns/UTM/tasks and consented aggregate campaign outcomes | No account administration, payment ledger controls or private invoices |
| Support employee | Read/reply support conversations | No refund/payment decision or account/role grants; assignment managed by primary Admin |
| Finance employee | `finance_read`, optional owner-granted `finance_manage` | Only endpoint allowlist; cannot create staff or grant itself permissions |
| Suspended/inactive | Existing sessions revoked; checks repeated on requests | No access through stale cookies; suspended sellers excluded from public catalogue and checkout |

Custom permissions can be granted only by a primary Admin. Temporary employee passwords must be changed before operational access. Staff profile/MFA/session controls remain available for secure bootstrap. Role/suspension changes invalidate sessions. Sensitive GET downloads retain role/ownership checks but not every GET export requires a fresh password: see security risks.

0.22 additions:

| Actor | Additional scope | Denied |
|---|---|---|
| Seller store staff | Owner-created separate account; explicit catalogue/order/support permission; own profile/MFA/sessions | Store identity, owner team grants, finance, KYC, other stores; temporary password must be changed |
| Primary Admin | KYC review, financial thresholds, campaign/article/link final approval | Self-review of a threshold financial operation |
| Explicit finance_approve employee | Review another person's exact refund/payout request | Execute as original requester, edit thresholds, grant permissions |
| SEO/Marketing | Local technical/editorial tools/campaign drafts by explicit permission | KYC/financial totals or role grants; final approvals require primary Admin |

Large refund/payout operations default to BDT100,000 threshold; configure lower before pilot if appropriate. Separate reviewer is required at threshold, even for primary Admin. Store staff membership, owner suspension, factor requirement and permissions are checked again on requests. Customer/seller self-service privacy remains scoped to ownership. Primary Admin is the existing admin role, not a newly invented Owner account. Staff invitation is local credential creation; email invitation delivery is Not Connected.
