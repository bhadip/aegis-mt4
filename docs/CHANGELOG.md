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
