#!/bin/bash
set -e
cd /home/tom/aegis-mt4
echo "Building & starting Aegis MT4 (v$(cat VERSION))..."
docker compose up -d --build
echo "Done. Web UI: http://localhost:8765"
