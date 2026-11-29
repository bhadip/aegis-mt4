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
LOGO_CODE=""
for i in $(seq 1 5); do LOGO_CODE=$(curl -fsS -o /dev/null -w "%{http_code}" "$URL/img/logo.png" 2>/dev/null) && break; sleep 1; done
if [ "$LOGO_CODE" = "200" ]; then echo PASS; ((PASS++)); else echo FAIL; ((FAIL++)); fi
echo -n "5. Chart lib pinned to v4 (regression guard)... "
if curl -fsS "$URL/" 2>/dev/null | grep -q "lightweight-charts@4"; then echo PASS; ((PASS++)); else echo FAIL; ((FAIL++)); fi
echo -n "6. /api/mode reachable... "
if curl -fsS "$URL/api/mode" 2>/dev/null | grep -q '"mode"'; then echo PASS; ((PASS++)); else echo FAIL; ((FAIL++)); fi
echo -n "7. /api/news/config reachable... "
NEWS=$(curl -fsS "$URL/api/news/config" 2>/dev/null)
if echo "$NEWS" | grep -q "busyMin" && echo "$NEWS" | grep -q "presets"; then echo PASS; ((PASS++)); else echo FAIL; ((FAIL++)); fi
echo "=========================================="
echo "Passed: $PASS | Failed: $FAIL"
[ $FAIL -eq 0 ] && { echo "🎉 All tests passed! System is ready."; exit 0; } || { echo "⚠️  Some tests failed. Check: ./scripts/docker-logs.sh"; exit 1; }
