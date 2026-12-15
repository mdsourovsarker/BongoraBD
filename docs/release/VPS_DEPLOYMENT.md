# Linux VPS staging and launch gates

The current stdlib HTTP server has bounded workers but is still a staging/pilot
server. These files are deployment candidates, not evidence of production safety.
No capacity or 2 GB concurrency claim has been measured. Do not run multiple
instances or use network-mounted SQLite. PostgreSQL migration is not implemented.

1. Provision a supported Linux VPS and dedicated non-login `bongorabd` user. Keep
   Python loopback-only and expose only SSH plus the HTTPS reverse proxy.
2. Install supported Python, Nginx and optionally the invoice requirements in a
   virtual environment. If using a venv, change systemd ExecStart to its Python.
3. Put the source under `/srv/bongora`; provision your private database and uploads
   separately using a secure transfer. Never upload credentials to a public repo.
4. Stop the service, back up, then run `python Migrate.py` and `python Migrate.py --apply`
   using the service's Python. Keep `/srv/bongora/.bongora.lock` present and writable.
5. Set `/etc/bongora.env` mode 0600 with
   `BONGORA_PUBLIC_URL=https://YOUR-ACTUAL-DOMAIN` and `BONGORA_PORT=5500`.
   The application does not load .env automatically.
6. Copy `deploy/bongora.service.txt` to `/etc/systemd/system/bongora.service` after
   checking user, paths and interpreter. Configure directory permissions, then
   daemon-reload and enable/start the service. Inspect journalctl, `/healthz` and
   actual login/checkout behavior before routing traffic.
7. Use `deploy/nginx.conf.txt` as a starting point; add its limit_req_zone in the
   http block. Replace hostname, configure a valid TLS certificate and HTTPS
   redirect. Test with `nginx -t` before reload. The HTTP template must not handle
   real credentials. Do not publicly expose first-admin setup; bootstrap locally.
8. Snapshot the service-account-readable database with `python deploy/BACKUP.py`.
   Add an operator-owned timer/cron job, encryption and offsite transfer. No remote
   backup destination is connected. Monitor failures and rehearse restore to a
   disposable environment. Define retention explicitly; no automatic deletion.
9. Keep the prior code archive and database snapshot before deployment. Roll back
   code while stopped; restore data only after checking orders since the snapshot.

Before launch: replace/review the application serving architecture, independent
penetration and load tests, TLS/security headers, logging redaction, abuse limits,
offsite recovery drill, privacy/retention policies and business approval. Invoice
libraries, fonts and provider credentials must be tested in the actual host.

## PostgreSQL / Redis / object storage roadmap

SQLite integer money, foreign keys and transactions remain the source of truth.
Use a staging-only exporter/importer with per-table counts, foreign-key validation,
ledger sums and reconciliation of images; freeze writes during final cutover.
Port sqlite-specific SQL, placeholder styles and locking semantics before enabling
PostgreSQL. Test checkout idempotency and competing last-stock purchases there.
No automatic switch is provided. Introduce shared rate limits/sessions and media
storage adapters before horizontal scaling. CDN only immutable public media;
never cache account, cart, order, admin or support responses.
