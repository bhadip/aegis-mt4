#!/bin/bash
URL="http://127.0.0.1:8765"
EXPECTED=$(cat /home/tom/aegis-mt4/VERSION | tr -d "[:space:]")
PASS=0; FAIL=0
echo "Testing Aegis MT4 (expect v$EXPECTED)..."
echo "=========================================="
echo -n "1. Container running... "
if docker inspect -f '{{.State.Running}}' aegis-mt4 2>/dev/null | grep -q true; then echo PASS; ((PASS++)); else echo FAIL; ((FAIL++)); fi
echo -n "2. /api/health responds (retry up to 15s)... "
H=""
for i in $(seq 1 15); do H=$(curl -fsS "$URL/api/health" 2>/dev/null) && break; sleep 1; done
if echo "$H" | grep -q '"status":"ok"'; then echo PASS; ((PASS++)); else echo FAIL; ((FAIL++)); fi
echo -n "3. Version matches ($EXPECTED)... "
if echo "$H" | grep -q "\"version\":\"$EXPECTED\""; then echo PASS; ((PASS++)); else echo FAIL; ((FAIL++)); fi
echo -n "4. Web UI serves logo... "
L=""
for i in $(seq 1 5); do L=$(curl -fsS "$URL/img/aegis-icon.svg" 2>/dev/null) && break; sleep 1; done
if echo "$L" | grep -q "<svg"; then echo PASS; ((PASS++)); else echo FAIL; ((FAIL++)); fi
echo -n "5. Chart lib pinned to v4 (regression guard)... "
if curl -fsS "$URL/" 2>/dev/null | grep -q "lightweight-charts@4"; then echo PASS; ((PASS++)); else echo FAIL; ((FAIL++)); fi
echo "=========================================="
echo "Passed: $PASS | Failed: $FAIL"
[ $FAIL -eq 0 ] && { echo "🎉 All tests passed! System is ready."; exit 0; } || { echo "⚠️  Some tests failed. Check: ./scripts/docker-logs.sh"; exit 1; }
