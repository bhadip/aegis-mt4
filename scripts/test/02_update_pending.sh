#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
TICKET="${TICKET:-45070356}"; PRICE="${PRICE:-3645.00}"; TP="${TP:-3750.00}"
# TODO from Part 2: confirm action name + whether price/tp are top-level
send "{\"accountId\":\"$ACCOUNT\",\"action\":\"MODIFY\",\"ticket\":$TICKET,\"price\":$PRICE,\"tp\":$TP}"
