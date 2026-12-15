# Project Technology Used

## BongoraBD Marketplace

- **Language:** Python 3
- **Runtime:** Python standard-library `http.server` / `ThreadingHTTPServer`
- **Backend:** Custom modular Python HTTP/API handlers
- **Frontend:** HTML5, CSS3 and vanilla JavaScript
- **Database:** SQLite
- **Web server:** Development HTTP server; Gunicorn candidate for Linux
- **WSGI:** `wsgi.py`
- **Media processing:** Pillow
- **PDF/export:** ReportLab and project-specific invoice/export modules
- **Testing:** Python `unittest`/pytest; Node.js Playwright browser tests
- **Windows launcher:** Batch (`.bat`) scripts
- **Operating system support:** Primary Windows local setup; Linux deployment candidate

## Integrated Chatbot

- **Language:** Python 3
- **API framework:** FastAPI
- **ASGI server:** Uvicorn
- **Data source:** MySQL via `mysql-connector-python`
- **Configuration:** `python-dotenv`
- **AI integration:** Google Generative AI package
- **Frontend:** Static HTML and JavaScript widget
- **Testing:** pytest and HTTPX

## Cloudflare Migration Staging

- **Language:** TypeScript
- **Runtime:** Cloudflare Workers
- **Local tooling:** Wrangler
- **Database target:** Cloudflare D1
- **Object storage target:** Cloudflare R2
- **Cache target:** Cloudflare Workers KV
- **Static asset target:** Cloudflare Workers Static Assets or Pages
- **Package manager:** npm
- **Type tooling:** TypeScript
- **Local test engine:** Node.js 24 built-in `node:test` and `node:sqlite`
- **Local Worker types:** `@cloudflare/workers-types`

## Existing Test and Development Tools

- **Browser automation:** Playwright
- **JavaScript runtime:** Node.js
- **Package managers:** npm and pip
- **Source control:** Git and GitHub
- **Editor:** Visual Studio Code
- **Security/data tools:** Project-specific backup, encryption, migration, secret-scan
  and audit scripts

## Status

The live/local application currently uses Python and SQLite. TypeScript and
Cloudflare components exist only as an isolated staging package under
`cloudflare/`; they are not yet the production runtime.
