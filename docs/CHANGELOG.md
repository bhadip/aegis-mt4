# Changelog

## [0.1.1] - 2026-11-25
### Fixed
- Resolved IPv6 `localhost` resolution failure in `scripts/test.sh`.
### Added
- Core `AegisMT4.mq4` scaffolding (10ms command polling, throttled state push).
- Expanded `bridge/server.js` with WebSocket, UUID command queue, and MT4 state caching.
- Explicit documentation for Debian 13 headless + KasmVNC MT4 networking.
