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
| Object storage | Cloudflare R2 |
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

Verified repository evidence does not determine live quotas. The migration may
fit a Cloudflare Free Plan initially if usage stays within current published
limits, but the following are likely constraint areas:

- public and private media volume;
- Workers request and CPU limits;
- D1 storage, reads and writes;
- R2 storage and operations;
- KV storage and reads/writes;
- outbound integrations and third-party provider fees.

No live Cloudflare account state was inspected and no quota was assumed. Payment
gateways, SMS and email remain separate third-party services.

## Technology Risks

- A one-to-one Python/D1 port is not feasible in the browser runtime.
- Hono is optional, not required: a direct router may be less risky.
- SQLite-specific SQL may need D1-compatible rewrites and migration checks.
- Large HTML/asset payloads and public catalog pages need cache and crawl tests.
- Workers request isolation requires stateless sessions and D1-backed authorization.
- R2 delivery must preserve hotlink protection and private authorization.

## Recommended Technology Choice

Preserve the existing application as the behavior/reference baseline. Introduce
a Cloudflare staging target incrementally, beginning with read-only catalog
routes and static assets. Add Hono/TypeScript only once route volume and validation
requirements justify a framework. Do not replace all services at once.
