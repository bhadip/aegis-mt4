```md
# Version History

| Date | EA | Bridge | Notes |
|------|----|--------|-------|
| 2026-12-12 | 0.17.68 | 0.18.64 | Version-leak fix; CashbackForex trailing + validation + CSV self-cleanup; menu option 5 |
| 2026-12-11 | 0.17.67 | 0.18.64 | MONITOR_SL OrderSelect + true symbol |
| 2026-12-11 | 0.17.66 | 0.18.63 | OnTimer brace rebuild |
| 2026-12-11 | 0.17.65 | 0.18.62 | Trailing params introduced |
| 2026-12-11 | 0.17.61 | 0.18.59 | Multi-symbol orders/positions; numeric MONITOR parse |
| 2026-12-11 | 0.17.57 | 0.18.56 | Action-aware Telegram |
| 2026-12-11 | 0.17.56 | 0.18.55 | Raw command dump |
| 2026-12-11 | 0.17.55 | 0.18.54 | Action dump |
| 2026-12-11 | 0.17.54 | 0.18.53 | Print-based MODIFY debug |
| 2026-12-11 | 0.17.53 | 0.18.52 | Precise MODIFY injection |
| 2026-12-11 | 0.17.51 | 0.18.51 | Stray block cleanup |

```mql4
// Trailing param semantics (CashbackForex)
// trailingStart : profit (points) required before trailing activates
// trailingStop  : distance (points) from current price where SL is placed
// trailingStep  : minimum SL improvement (points) required to issue OrderModify
// Valid: trailingStop>0, trailingStep>0, trailingStart>=trailingStop, trailingStep<=trailingStop
```
