#!/usr/bin/env bash
# ============================================================================
# Aegis MT4 - Trading scenario test harness
# CONFIG: Edit these once.
# ============================================================================
ACCOUNT="502575808"
DRY_RUN="0"                  # 1 = preview only, 0 = allow sending
CONFIRM="1"                  # 0 = refuse to send, 1 = allow sending
BASE="http://localhost:8765"
# ============================================================================

send() {
  echo "------------------------------------------------------------"
  echo "ACTION : $1"
  echo "PAYLOAD: $2"
  if [ "$DRY_RUN" = "1" ]; then echo "STATUS : [DRY-RUN] not sent."; return; fi
  if [ "$CONFIRM" != "1" ]; then echo "STATUS : REFUSED - set CONFIRM=1 (and DRY_RUN=0)."; return; fi
  echo "STATUS : SENDING..."
  curl -s -X POST "$BASE/api/commands" -H 'Content-Type: application/json' -d "$2"
  echo ""
}

while true; do
echo ""
echo "===== Aegis Trading Test (acct=$ACCOUNT | dry=$DRY_RUN | confirm=$CONFIRM) ====="
echo "1) Place BUY-LIMIT order"
echo "2) Update pending order Entry(price) + TP"
echo "3) Update open position TP"
echo "4) Update open position SL (profit lock)"
echo "5)
    echo "Set trailing stop monitor (CashbackForex style)"
    echo "Note: Trailing only works on OPEN positions, not pending orders"
    read -p "Ticket number: " TICKET
    read -p "TrailingStart (profit in pts before trailing activates, e.g. 50): " TSTART
    read -p "TrailingStop (distance in pts from price to place SL, e.g. 30): " TSTOP
    read -p "TrailingStep (min improvement in pts to move SL, e.g. 10): " TSTEP
    
    # Validate inputs
    if [[ -z "" || -z "" || -z "" || -z "" ]]; then
        echo "Error: All fields are required"
        break
    fi
    if ! [[ "" =~ ^[0-9]+$ && "" =~ ^[0-9]+$ && "" =~ ^[0-9]+$ ]]; then
        echo "Error: TrailingStart, TrailingStop, and TrailingStep must be positive integers"
        break
    fi
    if [[ "" -lt "" ]]; then
        echo "Error: TrailingStart must be >= TrailingStop"
        break
    fi
    if [[ "" -gt "" ]]; then
        echo "Error: TrailingStep must be <= TrailingStop"
        break
    fi
    
    curl -s -X POST "http://localhost:8765/api/commands"       -H 'Content-Type: application/json'       -d "{"accountId":"","action":"MONITOR_SL","ticket":,"trailingStart":,"trailingStop":,"trailingStep":}"
    echo ""
    ;;
5)
    echo "Set trailing stop monitor (CashbackForex style)"
    echo "Note: Use ticket of an OPEN position, not a pending order"
    read -p "Ticket number: " T
    read -p "TrailingStart (profit pts, e.g. 50): " TS
    read -p "TrailingStop (distance pts, e.g. 30): " TSTP
    read -p "TrailingStep (min move pts, e.g. 10): " TSTEP
    send "MONITOR_SL" "{\"accountId\":\"$ACCOUNT\",\"action\":\"MONITOR_SL\",\"ticket\":$T,\"trailingStart\":$TS,\"trailingStop\":$TSTP,\"trailingStep\":$TSTEP}"
    ;;
 3)
   read -p "Ticket: " T
   read -p "New TP: " TP
   send "MODIFY pos TP" "{\"accountId\":\"$ACCOUNT\",\"action\":\"MODIFY\",\"ticket\":$T,\"tp\":$TP}"
   ;;
 4)
   read -p "Ticket: " T
   read -p "New SL: " SL
   send "MODIFY pos SL" "{\"accountId\":\"$ACCOUNT\",\"action\":\"MODIFY\",\"ticket\":$T,\"sl\":$SL}"
   ;;
 5)
   read -p "Ticket: " T
   read -p "Max distance X (pts) [50]: " X; X=${X:-50}
   read -p "Step Y (pts) [20]: " Y; Y=${Y:-20}
   send "MONITOR_SL" "{\"accountId\":\"$ACCOUNT\",\"action\":\"MONITOR_SL\",\"ticket\":$T,\"maxDistancePts\":$X,\"stepPts\":$Y}"
   ;;
 q) echo "bye"; break ;;
 *) echo "invalid" ;;
esac
done
