#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
SYM="${SYM:-.ND-}"; PRICE="${PRICE:-26495.35}"; TP="${TP:-27752.25}"; LOTS="${LOTS:-0.01}"
send "{\"accountId\":\"$ACCOUNT\",\"action\":\"OPEN\",\"symbol\":\"$SYM\",\"type\":\"BUY_LIMIT\",\"price\":$PRICE,\"lots\":$LOTS,\"sl\":0,\"tp\":$TP}"
