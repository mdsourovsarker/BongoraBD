# BongoraBD Migration Report

## Executive Summary

BongoraBD is an existing Python 3 application with a custom `http.server`/WSGI
HTTP API, server-rendered HTML and static assets, and a local SQLite database.
Release 0.22.0 contains a large multi-vendor marketplace implementation,
including customer, seller, employee and administrator workflows. It is not a
React/TypeScript application and is not Cloudflare-native.

## Tigris Storage Evaluation — 2026-12-15

### Decision

Tigris is technically compatible with the planned object-storage interface, but
it is **not approved for live staging or production use yet** under the strict
maximum-$0 requirement. Tigris documents usage-based charges after the monthly
free allowance and describes unexpectedly large bills; the reviewed public
documentation does not establish a provider-enforced hard spending cap or
automatic service stop at the free quota. Application-side limits cannot prove
that the account will never incur charges. Do not configure credentials, enable
storage writes, deploy a storage change, or migrate production files until this
billing blocker is resolved.

The public free allowance is available on every Tigris account and does not
require a card to start. This verifies general plan eligibility only. The
owner's specific organization, account billing configuration, and eligibility
were not verified: this workspace has no Tigris CLI configuration or Tigris/S3
credential variable names set. No account credentials were read.

### Published free limits and billing behavior

Tigris currently publishes the following monthly Standard-tier free allowance:

| Meter | Free allowance | Published price beyond allowance |
|---|---:|---:|
| Storage | 5 GiB average daily peak | $0.02/GB-month |
| Class A requests | 10,000 | $0.005 per 1,000 |
| Class B requests | 100,000 | $0.0005 per 1,000 |
| Egress | No charge | No charge |
| Delete/cancel requests | No charge | No charge |

Tigris defines 1 GB as 2^30 bytes. The allowance resets monthly and is applied
before metering. Storage is billed from average daily peak over the billing
period, so temporary excess storage can affect the monthly charge. "No card to
start" is not equivalent to a guaranteed $0 ceiling: the published pricing is
metered beyond the free allowance, and the pricing FAQ discusses unexpectedly
large bills. No provider-side budget stop or no-overage mode was found in the
reviewed public documentation. Account ownership and billing remain the Tigris
organization owner's responsibility.

### S3 and application compatibility

Tigris documents AWS SDK for JavaScript v3 support using
`https://t3.storage.dev`, region `auto`, and virtual-host addressing
(`s3ForcePathStyle: false`). It documents standard S3 access keys through
environment variables, temporary credentials, bucket-scoped access policies,
private-by-default buckets, and SigV4 presigned URLs. Its S3 API supports the
core GET/HEAD/PUT/DELETE operations needed by BongoraBD, but the live Worker
integration has not been tested with a Tigris account. Existing Worker media
code is not yet a tested Tigris adapter.

Use two private buckets (public catalog media and private documents) with
separate `no_default_allow` access keys scoped to their required bucket/prefix
operations. Do not expose provider URLs or credentials to browsers. Preserve
public `/uploads/{name}` URLs through the Worker: validate the generated name,
manifest entry, and current public catalog reference before the Worker streams
the object. Private-document requests must continue to authenticate the user,
check ownership/context in D1, and return `private, no-store, noindex` headers.
Keep sensitive-file application encryption; provider-managed encryption at rest
does not replace application-level protection. Avoid direct presigned uploads
or downloads in the initial design because they bypass Worker authorization and
application quota accounting.

To preserve existing references, retain immutable object keys and database
media names. A future data transfer must copy only validated manifest-listed
objects, compare hashes and byte counts, and keep the existing `/uploads/`
route. No production files were copied or migrated for this evaluation.

### Required safeguards before any storage activation

- Obtain written confirmation or an account-level control that storage and
  requests stop before any usage is billed; otherwise Tigris does not satisfy
  the strict $0 requirement.
- Verify the actual organization is eligible, has no payment method or paid
  subscription, and is isolated from other buckets/credentials consuming the
  same account allowance. Do not share credentials in source control or chat.
- If the billing gate is resolved, cap total application storage at 4 GiB and
  reserve the remaining allowance for billing granularity and other account
  activity. Enforce the cap atomically before writes, and include multipart
  parts, replacements, temporary copies and failed cleanup in accounting.
- Track monthly Class A and Class B calls before every S3 request; fail closed
  at 8,000 and 80,000 respectively, leaving 20% headroom. Include retries and
  all routes, and reconcile application counters with the provider's account
  usage view. Never rely on app counters alone as proof of provider billing.
- Keep each bucket private; use bucket-scoped keys with only required
  `GetObject`, `PutObject`, `DeleteObject` and multipart actions. Store key
  material as Worker secrets and bucket/endpoint names as non-secret config.
- Test bounded upload, overwrite, delete, range/streamed download, content type,
  large-file behavior, and private authorization against a disposable bucket
  before any staging enablement. Confirm usage counters and fail-closed
  behavior; no production data is part of that test.

### Official sources reviewed

- [Tigris pricing and free allowance](https://www.tigrisdata.com/pricing/)
- [Tigris account roles and billing owner](https://www.tigrisdata.com/docs/account-management/accounts/)
- [Tigris AWS JavaScript SDK configuration](https://www.tigrisdata.com/docs/sdks/s3/aws-js-sdk/)
- [Tigris IAM and access-key policies](https://www.tigrisdata.com/docs/iam/)
- [Tigris presigned URLs](https://www.tigrisdata.com/docs/objects/presigned/)
- [Tigris bucket settings](https://www.tigrisdata.com/docs/buckets/settings/)

### Scope and environment status

This is an implementation report only. Live staging and production were not
changed, no provider account was accessed, no credentials were configured, and
no production data was migrated.

## Verified Current Architecture

- Frontend: 42+ static HTML pages, vanilla JavaScript, CSS, local fonts and
  locally served images. Public pages are delivered as HTML rather than a
  client-only React SPA.
- Backend: Python standard-library `http.server` handlers plus modular Python
  service files. A WSGI-compatible adapter is available in `wsgi.py` for Gunicorn.
- API: custom GET, POST and HEAD routes; no general RESTful PUT/PATCH/DELETE API.
- Database: SQLite 3.53.4, with 111 application tables and 56 named indexes
  visible in the runtime database. `database/schema.sql` says runtime
  `init_db` migrations are authoritative.
- Storage: local `backend/uploads` for public media and separate private storage
  areas for sensitive files. Public storage is documented as local-instance
  scoped with a 5 GiB hard quota.
- Sessions: signed-in `bongora_session` cookie, server-side session tables,
  role checks, optional MFA and reauthentication.
- Integrations: the chatbot is an adjacent application; some external providers
  are explicitly Not Connected.
- Release state: application version `0.22.0`.

## Main Problems

1. The application uses a single SQLite writer and local filesystem state, so
   it is not ready for stateless Cloudflare Workers instances.
2. Public and private uploads are coupled to local-instance storage; the Worker
   has no verified external object-storage adapter.
3. Server-side HTML currently mixes static files and dynamic Python handlers.
   It is crawable in part, but it is not a Cloudflare Pages/Workers SSR target.
4. A 111-table schema has substantial domain coupling and will require a
   migration inventory before any D1 cutover.
5. The custom API and authorization framework would require careful porting;
   it cannot be moved mechanically to Hono/D1.
6. Background work, email delivery and external integrations are local or
   disconnected.
7. Live TLS, multi-instance PostgreSQL/shared storage, remote immutable logging
   and universal sensitive-action reauthentication remain documented gaps.

## Migration Objectives

- Preserve existing feature behavior and data.
- Preserve current public SEO URLs and add stable Cloudflare-compatible routes.
- Move state to D1 or a justified compatible data store.
- Evaluate Tigris as a possible S3-compatible media target, subject to a
  verified $0 billing stop and account eligibility.
- Replace local cache assumptions with edge caching/KV only where appropriate.
- Use Workers for API execution, but not as a reason to rewrite working UI
  blindly.
- Keep the migration reversible and staged.

## Technology Replacement Mapping

| Existing | Target/consideration | Justification |
|---|---|---|
| Static HTML/vanilla JS | Preserve initially; optionally migrate critical pages to React/TypeScript later | Preserves workflows and avoids unnecessary rewrite |
| Python `http.server` | Cloudflare Workers + TypeScript/Hono | Edge-native API execution |
| WSGI/Gunicorn candidate | Workers or a temporary server-only deployment | Gunicorn is Linux and not a Cloudflare runtime |
| SQLite file | Cloudflare D1 | Existing SQL/relational model is close |
| Local public/private uploads | Tigris S3-compatible adapter, only after the $0 billing gate | Preserve URLs and authenticated private delivery |
| In-process/cache behavior | KV only for read-safe public cache | KV must not become transactional truth |
| Session tables | Workers-compatible signed/opaque sessions or D1-backed sessions | Preserve revocation and role semantics |
| Local newsletter outbox | D1 queue plus provider adapter | Provider delivery is separate and currently unconnected |
| Custom direct auth | Workers TypeScript auth implementation; preserve policies | Password and MFA behavior needs explicit port verification |

## Migration Risks

- Data loss or inconsistency from SQLite-to-D1 schema/export mistakes.
- Behavior differences in cookie, origin, CORS and session handling.
- Order, payout, refund and stock logic moving away from SQLite transactions.
- Broken private-media authorization or URL leakage.
- SEO regressions from routing or canonical changes.
- Authentication weakening during a piecemeal rewrite.
- Cloudflare plan limits may be exceeded for Workers, D1 or analytics; Tigris
  overage billing is a separate unresolved blocker.
- Vendor or customer credentials and data must never be exported into reports.

## Recommended Migration Strategy

1. Freeze a migration baseline and export a verified database backup.
2. Inventory routes, schemas and transaction boundaries in executable format.
3. Create D1 schema and migration tooling without changing live/local databases.
4. Move public pages and assets only after URL and SEO parity is verified.
5. Port read-only catalog APIs before transactional checkout APIs.
6. Port identity, MFA, RBAC and session security next.
7. Port cart, orders, stock, coupons and financial ledgers in one guarded phase.
8. After the billing gate is satisfied, move public media behind the existing
   Worker URLs and private media behind authenticated Worker routes.
9. Add external provider adapters only after live credentials and approvals exist.
10. Shadow-test in a staging domain; never deploy or change production DNS during
    the audit or before explicit approval.

## Explicit Non-Implementation Boundary

No database migration, source rewrite, package installation, branch change,
remote change, push, deployment or Cloudflare change was performed.
