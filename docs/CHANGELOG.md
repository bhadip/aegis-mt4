# Changelog

## [0.1.2] - 2026-11-26
### Fixed
- MQL4 `WebRequest()` calls corrected to the 7-argument overload (added `string &result_headers`).
- Removed `#property version` from EA (silences MQL5-Market `xxx.yyy` warning; version shown via `/api/health`).
- Stale on-screen version fixed: container now rebuilt on deploy; compose tag switched to `latest`.

## [0.1.1]
### Added
- Core `AegisMT4.mq4` scaffolding + expanded bridge (WS, command queue, state cache).
### Fixed
- IPv6 `localhost` resolution in `scripts/test.sh`.

## [0.1.0]
### Added
- Initial Dockerized bridge + web shell, Aegis logo, docs.
