#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
TICKET="${TICKET:-45020341}"; TP="${TP:-4125.00}"
send "{\"accountId\":\"$ACCOUNT\",\"action\":\"MODIFY\",\"ticket\":$TICKET,\"tp\":$TP}"
