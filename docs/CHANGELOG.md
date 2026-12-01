# Changelog

## [0.17.31] - 2026-11-30
### Fixed
- **Simulator anchored to chart**: JS positions overlay at chart top-right, height = chart height, rounded corners restored. Re-anchors on window resize.
- **Same-row numbers**: Balance + symbol columns now identical structure (header / slider / number) so the 3 number fields align on one row.
- **Balance slider sync**: Dragging balance slider updates its text field live (comma-formatted signed value).
- **Comma formatting everywhere**: All simulator numbers use thousands separators + 2 decimals; inputs are text fields that parse commas.
- EA version unchanged (0.17.23).

# Changelog

## [0.17.30] - 2026-11-30
### Fixed
- **Unified slider numbers**: Each slider now has ONE number (the precise input field). Slider and input stay in sync. No duplicate display.
- **Simulator layout**: All 3 sliders (balance + symbols) aligned in one row with consistent height. Simulator overlay top-left aligns with chart top-left.
- **Removed redundant price label**: The precise input IS the display. No separate label below slider.
- EA version unchanged (0.17.23).

# Changelog

## [0.17.29] - 2026-11-30
### Fixed
- **Slider shaking (final fix)**: Price label updates now also debounced via RAF with per-symbol tracking. Slider move → label updates once per frame, not on every input event.
- **Cushion per-symbol (root cause)**: `loadGridTable` was triggering input events when setting values, which set `gridSettingsDirty=true` and prevented subsequent loads. Now uses `change` event (bubbles:false) to avoid triggering the dirty flag.
- **Precise inputs**: Added number input fields for Balance adjustment and each symbol's simulated price. Type exact values instead of dragging sliders.
- EA version unchanged (0.17.23).

# Changelog

## [0.17.28] - 2026-11-30
### Fixed
- **Slider shaking**: Table re-render now debounced via requestAnimationFrame. Only one render per frame, no more visual jitter when moving sliders.
- **Cushion per-symbol**: `applySymbolChange()` now waits for `loadGridTable()` to complete before calling `applyCushionAndSync()`. Each symbol's cushion value is loaded and applied correctly.
- **Slider scale**: Changed from fixed ±500 to ±30% of current price. Example: Gold at $3000 → slider range $2100 to $3900.
- EA version unchanged (0.17.23).

# Changelog

## [0.17.27] - 2026-11-30
### Fixed
- **Drag smoothness**: Now updates chart line position immediately on pointermove (cheap), defers input field update to RAF. Feels native.
- **Slider heights**: All 3 sliders (balance + 2 symbols) now 160px tall for visual consistency.
- **Table alignment**: Added Lot column to both tables. Columns aligned: #, Ticket, Symbol, Open Time, Entry, TP, SL, Price/Type, Lot, Floating $ (positions only), Action.
- **PENDING ORDERS**: 'Price' renamed to 'Entry', Type column moved to align with Price column of OPEN POSITIONS.
- EA version unchanged (0.17.23).

# Changelog

## [0.17.26] - 2026-11-30
### Fixed
- **Drag smoothness**: BL/TP drag now throttled via requestAnimationFrame — DOM writes batched to one per frame. No more jank.
- **Price constraint**: BL clamped below current price (BL ≤ current − 0.01); TP clamped above current price (TP ≥ current + 0.01). Prevents nonsensical LONG entries.
- **Slider ↔ table sync (ROOT CAUSE)**: `updateSimulatedPositions()` was mutating `window._positions` in place, compounding adjustments on every slider move. Now: never mutate. `renderPositionsTable` computes simulated Price/Floating $ on-the-fly from `window._originalPositions` + `symbolAdjustments`. Slider value and table value are now mathematically identical.
- **loadPositions refresh**: Re-fetches from EA and refreshes `_originalPositions` snapshot, so simulator stays in sync with live data.
- **Reset/Close**: No longer needs to restore positions (nothing was mutated); just clears adjustments and re-renders.
- EA version unchanged (0.17.23) — no EA logic changed.

# Changelog

## [0.17.25] - 2026-11-30
### Fixed
- **Drag smoothness**: Moved updateTargetProfit() and updateSetupButtonState() to pointerup instead of pointermove for smoother TP/BL line dragging.
- **'↻ Setup' button color**: Now blue (btn-active) when BL/TP modified, grey (btn-inactive) when at suggested values.
- **'Order+Monitor' button color**: Now real grey (btn-inactive) when monitoring-only, blue (btn-active) when trading allowed.
- **Simulator overlay position**: Moved from left:260px to left:290px to avoid covering Account Detail.
- **Balance slider scale**: Now dynamic - withdraw scale reaches ML 500%, topup scale matches or reaches ML 2000%.
- **Symbol sliders sync**: Fixed - now keeps original positions copy, slider changes reflect in both slider display and OPEN POSITIONS table. Reset/Close restores actual EA prices.
- **EA version independence**: EA version no longer bumped with web app. Only changes on EA logic updates.

# Changelog

## [0.17.24] - 2026-11-30
### Fixed
- **Pill width**: Float symbol select min-width increased to 100px so 'ND100' displays fully.
- **Cushion → BL/TP sync**: Changing cushion now updates Buy-Limit and Take Profit inputs AND chart lines AND Target Profit. All three stay in sync. Only '↻ Setup' reverts to original S1/R1.
- **'↻ Setup' button state**: Grey/disabled when BL/TP match suggested values; blue/active when modified (by drag, input, or cushion change).
- **'Order+Monitor' button state**: Grey/disabled when account is monitoring-only; blue/active when trading allowed.
- **Balance slider display**: Shows adjustment amount (+$X / -$X) instead of total balance.
- **Simulator overlay**: Moved to fixed-position overlay right of Account Detail (same height, wider). Symbol sliders are now vertical with symbol name on top and adjusted price on bottom. Changes reflect live in OPEN POSITIONS Price/Floating $ and ACCOUNT DETAIL. Close/Reset reverts to actual EA numbers.
- **Table headers**: Right-aligned for right-aligned data columns (Entry, TP, SL, Price, Floating $).
- EA version 0.17.24 (version string only; recompile optional).

# Changelog

## [0.17.23] - 2026-11-30
### Fixed
- **Cushion logic**: cushion% = % of TP-BL range to REDUCE (half from each side). 0% = full profit (aggressive); 10% = range shrinks 10%; 100% = no profit. Chart BL/TP lines move live.
- **Cushion per-symbol leak**: bridge whitelist now includes safeCushion; buildGridConfig returns it. Now saves/loads correctly per symbol.
- **Trade on initial load**: loadPositions updates actualNumbers.trade immediately.
- **Simulator**: side-by-side panel below Account Detail. Vertical Balance slider (Topup/Withdraw/Balance). Per-symbol price sliders. EA tag shows [SIMULATED] in red. Splitter auto-adjusts.
- **Table formatting**: Entry/TP/SL/Price/Floating $ with thousand separators + 2 decimals, right-aligned. 'Current' renamed 'Price'.
- **Clean rewrites** of app.js/index.html/style.css per SOP.
- EA version 0.17.23 (version string only; recompile optional).

# Changelog

## [0.17.22] - 2026-11-30
### Fixed
- **Trade calculation**: Now correctly sums floating profits from /api/positions. Account Detail 'Trade' row shows actual total floating P/L.
- **Balance slider**: Modal repositioned to top-right (over chart area, not sidebar). Account Detail panel stays clear. Slider now adjusts Balance simulation (not Trade). Trade stays as actual floating profit.
- **Target Profit Cushion**: Moved from Trade Setup to Grid Settings (per symbol). Renamed to 'Target Profit Cushion'. Trade Setup shows readonly display (e.g. '10%'). Cushion narrows TP-BL range by cushion% (half from each side). Saved per symbol, loaded on symbol change.
- EA version 0.17.22 (version string only; recompile optional).

# Changelog

## [0.17.21] - 2026-11-30
### Fixed
- **Pill display**: Float symbol pill now shows full symbol name (ND100 not ND10) with min-width: 80px.
- **Trade calculation**: Account Detail 'Trade' field now shows sum of all floating profits from open positions (fetched from /api/positions).
- **Balance slider**: Modal now appears when clicking 'Balance'. Slider adjusts Balance simulation; Equity/Free Margin/Margin Level update live with color coding.
- **Risk Score removed**: Redundant row removed from Account Detail (header shows current symbol's news risk).
- **Target Profit Safe Cushion**: New input below Lot Size (default 10%). Per-symbol setting saved in gridSettings. Formula: narrows TP-BL range by cushion% (half from each side). Example: TP=100, BL=90, cushion=10% → New TP=99.5, New BL=90.5, profit range reduced by 10%.
- EA version 0.17.21 (version string only; recompile optional).

# Changelog

## [0.17.20] - 2026-11-30
### Fixed
- **Header left content restored**: Account info (version, symbol, status) now displays in header-left column alongside mode toggles in header-center.
- **Button states fixed**: '↻ Setup' button is always enabled (resets BL/TP to suggested values). 'Order+Monitor' is greyed/disabled only when account is monitoring-only.
- **Max Entry formula corrected**: Now `ATL + (Max%ofLR × LR)` instead of `ATH - (ATR% × LR)`. For LONG-only strategy, max entry is above All-Time Low within the configured percentage of Lookback Range.
- EA version 0.17.20 (version string only; recompile optional).

# Changelog

## [0.17.19] - 2026-11-30
### Fixed
- **ROOT CAUSE of blank chart / empty pill / 0.00 BL-TP / stale 2500 multiplier (v0.17.18 regression)**: v0.17.17 moved Symbol+Timeframe into the float pill and removed the sidebar selects, but app.js still read `$('symbol-select').value`/`$('tf-select').value` unguarded in loadCandles/loadGridTable/placeOrder/saveGrid, and loadSymbols bailed with `if(!select)return`. Those throws were swallowed by defensive init, so nothing drew. Added `getSymbol()`/`getTF()` helpers (float pill first, sidebar fallback, last-known fallback) and made loadSymbols populate the pill even when the sidebar select is absent.
- Equity Multiplier / Grid Min-Max / LR now load the per-symbol saved values (2500 was only the HTML default shown because loadGridTable was throwing).
- EA version 0.17.19 (version string only; recompile optional).

# Changelog

## [0.17.18] - 2026-11-30
### Fixed
- **ROOT CAUSE of blank UI (v0.17.17 regression)**: a top-level `document.getElementById('balance-slider').addEventListener(...)` threw and aborted the whole script before `init()` ran, leaving dropdowns empty / chart black. Removed ALL top-level DOM access; wiring now happens inside `init()`/`wireUI()`.
- **Defensive init**: each init step is wrapped in try/catch so a single failing API can no longer blank the entire dashboard.
- **Clean app.js rewrite**: replaced fragile stacked `replace()` patches with one self-consistent file (header-center buttons, float symbol+TF+refresh+zoom, balance slider, max-price, configured-LR weeks, sanitize, robust rebuild, focus, sorting, target profit).
- **Max price endpoint** now returns configured `lrWeeks` so the LR display reflects the user's per-symbol setting.
- EA version 0.17.18 (version string only); cache-busted 0.17.18.

# Changelog

## [0.17.17] - 2026-11-30
### Added
- **UI Overhaul**: TRADING MODE, CHART MODE, ACCOUNT SETTINGS moved to header center (compact buttons). Floating symbol/timeframe pill + refresh + reset-zoom at top-left of chart. Lot Size moved to top of Trade Setup. BL/TP swapped (TP above for LONG). Buttons side-by-side: '↻ Setup' & 'Order+Monitor'.
- **Balance Slider**: Click 'Balance' in Account Detail to open vertical slider. Slide up=topup, down=withdraw. Live calculation: Equity=Balance+Trade, Free Margin=Equity-Margin, Margin Level=Free Margin/Margin*100%. Color updates live. Close slider reverts to actual numbers.
- **Max Entry Price**: Displayed per symbol in Grid Settings panel. Formula: ATH - (ATR% × LR). Helps enforce discipline (never open at/above this price).
- **LR Display Fix**: Now shows configured LR weeks from gridSettings, not EA's hardcoded value.
- **News Scheduler Fix**: Added 5-min minimum cooldown between scans. Track schedule changes to reset timer. Removed immediate startup scan. Prevents rapid-fire (11-min gaps).
- **Risk Score**: Removed from Account Detail (redundant with header). Header shows current symbol's news risk.
- EA version 0.17.17; cache-busted 0.17.17.

# Changelog

## [0.17.16] - 2026-11-30
### Fixed
- **ROOT CAUSE of thin/clustered/empty candles**: when MT4 history for a symbol isn't loaded, iTime() returns repeated/zero times. EA PushCandles now stops at the first non-monotonic bar (never emits a bad file). RECOMPILE REQUIRED.
- **Web candle validation**: sanitizeCandles() drops non-finite/non-monotonic bars; if >50% are bad the file is flagged 'history loading' and never rendered as garbage.
- **Robust rebuild**: on symbol/tf/account change the series is cleared then repopulated, so corrupt data can no longer stick across instance switches.
- **Force refresh**: /api/candles?refresh=1 deletes the stale file and re-requests; web auto-retries once and a floating refresh button forces a clean pull without reattaching.
- **Floating Symbol pill**: top-right fixed-position pill with Symbol select + refresh button; stays in sync with sidebar selector; usable while editing Grid/News without scrolling.
- EA version 0.17.16; cache-busted 0.17.16.

# Changelog

## [0.17.15] - 2026-11-30
### Fixed
- **News Telegram cadence**: Removed the 5-min global override. Single scheduler now scans each instrument only when its OWN busy/quiet schedule elapses (ND100 120/240min, Gold 60/120min). No more 5/10-min spam.
- **Settings revert before save**: loadGridTable no longer overwrites inputs when user has unsaved edits (dirty flag). Inputs only refresh on symbol change or after Save.
- **EA version UNKNOWN**: cleanupLegacy now preserves version_*.json; EA also rewrites version file every state push (self-heals without recompile).
- **News summary left**: The orange full-width bar was the alert-banner rendering news. News alerts no longer create banner entries; summary now lives only in header-right.
- **Chart flicker/blank**: S/R + BL/TP + focus series rebuild ONLY on symbol/tf/account change (chartKey). Live 5s polls just update the last candle — no more 2s blank.
- **Focus → news schedule**: focusTrade now switches currentNewsInst and reloads news config/detail for the position's symbol.
- **Splitter empty space**: splitter max is now capped to details content height; chart redraws after move.
- **Reset Zoom**: moved to top-LEFT so it no longer covers the price axis.
- **Target Profit**: recalculated live on BL/TP/Lot input and drag.
- EA version 0.17.15; cache-busted 0.17.15.

# Changelog

## [0.17.14] - 2026-11-29
### Fixed
- **EA version UNKNOWN**: Fixed cleanupLegacy() to preserve version_*.json files. Now shows actual EA version even without recompile.
- **News summary position**: Fixed with !important CSS flags to override any conflicts.
- **Grid Min/Max can't change**: Removed live update listeners. Settings only update when Save button clicked.
- **ALL settings per-symbol**: Grid Min, Grid Max, LR Weeks, Max% LR, Equity Multiplier, Base Lot all saved per symbol.
- **Chart zoom**: Simplified to just fitContent() - no custom range calculation.
- **Splitter adjustment**: Chart redraws after splitter moves.
- EA version bumped to 0.17.14 (version string only).
- Cache-busted to v0.17.14.

# Changelog

## [0.17.13] - 2026-11-29
### Fixed
- **Header news summary**: Fixed with inline flexbox styles - now properly on right side.
- **LR Weeks/Max% reverting**: Removed live update listeners for global settings. Only Grid Min/Max update live.
- **Equity Multiplier global**: Now saved as global strategy setting, not per-symbol.
- **Chart zoom after redraw**: Uses fitContent() with delay to show all candles properly.
- **Splitter adjustment**: Auto-adjusts when switching between Positions and News views.
- **Per-symbol grid**: Only Grid Min/Max are per-symbol. LR Weeks, ATR%, Equity Multiplier are global.
- EA version bumped to 0.17.13 (version string only).
- Cache-busted to v0.17.13.

# Changelog

## [0.17.12] - 2026-11-29
### Fixed
- **Header news summary**: Fixed layout - now properly positioned on right side with border separator.
- **Per-symbol grid settings**: Grid Min/Max/LR now stored per symbol. Changing symbol loads that symbol's settings.
- **Grid settings persistence**: Save button now saves to /api/grid-settings endpoint with symbol key.
- **BL/TP persistence**: BL/TP no longer reset on every poll. Only reset when 'Reset to Suggested' clicked.
- **Chart flicker**: Fixed - now uses candleSeries.update() for live data instead of setData().
- **Equity Multiplier**: Moved to Grid Settings panel (always visible).
- **Grid numbers clarification**: All grid distances are in price points (not pips). Grid 300 = 300 price units.
- EA version bumped to 0.17.12 (version string only).
- Cache-busted to v0.17.12.

# Changelog

## [0.17.11] - 2026-11-29
### Fixed
- **Header layout**: News summary now on right side using 2-column table (60%/40% split).
- **Grid Max logic**: Grid Max now correctly represents last grid's max distance at 100% risk. Formula: base_N = GridMax/1.5, then interpolate backwards.
- **Grid count**: Auto-calculated from Equity/Multiplier. If equity=$3000, multiplier=$750, capped lot=0.04, with 0.01 lot size = 4 positions = 3 grids.
- **Grid table live update**: Updates 500ms after user changes Grid Min/Max/LR settings.
- **Grid table header**: Shows symbol, risk score, number of grids, max positions.
- **Target Profit**: Now calculates on initial load and all input changes.
- **Focus mode flashing**: Stronger guard - only applies once per ticket change.
- EA version bumped to 0.17.11 (version string only).
- Cache-busted to v0.17.11.

# Changelog

## [0.17.10] - 2026-11-29
### Fixed
- **Focus mode flashing**: Fixed with ticket-based guard - applyFocusLines() now skips if same ticket. View only resets on initial load.
- **News summary position**: Moved to header right side with proper flexbox layout. Shows emoji + symbol + risk + bias + scan time.
- **Target Profit calculation**: Fixed contract sizes - ND100=$10/pt/lot, XAUUSD=$100/pt/lot. Now shows correct $ values.
- **Grid Step % removed**: Now auto-calculated as (GridMax-GridMin)/4 levels. Removed from UI.
- **BL/TP reset on symbol change**: When switching symbols, BL/TP reset to 0 and recalculate from new symbol's S1/R1.
- **Grid Settings panel**: Always visible (not tied to Autonomous mode). Contains Grid Min/Max, LR Weeks, Max % of LR.
- EA version bumped to 0.17.10 (version string only).
- Cache-busted to v0.17.10.

# Changelog

## [0.17.9] - 2026-11-29
### Fixed
- **Focus mode flashing**: Fixed - chart no longer resets view every 5 seconds in focus mode. View only resets on initial load or when user clicks Reset Zoom.
- **Header layout**: News summary moved to right side of header, multi-line, right-justified. Shows emoji (🟢/🟡/🔴) for Bullish/Neutral/Bearish.
- **Target Profit ($)**: Added to Trade Setup panel. Auto-calculates based on Entry, TP, Lot Size, and symbol contract size.
- **Grid Settings**: Moved to always-visible panel (not hidden in Autonomous mode). Save button updates grid table immediately.
- **News summary symbol**: Now updates when symbol changes.
- **Zoom**: Last candle at 3rd position from right, 2 future candles visible.
- EA version bumped to 0.17.9 (version string only).
- Cache-busted to v0.17.9.

# Changelog

## [0.17.8] - 2026-11-29
### Fixed
- **Grid Distance Table per-symbol**: Now calculates grids per symbol using historical risk scores (last 4 weeks). Shows Min/Max/Current based on risk score range. Defaults to 35%-70% range if no history.
- **Zoom adjustment**: New charts now show last candle at 3rd position from right, with 2 future candles visible. Reset Zoom returns to this view.
- **Focus mode flashing**: Fixed - chart no longer resets view every 5 seconds in focus mode.
- **Gold chart not showing**: This is expected - EA only writes data for symbols it's attached to. User must attach EA to Gold charts to see Gold data.
- **W1/MN history**: Each MT4 instance needs charts opened to download history. EA only writes data for attached charts.
- EA version bumped to 0.17.8 (version string only, no logic changes).
- Cache-busted to v0.17.8.

# Changelog

## [0.17.7] - 2026-11-29
### Fixed
- **SOP: Version consistency** - EA now uses 0.17.5 everywhere (version file, #property, OnInit log, version JSON). Never mix versions.
- **News alert banner**: Execute button hidden for news alerts (informational only, not actionable). Only Dismiss shown.
- **Grid table null values**: Fixed strategy defaults loading - now properly merges nested strategy object. Grid values show 0 instead of null if missing.
- **Focus mode debug**: Added console logging for openTime vs candle range to diagnose ticket 45055407 issue.
- **W1/MN single candle**: Confirmed EA-side issue - MT4 history only has 1 W1 bar. User must open W1 chart in MT4 to download full history.
- Cache-busted to v0.17.7.

# Changelog

## [0.17.6] - 2026-11-29
### Fixed
- ROOT CAUSE of dropdown mislabel + grid-null: discoverAccounts now ALWAYS refreshes name+instance from the actual state_<acct>.json location (previously only set for new accounts, so stale names from old buggy runs persisted). accounts.json wiped to rebuild clean.
- News bias bug: STALE branch hardcoded 'Bullish' for neutral scores; now uses biasFromScore (50/100 = Neutral).
- News header summary now a single concise line: '🟡 Gold Risk 50/100 Neutral · STALE 0.0h'.
- Grid Distance Table: buildGridConfig always returns computed grids (no null path); endpoint falls back to on-demand build.
- Focus mode: if position openTime predates first candle, a synthetic start point is added so Entry/TP lines render (fixes ticket 45055407 on D1).
- Open Trades now single line '7+1' (positions+pending).
- Added [CANDLES] server log (count+age) to diagnose W1/MN single-candle.
- Bumped EA version to 0.17.3; cache-busted to 0.17.6.

# Changelog

## [0.17.5] - 2026-11-29
### Fixed
- Bumped EA version to 0.17.3 (was still 0.17.2).
- Fixed news summary: now shows only Risk Score, bias, last scan time, STALE duration (no headlines).
- Fixed Grid Distance Table: now generates config even when no symbols are fresh.
- Fixed W1/MN chart: now calls fitContent() with delay to ensure all bars render.
- Fixed Focus mode: Entry/TP lines now appear with delayed rendering.
- Added Open Trades breakdown: shows total, positions count, and pending orders count separately.
- Added diagnostic logging for state file locations.
- Cache-busted to v0.17.5.

# Changelog

## [0.17.4] - 2026-11-29
### Fixed
- Fixed instance mapping: now only uses state_<acct>.json for mapping, not other file types.
- Fixed news summary: now follows chart symbol and updates when symbol changes.
- Fixed splitter: uses fixed 25% minimum instead of dynamic scrollHeight calculation.
- Fixed chart zoom: now stays at user zoom level, only fits content on initial load or reset button.
- Added Reset Zoom button (🔍) in top-right of chart.
- Fixed Focus mode: Entry/TP lines now scroll to show entry point.
- Fixed table headers: now sticky (don't scroll with content).
- Fixed Grid Distance Table: generates config even when no symbols are fresh.
- Standardized all toggle buttons to single-button style with emoji changes.
- Cache-busted to v0.17.4.

# Changelog

## [0.17.3] - 2026-11-28
### Fixed
- Bumped EA version to 0.17.2 (was still 0.17.1).
- Fixed initial load: now always calls loadSymbols() to populate dropdown.
- Fixed Focus mode: Entry/TP lines now use LineSeries with data starting from openTime.
- Added sort indicators (▲/▼) to table column headers.
- Kept sequence column (#) in tables for position/order count.
- Fixed Grid Distance Table: generates config on-demand when endpoint is called.
- Simplified news summary in header: shows Risk Score, bias emoji, last scan time, STALE duration.
- Added toggle buttons (Positions/Orders vs News Detail) in bottom-right frame.
- News scan settings now follow chart symbol (removed ND100/XAUUSD buttons).
- News detail panel shows chart symbol's news on top.
- Splitter now stops when bottom frame shows all content.
- Cache-busted to v0.17.3.

# Changelog

## [0.17.2] - 2026-11-28
### Fixed
- Fixed instance mapping: now reads from actual folder structure, not hardcoded.
- Fixed Focus mode: Entry/TP lines now use LineSeries starting from openTime.
- Fixed Focus mode: Chart no longer jumps back when manually scrolling.
- Fixed W1 single candle: Now calls fitContent() on symbol/TF change.
- Added sortable columns to Positions/Orders tables (click header to sort).
- Fixed Grid Distance Table: now generates config on-demand when requested.
- News Detail now replaces Positions/Orders in bottom-right when Enabled.
- News tabs now highlight active instrument in blue.
- Added Margin Level color coding: >2000% bright green, >1000% green, >500% amber, <=500% red, <=300% blinking red.
- Added news summary to header showing risk score for current symbol's instrument.
- Cache-busted to v0.17.2.

# Changelog

## [0.17.1] - 2026-11-28
### Fixed
- Fixed mode buttons: AI Assist now active by default on load.
- Fixed Focus mode: Entry/TP lines now start from openTime, not end-to-end.
- Fixed Focus mode: Now switches chart to position's symbol automatically.
- Added news detail panel in bottom-right frame with clickable headlines.
- Removed Engine Running checkbox; added tooltip to Trading Mode header.
- Converted positions/orders to sortable tables with ID, open time, floating $.
- Removed Position Distances panel (integrated into positions table).
- Fixed grid config endpoint to return proper data.
- Fixed EA version detection (now reads version_<acct>.json from all subdirs).
- Fixed instance name mapping (Default/CT now correct).
- Fixed initial load: now restores last-used symbol/timeframe from localStorage.
- Converted Account Detail to table format with decimal-aligned numbers.
- News scan detail now shows in bottom-right frame when Enabled.
- Cache-busted to v0.17.1.

# Changelog

## [0.17.0] - 2026-11-28
### Added
- **AI Assist mode** (renamed from Semi-Autonomous): H1 50 EMA bias + M15 liquidity sweep detection + pattern dominance → Setup Ready / TP Adjustment / Buy-Limit Adjustment / Manual Close / Convert to Swing alerts with Execute/Dismiss buttons.
- **News Sentiment Engine**: Per-instrument (ND100/XAUUSD) active/inactive keywords + RSS feeds, busy/quiet schedules, custom keyword/RSS with URL validation, stale detection (no spam).
- **Risk Score**: 50 - (sentiment*10) clamped 0-100. Bearish news = high risk = wider grid.
- **Lookback Range (LR)**: ATH-ATL over Y weeks (default 4). Displayed live in config. EA enforces price <= ATH - X% of LR.
- **Grid Distance Table**: Linear interpolation Base_N = GridMin + (N-1)*(GridMax-GridMin)/MaxLevels, then Final_N = Base_N*(1+RiskScore/200). Displayed as Min/Max/Current table.
- **LONG ONLY enforcement** in EA (rejects SELL with error 100).
- **Exposure cap enforcement** in EA (rejects if lots > floor(equity/multiplier)*0.01, error 101).
- **Grid distance enforcement** in EA (rejects if distance < grid rule, error 102).
- **LR % enforcement** in EA (rejects if price too high vs LR, error 103).
- **3-Frame Layout**: Left sidebar (collapsible), top-right chart (expandable), bottom-right details (draggable splitter on desktop 66/33 default, swipe-up drawer on mobile).
- **Focus Mode**: Cyan entry + Lime TP lines starting at openTime, customizable colors.
- **openTime** added to positions/orders JSON for Focus mode.
- **Transaction Logs** panel (sortable table, v0.18.0 full).
- **Telegram news format** optimized with Risk/Bias/Scored/Headlines + STALE message.
### Notes
- Autonomous mode (Section B) closes positive LONGs on H1+M15 bearish; full logging in v0.18.0.
- KIV: previous 'Execution Engine' strategy saved for future review.

# Changelog

## [0.16.5] - 2026-11-28
### Fixed
- **Full app.js rewrite** to resolve syntax errors from partial replacements.
- **PDH/PDL + Daily Pivots S/R**: S1/R1 (Solid) = Prior Day Low/High; S2/R2 (Dashed) = Pivot S1/R1; S3/R3 (Dotted) = Pivot S2/R2.
- **Cache-busted** to v0.16.5.

# Changelog

## [0.16.4] - 2026-11-28
### Fixed
- **R3 below current price bug**: Fixed by filtering swing points to only include levels above/below current price.
- **Hybrid S/R method**: Combines Classic Daily Pivots (S/R 1 & 3) with Williams Fractal swing points (S/R 2). Daily Pivots are calculated from the prior day's H/L/C and are objective, time-tested levels. Fractal swings provide adaptive price-action confirmation.
- **S/R 1**: Daily Pivot S1/R1 (solid line) — most significant, highest probability.
- **S/R 2**: Nearest Williams Fractal swing point (dashed line) — adaptive, catches intraday turning points.
- **S/R 3**: Daily Pivot S2/R2 (dotted line) — secondary target/invalidation level.
- **BL/TP guidance**: Buy-Limit defaults to S1, Take Profit defaults to R1.
- **Cache-busted** to v0.16.4.

# Changelog

## [0.16.3] - 2026-11-28
### Added
- **Williams Fractal S/R 1-2-3**: Support & Resistance levels calculated from swing highs/lows (5-bar window each side). S/R 1 = solid line, S/R 2 = dashed, S/R 3 = dotted (closest to dash-dot in Lightweight Charts). All S levels share support color; all R levels share resistance color.
- **BL/TP guidance**: Buy-Limit defaults to Support 1, Take Profit defaults to Resistance 1 (meaningful entry/exit guidance for Semi-Autonomous mode).
- **Fallback**: If insufficient swing points, uses min/max of last 50 bars with offset.
- **Margin Level**: now shows thousands separator (e.g., 12,345%).
- **Removed**: manual 'Resistance Price' input (now a derived indicator).
- **Cache-busted** to v0.16.3.

# Changelog

## [0.16.1] - 2026-11-28
### Added
- EA version displayed in Account Detail header (e.g., '[EA v0.16.1]').
- Number formatting: currency values use thousands separator + 2 decimals ($1,234.56); Margin Level % rounded to integer (1234%).
- Replaced radio buttons with single toggle button (green '✅ Allow Trading' / red '🔒 Monitoring-only').
- Sequence numbers (#1, #2, #3...) added to Open Positions, Pending Orders, and Position Distances lists.
- Cache-busted to v0.16.1.

# Changelog

## [0.16.0] - 2026-11-28
### Added
- **Per-account engine state**: Each account has its own 'Engine Running' toggle (Fully-Autonomous mode).
- **AEGIS-faithful strategy parameters**: Base Lot, Equity Multiplier (2500), ATH Threshold (0.15), H1 RSI Filter, Min H1 RSI (30), Basket Close, Dynamic Grid, Grid Min/Max/Step, TP Min/Max, Tier 1 Mult, TP Step, TP Max Mult.
- **Account detail panel**: Balance, Equity, Free Margin, Margin, Margin Level (%), Open Trades — displayed in left sidebar.
- **Telegram margin alerts**: WARNING (<1000%) once per drop; DANGER (<=500%) every 5 min until recovery.
- **Position distances**: EA calculates and writes distance (pts) from current price for each position; displayed in dashboard.
- **Dynamic grid distance formula**: Base = GridMin + (GridMax - GridMin) * (100 - sentiment) / 100; Per-position = Base * (1 + GridStep% * (index - 1)).
### Notes
- Gates logic (H1 RSI, ATH zone, exposure cap) is computed in bridge but not yet enforced in EA trade execution.
- News sentiment scoring for grid adjustment is placeholder (will be implemented in v0.17.0).
- EA recompilation required in all 5 MT4 instances.

# Changelog

## [0.15.9] - 2026-11-28
### Fixed
- Fixed MT4 Instance dropdown showing only Account ID. Bridge now forces friendly names (UAT, CT, etc.) based on folder names, overwriting legacy ID-as-name entries in accounts.json.
- Cache-busted to v0.15.9.

# Changelog

## [0.15.8] - 2026-11-28
### Fixed
- MT4 Instance dropdown now shows friendly names (e.g., 'UAT (502563413)') instead of just account IDs.
- Fixed 'ignored null byte' warning in scripts/test.sh by properly handling binary logo fetch.
- Cache-busted to v0.15.8.

# Changelog

## [0.15.7] - 2026-11-28
### Fixed
- Fixed 500 Internal Server Error on /api/gates (and other endpoints): added `getInstanceForAccount()` helper that scans filesystem as fallback when `cfg.instance` is missing.
- Added global Express error handler for /api/* routes: returns JSON instead of HTML on exceptions.
- `discoverAccounts()` now always updates `instance` field even if account already exists in config.
- Cache-busted app.js and style.css to v0.15.7.

# Changelog

## [0.15.6] - 2026-11-28
### Fixed
- Clean rewrite of bridge/server.js to fix AssertionError from v0.15.5 (string replacement failed due to multi-line formatting).
- Deep-merge logic for POST /api/account-config is now correctly implemented (preserves other accounts' config).
- Build guard (node --check) runs before rebuild to catch syntax errors early.

# Changelog

## [0.15.4] - 2026-11-28
### Added
- Replaced checkbox with radio buttons: 'Allow Trading' and 'Monitoring-only'.
- Auto-save on radio button change (no manual save button needed).
- Added cache-busting query parameter to JS file (?v=0.15.4).

# Changelog

## [0.15.3] - 2026-11-28
### Fixed
- Clean rewrite of app.js to fix 'Connecting...' hang from v0.15.2 string replacement bugs.
- All v0.15.2 features retained: configurable tradeable flag, XAUUSD- mapping, header shows original symbol, account config panel.

# Changelog

## [0.15.2] - 2026-11-28
### Fixed
- Removed hardcoded tradeable flags; accounts auto-register with tradeable=true, configurable via UI.
- Added 'XAUUSD-' mapping to 'Gold' in formatSymbol().
- Header now shows original symbol: 'Account 502563413 | [.ND- M5]'.
- Added Account Settings panel to toggle tradeable/monitoring per account.
- Ensured all 5 MT4 instance Files folders exist with correct permissions.

# Changelog

## [0.15.1] - 2026-11-28
### Fixed
- Created all 5 MT4 instance Files folders with correct permissions (fixes err=5004).
- Changed 'MT4 Account ID' label to 'MT4 Instance'.
- Moved account ID to header: 'Account 3535482 | [ND100 M30]'.
- Removed redundant symbol from status bar (now only shows timeframe).
- Added tooltip on symbol dropdown showing original symbol (.ND-, XAUUSD).
### Notes
- Pattern analysis runs every 5s on each poll, not on candle close.

# Changelog

## [0.15.0] - 2026-11-27
### Added
- Multi-instance architecture: bridge scans 5 subdirs (default/uat/ct/fct/pct) for EA files.
- Per-account config with `tradeable` flag (monitoring-only accounts hide order buttons).
- Account dropdown shows all 5 accounts with lock icon for monitoring-only.
- Legacy file cleanup (deletes old files without account prefix).
- EA copied to all 5 MT4 instances' Experts folders.
### Notes
- Roadmap: v0.16.0 adds real gates() math, Telegram margin alerts, EA config polling.
- 3535482 (CT Follower) is monitoring-only by default.

# Changelog

## [0.14.6] - 2026-11-27
### Fixed
- Tightened symbol freshness filter from 5 min to 60s (symbols vanish quickly after EA removal).
- Account freshness remains at 5 min (tolerates EA restarts).

# Changelog

## [0.14.5] - 2026-11-27
### Fixed
- Symbol dropdown now always populates on first paint (previously skipped when localStorage account === current, leaving it empty -> 'Unknown').
- formatSymbol('') now shows '—' instead of 'Unknown'.
- Added /api/debug/files to list live EA filenames for troubleshooting.

# Changelog

## [0.14.4] - 2026-11-27
### Fixed
- Added `formatSymbol()` helper: '.ND-' → 'ND100', 'XAUUSD' → 'Gold', removes leading dots.
- Fixed missing symbol in status message (fallback to `currentSymbol` if `symbol` is empty).
- Applied formatting to header, status bar, and chart title.

# Changelog

## [0.14.3] - 2026-11-27
### Fixed
- Fixed MQL4 compile error: replaced MQL5 `AccountLogin()` with MQL4 `AccountNumber()`.

# Changelog

## [0.14.2] - 2026-11-27
### Fixed
- Removed `InpAccountId` from EA inputs. EA now always uses `AccountLogin()` automatically.
- Calmed header status message: 'No data for .ND- M1' instead of 'EA NOT CONNECTED'.
- Guaranteed EA copy to UAT path via subprocess.

# Changelog

## [0.14.1] - 2026-11-27
### Fixed
- Removed redundant red banner (header status text is sufficient).
- EA now auto-detects account via AccountLogin() (InpAccountId is optional override).
- Bridge filters accounts/symbols by file age (5 min threshold) — stale files ignored.

# Changelog

## [0.14.0] - 2026-11-27
### Added
- Per-account file transport (state_<acct>.json, candles_<acct>_<sym>_<tf>.json, command_<acct>.json, …) — fixes cross-account file clobbering when multiple EAs share the Files dir.
- Account dropdown auto-populated from discovered EAs (with offline flag); remembers last selection (localStorage).
- Symbol dropdown auto-populated from attached EAs per account (answers: yes, dashboard adjusts to what's attached).
- Broker-server-time correction: EA writes serverOffset (TimeCurrent-TimeGMT); web subtracts it so chart axis + pattern times display true UTC → correct SGT.
### Notes
- Roadmap: real gates() math + Telegram margin alerts + EA config polling moved to v0.15.0.
- One MT4 terminal = one real login account; set InpAccountId to match each terminal's login.

# Changelog

## [0.13.4] - 2026-11-27
### Fixed
- Rewrote bridge/server.js cleanly (no fragile string replacements) to fix container unhealthy crash from v0.13.3.
- Retained all v0.13.3 features: /api/accounts endpoint, knownAccounts tracking, suggestion banner hidden CSS, account ID dropdown.

# Changelog

## [0.13.3] - 2026-11-27
### Fixed
- Suggestion banner CSS: added [hidden] rule to prevent display:flex from overriding hidden attribute (banner now only shows when recommendation exists).
- Account ID field: changed from free text input to dropdown list populated from /api/accounts endpoint.
- Dropdown defaults to last selected account (stored in localStorage).

# Changelog

## [0.13.2] - 2026-11-27
### Fixed
- Banner CSS: added [hidden] rule to prevent display:flex from overriding hidden attribute.
- Account ID field: fixed typo (accAccountId → accInput.value), changed event from 'change' to 'input'.
- Added tooltip explaining Account ID is for future multi-account support.

# Changelog

## [0.13.1] - 2026-11-27
### Fixed
- Rewrote app.js cleanly (no fragile string replacements) to fix 'Connecting...' hang caused by JS syntax error.
- Renamed 'Skip' button to 'Dismiss' (clearer intent).
- Retained all v0.13.0 features: multi-TF writes, race guard, clear-on-empty, crosshair overlay.

# Changelog

## [0.13.0] - 2026-11-27
### Added
- EA now writes ALL timeframes (M1,M5,M15,M30,H1,H4,D1,W1,MN) for its symbol every 10s, so any TF in the dropdown resolves to real data for an attached symbol.
- Race guard (loadSeq) so concurrent polls cannot leave banner + green status both visible.
- Chart now fully clears (candles + all price lines) when a selected symbol/TF has no data.
- Crosshair price overlay: bold green floating label follows cursor (coordinateToPrice), much more readable than the axis label.
### Notes
- Roadmap: real gates() math + Telegram margin alerts + symbol-aware line values moved to v0.14.0.
- Multi-TF writing adds ~9 small file writes per symbol per 10s (negligible I/O).

# Changelog

## [0.12.8] - 2026-11-27
### Fixed
- Chart now clears when no data arrives (prevents stale candles from showing with banner).
- Added large crosshair price overlay (green monospace label follows cursor).
- Banner logic: shows when selected symbol/TF has no file from EA.
### Note
- EA only writes files for attached chart TFs. To see M5 data, attach EA to M5 chart.

# Changelog

## [0.12.7] - 2026-11-27
### Fixed
- Bridge now handles both array-format (`[...]`) and object-format (`{candles:[...]}`) candle files from EA.
- Removed redundant 'Current' price line (TradingView already shows last price on right axis).
- Added all timeframes to dropdown: M1, M5, M15, M30, H1, H4, D1, W1, MN.
- Fixed Execute/Skip buttons: added direct onclick handlers (no longer silent).
- Renamed 'Leave It' to 'Skip' (more intuitive).
- Poll frequency: 5s for candles/gates/suggestions (safe for all TFs, minimal server load).

# Changelog

## [0.12.6] - 2026-11-27
### Fixed
- Banner now clears when candles arrive (checks candles.length > 0, not source).
- Zoom no longer resets on poll (fitContent only on initial load/symbol change).
- Added live current price line (green dashed, updates with last candle close).
- Added symbol/TF indicator in header so you know which chart you're viewing.
- Note: BL/TP/Support/Resistance lines are symbol-agnostic; adjust manually when switching symbols.

# Changelog

## [0.12.5] - 2011-11-27
### Fixed
- Candles reader now accepts the bare-array JSON the EA writes (was expecting a wrapped {candles:[...]} object, causing /api/candles to return source:'none' even though candles_*.json files existed). Positions/orders were unaffected because mergeFiles already checks Array.isArray directly.

# Changelog

## [0.12.4] - 2026-11-27
### Added
- File-transport IPC replacing WebRequest (Wine WinINet cannot open sockets in this prefix, even to localhost -> 5200).
- Atomic tmp->rename writes (EA state.json/positions_<Sym>.json/orders_<Sym>.json/candles_<Sym>_<TF>.json; bridge command.json/candlereq.json) to prevent torn reads.
- Single in-flight command pump (bridge queues; EA consumes by delete) prevents double-execution.
- /api/positions & /api/orders now merge real per-symbol files (replaces mock/placeholder).
- /api/command/result exposes EA execution result (id/ticket/error).
- Shared volume: MT4 MQL4/Files <-> bridge /app/bridge/ea_files (MT4 compose unchanged; host dir chowned 911).
### Notes
- WebRequest/socat/wininet no longer needed for the EA. Mock candles fully removed (source:'none' + banner).
- Symbols without an attached EA won't appear in positions (documented).

# Changelog

## [0.12.2] - 2026-11-26
### Fixed
- Replaced non-existent MQL4 `AccountMarginLevel()` with computed Equity/Margin*100 (sentinel 100000 when margin=0).
- Silenced uint->int conversion warning on the error-throttle timestamp.
- Cast InpPollMs to uint for EventSetMillisecondTimer.

# Changelog

## [0.12.1] - 2026-11-26
### Fixed
- EA now logs WebRequest failures (throttled 30s) so silent connection errors become visible.
- EA command-poll reduced 10ms->500ms to avoid MT4 WebRequest throttling.
- Bridge logs every /api/state and /api/candles/push POST to confirm EA arrival.

# Changelog

## [0.12.0] - 2026-11-26
### Added
- Removed mock candle fallback: chart shows empty state + banner when EA not connected.
- Added MT4 Account ID input to web UI (must match EA's InpAccountId).
- Added Symbol + Timeframe selector; web auto-polls every 5s.
- Added Fully-Autonomous mode with gates() badges (system active, margin safe, exposure OK, H1 trend, ATH zone, grid distance).
- Added EA Configuration panel (Base Lot, Grid Distance, Equity Multiplier, Formula Tuning).
- Added /api/gates endpoint computing all boolean gates for auto mode.
- Fixed v0.11.1 indentation bug.
- Fixed Execute/Leave It button clicks with robust e.target.closest().
- Bridge serves REAL positions from EA state cache (empty if not connected).

# Changelog

## [0.11.0] - 2026-11-26
### Added
- Trading mode switch: Semi-Autonomous (Advisor) vs Fully-Autonomous (Auto); Fully mode hides advisor panels and shows Auto-Strategy config (name, risk %, max lots, daily loss limit, Start/Stop engine). Endpoints /api/mode, /api/strategy (persisted).
- News Scan (both modes): config (schedule, keywords, per-instrument RSS, impact threshold, Telegram toggle) + two independent concurrent scans (ND100 .ND- and XAUUSD) with 3s timeout + graceful offline degradation. Endpoints /api/news/config, /api/news/scan.
- Telegram suggestion plumbing: inline Execute/Leave It buttons + long-poll callback handler (gated on TELEGRAM_BOT_TOKEN); identical suggestion surfaced natively in web UI with working Execute/Leave It + confirmation. Endpoints /api/suggestion/latest, /api/suggestion/:id/execute, /api/suggestion/:id/dismiss.
- Real MT4 multi-TF candles: EA handles CANDLE_REQUEST (TfToPeriod map) and pushes to /api/candles/push; bridge caches per symbol|tf and /api/candles serves cache when fresh else mock; GET /api/commands now returns a single command. Chart shows 'Live MT4 candles' once EA pushes.
- test.sh extended to 7 checks (added /api/mode, /api/news/config).
### Notes
- Telegram send + live RSS require TELEGRAM_BOT_TOKEN/CHAT_ID in .env and outbound network; until then suggestions show in web UI and news scan returns structured placeholders.
- Real candles require recompiling & re-attaching the new AegisMT4.mq4.

# Changelog

## [0.10.7] - 2026-11-26
### Fixed
- Stopped ImageMagick processing of user-provided logo.png and favicon.ico (trim/resize was making them worse).
- Fixed logo CSS: removed forced 70% width/height that caused clipping; now uses max-width/max-height with object-fit:contain.
- Increased logo box to 56x56px for better visibility.

# Changelog

## [0.10.6] - 2026-11-26
### Fixed
- Stale-version-on-rebuild: the VERSION file is now written to disk BEFORE `docker compose up --build`, so `COPY VERSION` bakes the correct version into the image (the two prior rebuilds ran before the file update).

# Changelog

## [0.10.5] - 2026-11-26
### Fixed
- Rebuilt Docker after VERSION file update to ensure container has correct version.

# Changelog

## [0.10.4] - 2026-11-26
### Fixed
- Logo reduced to 70% of its 48px box (~34px rendered) — no longer oversized.
- Favicon re-cropped to 512×512 for maximum crispness in browser tab.
- Docker container rebuilt to bake new image files (host file replacements don't affect running container).

## [0.10.3]
### Fixed
- Logo no clipping; favicon proper fill.

## [0.10.2]
### Fixed
- Logo 75%; favicon 512px; reset button renamed.

## [0.10.1]
### Fixed
- Drag via state prices; logo 88%; favicon bigger.

## [0.10.0]
### Added
- Real pattern detection + markers. ### Fixed
- Drag (pointer capture); logo fill.

## [0.9.0]
### Added
- Draggable BL/TP, JS tooltip, logo centering. ### Fixed
- Tooltip clipping; label.

## [0.8.0]
### Fixed
- On-grid spline (no shift); distinct colors. ### Added
- Pattern catalog + tooltips (initial).

## [0.7.1]
### Fixed
- On-grid click mapping; stop-btn default grey; mobile close/backdrop.

## [0.7.0]
### Added
- Smart point snapping, future-area clicks (partial), mobile sidebar toggle.

## [0.6.1]
### Fixed
- Removed auto-projection; enabled future-region clicks.

## [0.6.0]
### Added
- Manual drawing tool with spline smoothing.

## [0.5.0]
### Added
- Trend projection with arrow markers.

## [0.4.1]
### Fixed
- Spline interpolation timestamp alignment.

## [0.4.0]
### Added
- Dynamic High/Low Trend Curves.

## [0.3.0]
### Added
- Resistance line, Positions/Orders panels, Pattern analysis.

## [0.2.2]
### Fixed
- Price line after setData; widened mock range.

## [0.2.1]
### Fixed
- Pinned lightweight-charts v4; wired UI before data; fixed </div>.

## [0.2.0]
### Added
- Chart frontend, Focus/Overview, color config, safe lot, MQL4 parser, mock candles.

## [0.1.3]
### Fixed
- Flaky test.sh; IPv4 healthcheck.

## [0.1.2]
### Fixed
- MQL4 WebRequest overloads; version-property warning; rebuild.

## [0.1.1]
### Added
- EA scaffolding + bridge. ### Fixed
- IPv6 localhost.

## [0.1.0]
### Added
- Initial Dockerized bridge + web shell, logo, docs.


## [0.15.9] - 2026-11-28
### Fixed
- MT4 Instance dropdown now shows friendly names (e.g., 'UAT (502563413)') instead of just account IDs.
- Bridge forces name update for legacy accounts where name was saved as account ID.
- Cache-busted to v0.15.9.

### Notes
- v0.15.9 is the final release before v0.16.0 (core trading logic).
- All 5 MT4 instances are now properly mapped and discoverable.
