# Aegis MT4

**Autonomous Execution & Grid Intelligence System** - Version **0.18.0**

> **Disclaimer:** This is an experimental automated trading research system. Nothing here constitutes financial or investment advice. Automated trading carries substantial risk of loss.

## Architecture

| Component | Tech | Role |
|-----------|------|------|
| mt4/Experts/AegisMT4.mq4 | MQL4 (MetaTrader 4) | Execution engine: file-based IPC, multi-TF candle writes, per-account state |
| bridge/server.js | Node.js / Express | Bridge API: config store, status aggregation, Telegram alerts, news orchestration, web hosting |
| web/ | HTML + Vanilla JS + Lightweight Charts | Dashboard: live candles, pattern analysis, account management, order placement |

**Data flow:** EA → file writes (every 1s state, 10s candles) → bridge polls (500ms) → web UI (5s poll). Bridge → Telegram (margin alerts).

## Multi-Instance Support

The system supports **5 MT4 instances** running simultaneously:
- `default` (MetaTrader 4)
- `uat` (MetaTrader 4 - UAT)
- `ct` (MetaTrader 4 - CT)
- `fct` (MetaTrader 4 - FCT)
- `pct` (MetaTrader 4 - PCT)

Each instance has its own `Files` directory mounted to the bridge. The bridge discovers accounts automatically and displays them in the dropdown with friendly names (e.g., `UAT (502563413)`).

## Features

### Account Management
- **Per-account configuration**: Each account can be set to "Allow Trading" or "Monitoring-only"
- **Auto-save**: Radio button changes persist immediately
- **Monitoring-only accounts**: Order buttons are disabled; Execute suggestions are blocked

### Live Market Data
- **Multi-TF candles**: EA writes all 9 timeframes (M1, M5, M15, M30, H1, H4, D1, W1, MN) every 10s
- **Real-time chart**: Lightweight Charts library with crosshair price overlay
- **Pattern analysis**: 16 candlestick patterns detected every 5s (not locked to candle close)

### Trading Interface
- **Semi-Autonomous mode**: Manual Execute/Dismiss on suggestions
- **Fully-Autonomous mode**: Engine runs automatically (per-account toggle planned for v0.16.1)
- **Draggable price lines**: Buy-Limit and Take Profit lines can be dragged on the chart
- **Drawing tools**: High/Low trend lines with spline interpolation

### News Scan
- **RSS feeds**: Configurable per symbol (ND100, XAUUSD)
- **Keyword matching**: Filters news by keywords (CPI, FOMC, NFP, rate, inflation)
- **Telegram alerts**: Optional notifications on matched news

### Risk Management
- **Margin level monitoring**: Displays current margin level with status (VERY SAFE / SAFE / WARNING / DANGER)
- **Telegram margin alerts**: WARNING (<1000%) once per drop; DANGER (<=500%) every 5 min until recovery
- **Exposure cap**: Placeholder math (`floor(equity/multiplier)*0.01`) — real enforcement in v0.16.1

## Quick Start

### Prerequisites
- Docker + Docker Compose
- MT4 terminal(s) running in Docker (linuxserver/wine-based)
- Node.js 20+ (for local development)

### Installation
```bash
cd ~/aegis-mt4
docker compose up -d --build
```

### MT4 Setup
1. Copy `AegisMT4.mq4` to your MT4 instance's `MQL4/Experts` folder
2. Recompile in MetaEditor (F7)
3. Attach to charts (one per symbol you want to monitor)
4. The EA auto-detects the account number via `AccountNumber()`

### Dashboard Access
- Open `http://<host>:8765` in your browser
- Select account from dropdown
- Select symbol and timeframe
- Configure strategy parameters

## Configuration

### Account Settings
- **Allow Trading**: Account can receive orders from the dashboard
- **Monitoring-only**: Account is read-only; order buttons are disabled

### Strategy Parameters (v0.16.1 — placeholder until v0.16.1)
- `Base Lot Size`: 0.01
- `Grid Distance`: 100 pts (static fallback)
- `Equity Multiplier`: 1000
- `Grid Min/Max`: 50 / 300 pts
- `Grid Step %`: 25%
- `ATH Threshold %`: 0.15
- `TP Min/Max`: 10 / 120 pts
- `Tier 1 Mult`: 0.1
- `Tier Step`: 0.2

### News Configuration
- **Enabled/Disabled**: Toggle news scanning
- **Schedule**: Minutes between scans (default: 15)
- **Keywords**: Comma-separated list (default: CPI, FOMC, NFP, rate, inflation)
- **RSS Feeds**: One per symbol (default: Investing.com RSS)
- **Telegram Alerts**: Checkbox to enable Telegram notifications

## File Transport (v0.14.0+)

The EA communicates with the bridge via **shared filesystem** instead of HTTP WebRequest (which fails in Wine). Files are written to `MQL4/Files` and mounted to the bridge's `/app/bridge/ea_files/<instance>/` directory.

### File Naming Convention
- `state_<accountId>.json` — Account state (balance, equity, margin)
- `candles_<accountId>_<symbol>_<tf>.json` — OHLCV data (300 bars)
- `positions_<accountId>_<symbol>.json` — Open positions
- `orders_<accountId>_<symbol>.json` — Pending orders
- `command_<accountId>.json` — Trade commands (bridge → EA)
- `command_result_<accountId>.json` — Execution results (EA → bridge)
- `candlereq_<accountId>.json` — On-demand candle requests

### Atomic Writes
The EA uses a **tmp → rename** pattern to prevent torn reads:
1. Write to `state_<acct>.json.tmp`
2. Rename to `state_<acct>.json`

The bridge only reads the final `.json` file.


## Technical Analysis & S/R Levels

The dashboard calculates Support and Resistance levels using a hybrid **Price-Action & Pivot** methodology, specifically tuned for ND100 and XAUUSD day/swing trading.

| Level | Method | Line Style | Strategic Role |
| :--- | :--- | :--- | :--- |
| **S1 / R1** | **Prior Day Low / High (PDL/PDH)** | **Solid** | **Liquidity Sweeps:** Primary zones where stop-losses cluster. Used for M15 wick rejection triggers. |
| **S2 / R2** | **Classic Daily Pivot S1/R1** | **Dashed** | **Intraday Targets:** Mean-reversion zones. Often act as TP1/TP2 after a liquidity sweep. |
| **S3 / R3** | **Classic Daily Pivot S2/R2** | **Dotted** | **Invalidation/Extended:** Secondary structural walls. Used for extended swing targets or invalidation checks. |

**Calculation Logic:**
- **Pivots:** Calculated from the prior completed daily candle: `P = (H+L+C)/3`, `R1 = 2P - L`, `S1 = 2P - H`, etc.
- **Fallback:** If prior day data is missing (e.g., weekend gaps), the system falls back to the min/max of the last 50 candles with a 20% offset.
- **BL/TP Guidance:** The Buy-Limit and Take Profit inputs automatically default to S1 and R1 respectively to provide immediate, actionable guidance for Semi-Autonomous execution.

## Version History

See [CHANGELOG.md](docs/CHANGELOG.md) for detailed release notes.

## Known Issues

- **Pattern analysis timing**: Patterns are detected every 5s, not locked to candle close. They can appear/disappear as candles develop.
- **Per-symbol positions**: A symbol with no EA attached won't appear in the positions list.
- **Grid distance**: Currently static (100 pts). Dynamic adjustment based on news sentiment is planned for v0.16.1.
- **Gates logic**: H1 RSI, ATH zone, exposure cap are placeholder math. Real enforcement in v0.16.1.

## Roadmap

### v0.16.1 (Next)
- Per-account engine state (Fully-Autonomous toggle per account)
- AEGIS-faithful strategy parameters (replace "Risk % per trade" / "Daily Loss Limit %")
- Real `gates()` math: H1 RSI threshold, 4-week ATH zone, exposure cap
- Dynamic grid distance: min/max user-defined, news sentiment adjusts (bullish=nearer, bearish=longer)
- Telegram margin alerts: WARNING (<1000%) once, DANGER (<=500%) every 5 min
- Account detail panel: Balance, Equity, Free Margin, Margin Level (%), Margin, Trade count

### v0.17.43
- News scan overhaul: per-symbol keywords & RSS with defaults/unchecked/custom
- 3-frame layout: left sidebar (persistent), top-right chart (expandable), bottom-right details (collapsible)
- Mobile-responsive design

### v0.18.0
- Layout persistence (localStorage)
- Mobile optimizations
- Bug fixes

## License

This project is for research and educational purposes only. No warranty is provided.

## Acknowledgments

- [Lightweight Charts](https://github.com/tradingview/lightweight-charts) by TradingView
- [AEGIS](https://github.com/bhadip/aegis) by bhadip (reference architecture)
- [linuxserver.io](https://www.linuxserver.io/) for Wine-based MT4 Docker images

## Documentation

Single source of truth lives in `docs/`:

- `docs/CHANGELOG.md` — full revision history (all versions)
- `docs/DESIGN.md` — system architecture (EA ↔ bridge ↔ web)
- `docs/REQUIREMENTS.md` — functional & non-functional requirements
- `docs/DEPLOYMENT.md` — Docker, Cloudflare Tunnel, KasmVNC notes

The root `VERSION` file is the runtime version marker (read by the bridge
health endpoint). Do not maintain separate changelog/version files in root.
