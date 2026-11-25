# Changelog

## [0.3.0] - 2026-11-26
### Added
- **Resistance Line**: Input, color picker, and red dashed line on chart.
- **Open Positions Panel**: Lists active trades with P/L, TP, SL, and 'Focus' button.
- **Pending Orders Panel**: Lists pending orders with 'Focus' button.
- **Pattern Analysis Panel**: Displays detected candle patterns (mock data for v0.3.0).
- **Trend Line Overlay**: `LineSeries` connecting swing points (mock uptrend/downtrend).
- **Focus Mode Logic**: Clicking 'Focus' on a trade switches chart mode (full filtering in v0.4.0).

## [0.2.2]
### Fixed
- Moved price line creation after `setData()`; widened mock data range.

## [0.2.1]
### Fixed
- Pinned lightweight-charts to v4.2.0; wired UI before data; fixed malformed </div>.

## [0.2.0]
### Added
- TradingView chart frontend, Focus/Overview toggle, color config, safe lot size, MQL4 command parser, mock candle endpoint.

## [0.1.3]
### Fixed
- Flaky test.sh (retry loop + deploy --wait); IPv4 healthcheck.

## [0.1.2]
### Fixed
- MQL4 WebRequest 7-arg overloads; removed version-property warning; forced rebuild.

## [0.1.1]
### Added
- Core EA scaffolding + bridge. ### Fixed
- IPv6 localhost in test.sh.

## [0.1.0]
### Added
- Initial Dockerized bridge + web shell, Aegis logo, docs.
