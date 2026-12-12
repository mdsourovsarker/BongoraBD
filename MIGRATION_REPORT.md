# BongoraBD Migration Report

## Executive Summary

BongoraBD is an existing Python 3 application with a custom `http.server`/WSGI
HTTP API, server-rendered HTML and static assets, and a local SQLite database.
Release 0.22.0 contains a large multi-vendor marketplace implementation,
including customer, seller, employee and administrator workflows. It is not a
React/TypeScript application and is not Cloudflare-native.

The audit found no request to modify runtime data or source code. The repository
is on `main`, `origin` points to `https://github.com/sourov107/Bongora.git`, and
the local branch is ahead by one commit. Multiple source and progress files are
already uncommitted; they were not staged or changed.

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
2. Public and private uploads are coupled to local-instance storage rather than
   R2 or shared object storage.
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
- Move public/private media to R2 with controlled access.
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
| Local public/private uploads | R2 + authenticated private delivery | Shared, durable object storage |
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
- Cloudflare plan limits may be exceeded for Workers, D1, R2 or analytics.
- Vendor or customer credentials and data must never be exported into reports.

## Recommended Migration Strategy

1. Freeze a migration baseline and export a verified database backup.
2. Inventory routes, schemas and transaction boundaries in executable format.
3. Create D1 schema and migration tooling without changing live/local databases.
4. Move public pages and assets only after URL and SEO parity is verified.
5. Port read-only catalog APIs before transactional checkout APIs.
6. Port identity, MFA, RBAC and session security next.
7. Port cart, orders, stock, coupons and financial ledgers in one guarded phase.
8. Move public media to R2 and private media behind authenticated Workers.
9. Add external provider adapters only after live credentials and approvals exist.
10. Shadow-test in a staging domain; never deploy or change production DNS during
    the audit or before explicit approval.

## Explicit Non-Implementation Boundary

No database migration, source rewrite, package installation, branch change,
remote change, push, deployment or Cloudflare change was performed.
