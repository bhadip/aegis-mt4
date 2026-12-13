```md
# Aegis MT4 — Changelog
Shipped: EA 0.17.76 · Bridge 0.18.70 · Web 0.18.71 · 2026-12-13

## EA 0.17.76 — configurable symbol list
- OnTimer candle push reads `symbols_<acct>.txt` (one symbol/line); falls back to XAUUSD + .ND- if absent. Add USOIL.sp / BITCOIN by editing the file — no recompile.

## EA 0.17.75 — multi-symbol candle push
- Pushes candles for both XAUUSD and .ND- regardless of attached chart.

## EA 0.17.71 — stale positions/orders fix
- WritePositions/WriteOrders keep a persisted on-disk symbol list (`positions_list_/orders_list_`); a symbol whose orders all close is overwritten with `[]` across reloads. Eliminates closed tickets lingering in web OPEN POSITIONS / PENDING ORDERS.

## EA 0.17.69 — margin fallback
- If `AccountMargin()` returns 0, sum per-order `MarketInfo(...,MODE_MARGINREQUIRED)*OrderLots()`.

## EA 0.17.68 — version-leak fix
- Corrected OnTimer version write that emitted the literal token `'+NEW_VER+'`.

## EA 0.17.66–67 — CashbackForex trailing stop
- 3-param trailing: `trailingStart` (profit pts to activate), `trailingStop` (pts behind price for SL), `trailingStep` (min improvement pts to move SL). Validation rejects stop<=0, step<=0, start<stop, step>stop, closed tickets (err 5), missing (4054). OnTimer auto-purges closed rows from `trailing_<acct>.csv`.

## Web 0.18.71 — candle display fix (weekend wall + wrong dates)
- Removed bogus `time - serverOffset` shift (was pushing Fri 23:29 to "Sat"); dates now match MT4.
- Initial view zooms to last ~80 bars so the low-vol tail renders like MT4 instead of a flat wall.

## Bridge 0.18.69–70
- `/api/candles` weekend guard (superseded by web fix); MONITOR_SL formatter shows trailingStart/Stop/Step + true symbol.

## ARCHIVED — legacy entry-signal engine (suggestionTick)
- The previous LR-deviation + ATR + news-sentiment engine (bridge `suggestionTick()` L642, gates L656–669, trigger L372–374) is **archived** and will be replaced by the new grid-aware Buy-Limit suggestion workflow (see DESIGN_ENTRY_SIGNAL.md). Code retained for reference; not invoked in the new flow.
