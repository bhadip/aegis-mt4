# Changelog

## [0.2.1] - 2026-11-26
### Fixed
- Blank chart & dead buttons: pinned `lightweight-charts` to **v4.2.0** (unpkg `latest` was serving v5, which removed `addCandlestickSeries`).
- Wired UI event listeners **before** loading candle data so controls respond even if data fetch fails.
- Corrected malformed `</div>` tag in `index.html`.
- Added `try/catch` + status-line error surfacing across chart init, price lines, WebSocket, and candle load.
- Added regression test #5 asserting the chart library is pinned to `@4`.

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
