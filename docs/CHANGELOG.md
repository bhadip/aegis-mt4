# Changelog

## [0.2.0] - 2026-11-26
### Added
- **TradingView Lightweight Charts**: Interactive candle chart with crosshair, grid, and real-time rendering.
- **Focus/Overview Toggle**: UI scaffolding to switch between single-order focus and portfolio overview modes.
- **Configurable Colors**: Live color pickers for Buy-Limit, Take Profit, and Support lines.
- **Safe Lot Size Handling**: Input field defaults to `0.01` and auto-resets after order placement (no slider).
- **MQL4 JSON Parser**: Basic string-based parser in `AegisMT4.mq4` to read `OPEN` commands from the bridge queue and execute `OrderSend`.
- **Mock Candle Endpoint**: Bridge serves realistic `.ND-` and `XAUUSD` historical data for immediate UI validation.

## [0.1.3]
### Fixed
- Flaky `test.sh`: added health-endpoint retry loop and `deploy --wait`.
- Container healthcheck uses `127.0.0.1` with shorter intervals.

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
