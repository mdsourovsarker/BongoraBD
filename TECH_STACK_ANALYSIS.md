# BongoraBD Technology Stack Analysis

## Existing Technologies

| Area | Verified implementation |
|---|---|
| Application language | Python 3; Python 3.12 was documented as tested |
| HTTP server | Python `http.server` custom `BaseHTTPRequestHandler` |
| WSGI | `wsgi.py` compatibility adapter |
| Production candidate | Gunicorn pinned in `requirements-production.txt` |
| Frontend | Static HTML, CSS and vanilla JavaScript |
| Database | SQLite |
| ORM | None detected; direct parameterized SQLite access |
| Package management | pip/requirements; npm/package.json for Playwright tooling |
| Browser test tooling | Playwright 1.62.1 |
| PDF/office/media | Python modules declared in verified requirements, including report/PDF/image dependencies |
| Chatbot | Separate nested application with FastAPI-style/Python backend and static frontend |
| Version | Marketplace `0.22.0` |

## Existing Architecture

The backend dispatches custom routes from `backend/server.py` and delegates
feature areas to modules such as catalog, business, account security,
notifications, finance and SEO. `wsgi.py` adapts the existing handler to WSGI
for Linux/Gunicorn. Public and private files live on the local filesystem.

The frontend is server-served static HTML rather than a build pipeline. There
is no package-generated React bundle in the inspected root configuration.

## Proposed Technologies

| Proposed area | Recommendation |
|---|---|
| Public frontend delivery | Cloudflare Pages or Workers Static Assets |
| Dynamic API | Cloudflare Workers + TypeScript; Hono only if it fits the route/validation model |
| Database | Cloudflare D1 |
| Media storage | Existing Python host filesystem (current Python service only); no storage target for Workers is approved until strict-$0 billing and persistent capacity are verified |
| Read cache | Cloudflare KV for bounded, cache-safe public data |
| Bot protection | Cloudflare Turnstile |
| DNS/CDN | Cloudflare DNS/CDN |
| Data migration tooling | D1 migrations plus validated export/import scripts |

## Compatibility Analysis

### Preserve

- HTML pages and most JS/CSS can be preserved initially.
- SQLite schema concepts can inform D1 because D1 is SQLite-compatible.
- Integer-paisa money fields and direct ownership validation can be ported.
- Existing API behavior can be documented as a compatibility contract.
- The modular Python service boundaries can guide Worker module boundaries.

### Replace or Reimplement

- Python `http.server` handler code is not portable to the Workers runtime.
- Local filesystem file reads/writes are not suitable for Workers.
- Python PDF/image processing dependencies are not guaranteed to be portable.
- Gunicorn and Linux-only process assumptions are not Cloudflare targets.
- Local in-process/background work and persistent server state require a
  Workers-compatible queue/job design.
- Direct SQLite connection assumptions must become D1 binding calls.

## Cloudflare Free Plan Compatibility

Cloudflare's published Free limits were checked on 2026-12-12. This does not
verify the owner's account, billing status, current usage or future quota
changes:

- Workers: 100,000 requests/day, 10 ms CPU per invocation, 128 MB memory,
  50 subrequests per request.
- D1: 5 million rows read/day, 100,000 rows written/day, 5 GB total account
  storage, 500 MB per database and 10 databases.
- Workers KV: 100,000 reads/day, 1,000 writes/deletes/list operations/day and
  1 GB storage.

The D1 daily read/write ceiling can stop queries after the allowance is used.
The application does not currently have persistent writable local disk in the
Workers runtime, so the existing Python filesystem storage cannot be moved
there unchanged. Email, SMS, payment and courier providers may charge
separately.

Sources: [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/),
[Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
[D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/),
[D1 limits](https://developers.cloudflare.com/d1/platform/limits/), and
[KV pricing](https://developers.cloudflare.com/kv/platform/pricing/).

## Strict-$0 Storage Position

The existing Python application stores public and private media on its host
filesystem. Local upload safeguards now enforce a combined 4 GiB media ceiling
and preserve at least 512 MiB of free space on the host volume. Daily operation
and byte counters are available to administrators through
`GET /api/admin/storage-usage`. These controls do not establish that the host,
disk, backups, or traffic are free; local storage is only a $0-storage option
if persistent capacity is already included with the actual hosting plan.

Tigris is not approved because metered overage and automatic monthly billing
are documented, without a verified provider-enforced stop. Supabase Free,
Cloudinary Free, and Backblaze B2 remain evaluation-only: limits, signup/billing
requirements, hard-stop behavior, and private-file suitability have not been
verified sufficiently to activate any of them. Do not configure credentials,
change the active storage provider, or migrate production media.

## Technology Risks

- A one-to-one Python/D1 port is not feasible in the browser runtime.
- Hono is optional, not required: a direct router may be less risky.
- SQLite-specific SQL may need D1-compatible rewrites and migration checks.
- Large HTML/asset payloads and public catalog pages need cache and crawl tests.
- Workers request isolation requires stateless sessions and D1-backed authorization.
- Any future storage change must preserve public URL compatibility and private
  authorization, and must have a verified no-charge stop before activation.

## Recommended Technology Choice

Preserve the existing application as the behavior/reference baseline. Introduce
a Cloudflare staging target incrementally, beginning with read-only catalog
routes and static assets. Add Hono/TypeScript only once route volume and validation
requirements justify a framework. Do not replace all services at once.
