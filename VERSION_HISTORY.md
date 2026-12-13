```md
# Version History

| Date | EA | Bridge | Web | Notes |
|------|----|--------|-----|-------|
| 2026-12-13 | 0.17.76 | 0.18.70 | 0.18.71 | Configurable symbols; stale pos/orders fix; candle display (dates+zoom) fix; trailing stop; margin fallback; version-leak fix; legacy engine archived |
| 2026-12-11 | 0.17.68 | 0.18.64 | — | CashbackForex trailing + validation + CSV self-cleanup |
| 2026-12-11 | 0.17.57 | 0.18.56 | — | Action-aware Telegram |
| 2026-12-11 | 0.17.51 | 0.18.51 | — | Stray-block cleanup |

```text
# Adding a symbol to an account (no recompile):
#   edit <instance>/MQL4/Files/symbols_<acct>.txt, one symbol per line, e.g.
#   XAUUSD
#   .ND-
#   USOIL.sp
#   BITCOIN
# Reload EA; web dropdown updates once candle files appear.
```
