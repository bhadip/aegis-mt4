# Aegis MT4 - Docker Deployment

**Version:** 0.1.0

## Prerequisites
- Docker + Docker Compose on `psth1`.
- MT4 running in the `mt4-desktop` KasmVNC container.

## First run
```
cd /home/tom/aegis-mt4
cp .env.example .env   # edit JWT_SECRET, TELEGRAM_*
./scripts/docker-deploy.sh
```

## Enable / disable
```
./scripts/docker-start.sh    # enable
./scripts/docker-stop.sh     # disable (data preserved)
./scripts/docker-logs.sh     # tail logs
```

## Access & Networking
- Web UI: `http://localhost:8765` (shows v0.1.0).
- Health: `http://localhost:8765/api/health` returns `{"status":"ok","version":"0.1.0"}`.
- **Important for MT4 EA:** Because the bridge uses `network_mode: host`, the EA inside `mt4-desktop` cannot use `localhost`. It must use the host's LAN IP (e.g., `http://192.168.1.100:8765`) or `host.docker.internal` if available in your KasmVNC image.
