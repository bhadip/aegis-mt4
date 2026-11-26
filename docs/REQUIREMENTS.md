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


## News Scan (planned v0.9.0)
- Runs in BOTH Semi-Autonomous and Fully-Autonomous modes.
- Two independent concurrent scans: ND100 (.ND-) and XAUUSD.
- Config: schedule, keywords, RSS feeds, impact threshold, Telegram alert toggle.

## Pattern Catalog (16 types)
Single-candle: Doji, Hammer, Inverted Hammer, Shooting Star, Hanging Man, Marubozu.
Double-candle: Bullish/Bearish Engulfing, Piercing Line, Dark Cloud Cover, Tweezer Bottom/Top.
Triple-candle: Morning Star, Evening Star, Three White Soldiers, Three Black Crows.
Each detected pattern shows a hover tooltip with its meaning.


## Buy-Limit / Take-Profit Line Interaction (v0.9.0)
- Both lines are draggable directly on the chart; sidebar inputs update live.
- 'Reset Lines' restores the suggested values.

## Telegram Alert Actions (planned v0.10.0)
- Suggestion messages carry inline buttons: 'Execute' and 'Leave It'.
- 'Execute' always follows with a confirmation (done/failed).
- 'Leave It' prevents accidental execution of a stale suggestion.

## Roadmap Correction
- Mode-switch (Semi vs Fully Autonomous) + News-Scan (both modes, 2 concurrent ND100/XAUUSD scans) + real MT4 multi-TF data = v0.10.0.


## Pattern Analysis (v0.10.0)
- Patterns are DETECTED from the actual rendered candle data (no hardcoded list).
- 16 rules implemented; trend-context disambiguates Hammer vs Hanging Man, etc.
- Detections shown as chart markers + sidebar list with hover explanation.
- NOTE: shape-only detection on synthetic data may differ from live market once real MT4 candles are wired (v0.11.0).

## Roadmap Correction
- v0.11.0: mode-switch (Semi vs Fully Autonomous) + News-Scan (both modes, 2 concurrent ND100/XAUUSD) + Telegram inline buttons (Execute/Leave It + confirm) + real MT4 multi-TF data.


## v0.11.0 Implemented
- Mode switch (Semi vs Fully Autonomous) + Auto-Strategy config.
- News Scan: both modes, 2 concurrent instruments (.ND-, XAUUSD), 3s timeout, offline-safe.
- Telegram suggestion Execute/Leave It + web-native equivalent; Execute always confirms.
- Real MT4 multi-TF candles via CANDLE_REQUEST channel (EA must be recompiled).
