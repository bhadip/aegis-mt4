# Aegis MT4 - Design Document

**Version:** 0.1.0

## Architecture
`MT4 EA (mt4-desktop container) <-> Bridge + Web (aegis-mt4 container, network_mode: host)`

### MT4 Expert Advisor (MQL4)
- Attached to one chart (primary TF, e.g. H1).
- `EventSetMillisecondTimer(10)` polls the bridge for commands and data requests.
- `WebRequest()` pushes state deltas and candle responses.
- Multi-TF candles served via `iOpen/iHigh/iLow/iClose(NULL, PERIOD_*, shift)`.

### Bridge Service (Node.js, in container)
- Express + WebSocket; serves static web app and `/api`.
- UUID-idempotent command queue held in `/app/bridge/data` (named volume).
- JWT auth with blacklist for logout; Telegram notifier; LRU cache per account.
- Connection pool keyed by `account_id` header to route to the correct MT4 instance.

### Web App (vanilla JS)
- TradingView Lightweight Charts v4 + custom drawing plugin.
- Renders candles, S/R, trend lines, pattern markers, and the user's Buy-Limit & TP lines together.
- Color config panel writes to `bridge/config/colors.json` and broadcasts via WS.
- Focus/Overview toggle for order lines; lot input field with auto-reset.

## Networking (KasmVNC Correction)
Because MT4 runs inside the `mt4-desktop` container, the `aegis-mt4` bridge uses `network_mode: host`.
The MT4 EA must point to the host's LAN IP (e.g., `http://192.168.x.x:8765`) or `host.docker.internal`.

## Latency
MT4->Bridge 1-5 ms; Bridge processing <1 ms; Bridge->Browser WS 1-10 ms. Total < 50 ms p95.


## Responsive Layout (Mobile vs Desktop)

- **Desktop (>900px):** two-column — `aside#sidebar` (settings drawer: Account Detail, Trade Setup, Grid Settings, Grid Distance Table, News Scan, Drawing, Patterns, Colors) + `section.main-area` (chart → Decision Gates → Open Positions → Pending Orders).
- **Mobile (≤900px):** the settings drawer is **off-canvas** (`#sidebar{display:none}`), and `.main-area` becomes full-width and **scrollable** (page height auto, not viewport-clamped). Two floating action buttons appear bottom-right: ⚙ (opens the settings drawer as a full-screen overlay) and ⛶ (Fullscreen API toggle).
- **Chart touch handling:** `#chart-frame{touch-action:pan-y}` so vertical swipes scroll the page; `#chart canvas{touch-action:none}` so the chart still pans/zooms on direct touch. This prevents the chart from hijacking page scroll (the Y-axis-to-0 bug).
- **Tables on mobile:** `overflow-x:auto` + `white-space:nowrap` so wide positions/orders tables scroll horizontally instead of clipping; tabular numerals for alignment.
- **PWA:** `web/manifest.json` + `<link rel="manifest">` enables "Add to Home Screen" (standalone, no URL bar); the ⛶ button gives ad-hoc fullscreen via the Fullscreen API.

## KasmVNC / MT4 Access Topology

- MT4 runs in Docker container **`mt4-desktop`** (image `mt4-desktop-custom`), with **KasmVNC on internal port 3000**, published as **host port 9090** (`0.0.0.0:9090->3000`).
- A **`mt4-https-proxy`** container (Caddy) fronts it for TLS on the LAN.
- Internet exposure: Cloudflare Tunnel maps **`mt4.prasanti.com` → localhost:9090** (KasmVNC).
- **Aegis** bridge runs in container `aegis-mt4` on **host 8765**; Cloudflare Tunnel maps **`aegis-mt4.prasanti.com` → localhost:8765**.
- **SSO:** both hostnames share one Cloudflare Access application (Google OAuth). The "Open MT4" link in Aegis opens `mt4.prasanti.com` in a new tab; the existing Access session carries over (no re-login). App-level token gating (logout revokes MT4) is the design under approval (see REQUIREMENTS FR-A3).
