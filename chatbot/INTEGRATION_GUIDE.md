# BongoraBD Widget Integration

## Integrate with the BongoraBD marketplace

The marketplace can load this widget on public product and customer pages. The
widget is served locally by the marketplace, while chat requests go to this
chatbot API. On Windows, `Start_Bongora.bat` starts the local chatbot service
and configures the marketplace to show the widget automatically. For other
startup methods, configure the API origin as below.

1. Set `BONGORA_CHATBOT_API_URL` in the marketplace server environment to the
   chatbot API origin only, for example `http://127.0.0.1:8000` for local
   development or `https://chat-api.example.com` for HTTPS hosting. Do not add
   a path, query, credentials, or API key.
   In PowerShell, a local run can be started with:

   ```powershell
   $env:BONGORA_CHATBOT_API_URL = "http://127.0.0.1:8000"
   .\Start_Bongora.bat
   ```
2. In `chatbot/backend/.env`, add the marketplace's exact origin to
   `ALLOWED_ORIGINS`. Set `MARKETPLACE_API_URL` to that same marketplace
   origin; the default local origin is `http://127.0.0.1:5500`. Include
   `http://localhost:5500` in `ALLOWED_ORIGINS` too if the site is opened using
   that hostname. Preserve any origins needed by the chatbot's existing local
   preview.
3. Restart both applications. Verify the marketplace page loads
   `/chatbot-widget.js`, the chatbot `/health` endpoint is reachable, a
   product question returns a catalog-backed card, and a signed-in test
   customer can hand off to the correct seller or BongoraBD support inbox.

Production API origins must use HTTPS. The marketplace Content Security Policy
allows connections only to the configured chatbot API origin. The chatbot
service makes a read-only request to the marketplace's public product catalog
for approved product names, public product/seller codes, prices, stock, variant
availability, and images. It does not receive marketplace login identity,
private seller data, or order history.

The human-handoff request is sent directly from the signed-in browser to the
marketplace on the same origin. The marketplace verifies the customer session
and product ownership, then creates or reuses the appropriate private seller
or BongoraBD support conversation. Only a short recent chat summary and verified
product context are passed; existing AI/MySQL messages are not migrated or
made visible to sellers. Formal refund/dispute approvals remain structured
marketplace cases and are not approved by a chat reply.

Owner questions are answered from the verified About copy exposed by the
read-only `/api/chatbot/business-info` endpoint. Collection requests and
contextual confirmations such as “ha din” return a structured marketplace
action link. The widget only renders links to approved marketplace routes on
the current site origin; unresolved links from AI-generated text are replaced
with a safe fallback.

## Script snippet

```html
<script
  src="https://your-bongorabd-host.example/frontend/widget.js"
  data-api-url="https://api.bongorabd.example"
  defer
></script>
```

## Requirements

- Serve `frontend/widget.js` over HTTPS.
- Serve the API over HTTPS.
- Add the exact production website origin to `CORS_ALLOWED_ORIGINS`.
- Set `MARKETPLACE_API_URL` to the marketplace HTTPS origin.
- Set MySQL credentials, `ADMIN_API_KEY`, and an optional approved AI provider key.
- Never place the API key or `ADMIN_API_KEY` in the integration snippet or widget source.

## Deployment

1. Back up MySQL and apply `database/schema.sql` through the reviewed migration process.
2. Copy `backend/.env.example` to `backend/.env` and populate production values.
3. Install `backend/requirements.txt`.
4. Start FastAPI behind a reverse proxy or application platform with HTTPS.
5. Deploy `frontend/widget.js` and verify the script version is cached safely.
6. Verify `/health`, a test chat session, and one known active rule.

## Troubleshooting

- `offline` status: verify API health, HTTPS certificates, CORS origin, and DNS.
- `401`: configure `ADMIN_API_KEY` and send `X-Admin-Key` for `/api/rules` CRUD routes.
- `503`: verify MySQL connectivity or provider fallback configuration.
- `429`: the API is applying its in-memory 60-request-per-minute IP limit.
- Session not restoring: verify UUID v4 storage and that host storage is not disabled.
- Product facts unavailable: verify `MARKETPLACE_API_URL`, marketplace
  reachability from the chatbot service, and the public catalog endpoint.
- Human handoff unavailable: sign in to the marketplace and verify the
  same-origin `/api/chat/handoff` endpoint and customer conversation access.

## Recovery

- Restore from a verified database backup before replaying missed chat records.
- Revert to the previous `widget.js` file and API deployment if a release fails.
- Rotate any exposed credentials immediately and restart the application.
