# OWASP ASVS 5.0.0 evidence map — 0.22.0

Stable version verified 30 October 2026: https://asvs.owasp.org/ and https://github.com/OWASP/ASVS/releases/tag/v5.0.0 . Source reference is OWASP ASVS 5.0.0, CC BY-SA 4.0; requirement identifiers are exact; summaries below are original project-specific paraphrases. This is a scoped engineering map, not ASVS certification or an all-requirement pass. No L1/L2/L3 completion claimed.

| ASVS 5.0.0 IDs | Control | State | Evidence / limitation |
|---|---|---|---|
| V1.2.1, V1.2.2, V1.2.3 | Output/URL/JSON encoding | Covered subset | backend/server.py; growth_tools.py; test_discovery/test_completion content escaping |
| V1.2.4 | SQL parameter binding and fixed identifier sets | Covered subset | tests/test_hardening.py; tests/test_completion.py; source-022-final.json dynamic construction manual review |
| V1.2.10 | CSV formula prevention | Covered subset | tests/test_hardening.py export regression |
| V1.3.1 | Rich content sanitization | Alternative safe design | Plain text escaped; arbitrary seller HTML not rendered |
| V2.2.1, V2.3.1 | Input/business rules | Covered subset | HTTP integration input/stock/price/state tests; not every ASVS business control |
| V3.3.1, V3.3.2, V3.3.4 | Cookie flags | Conditional deployment | Secure when configured HTTPS; HttpOnly and SameSite; local HTTP lacks Secure |
| V3.4.1 | HSTS | Conditional deployment | One-day rollout on configured HTTPS; no live TLS test |
| V3.4.2, V3.4.3, V3.4.4, V3.4.5, V3.4.6 | Browser headers | Covered subset | 34-page nonce CSP browser; no wildcard credential CORS; style unsafe-inline retained |
| V3.4.7 | CSP reporting | Not implemented | Local browser violations tested, remote reporting not configured |
| V4.2.1, V4.2.2 | HTTP framing | Covered subset | WSGI bad header/body bounds and actual Gunicorn synthetic test; no full proxy chain test |
| V5.2.1, V5.2.2, V5.2.6, V5.3.1, V5.3.2 | Image upload boundaries | Covered subset | Image decoding/re-encode/pixel limit/type/signature/generated filename regression |
| V5.2.4 | Per-user total storage quota | Partial | Private owner20MB/context10 files enforced; public media has a serialized 5 GiB aggregate cap, but it is not per-user or coordinated across multiple app instances |
| V6.2.2, V6.2.3, V6.2.5, V6.2.6, V6.2.7, V6.2.8, V6.2.9 | Password handling | Covered subset | Current-password change; 128-char maximum; special-character and legacy-hash tests; browser password inputs/paste permitted |
| V6.2.4, V6.2.11, V6.2.12 | Common/context/breached password prevention | Covered bounded sample | password_policy.py + SecLists10k sample/license; existing weak accounts preserved; not a complete breach corpus |
| V6.3.1 | Authentication abuse | Covered subset | Persistent account/IP buckets; trusted-proxy spoof/restart tests |
| V6.3.3 | Mandatory MFA | Conditional deployment | Privileged TOTP bootstrap/recovery/enforcement available; customer MFA and universal enforcement not complete |
| V6.3.8 | Enumeration resistance | Covered subset / timing not tested | Generic customer/seller duplicate registration/login/recovery; legacy failed KDF padding; statistical timing study not executed |
| V7.2.1, V7.2.2, V7.2.3 | Server-verified random sessions | Covered subset | Random reference tokens stored hashed; actual auth/session tests |
| V7.2.4 | Rotation including reauthentication | Implemented/tested subset | Random token rotation, old token rejection and same absolute expiry HTTP test |
| V7.3.1 | Inactivity expiry | Implemented/tested subset | Role idle windows; polling not activity; expired sensitive POST rejected |
| V7.3.2, V7.4.1, V7.4.2, V7.4.3 | Expiry/revocation | Covered subset | Password reset/suspension/staff changes revoke; own session/all-device tests |
| V8.2.1, V8.2.2, V8.2.3, V8.3.1, V8.3.2 | Function/resource/field authorization | Covered subset | Deny-default employee allowlist; customer/seller IDOR, staff finance isolation, suspension regressions; PERMISSIONS.md |
| V11.4.2 | Password KDF | Implemented and tested | PBKDF2 SHA256 600k with random salt; verified legacy migration |
| V11.4.4 | Backup KDF | Implemented and tested | scrypt + AESGCM, tamper/wrong-key/restore tests |
| V13.3.1, V13.3.2, V13.3.4 | Secrets lifecycle | Partial / host required | Environment configuration/external private backup key; no managed vault or automatic rotation |
| V14.3.2 | Private cache policy | Covered subset | Private/API no-store; cache/header regression; live CDN not tested |
| V15.4.1, V15.4.2, V15.4.3 | Concurrency/atomic operations | Covered subset | Actual concurrent stock/coupon/order financial regression; single-worker 4-thread Gunicorn test |
| V16.3.1 | Auth events | Partial | Failed password/MFA and security observations; not all success/factor events centralized |
| V16.3.2 | Authorization failure logs | Covered API subset | Central normalized401/403 events after transaction, body/query/token omitted; redaction test |
| V16.4.1 | Log protection | Partial / host required | No application audit delete API; SQLite file admin can edit; external append-only store not connected |

0.22 evidence: tests/test_local_completion.py, reports/python-022-final.txt; private upload/ownership/encryption/two-person approval/storestaff/XLSX/campaign tests and actual browser workflows. ASVS5.0.0 stable rechecked on official website30October2026. IDs are requirement references, not an assertion every subclause passed. Historical021 evidence is not substituted for022 fresh tests.
