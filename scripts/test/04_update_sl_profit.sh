#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
TICKET="${TICKET:-45035410}"; SL="${SL:-3860.00}"; ENTRY="${ENTRY:-3844.60}"
# guard: SL must be above entry (long profit-locking)
python3 -c 'import sys;e=float(sys.argv[1]);s=float(sys.argv[2]);sys.exit(0 if s>e else 1)' "$ENTRY" "$SL" \
  || { echo "REJECTED: SL($SL) must be > entry($ENTRY) for a long profit lock"; exit 2; }
send "{\"accountId\":\"$ACCOUNT\",\"action\":\"MODIFY\",\"ticket\":$TICKET,\"sl\":$SL}"
