# Changelog

## [0.2.2] - 2026-11-26
### Fixed
- Missing TP line: moved `createPriceLine` calls to *after* `setData()` in `loadCandles()` (v4 requires data to initialize price scale correctly).
- Added logic to `removePriceLine` when switching symbols to prevent duplicate lines.
- Widened mock data volatility in `server.js` so both Buy-Limit (15280) and TP (15440) fall clearly within the visible candle range.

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
