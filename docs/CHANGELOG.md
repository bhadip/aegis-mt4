# Changelog

## [0.4.0] - 2026-11-26
### Added
- **Dynamic High/Low Trend Curves**: Replaced mock trend line with two separate curves.
- **High Trend (Red)**: Connects the `high` prices of the last 10 candles with a smooth spline curve (for TP projection).
- **Low Trend (Purple)**: Connects the `low` prices of the last 10 candles with a smooth spline curve (for Buy-Limit entry projection).
- **Spline Interpolation**: Implemented Catmull-Rom spline algorithm in `app.js` to generate smooth curves from discrete candle data.
- **New Endpoint**: `/api/trend-data` serves the recent highs/lows for curve calculation.

## [0.3.0]
### Added
- Resistance line, Positions/Orders panels, Pattern analysis, Trend line overlay.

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
