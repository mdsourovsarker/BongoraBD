# নিরাপত্তা অডিট — 0.22.0

৩০ অক্টোবর ২০২৬। Existing0.21 source থেকে0.22; original data-তে attack/test/order নয়। Disposable SQLite ও media, loopback HTTP/browser, local WSGI candidate-এ পরীক্ষা। Confirmed issue এবং deployment risk আলাদা। পূর্ণ penetration test/ASVS certification নয়।

Critical: এই bounded audit-এ নতুন confirmed Critical finding পাওয়া যায়নি; এ থেকে Critical vulnerability নেই—এমন সিদ্ধান্ত নয়।

২০২৬-১১-২৩ policy update: নতুন password-এর ন্যূনতম দৈর্ঘ্য ১২ থেকে ৮ অক্ষর
করা হয়েছে (সর্বোচ্চ ১২৮ অপরিবর্তিত); common/compromised-password blocklist
এখনও প্রয়োগ হয়। উপরের audit evidence ৩০ অক্টোবরের তৎকালীন ১২–১২৮ সীমার।

| Severity | ধরন / affected area | Fix ও evidence |
|---|---|---|
| High | Confirmed: recent reauthentication একই token রাখত | account_security.py random rotation, পুরোনো token delete, absolute expiry অপরিবর্তিত; actual HTTP replay test |
| High | Confirmed: session-এ inactivity deadline ছিল না | role-bound idle expiry; foreground activity; polling দিয়ে session বাঁচানো যায় না; expired POST/GET regression |
| High | Confirmed: বড় refund/payout-এ independent reviewer enforced ছিল না | financial_approvals.py authoritative amount/payload binding, two different actors, same-transaction consume, duplicate/stale/revoked-review checks |
| High | Confirmed during new-role integration: seller_staff enabled MFA signin path অসম্পূর্ণ | seller-signin factor verification added; no-factor401 and recovery-code login test |
| Medium | Confirmed: নতুন password-এ common/context guess blocklist ছিল না | offline SecLists10k sample+context matching,12–128 characters; valid special characters; পুরোনো password/login অক্ষত; full breach corpus নয় |
| Medium | Confirmed: duplicate signup account existence আলাদা response দিত | customer/seller valid duplicate registration generic201; existing row/hash overwrite নয়; HTTP regression; statistical timing study Not Tested |
| Medium | Confirmed: API authorization denial comprehensive central log ছিল না | post-transaction normalized route401/403 event, body/query/token omitted; actual denied request/redaction test |
| Medium | Confirmed: shared inbox global LIMIT আগে প্রয়োগে নিজের conversation হারাতে পারত | ownership/store/support WHERE আগে, পরে LIMIT; >200 synthetic conversations regression |
| Medium | Confirmed during final tests: old browser assertions async locale fetch শেষ হওয়ার আগেই value পড়ছিল | browser waits for actual chosen locale, then RTL/reload persistence checks; runtime network error fallback remains visible |
| Medium | New feature risk: private documents public media-তে রাখা যাবে না | separate backend/private, authenticated download/ownership, no-store, generated name, image-only decode/re-encode, quota, optional external-key AESGCM; malicious upload/tamper/IDOR/restore tests |
| Medium | New feature risk: spreadsheet archive/formula/mass assignment | bounded100 rows/1MB CSV/XLSX,5MB unzip, no formulas/macros/entities/external objects, preview snapshot, atomic owner-bound commit; actual HTTP tests |
| Medium | Risk: public images aggregate storage is local-instance scoped | 5 GiB hard cap includes originals, responsive renditions, retained/orphaned files; quota check is serialized with the SQLite write transaction; multi-instance shared-storage coordination is not implemented |
| Medium | Risk: style CSP unsafe-inline retained | script nonce+self, CSP/browser regressions; full inline-style removal not implemented |
| Medium | Risk: privileged MFA enforcement off by default | bootstrap/recovery/enrolment tested; owner must enable BONGORA_REQUIRE_STAFF_MFA=1 after enrolment |
| Medium | Risk: local HTTP/SQLite/operator trust | HTTPS-only Secure/HSTS host configuration pending; one writer; no multi-instance PostgreSQL backend; SQLite file operator can alter audit log |
| Medium | Risk: some authorized sensitive GET downloads have no fresh password step | ownership/RBAC/no-store checked; universal recent-auth export gate not implemented |
| Medium | Risk: private portable/legacy backups plaintext | private deliverable only; optional real AESGCM encrypted backup tested; external key/secure offsite copy needs owner setup |
| Low | Confirmed: unused legacy frontend files remained | six inactive files removed after route/reference review,13,563bytes; old updater orphans not deleted automatically |

SQL review: AST dynamic construction is a review candidate, not automatic SQLi. Values use bound parameters; query fragments/table/column/direction come from fixed server maps/schema-derived quoted identifiers. New modules' dynamic SQL reviewed: financial threshold column allowlist, private kind maps, bulk fixed insert columns, staff fixed id/user_id branch, inbox fixed WHERE plus placeholders. Existing actual login/search/report/ID SQL-like regressions retained. Password plaintext never used in SQL equality.

Files: PNG/JPEG/WebP only for new private attachments; MIME/file name not trusted, decode/re-encode before storage. PDF/Office/SVG/executable not accepted. Malware scanner Not Connected; no claimed clean-scan badge. Optional media key is32 random bytes in an absolute external file, mode600 onLinux; key absent means filesystem-protected plaintext. Encryption key is never bundled. Existing public product/profile images intentionally public.

Payments: only COD/manual recorded collections. No live gateway or bank proof. Unsupported gateway/webhook requests cannot mark paid; signed live-provider verification cannot be tested until legitimate provider selected/connected. Payment scripts/PCI duties need actual hosted gateway design; no PCI compliant claim.

Logging: normalized denial/auth/role/approval events, no API body/query/passwords; remote delivery/immutable audit store Not Connected. Existing audit history has no normal-user delete endpoint; filesystem owner remains trusted. Alerts observed locally, not emailed/SMSed.

Dependency advisory and signature scans are bounded evidence, not proof all vulnerabilities/secrets absent. No real credential or private customer field is printed in reports.

## Dependency advisory cadence — 18 November 2026

Run both checks monthly and before each release, against the complete verified
Python runtime pins and the full npm lockfile (including development tooling):

```text
python -m pip install pip-audit
python -m pip_audit -r requirements-verified-022.txt --format json
npm audit
```

The scanner is a local audit tool, not an application dependency. On
18 November 2026, `pip-audit 2.10.1` reported no known vulnerabilities in the
verified Python pins or their resolved dependencies, and `npm audit 11.20.0`
reported zero vulnerabilities in the lockfile. Results reflect the advisory
databases available at scan time; they are not a penetration test or a
guarantee that all vulnerabilities are absent.

## Follow-up hardening — 16 November 2026

Fresh five-minute identity confirmation is now required before these authenticated GET downloads: `/api/invoice`, `/api/pro/export`, `/api/private-files/download`, and `/api/workspace/campaigns/download.eml`. The existing account reauthentication flow rotates the session cookie; the browser intercepts these download links, prompts when needed, and retries the request. Existing role, ownership, and consent checks remain in place. Focused synthetic-backend and Playwright download regressions pass.

This follow-up does not establish a universal recent-authentication gate for every sensitive GET API or a complete security review.
