# Aegis MT4 - Requirements Specification

**Version:** 0.1.0

## Overview
Dockerized web application for MetaTrader 4 with two trading modes and an interactive candle chart.

## Trading Instruments
- `.ND-` (Nasdaq 100 Index CFD)
- `XAUUSD` (Gold)

## Trading Modes
1. **Fully Autonomous** - EA executes trades automatically (same mechanism as the MT5 app).
2. **Semi-Autonomous + Smart Advisor** - live chart with dynamic support/resistance, single/multi-candle pattern recognition, bullish/bearish trend lines; user sets Buy-Limit and TP via sliders; continuous monitoring with Telegram alerts on trend change (pattern + news scan).

## Key Features
- Multi-account switching across 5+ concurrent MT4 instances on KasmVNC.
- Configurable, highly distinct color palette for every chart line/curve.
- Focus mode (one order) vs Overview mode (all orders) on the chart.
- Lot size fixed default `0.01` via input field (no slider); auto-reset after each order.
- Multi-timeframe charting while the EA is attached to one fixed TF.
- JWT auth with working logout (token blacklist).
- End-to-end latency target < 50 ms (p95).

## Deployment
- Path: `/home/tom/aegis-mt4` on `psth1`.
- Bridge + Web run in a Docker container. MT4 runs in the existing `mt4-desktop` KasmVNC container.

## Hardware (5 accounts)
- CPU 8 cores / RAM 32 GB / 256 GB NVMe SSD / 1 Gbps.
