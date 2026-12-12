# BongoraBD Security Audit

## Scope and Boundary

This audit is repository-only. No security exploit, live login, credential test,
deployment change or Cloudflare configuration change was performed. The existing
project already has a detailed local security audit; this report summarizes
repository facts relevant to migration and does not claim penetration-test or
ASVS certification.

## Authentication

- Signed-in users receive a `bongora_session` cookie.
- Cookie attributes include HttpOnly and SameSite=Strict; HTTPS deployments add
  Secure. This behavior should be verified in the actual server and proxy.
- Role-specific session lifetimes exist for customer, seller, admin and staff.
- Server-side session and activity metadata are stored in SQLite.
- Passwords are hashed rather than stored in plaintext.
- Password policy and common-password/context checks exist.
- Customer, admin, employee and seller staff MFA flows exist; privileged
  enforcement may require environment configuration.
- Recent reauthentication rotates sessions and provides a short privileged window.

## Authorization

- Sellers and store staff are intended to be scoped to their own stores.
- Customers are intended to access only own profile, addresses, wishlist,
  orders and conversations.
- Employees require route-specific workspace roles/permissions.
- Primary-admin-only actions and financial independent-review rules exist.
- Normalized authorization-denial events are implemented.
- Universal sensitive GET reauthentication is not implemented.

## Input and API Security

- JSON request bodies are bounded.
- Database values use parameterized SQL with fixed allowlists for dynamic paths.
- Origin and local-host constraints exist for JSON writes.
- The API has custom validation for sizes, lengths, statuses and ownership.
- CSRF protection is primarily origin/SameSite/session based, not a general
  framework-level CSRF token system.
- The API only exposes custom GET/POST/HEAD methods.

## Session and Account Risks

- SQLite session state is local-instance scoped and needs D1/distributed design.
- Privileged MFA enforcement is documented as off unless enabled.
- Session cookie behavior must be tested behind any reverse proxy/Workers route.
- Recovery delivery is locally controlled and external email is not connected.
- Operator filesystem/database access remains trusted.

## File and Media Security

- Public images are stored locally in `backend/uploads`.
- Private files use a separate private-storage area and authenticated downloads.
- Private image uploads are image-only and re-encode/decode verified types.
- Public storage has a documented 5 GiB local-instance quota.
- Optional private-media encryption exists with an external key mechanism.
- Malware scanning is Not Connected.
- R2 migration must preserve private authorization and avoid predictable public URLs.

## Financial Security

- COD is the only implemented checkout payment method.
- Payment gateway and bank proof are Not Connected.
- Money uses integer paisa values.
- Commission, refund, payout and receipt logic includes idempotency and
  independent-review protections in local tests.
- Financial proof and live provider verification cannot be certified.

## Audit and Secret Management

- Security events and normalized auth/authorization records exist.
- API bodies and passwords are not intended to enter normalized denial logs.
- Remote immutable logging and alert delivery are Not Connected.
- Private setup key and encryption key files must not be committed or copied.
- Live `.env`/secret values must not be included in reports or migration exports.

## Existing Confirmed or Documented Risks

1. Local HTTP/SQLite/operator trust; live TLS and host hardening remain necessary.
2. Public media is local-instance scoped and not automatically shared.
3. Privileged MFA is not necessarily enforced by default.
4. No universal recent-authentication gate exists for every sensitive GET.
5. CSP retains some unsafe-inline behavior.
6. Remote immutable audit logs and alerts are absent.
7. Legacy backups/private packages may contain plaintext unless encryption is used.
8. One SQLite writer and local session state do not scale across distributed instances.

## Cloudflare Security Requirements

- Store secrets in Workers Secrets or environment bindings, never source.
- Implement explicit origin validation and CSRF defenses for mutations.
- Recreate role, ownership and store-scoping checks in every Worker route.
- Use secure, HttpOnly, SameSite cookies with appropriate Secure/HSTS settings.
- Apply Turnstile carefully without replacing server authorization.
- Keep private R2 objects out of public buckets; authorize downloads server-side.
- Use rate limits for auth/recovery and catalog write abuse.
- Encrypt high-risk private data with a separately stored key.
- Preserve audit trails and idempotency keys.
- Do not expose D1 credentials or bind unrestricted public data APIs.

## Security Migration Acceptance Criteria

Before any migration approval, staging tests must cover:

- customer cannot access seller/admin data;
- seller cannot access another store;
- store staff permissions and suspension work;
- MFA/recovery/session revocation work;
- private files require ownership and reauthentication;
- stock/order/coupon/financial operations remain atomic;
- upload types and file names cannot escape R2 authorization;
- secret values never appear in logs or exported reports.
