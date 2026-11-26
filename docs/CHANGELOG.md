# Changelog

## [0.7.0] - 2026-11-26
### Added
- **Smart Point Snapping**: Clicks now snap to the nearest significant candle point (HIGH/LOW priority, with fallback to OPEN/CLOSE based on candle direction).
- **Future Area Clicks**: Fixed time calculation for clicks beyond the last candle using logical index extrapolation.
- **Unlimited Clicks**: Removed the 3+3 point limit; accept any number of clicks until 'Stop Drawing' is clicked.
- **Button State**: 'Stop Drawing' button turns grey (inactive) after stopping; re-enables when starting a new draw.
- **Mobile Sidebar**: Added hamburger menu button; sidebar slides in/out on mobile; clicking chart closes sidebar.
- **No Candle Shift**: Removed redundant `rightOffset` application after `fitContent()` to prevent chart shifting.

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
