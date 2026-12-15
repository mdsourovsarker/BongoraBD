# Agent Task Brief: Maintained API Reference

Status: Ready
Phase: 2 — Backend development and API
Type: Documentation-only, source-audited
Priority: Next roadmap task

## Objective

Create a maintained API reference at `docs/api/API_REFERENCE.md` that accurately
describes the existing BongoraBD HTTP API. The master tracker lists this as the
next pending Phase 2 task. Phase 1 is recorded complete, so the frontend-first
gate is satisfied.

Do not implement new endpoints, change runtime behavior, connect providers, or
introduce an API documentation dependency as part of this task.

## Source of truth

Read the current implementation and its callers/tests before writing. The main
dispatch is in `backend/server.py` (`do_GET`, `do_POST`, and request handling);
routes may delegate to modules under `backend/`. Relevant tests include
`tests/test_marketplace.py`, `tests/test_business.py`,
`tests/test_experience.py`, `tests/test_professional.py`,
`tests/test_account_security.py`, `tests/test_checkout.py`, and the focused
browser suites. Use the actual current tree; line numbers and route locations
may change.

The route dispatch is large and mixed with page, asset and operational routes.
Distinguish JSON/API endpoints from HTML pages, static assets, feeds, downloads
and health/metadata routes. Do not assume every URL beginning with `/api/` has
the same authentication or response contract.

## Required reference content

For each documented API operation, verify and record:

- HTTP method and exact path, including any query parameters.
- Purpose and caller/role or authentication requirements.
- Required and optional query, path, header and JSON/form fields, with types
  and validation constraints where evidenced.
- Success status and response shape; pagination/filter semantics where present.
- Expected error statuses/shapes and relevant validation or authorization
  failures.
- State changes or other side effects, idempotency/retry behavior, and any
  reauthentication or CSRF/origin requirements that apply.
- A concise sanitized example where useful; never use real customer data,
  credentials, session tokens or private identifiers.

Group entries by meaningful domain (for example identity/session, catalog,
cart/checkout/orders, seller/admin, support/chat and exports). Mark any
unverified behavior explicitly instead of guessing. Document the current
Cash-on-Delivery-only and disconnected-provider limitations where relevant.

## Acceptance criteria

1. The reference is complete for the API surface actually exposed by the
   current server, or explicitly identifies any excluded/internal routes and
   why they are omitted.
2. Method, auth/role, request, response and error descriptions are traced to
   implementation and tests, not inferred only from frontend code.
3. Sensitive operations are described defensively and accurately; the document
   does not expose secrets, real data, or unsupported security claims.
4. Existing docs are linked from the development documentation index, and the
   Phase 2 task is marked complete only after the inventory and review criteria
   are satisfied.
5. No runtime source, database, generated report, or dependency manifest is
   changed for this docs-only task.

If route behavior or security requirements conflict between sources, stop
short of making a claim and document the specific ambiguity for follow-up.

## Validation and publication

For documentation-only work, validate every entry against source and existing
tests; no new tests are required unless the implementation is changed. Review
links/format and run `git diff --check`. If implementation changes prove
necessary, keep them out of scope, raise the discrepancy, and propose a
separately bounded follow-up.

Update `MASTER_PROJECT_STATUS.md` and `PROJECT_PROGRESS.md`, stage only the
reviewed documentation/tracker files, commit with the required co-author
trailer, push to `origin/main`, and verify the remote SHA and clean worktree.
