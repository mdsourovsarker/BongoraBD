# Executed validation — 28 October 2026

All application workflow tests use synthetic accounts and disposable databases.
No real account login, order, payment or external communication was performed.

| Check | Result |
|---|---|
| Baseline checkout HTTP test | Passed |
| Baseline marketplace suite | 13 passed, 1 tracking failure reproduced |
| Final release HTTP suite | 18 passed (includes 14 existing marketplace cases) |
| Safe-update / restore suite | 12 passed |
| Cart JavaScript regression suite | 6 passed |
| Standalone checkout HTTP test after changes | Passed |
| Migration against a copy of supplied database | Passed integrity, foreign keys and existing table row counts |
| Original database SHA-256 comparison | Unchanged |
| Python syntax and new JavaScript syntax | Passed |
| Chromium navbar test | Passed 390/768/1536/1711 widths, account menu, session controls, no page errors or horizontal overflow |
| Original workspace browser test | Not executed; earlier browser download failed |
| Real payment, email, advertising/provider calls | Not executed; Not Connected |
| Navbar visual review | Desktop/mobile Chromium screenshots inspected; full-site accessibility review remains incomplete |
| Load, sustained stress and independent penetration tests | Not completed |
| Real VPS, Nginx/TLS, systemd execution | Not executed; templates only |

HTTP cases cover signup, seller approval, product approval, visible categories,
cart variants and quotes, COD order creation, competing last-stock purchases,
idempotent retries, cancellation/restocking/history/tracking, verified reviews,
support ownership, refunds and settlement snapshots, audit/access boundaries,
secure production-origin cookies and invoice access, additive migrations,
workspace roles and revocation, revision conflicts/rollback, metadata rendering,
changed-payload retry rejection, commit-before-response and shared-navbar markup.

`tests/release.browser.cjs` is provided for subsequent real browser validation:
`npm install`, `npx playwright install chromium`, `npm run test:browser`.
Its intended assertions must not be interpreted as passed tests.

Final archive integrity, clean packaged startup/health/pages and a full-archive
safe-update check are recorded in `PACKAGE_VERIFICATION.json` beside the ZIP.
Those checks occur after packaging and are not a production approval.
