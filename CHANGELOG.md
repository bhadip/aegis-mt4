# Aegis MT4 - Changelog

## v0.18.93 (2026-12-16)
### Bridge
- **Gate-transition Telegram trigger**: Send suggestion when gates transition from blocked→green (e.g., delete pending order), in addition to 0.15% price change
- **Order detection**: Bridge now checks orders file instead of command_result file (EA only writes result on errors)
- **BUY_LIMIT enforcement**: All execute paths now send BUY_LIMIT instead of market orders

### EA
- **Trailing retention fix**: Active trailing file no longer deleted on transient OrderSelect failures
- **Price-unit trailing**: Trailing params interpreted as price units ($15/$10/$1) instead of points
- **Grid table formula**: Per-level contiguous bands (Min/Max/Current) instead of global interpolation

### Web
- **Mobile scroll fix**: Off-canvas sidebar drawer, full-width main area, legible tables
- **Floating settings button**: ⚙️ button on mobile to toggle settings drawer
- **Gates below chart**: Decision Gates panel relocated directly below chart (always visible)
- **Trend color**: M15 Trend number colored green/yellow/red by slope
- **Cursor pointer**: Suggestion button shows hand cursor on hover
- **Status sync**: Web dashboard updates when Telegram Execute/Dismiss actions occur

### Execute Loop
- **End-to-end proven**: Telegram Execute → BUY_LIMIT placed → ticket → confirmation → button sync
- **Dashboard Execute**: Click suggestion → places BUY_LIMIT → updates status → Telegram notification

## v0.17.85 (2026-12-15)
### EA
- **Trailing migration**: Pending→Active migration with delete-on-success logic
- **OrderType filter**: Only arm trailing on OP_BUY positions

## v0.18.72 (2026-12-14)
### Web
- **Live floating $**: Positions/orders poll every 5s (was only on init)
- **Decision Gates panel**: 8 gates (Data, Ceiling, Budget, Margin, Grid, Floor, Risk, M15 Trend) with emoji status
- **Suggestion buttons**: Clickable suggestion line below gates

## v0.18.76 (2026-12-13)
### Bridge
- **Engine rework**: Per-level grid table, slope computation, emoji status
- **Telegram integration**: sendTelegramWithButtons for Execute/Dismiss

## v0.18.77 (2026-12-12)
### Bridge
- **Grid table fix**: Contiguous per-level bands (Min/Max/Current)
- **Gate G**: Uses table's Current value for next level

## v0.17.78 (2026-12-11)
### EA
- **Trailing pending write**: EA writes trailing params on order placement

## Initial (2026-11-21)
- Base Aegis MT4 system with grid trading, risk scoring, news scan
- Bridge architecture with EA file-based communication
- Web dashboard with chart, positions, orders
