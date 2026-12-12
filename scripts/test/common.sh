#!/usr/bin/env bash
set -euo pipefail
BASE="http://localhost:8765"
ACCOUNT="${ACCOUNT:-502575282}"        # CHANGE to your DEMO account before CONFIRM=1
DRY_RUN="${DRY_RUN:-0}"                 # 1 = print payload only, send nothing
CONFIRM="${CONFIRM:-1}"                 # 1 = actually POST (only with a demo account)
send(){ # $1 = JSON
  echo "PAYLOAD: $1"
  if [ "$DRY_RUN" = "1" ]; then echo "[DRY-RUN] not sent"; return; fi
  if [ "$CONFIRM" != "1" ]; then echo "REFUSED: set CONFIRM=1 and a DEMO ACCOUNT"; return; fi
  curl -s -X POST "$BASE/api/commands" -H 'Content-Type: application/json' -d "$1"
}
spread(){ # returns spread in points via /api/symbols (edit if your field differs)
  curl -s "$BASE/api/symbols?accountId=$ACCOUNT" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d[0].get("spread",0) if isinstance(d,list) and d else 0)' 2>/dev/null || echo ""
}
