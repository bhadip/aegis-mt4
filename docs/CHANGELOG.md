# Changelog

## [0.10.0] - 2026-11-26
### Added
- REAL candlestick pattern detection computed from the rendered candleData (16 rules), with chart markers proving list<->chart consistency.
- Trend-context disambiguation (Hammer vs Hanging Man, Inverted Hammer vs Shooting Star).
### Fixed
- Buy-Limit/TP drag now works via pointer-capture in the capture phase (previously the chart's own pan handler swallowed the drag).
- Logo/icon now FILL the canvas (trim + resize^ + extent) and logo box enlarged; previously undersized.
- Removed fake hardcoded /api/patterns endpoint.

## [0.9.0]
### Added
- Draggable BL/TP (broken), JS tooltip, logo centering. ### Fixed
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
