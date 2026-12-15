# BongoraBD Agent Handoff

Updated: 2026-12-01

## Current resume point

- The next task is the fresh Admin/Seller dashboard frontend redesign, not a
  Phase 2 API task. The previously implemented dashboard visual was rejected;
  only verified, useful scoped reporting/API behavior should be carried forward.
- The homepage promotional-banner refresh from the owner's Dec 1 visual
  reference is complete; its CMS-managed copy, images, links and controls remain
  intact.
- The homepage's large hero now displays the exact owner-supplied PNG
  (`frontend/assets/homepage-hero-premium.png`) responsively, with accessible
  text and a linked product destination. The homepage browser regression passed.
  The current contrast suite reports seller-dashboard contrast findings,
  unrelated to the homepage change.
- The current redesign has not been implemented by this documentation update.
  Follow its design requirements and acceptance gates in
  [PROJECT_PROGRESS.md](./PROJECT_PROGRESS.md).
- Keep new backend, database and API work on hold until the redesigned frontend
  passes and records the Phase 1 completion gate.
- The repo/branch/test and push details in the historical handoff below
  describe the 2026-11-19 state; recheck current Git/worktree state before any
  publication. The current workspace may not have a Git repository.

## Resume point

- Historical repository: `sourovtest/MulitvendorEcommercesite`, branch `main`.
- Verified baseline: `3d12ea1`; at handoff, local `main` and
  `origin/main` matched and the worktree was clean.
- Read [AUTONOMOUS_AI_INSTRUCTIONS.md](./AUTONOMOUS_AI_INSTRUCTIONS.md),
  [MASTER_PROJECT_STATUS.md](./MASTER_PROJECT_STATUS.md), and
  [PROJECT_PROGRESS.md](./PROJECT_PROGRESS.md) before selecting work.
- At that handoff, Phase 1 (frontend/UI) was recorded complete: 15/15 verified
  tasks. This was before the current dashboard redesign request and is not the
  current Phase 1 status.
- Overall checklist: 94/120 (78%). This is a roadmap checklist measure, not a
  production-readiness claim.
- The API reference task in the historical handoff is already complete; it is
  not the current next task.

## Project shape

- Python standard-library HTTP server in `backend/server.py`, with business,
  account, catalog, finance, support and other modules under `backend/`.
- Server-rendered HTML with vanilla JavaScript/CSS in `frontend/`.
- SQLite database with additive runtime migrations; `database/schema.sql` is a
  reference snapshot.
- Existing project, local data and architecture must be preserved. Do not
  stage `backend/bongora.sqlite3`, uploads, private files, backups, setup keys
  or environment files.
- The project documentation identifies Python 3.12 as the tested/canonical
  runtime. The recent audit environment used Python 3.15.2 and Node 26; do not
  infer native Windows or production support from that.

## Latest verified milestone

The owner supplied the official Instagram and Facebook URLs. They are linked
from the shared footer as HTTPS links with safe new-tab attributes. The
newsletter remains a notice-only preview: no address is collected, stored or
sent, and the disclosed retention is zero days.

Focused checks passed:

- `node tests/homepage-ui.browser.cjs`
- `npm.cmd run test:navbar`
- `python -B -m unittest discover -s tests -p test_experience.py -k category_assets_footer_and_fonts -v`
- `python -m py_compile backend/server.py`
- `node --check tests/homepage-ui.browser.cjs`

The social-links feature was published in `20260f8`; the documentation
checkpoint was published in `3d12ea1`.

## Constraints for follow-on work

- Do not add a newsletter form, collect email addresses, or imply email delivery
  without new owner approval. Do not replace the approved preview disclosure.
- Do not invent social accounts or change the owner-provided profile links.
- Payment, email, courier, analytics and other external integrations are not
  connected. Never fabricate credentials, provider responses, sent mail or
  successful payments.
- Never deploy publicly, connect external services or run destructive data
  changes without explicit approval.
- Prefer a narrow, source-verified change and the smallest relevant existing
  test. Update the master status and progress history after verified work.
- Before publishing, inspect the exact staged paths, exclude runtime/private
  data, commit with the required Copilot co-author trailer, push to
  `origin/main`, and verify matching SHAs.
- Required trailer: `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`.

This handoff is an index, not a replacement for the master tracker or project
instructions. Recheck Git status and the current source before acting; this
report describes the state at the timestamp above.
