# Changelog

## [0.6.0] - 2026-11-26
### Added
- **Manual Drawing Tool**: Replaced algorithmic trend lines with user-controlled drawing.
- **Draw High/Low Trend Buttons**: Click to activate mode, then click on the chart to place points at candle Highs or Lows.
- **Smart Smoothing**: Uses Catmull-Rom spline to draw a smooth curve through 3+ clicked points, or a straight line for 2 points.
- **Auto Projection**: Calculates the slope of the final segment of the drawn curve and projects it 5 candles into the future.
- **Clear Controls**: Dedicated buttons to clear High or Low drawings independently.

## [0.5.0]
### Added
- Trend projection with arrow markers.

## [0.4.1]
### Fixed
- Spline interpolation timestamp alignment.

## [0.4.0]
### Added
- Dynamic High/Low Trend Curves with Catmull-Rom spline interpolation.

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
