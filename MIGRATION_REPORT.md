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

Tigris's billing documentation states that a valid payment card is required for
billing and monthly invoices are automatically charged. Its public pricing
page says no card is needed to start the free tier. The owner's specific
organization, account billing configuration, and eligibility were not
verified: this workspace has no Tigris CLI configuration or Tigris/S3
credential variable names set. No account credentials were read. The free
signup is not a no-charge guarantee after billing is enabled.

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
period, so temporary excess storage can affect the monthly charge. Although no
card is needed to start, usage is metered beyond the free allowance, and the
pricing FAQ discusses unexpectedly large bills. No provider-side budget stop
or no-overage mode was found in the reviewed public documentation. Account
ownership and billing remain the Tigris organization owner's responsibility.

### Tigris S3 compatibility assessment (not selected or activated)

Tigris documents AWS SDK for JavaScript v3 support using
`https://t3.storage.dev`, region `auto`, and virtual-host addressing
(`s3ForcePathStyle: false`). It documents standard S3 access keys through
environment variables, temporary credentials, bucket-scoped access policies,
private-by-default buckets, and SigV4 presigned URLs. Its S3 API supports the
core GET/HEAD/PUT/DELETE operations needed by BongoraBD, but the live Worker
integration has not been tested with a Tigris account. Existing Worker media
code is not yet a tested Tigris adapter. This is a technical compatibility
assessment only, not an instruction to use Tigris or approval to configure it.

If Tigris were ever reconsidered after independent billing approval, any
design would need private buckets and scoped access keys, preserve public
`/uploads/{name}` URLs through a Worker route, and authenticate and authorize
private-document requests before delivery. Do not expose provider URLs or
credentials to browsers. Keep sensitive-file application encryption; provider
encryption at rest does not replace application-level protection. Avoid direct
presigned uploads/downloads unless authorization and quota accounting are
preserved.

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

## Strict-$0 storage assessment and implemented local safeguards

### Current implementation

The Python application remains the only storage implementation in use. It
continues to store public media in `backend/uploads` and private media in the
separate `backend/private` directory. Application safeguards now:

- Suspend new public and private uploads when combined local media would exceed
  4 GiB (or the existing 5 GiB public hard limit, whichever is lower).
- Require at least 512 MiB of free space on the host volume after the proposed
  upload; capacity-check errors fail closed.
- Preserve the existing serialized public-media write check, per-owner private
  quota, private-file encryption/access controls, and image validation.
- Aggregate daily operation counts and byte counts into a UTC-month report for
  public uploads/reads and private uploads/reads/deletions. The report exposes
  no filenames, storage paths, or user identifiers.
- Expose the report only through the admin-only
  `GET /api/admin/storage-usage` endpoint.

These are application-level controls, not provider-enforced billing controls.
They do not guarantee a $0 hosting bill, replace host-level disk quotas or
backups, or prevent out-of-band processes from using disk. The 4 GiB cap is
conservative headroom relative to Tigris's published free amount, not a basis
for enabling Tigris. The implementation is not deployed to staging or
production.

### Local hosting as the zero-additional-storage-cost option

Local filesystem storage is the only currently implemented option and avoids a
separate object-storage service only if the existing hosting plan already
includes sufficient persistent disk at no additional charge. Repository
deployment documentation describes a VPS as a candidate; it does not verify
that a production VPS exists, that its disk is persistent/included, or that
backups, traffic, and hosting remain free. Cloudflare Workers do not provide
persistent writable local disk, so this path applies only to the existing
Python server deployment. The local workspace snapshot inspected during this
evaluation had 82 public media files (1,007,962 bytes) and no private files;
this is not evidence about production storage.

### Other free-tier candidates

| Provider | Verified public offer | Strict-$0 assessment |
|---|---|---|
| Supabase Storage | Free plan lists 1 GB file storage, 5 GB egress, and a 50 MB per-file maximum. S3-compatible access exists, with some S3 features (including versioning) unsupported. Free-plan limits can lead to service restrictions; the reviewed pricing/Fair Use sources do not establish an account-specific signup card requirement. | Candidate only; do not activate until no-card eligibility, free-plan suspension behavior, private authorization fit, and account billing configuration are verified. No paid plan or automatic upgrade is approved. |
| Cloudinary | Free plan is advertised as $0 forever with no credit card and 25 monthly credits. Its published comparison/FAQ describes soft usage limits and upgrade prompts rather than a hard provider-side suspension. | Not suitable for a strict hard-stop ceiling; do not use for private documents. |
| Backblaze B2 | Pricing advertises the first 10 GB of storage free and free egress up to 3x average monthly storage, with paid usage beyond applicable allowances. | Not approved: no provider-enforced no-charge stop or complete billing-disable control was verified. |
| Tigris | 5 GiB storage, 10,000 Class A and 100,000 Class B requests are advertised free per month; overage is metered. Billing documentation describes a payment card and automatic monthly invoice charge. | Not approved; no documented hard stop before billing. |

No alternative provider has been activated, and no credentials were configured.
The best current option is to keep the Python application's local storage
behind the implemented limits while verifying the actual host's included
persistent disk, backup policy, and operating cost. If the host's storage is
not already paid for, the application cannot claim guaranteed $0 operation.

### Official sources reviewed

- [Tigris pricing and free allowance](https://www.tigrisdata.com/pricing/)
- [Tigris account roles and billing owner](https://www.tigrisdata.com/docs/account-management/accounts/)
- [Tigris AWS JavaScript SDK configuration](https://www.tigrisdata.com/docs/sdks/s3/aws-js-sdk/)
- [Tigris IAM and access-key policies](https://www.tigrisdata.com/docs/iam/)
- [Tigris presigned URLs](https://www.tigrisdata.com/docs/objects/presigned/)
- [Tigris bucket settings](https://www.tigrisdata.com/docs/buckets/settings/)
- [Supabase pricing and free quotas](https://supabase.com/pricing)
- [Supabase S3 compatibility](https://supabase.com/docs/guides/storage/s3/compatibility)
- [Supabase platform limits and Free-plan behavior](https://supabase.com/docs/guides/platform/going-into-prod#free-plan)
- [Cloudinary pricing](https://cloudinary.com/pricing)
- [Cloudinary plan comparison and FAQ](https://cloudinary.com/pricing/compare-plans)
- [Backblaze B2 pricing](https://www.backblaze.com/cloud-storage/pricing)

### Scope and environment status

This is an implementation report only. Live staging and production were not
changed or deployed, no provider account was accessed, no credentials were
configured, and no production data was migrated. The code changes described
above are local and uncommitted.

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
  areas for sensitive files. Public uploads retain the 5 GiB hard quota;
  combined local media now suspends at 4 GiB or when the 512 MiB host-disk
  reserve would be breached. This is not a provider billing guarantee.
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
- Keep media on the existing local filesystem only when the hosting disk is
  persistent and already included at no added cost. Do not enable external
  object storage unless its $0 billing stop and account eligibility are
  verified.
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
| Local public/private uploads | Existing Python host filesystem with application quotas; external storage remains unapproved | Avoid a separate storage bill while preserving current public URLs and private authorization |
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
- Cloudflare plan limits may be exceeded for Workers, D1 or analytics. No
  external storage provider currently meets the verified strict-$0 gate.
- Vendor or customer credentials and data must never be exported into reports.

## Recommended Migration Strategy

1. Freeze a migration baseline and export a verified database backup.
2. Inventory routes, schemas and transaction boundaries in executable format.
3. Create D1 schema and migration tooling without changing live/local databases.
4. Move public pages and assets only after URL and SEO parity is verified.
5. Port read-only catalog APIs before transactional checkout APIs.
6. Port identity, MFA, RBAC and session security next.
7. Port cart, orders, stock, coupons and financial ledgers in one guarded phase.
8. Keep media on the Python host unless a persistent, no-additional-cost storage
   option is verified; do not move media to a Worker or enable an unverified
   provider.
9. Add external provider adapters only after live credentials and approvals exist.
10. Shadow-test in a staging domain; never deploy or change production DNS during
    the audit or before explicit approval.

## Explicit Non-Implementation Boundary

No database migration, package installation, branch change, remote change,
push, deployment or Cloudflare change was performed. Local Python source and
tests now implement local storage metering and upload safeguards only.
