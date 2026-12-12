```md
# Aegis MT4 — Changelog

## v0.17.68 (EA) / v0.18.64 (bridge) — 2026-12-12
- **Fix (EA):** corrected OnTimer version-write leak that emitted the literal token `'+NEW_VER+'` into `version_<acct>.json`; now writes the real version string.
- **Feature (EA):** CashbackForex 3-parameter trailing stop — `trailingStart` (profit pts to activate), `trailingStop` (pts behind price for SL), `trailingStep` (min improvement pts to move SL).
- **Validation (EA):** rejects `trailingStop<=0`, `trailingStep<=0`, `trailingStart<trailingStop`, `trailingStep>trailingStop`; rejects closed tickets (error 5) and missing tickets (4054) instead of falsely reporting success.
- **Robustness (EA):** OnTimer trailing loop auto-purges closed-position rows from `trailing_<acct>.csv`, eliminating the `unknown ticket ... OrderModify` weekend spam.
- **Bridge:** MONITOR_SL Telegram formatter shows `trailingStart/Stop/Step` and the correct order symbol.
- **Menu:** `scripts/test/trade_menu.sh` option 5 prompts for the 3 trailing parameters.

## v0.17.67 (EA)
- MONITOR_SL now `OrderSelect`s the ticket before validating; result includes true `OrderSymbol()`.

## v0.17.66 (EA)
- Rebuilt OnTimer with balanced braces (trailing logic + state/candle push).

## v0.17.65 (EA)
- Introduced CashbackForex trailing params + validation (brace structure defect fixed in 0.17.66).

## v0.17.61–64 (EA)
- Multi-symbol `WriteOrders`/`WritePositions`; numeric JSON parsing for MONITOR_SL; enriched command_result with action + old/new values.

## v0.18.x (bridge)
- `pumpCommands` pass-through `eaCmd` (preserves action/ticket/lots/params); action-aware Telegram; error branch shows attempted old>new; success gated on `error===0`.
