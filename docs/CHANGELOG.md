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

# Changelog

## [0.17.43] - 2026-12-01
### UI & Layout
- **Header layout**: Left section (version/account) fixed width, Events block expands to fill center space, News Summary pinned right. No more truncation.
- **Events header**: Bigger font (0.85rem), distinct emojis (🔮 NEXT, 📜 PAST), uses available space.
- **Simulator overlay**: Anchored to chart top-left, full chart height, rounded corners.
- **Simulator sliders**: CSS flex layout fills overlay height; Balance + symbol sliders in one row with identical structure.
- **Simulator inputs**: Unified number fields (no duplicate display); comma-formatted with thousands separators + 2 decimals.
- **Simulator highlight**: Amber background on changed values (Price, Floating $, Balance, Equity, Free Margin, Margin Level, Trade, simulator inputs); Margin Level uses background-only highlight so % font color survives.

### Table Formatting
- **OPEN POSITIONS & PENDING ORDERS**: 11-column `<colgroup>` alignment; Entry/TP/SL/Price/Lot/Floating $ right-aligned with monospace font; "Current" renamed to "Price"; Type column under Price slot in Orders.

### Trade Setup
- **Cushion per-symbol**: Saved/loaded correctly per symbol (bridge whitelist + disk persistence + unconditional load). Default 0%.
- **Cushion logic**: cushion% = % of TP-BL range to REDUCE (half from each side). 0% = full profit; 100% = no profit. Chart BL/TP lines move live.
- **'↻ Setup' button**: Blue when BL/TP modified, grey when at suggested values.
- **'Order+Monitor' button**: Blue when trading allowed, grey when monitoring-only.

### Chart & Drag
- **BL/TP drag**: RAF-throttled for smoothness; BL clamped ≤ current-0.01, TP clamped ≥ current+0.01.
- **Zoom**: fitContent() on initial load; Reset Zoom button top-left of chart.

### Economic Events (v0.17.41)
- **Backend**: Node.js in existing bridge (no Python/FastAPI). ForexFactory weekly JSON + rolling 7-day cache + hardcoded fallback.
- **Frontend**: Vanilla JS, 2-line header block (🔮 NEXT / 📜 PAST), polled every 60s.
- **Telegram alerts**: Pre-alert (configurable mins before), release alert (🟢/🟡/🔴 emoji based on favorability for LONG bias).
- **Config**: `event_telegram_alert_mins` (default 15), `event_dashboard_past_mins` (default 120) in News Scan panel.

### Risk Disclosure
- Economic-event alerts are informational only; never auto-place/close orders.
- ForexFactory can be geo/IP-blocked; fallback shows `Unretrievable` (non-real data).
- Cushion affects displayed BL/TP prices; enforcement gates are v0.18.0.

## [0.17.15] - 2026-11-30
### Fixed
- **News Telegram cadence**: Single scheduler, per-instrument busy/quiet intervals (ND100 120/240min, Gold 60/120min). No more 5/10-min spam.
- **Settings revert**: loadGridTable no longer overwrites inputs when user has unsaved edits (dirty flag).
- **EA version UNKNOWN**: cleanupLegacy preserves version_*.json; EA rewrites version file every state push (self-heals).
- **News summary left**: News alerts no longer create banner entries; summary lives only in header-right.
- **Chart flicker/blank**: S/R + BL/TP + focus series rebuild ONLY on symbol/tf/account change. Live 5s polls just update last candle.
- **Focus → news schedule**: focusTrade updates currentNewsInst and reloads news config/detail.
- **Splitter empty space**: Splitter max capped to details content height; chart redraws after move.
- **Reset Zoom**: Moved to top-left.

## [0.17.16] - 2026-11-30
### Fixed
- **ROOT CAUSE of thin/clustered/empty candles**: EA PushCandles stops at first non-monotonic bar (never emits bad file). RECOMPILE REQUIRED.
- **Web candle validation**: sanitizeCandles() drops non-finite/non-monotonic bars; >50% bad = "history loading" flag.
- **Robust rebuild**: setData([]) then setData(clean) on symbol/tf/account change.
- **Force refresh**: /api/candles?refresh=1 deletes stale file; web auto-retries once; floating ↻ button.
- **Floating Symbol pill**: Top-right fixed-position pill with Symbol select + refresh button; stays in sync with sidebar.

## [0.17.17] - 2026-11-30
### Added
- **UI Overhaul**: TRADING MODE, CHART MODE, ACCOUNT SETTINGS moved to header center (compact buttons). Floating symbol/timeframe pill + refresh + reset-zoom at top-left of chart. Lot Size moved to top of Trade Setup. BL/TP swapped (TP above for LONG). Buttons side-by-side: '↻ Setup' & 'Order+Monitor'.
- **Balance Slider**: Click 'Balance' in Account Detail to open vertical slider. Slide up = topup, down = withdraw. Live calculation: Equity=Balance+Trade, Free Margin=Equity-Margin, Margin Level=Free Margin/Margin*100%. Color updates live. Close slider reverts to actual numbers.
- **Max Entry Price**: Displayed per symbol in Grid Settings panel. Formula: ATH - (ATR% × LR). Helps enforce discipline (never open at/above this price).
- **LR Display Fix**: Now shows configured LR weeks from gridSettings, not EA's hardcoded value.
- **News Scheduler Fix**: Added 5-min minimum cooldown between scans. Track schedule changes to reset timer. Removed immediate startup scan. Prevents rapid-fire (11-min gaps).
- **Risk Score**: Removed from Account Detail (redundant with header). Header shows current symbol's news risk.

## [0.17.18] - 2026-11-30
### Fixed
- **ROOT CAUSE of blank UI (v0.17.17 regression)**: Top-level DOM access threw and aborted script before init(). Removed ALL top-level DOM access; wiring now happens inside init()/wireUI().
- **Defensive init**: Each init step wrapped in try/catch so one failing API can't blank entire dashboard.
- **Clean app.js rewrite**: Replaced fragile stacked replace() patches with one self-consistent file.
- **Max price endpoint**: Now returns configured lrWeeks so LR display reflects user's per-symbol setting.

## [0.17.19] - 2026-11-30
### Fixed
- **ROOT CAUSE of blank chart / empty pill / 0.00 BL-TP / stale 2500 multiplier (v0.17.18 regression)**: v0.17.17 moved Symbol+Timeframe into float pill and removed sidebar selects, but app.js still read $('symbol-select').value/$('tf-select').value unguarded in loadCandles/loadGridTable/placeOrder/saveGrid, and loadSymbols bailed with if(!select)return. Added getSymbol()/getTF() helpers (float pill first, sidebar fallback, last-known fallback) and made loadSymbols populate pill even when sidebar select absent.

## [0.17.20] - 2026-11-30
### Fixed
- **Header left content restored**: Account info (version, symbol, status) now displays in header-left column alongside mode toggles in header-center.
- **Button states fixed**: '↻ Setup' button always enabled (resets BL/TP to suggested values). 'Order+Monitor' greyed/disabled only when account is monitoring-only.
- **Max Entry formula corrected**: Now ATL + (Max%ofLR × LR) instead of ATH - (ATR% × LR). For LONG-only strategy, max entry is above All-Time Low within configured percentage of Lookback Range.

## [0.17.21] - 2026-11-30
### Fixed
- **Pill display**: Float symbol pill now shows full symbol name (ND100 not ND10) with min-width: 80px.
- **Trade calculation**: Account Detail 'Trade' field now shows sum of all floating profits from open positions (fetched from /api/positions).
- **Balance slider**: Modal repositioned to top-right (over chart area, not sidebar). Account Detail panel stays clear. Slider now adjusts Balance simulation (not Trade). Trade stays as actual floating profit.
- **Risk Score removed**: Redundant row removed from Account Detail (header shows current symbol's news risk).
- **Target Profit Safe Cushion**: New input below Lot Size (default 10%). Per-symbol setting saved in gridSettings. Formula: narrows TP-BL range by cushion% (half from each side).

## [0.17.22] - 2026-11-30
### Fixed
- **Trade calculation**: Positions now load before gates, ensuring Trade shows actual floating profit sum on initial page load.
- **Simulator redesign**: Replaced modal with side-by-side panel next to Account Detail. Mac-style close (✕) and reset (↻) buttons. Shows 'SIMULATED' in red. Per-symbol sliders for price adjustment. Splitter auto-adjusts to show all positions.
- **Cushion logic fixed**: Cushion% now represents percentage of original range to KEEP. Reducing cushion reduces profit (conservative). Increasing cushion increases profit (aggressive). Chart BL/TP lines move live.
- **Cushion per-symbol**: Now saves/loads correctly per symbol. Trade Setup shows readonly cushion% for current symbol.
- **Table formatting**: Entry, TP, SL, Price, Floating $ now show thousand separators + 2 decimals, right-aligned. 'Current' column renamed to 'Price'.

## [0.17.23] - 2026-11-30
### Fixed
- **Cushion logic (corrected per spec)**: cushion% = % of TP-BL range to REDUCE (half from each side). 0% = full profit (aggressive); 10% = range shrinks 10%; 100% = no profit. Chart BL/TP lines move live to cushioned prices.
- **Cushion per-symbol leak (ROOT CAUSE)**: bridge /api/grid-settings whitelist was DROPPING safeCushion, so it never persisted per symbol. Added 'safeCushion' to whitelist and to buildGridConfig result. Now saves/loads correctly per symbol.
- **Trade on initial load**: loadPositions updates actualNumbers.trade immediately with sum of floating profits.
- **Simulator**: side-by-side panel below Account Detail. Vertical Balance slider (Topup/Withdraw/Balance). Per-symbol price sliders beside it. EA tag shows [SIMULATED] in red while open. Splitter auto-adjusts.
- **Table formatting**: Entry/TP/SL/Price/Floating $ with thousand separators + 2 decimals, right-aligned. 'Current' renamed 'Price'.
- **Clean rewrites** of app.js/index.html/style.css per SOP (no top-level DOM; defensive init).

## [0.17.24] - 2026-11-30
### Fixed
- **Drag smoothness**: Moved updateTargetProfit() and updateSetupButtonState() to pointerup instead of pointermove for smoother TP/BL line dragging.
- **'↻ Setup' button color**: Now blue (btn-active) when BL/TP modified, grey (btn-inactive) when at suggested values.
- **'Order+Monitor' button color**: Now real grey (btn-inactive) when monitoring-only, blue (btn-active) when trading allowed.
- **Simulator overlay position**: Moved from left:260px to left:290px to avoid covering Account Detail.
- **Balance slider scale**: Now dynamic - withdraw scale reaches ML 500%, topup scale matches or reaches ML 2000%.
- **Symbol sliders sync**: Fixed - now keeps original positions copy, slider changes reflect in both slider display and OPEN POSITIONS table. Reset/Close restores actual EA prices.
- **EA version independence**: EA version no longer bumped with web app. Only changes on EA logic updates.

## [0.17.25] - 2026-11-30
### Fixed
- **Drag smoothness**: BL/TP drag now throttled via requestAnimationFrame — DOM writes batched to one per frame. No more jank.
- **Price constraint**: BL clamped below current price (BL ≤ current − 0.01); TP clamped above current price (TP ≥ current + 0.01). Prevents nonsensical LONG entries.
- **Slider ↔ table sync (ROOT CAUSE)**: updateSimulatedPositions() was mutating window._positions in place, compounding adjustments on every slider move. Now: never mutate. renderPositionsTable computes simulated Price/Floating $ on-the-fly from window._originalPositions + symbolAdjustments. Slider value and table value are now mathematically identical.
- **loadPositions refresh**: Re-fetches from EA and refreshes _originalPositions snapshot, so simulator stays in sync with live data.
- **Reset/Close**: No longer needs to restore positions (nothing was mutated); just clears adjustments and re-renders.

## [0.17.26] - 2026-11-30
### Fixed
- **Drag smoothness**: Now updates chart line position immediately on pointermove (cheap), defers input field update to RAF. Feels native.
- **Slider heights**: All 3 sliders (balance + 2 symbols) now 160px tall for visual consistency.
- **Table alignment**: Added Lot column to both tables. Columns aligned: #, Ticket, Symbol, Open Time, Entry, TP, SL, Price/Type, Lot, Floating $ (positions only), Action.
- **PENDING ORDERS**: 'Price' renamed to 'Entry', Type column moved to align with Price column of OPEN POSITIONS.

## [0.17.27] - 2026-11-30
### Fixed
- **Slider shaking (final fix)**: Price label updates now also debounced via RAF with per-symbol tracking. Slider move → label updates once per frame, not on every input event.
- **Cushion per-symbol (root cause)**: loadGridTable was triggering input events when setting values, which set gridSettingsDirty=true and prevented subsequent loads. Now uses change event (bubbles:false) to avoid triggering the dirty flag.
- **Precise inputs**: Added number input fields for Balance adjustment and each symbol's simulated price. Type exact values instead of dragging sliders.

## [0.17.28] - 2026-11-30
### Fixed
- **Slider shake**: Debounced table re-render via RAF.
- **Cushion per-symbol**: loadGridTable() completes before applyCushionAndSync().
- **Slider scale**: ±30% of current price (e.g., Gold $3000 → $2100-$3900).

## [0.17.29] - 2026-11-30
### Fixed
- **Unified slider numbers**: Each slider now has ONE number (the precise input field). Slider and input stay in sync. No duplicate display.
- **Simulator layout**: All 3 sliders (balance + symbols) aligned in one row with consistent height. Simulator overlay top-left aligns with chart top-left.
- **Removed redundant price label**: The precise input IS the display. No separate label below slider.

## [0.17.30] - 2026-11-30
### Fixed
- **Simulator anchored to chart**: JS positions overlay at chart top-right, height = chart height, rounded corners restored. Re-anchors on window resize.
- **Same-row numbers**: Balance + symbol columns now identical structure (header / slider / number) so the 3 number fields line up horizontally.
- **Balance slider sync**: Dragging balance slider updates its text field live (comma-formatted signed value).
- **Comma formatting everywhere**: All simulator numbers use thousands separators + 2 decimals; inputs are text fields that parse commas.

## [0.17.31] - 2026-11-30
### Fixed
- **Simulator top-left anchor**: Corrected from top-right to top-left.
- **Slider height**: Sliders now stretch to full overlay height via double-rAF measurement.
- **Comma format**: All numbers show thousands separators + 2 decimals.

## [0.17.32] - 2026-11-30
### Fixed
- **Simulator top-left + full-height sliders**: Anchored to chart top-left corner; sliders fill overlay height.

## [0.17.33] - 2026-11-30
### Added
- **Economic Events**: ForexFactory weekly JSON + rolling 7-day cache + hardcoded fallback. GET /api/events, POST /api/events/refresh. Header shows NEXT/PAST 2 lines.

## [0.17.34] - 2026-11-30
### Fixed
- **Slider fill**: CSS flex layout makes sliders fill overlay height.
- **Table alignment**: 11-column colgroup with fixed layout; Type under Price column.
- **Sim highlight**: Amber background on changed values.

## [0.17.35] - 2026-11-30
### Fixed
- **Cushion per-symbol**: Regex-based whitelist rewrite ensures safeCushion persists to disk.
- **Slider fill**: ResizeObserver + explicit px height.

## [0.17.36] - 2026-11-30
### Fixed
- **Cushion debug**: Added console.log to saveGrid and loadGridTable.

## [0.17.37] - 2026-11-30
### Fixed
- **Cushion stale carry-over**: loadGridTable sets cushion input unconditionally (||0).
- **Cushion default mismatch**: buildGridConfig default safeCushion = 0 (was 10).
- **Persistence guarantee**: POST writes grid-settings.json to disk.
- **Slider fill**: ResizeObserver + explicit px height.

## [0.17.38] - 2026-11-30
### Fixed
- **Cushion persist**: Regex-based whitelist rewrite + persistence append.
- **Slider display:flex**: openSimulator sets display='flex' (not 'block').

## [0.17.39] - 2026-11-30
### Fixed
- **Sim highlight**: ML keeps font color (sim-hl = background-only); symbol slider highlights Equity/Free Margin/ML.

## [0.17.40] - 2026-11-30
### Fixed
- **ML highlight**: Dark chip + amber ring (keeps % font color readable).

## [0.17.41] - 2026-11-30
### Added
- **Economic Events**: Full implementation (FF + cache + fallback + telegram + header 2-line).

## [0.17.42] - 2026-12-01
### Fixed
- **Events header**: Bigger font (0.85rem), no truncation, distinct emojis (🔮 NEXT, 📜 PAST).

## [0.17.43] - 2026-12-01
### Fixed
- **Header layout**: Left section (version/account) fixed width, Events block expands to fill center space, News Summary pinned right. No more truncation.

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
