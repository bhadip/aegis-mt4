#!/bin/bash
# Use 127.0.0.1 explicitly to avoid IPv6 localhost resolution issues
URL="http://127.0.0.1:8765"
EXPECTED=$(cat /home/tom/aegis-mt4/VERSION | tr -d '\n')
PASS=0; FAIL=0

echo "Testing Aegis MT4 (expect v$EXPECTED)..."
echo "=========================================="

echo -n "1. Container running... "
if docker inspect -f '{{.State.Running}}' aegis-mt4 2>/dev/null | grep -q true; then 
    echo "PASS"; ((PASS++))
else 
    echo "FAIL"; ((FAIL++))
fi

echo -n "2. /api/health responds... "
H=$(curl -fsS "$URL/api/health" 2>/dev/null)
if echo "$H" | grep -q '"status":"ok"'; then 
    echo "PASS"; ((PASS++))
else 
    echo "FAIL"; ((FAIL++))
fi

echo -n "3. Version matches ($EXPECTED)... "
if echo "$H" | grep -q "\"version\":\"$EXPECTED\""; then 
    echo "PASS"; ((PASS++))
else 
    echo "FAIL"; ((FAIL++))
fi

echo -n "4. Web UI serves logo... "
if curl -fsS "$URL/img/aegis-icon.svg" 2>/dev/null | grep -q "<svg"; then 
    echo "PASS"; ((PASS++))
else 
    echo "FAIL"; ((FAIL++))
fi

echo "=========================================="
echo "Passed: $PASS | Failed: $FAIL"

if [ $FAIL -eq 0 ]; then
    echo "🎉 All tests passed! System is ready."
    exit 0
else
    echo "⚠️  Some tests failed. Check logs with: ./scripts/docker-logs.sh"
    exit 1
fi
