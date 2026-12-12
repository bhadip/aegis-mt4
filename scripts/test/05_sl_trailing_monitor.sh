#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
TICKET="${TICKET:-45035410}"; X="${X:-50}"; Y="${Y:-20}"
SP=$(spread)
if [ -z "$SP" ] || [ "$SP" = "0" ]; then echo "REJECTED: cannot read spread — refusing (fail-safe)"; exit 3; fi
python3 -c 'import sys;x,y,s=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]);sys.exit(0 if (x-y)>s else 1)' "$X" "$Y" "$SP" \
  || { echo "REJECTED: (X-Y)=$X-$Y=$((X-Y)) must be > spread=$SP"; exit 4; }
echo "spread=$SP  X=$X  Y=$Y  (X-Y)=$((X-Y)) > spread OK"
# TODO from Part 2: confirm monitor/trailing config action + fields
send "{\"accountId\":\"$ACCOUNT\",\"action\":\"MONITOR_SL\",\"ticket\":$TICKET,\"maxDistancePts\":$X,\"stepPts\":$Y}"
