# Changelog

## [0.7.1] - 2026-11-26
### Fixed
- Candle shift on click: replaced the non-existent `timeToLogical` with `coordinateToLogical` and mapped every click to an ON-GRID time (exact candle bar, or firstTime + idx*barInterval for future), so the shared time-scale never invents finer bars.
- Future clicks now register (same root cause as the shift).
- 'Stop Drawing' button now starts grey/inactive and only enables while a Draw mode is active.
- Mobile sidebar no longer covers the hamburger: it starts below the header (top: header height); added a backdrop and an X close button; hamburger is a true toggle.
- barInterval is derived from real candle data instead of hardcoded 3600.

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
