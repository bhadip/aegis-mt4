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
