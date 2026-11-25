# Changelog

## [0.1.3] - 2026-11-26
### Fixed
- Flaky `test.sh`: added a health-endpoint retry loop and switched deploy to `up -d --wait` so tests run only after the server is listening (was a cold-start race).
- Container healthcheck now uses `127.0.0.1` and a shorter `--start-period`/`--interval` for faster, reliable readiness.

## [0.1.2]
### Fixed
- MQL4 `WebRequest()` 7-arg overloads; removed `#property version` warning; forced rebuild for stale version.

## [0.1.1]
### Added
- Core EA scaffolding + bridge (WS, command queue, state cache).
### Fixed
- IPv6 `localhost` in test.sh.

## [0.1.0]
### Added
- Initial Dockerized bridge + web shell, Aegis logo, docs.
