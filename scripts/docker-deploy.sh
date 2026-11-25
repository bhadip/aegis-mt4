#!/bin/bash
set -e
cd /home/tom/aegis-mt4
echo "Building & starting Aegis MT4 (v$(cat VERSION))..."
docker compose up -d --build --wait
echo "Done. Web UI: http://192.168.50.2:8765"
