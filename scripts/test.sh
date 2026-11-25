#!/bin/bash
URL="http://localhost:8765"
EXPECTED=$(cat /home/tom/aegis-mt4/VERSION)
PASS=0; FAIL=0
echo "Testing Aegis MT4 (expect v$EXPECTED)..."
echo -n "1. Container running... "
if docker inspect -f "{{.State.Running}}" aegis-mt4 2>/dev/null | grep -q true; then echo "PASS"; ((PASS++)); else echo "FAIL"; ((FAIL++)); fi
echo -n "2. /api/health... "
H=$(curl -fsS "$URL/api/health" 2>/dev/null)
if echo "$H" | grep -q '"status":"ok"'; then echo "PASS"; ((PASS++)); else echo "FAIL"; ((FAIL++)); fi
echo -n "3. Version matches ($EXPECTED)... "
if echo "$H" | grep -q "\"version\":\"$EXPECTED\""; then echo "PASS"; ((PASS++)); else echo "FAIL"; ((FAIL++)); fi
echo -n "4. Web UI serves logo... "
if curl -fsS "$URL/img/aegis-icon.svg" | grep -q "<svg"; then echo "PASS"; ((PASS++)); else echo "FAIL"; ((FAIL++)); fi
echo "Passed=$PASS Failed=$FAIL"
[ $FAIL -eq 0 ] && echo "All tests passed." || exit 1
