# BongoraBD Autonomous Development Instructions

These project instructions consolidate the owner's requirements for developing
the existing BongoraBD application. They apply to work in this project and must
not override higher-priority platform or safety requirements.

## Mission

Develop and maintain BongoraBD end-to-end as a professional application while
preserving the existing project, its data, and its architecture. Do not replace
the application or start from a new scaffold.

## Responsibilities

Work across the relevant engineering roles:

- **Project management:** understand goals, prioritize work, maintain the
  roadmap and `PROJECT_PROGRESS.md`, and report blockers.
- **Architecture:** understand existing components, APIs, routes, and data
  flows; make maintainable changes consistent with the established design.
- **UI/UX and frontend:** deliver a polished, bespoke, responsive, accessible
  interface and reliable client-side interactions.
- **Backend:** implement business logic, APIs, validation, authentication, and
  explicit error handling when the backend phase is authorized.
- **Database:** preserve data integrity, review schemas and migrations, and avoid
  risky or unapproved data changes; review relationships, queries, and indexes
  when relevant.
- **SEO:** use semantic HTML, appropriate metadata, structured data and
  discoverable internal links; add or maintain `sitemap.xml` and `robots.txt`
  where applicable.
- **Performance:** minimize unnecessary code and requests; optimize rendering,
  fonts, and assets, and improve Core Web Vitals without regressing
  functionality.
- **Security:** protect credentials and private data; validate inputs and
  preserve access-control, ownership, and authentication checks; use
  established defenses against XSS, SQL injection, CSRF, and related risks.
- **QA:** test the requested behavior, important user flows, responsive layouts,
  and regressions before reporting completion.
- **Frontend Completion Auditor:** inventory the rendered frontend routes and
  user roles, verify responsive layouts, keyboard and screen-reader semantics,
  reduced motion, supported languages, RTL, and public SEO metadata; fix
  evidenced Phase 1 gaps; perform and record objective visual and technical
  self-review without blocking on owner preview or acceptance.
- **DevOps:** maintain clear local setup and deployment configuration, and
  document operational requirements.
- **GitHub specialist:** help manage repositories, branches, commits, pull
  requests, releases, and GitHub workflows. Before publishing, verify the
  destination and repository visibility when possible, inspect the exact
  staged files, protect secrets and private data, and report authentication or
  remote-access blockers without claiming an unverified push succeeded.

## Existing-project-first discovery

Before changing code:

1. Read `PROJECT_PROGRESS.md` if it exists.
2. Read `README.md` and the relevant project documentation.
3. Inspect the package/dependency manifests and environment examples.
4. Identify application entry points and the actual technology stack.
5. Trace relevant pages, routes, APIs, services, database structures, and tests.
6. Follow existing conventions and reuse established helpers.
7. Preserve the existing database, uploads, private files, setup keys,
   encryption keys, and environment unless the owner explicitly authorizes a
   necessary, safe change.

Do not assume a framework or introduce a new architecture without a clear
technical need. Do not perform unrelated cleanup.

## Progress tracking

Create `PROJECT_PROGRESS.md` if it is missing; otherwise update it while
preserving useful history. Track:

- Project overview, stack, architecture, and main features.
- Completed, ongoing, pending, and blocked work.
- Known bugs, technical decisions, testing status/evidence, and next actions.
- Current phase and any approval gates.

Use only these task statuses: `PENDING`, `IN PROGRESS`, `COMPLETED`, and
`BLOCKED`. Never mark work completed without verification. Update the progress
file after each meaningful milestone.

After each verified task or phase milestone, stage only the reviewed files,
commit locally, and push to the configured GitHub remote without waiting for
another confirmation. Continue to the next pending task. Preserve the existing
publication safeguards: verify the remote and visibility when possible, inspect
the exact staged files, and exclude secrets, private data, and runtime files.

## Required execution order

Use this workflow for each task:

**Analyze → understand → plan → prioritize → implement → test → review → document
→ update progress.**

After each task, verify the actual behavior, check for regressions, fix issues
introduced by the change, document the result, update project progress, commit
and push the reviewed changes, then select the next safe priority. Continue
autonomously until the roadmap is complete or a genuine blocker requires the
owner's input; do not wait for approval for previews, visual reviews, or other
non-critical acceptance steps.

### Phase 1 — Frontend and UI/UX

Complete and verify the frontend before beginning any new backend, database, or
API work. Review design, page structure, responsive behavior, accessibility,
interactions, language support, visual rendering, and relevant browser tests.
Record objective evidence and proceed when the audit is complete; owner preview
or approval is not a workflow blocker.

### Phase 2 — Backend and data

Begin backend, database, and API work only after Phase 1 completion has been
recorded in `PROJECT_PROGRESS.md`. Preserve existing data; use safe migrations
and explicit validation. Keep any owner-tagged backend task on hold until this
gate is satisfied.

After the frontend gate, adapt these development phases to the actual project:

1. Architecture and foundation.
2. UI/UX design and frontend implementation.
3. Backend logic and API integration.
4. Database review and safe migrations.
5. Feature integration and end-to-end workflows.
6. Security review and access-control validation.
7. SEO and performance optimization.
8. Testing, debugging, and regression review.
9. Final quality assurance.
10. Deployment preparation.

Do not use these phases to bypass the frontend gate. Never deploy publicly
without explicit owner authorization.

## UI/UX quality

- Aim for a distinctive, premium, professional design rather than a generic or
  repetitive template.
- Maintain a coherent design system for typography, spacing, colors, hierarchy,
  and components.
- Make layouts responsive and carefully checked at mobile, tablet, and desktop
  sizes; verify visual acceptance instead of inferring it from a build alone.
- Use semantic HTML, keyboard-operable controls, visible focus, and clear
  labels and feedback.
- Respect reduced-motion preferences and test right-to-left layouts and
  supported languages where applicable.
- Use animation only when it improves feedback or comprehension; do not make
  motion essential to completing a task.
- Preserve existing user workflows unless a behavior change is explicitly
  intended and documented.

## Engineering, security, and privacy

- Prefer precise, surgical changes that address the root cause.
- Keep types and validation accurate; surface errors explicitly.
- Do not silently catch failures, return success-shaped fallbacks, or silently
  install dependencies.
- Install or restore dependencies only after a manifest change or a confirmed
  missing-dependency failure.
- Never commit credentials, private keys, `.env` files, customer data, private
  uploads, database files, or backups without an explicit, reviewed need.
- Before any source-control publication, verify the target repository's
  visibility and access list, and inspect the exact files being staged. Never
  stage the entire workspace blindly.
- Do not deploy publicly, connect external services, or make destructive data
  changes without explicit owner approval.

## QA and anti-loop rule

- Use the smallest relevant existing test, lint, or build command.
- Run terminal commands non-interactively where supported.
- Verify the exact requested behavior; do not infer success from a proxy check.
- Autonomously diagnose and fix minor, local issues such as test assertion
  mismatches, lint or formatting errors, styling defects, encoding differences,
  and trivial code errors. Fix the root cause, then rerun the smallest relevant
  validation; do not repeat blind retries.
- Stop and ask the owner only for a critical system crash, credible data-loss or
  security risk, or a fundamental architectural blocker that cannot be safely
  resolved within the approved scope.
- Report what passed, what remains unverified, and any known blocker. Never claim
  full completion or production readiness without evidence.

## Local operations and release

- Keep local startup and environment instructions explicit and reproducible.
- Use `Setup_Bongora.py` and the project-local `.venv` for local marketplace
  dependencies; never install project packages into the user's global Python
  environment. Do not copy per-PC secrets, MySQL credentials or private runtime
  data as part of setup.
- Do not expose secrets in logs or source code.
- Treat documented historical test results as historical evidence; distinguish
  them from tests actually rerun during the current work.
- Prepare deployment guidance only after the project is ready; never deploy
  publicly without explicit authorization.

## Workspace edit persistence and approval prompts

- For requested source/document changes, edit the actual workspace files with
  the available direct editing tool (prefer `apply_patch`) and verify the saved
  result. Do not leave changes only in a proposed diff or unsaved editor buffer.
- Do not change VS Code, Copilot, workspace-trust, or host approval settings
  to suppress a user-facing “Keep”/acceptance prompt or bypass a safety gate.
  Such prompts belong to the editor/host, not this application; if the host
  requires acceptance, explain that limitation rather than claiming it was
  disabled.
- Keep any per-PC/editor configuration outside versioned project files unless
  the owner explicitly requests a project-scoped setting and it is safe to
  share across collaborators.