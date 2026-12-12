#!/usr/bin/env bash
set -e

echo "=== 1. Fixing trade_menu.sh prompts ==="
cat > scripts/test/trade_menu.sh <<'MENU'
#!/usr/bin/env bash
# ============================================================================
# Aegis MT4 - Trading scenario test harness
# CONFIG: Edit these once.
# ============================================================================
ACCOUNT="502575808"
DRY_RUN="1"                  # 1 = preview only, 0 = allow sending
CONFIRM="0"                  # 0 = refuse to send, 1 = allow sending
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
echo "5) Enable SL trailing monitor (requires EA recompile)"
echo "q) quit"
read -p "Choose [1-5, q]: " CH

case "$CH" in
 1)
   read -p "Symbol [.ND-]: " SYM; SYM=${SYM:-.ND-}
   read -p "Lots [0.01]: " LOTS; LOTS=${LOTS:-0.01}
   read -p "Buy-Limit price: " PRICE
   read -p "TP: " TP
   [ -z "$PRICE" ] && { echo "Price required."; continue; }
   send "OPEN BUY-LIMIT" "{\"accountId\":\"$ACCOUNT\",\"action\":\"OPEN\",\"symbol\":\"$SYM\",\"type\":\"BUY_LIMIT\",\"price\":$PRICE,\"lots\":$LOTS,\"sl\":0,\"tp\":${TP:-0}}"
   ;;
 2)
   read -p "Ticket: " T
   read -p "New Entry price: " P
   read -p "New TP: " TP
   send "MODIFY pending" "{\"accountId\":\"$ACCOUNT\",\"action\":\"MODIFY\",\"ticket\":$T,\"price\":$P,\"tp\":$TP}"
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
MENU
chmod +x scripts/test/trade_menu.sh
echo "✓ Menu fixed."

echo "=== 2. Patching EA (AegisMT4.mq4) ==="
EA="mt4/Experts/AegisMT4.mq4"
if [ ! -f "$EA" ]; then echo "✗ EA not found at $EA"; exit 1; fi

# Backup
cp "$EA" "${EA}.bak.$(date +%s)"

# Patch 1: Add MODIFY handler after OPEN block
# We look for the end of the OPEN block (usually a closing brace and print statement)
python3 << 'PY'
import re
ea = open("mt4/Experts/AegisMT4.mq4", "r", encoding="utf-8", errors="ignore").read()

# 1. MODIFY Handler
modify_code = """
   else if(action=="MODIFY"){
      int ticket = (int)StringToInteger(ExtractJsonString(c,"ticket"));
      double price = StrToDouble(ExtractJsonString(c,"price"));
      double sl = StrToDouble(ExtractJsonString(c,"sl"));
      double tp = StrToDouble(ExtractJsonString(c,"tp"));
      if(OrderSelect(ticket, SELECT_BY_TICKET)){
         double curPrice = OrderOpenPrice();
         double curSL = OrderStopLoss();
         double curTP = OrderTakeProfit();
         double newPrice = (OrderType() > 1 && price > 0) ? price : curPrice;
         double newSL = (sl > 0) ? sl : curSL;
         double newTP = (tp > 0) ? tp : curTP;
         if(newPrice!=curPrice || newSL!=curSL || newTP!=curTP){
            bool res = OrderModify(ticket, newPrice, newSL, newTP, 0, CLR_NONE);
            Print("[AegisMT4] MODIFY ticket=",ticket," res=",res," err=",GetLastError());
         }
      }
   }
"""
# Insert after the OPEN block's closing brace. We look for the pattern ending the OPEN block.
# Usually: Print("[AegisMT4] OPEN ticket=..."); }
pattern_open_end = r'(Print\("\[AegisMT4\] OPEN ticket=\d+, err=\d+"\);?\s*\})'
# Fallback: just find the end of the OPEN block by looking for the next else if or end of function
# Safer: Insert before the next 'else if' or just after the OPEN block's last Print.
# Let's use a simpler anchor: the line "int CountOpenPositions" is usually after.
if 'else if(action=="MODIFY")' not in ea:
    ea = ea.replace('int CountOpenPositions(string symbol)', modify_code + '\n   int CountOpenPositions(string symbol)')
    print("✓ Added MODIFY handler")

# 2. MONITOR_SL Handler (writes to CSV)
monitor_code = """
   else if(action=="MONITOR_SL"){
      int ticket = (int)StringToInteger(ExtractJsonString(c,"ticket"));
      int maxDist = (int)StringToInteger(ExtractJsonString(c,"maxDistancePts"));
      int step = (int)StringToInteger(ExtractJsonString(c,"stepPts"));
      string trailFile = "trailing_" + IntegerToString(AccountNumber()) + ".csv";
      int h = FileOpen(trailFile, FILE_WRITE|FILE_READ|FILE_CSV|FILE_ANSI, ',');
      if(h!=INVALID_HANDLE){
         FileSeek(h, 0, SEEK_END);
         FileWrite(h, ticket, maxDist, step);
         FileClose(h);
         Print("[AegisMT4] MONITOR_SL added ticket=",ticket," X=",maxDist," Y=",step);
      }
   }
"""
if 'else if(action=="MONITOR_SL")' not in ea:
    ea = ea.replace('int CountOpenPositions(string symbol)', monitor_code + '\n   int CountOpenPositions(string symbol)')
    print("✓ Added MONITOR_SL handler")

# 3. OnTick Trailing Logic
# Find OnTick() and insert logic at the start
trailing_logic = """
   // --- Trailing Stop Logic ---
   string trailFile = "trailing_" + IntegerToString(AccountNumber()) + ".csv";
   if(FileIsExist(trailFile)){
      int h = FileOpen(trailFile, FILE_READ|FILE_CSV|FILE_ANSI, ',');
      if(h!=INVALID_HANDLE){
         while(!FileIsEnding(h)){
            int t = (int)FileReadNumber(h);
            int x = (int)FileReadNumber(h);
            int y = (int)FileReadNumber(h);
            if(OrderSelect(t, SELECT_BY_TICKET)){
               double curSL = OrderStopLoss();
               double curPrice = OrderOpenPrice();
               double CMP = (OrderType()==OP_BUY) ? MarketInfo(OrderSymbol(), MODE_ASK) : MarketInfo(OrderSymbol(), MODE_BID);
               double dist = (OrderType()==OP_BUY) ? (CMP - curSL) : (curSL - CMP);
               double pts = MarketInfo(OrderSymbol(), MODE_POINT);
               if(dist > x * pts){
                  double newSL = (OrderType()==OP_BUY) ? (curSL + y * pts) : (curSL - y * pts);
                  // Ensure newSL is better than current
                  bool ok = (OrderType()==OP_BUY) ? (newSL > curSL) : (newSL < curSL);
                  if(ok){
                     OrderModify(t, OrderOpenPrice(), newSL, OrderTakeProfit(), 0, CLR_NONE);
                     Print("[AegisMT4] TRAILING ticket=",t," newSL=",newSL);
                  }
               }
            }
         }
         FileClose(h);
      }
   }
   // --- End Trailing ---
"""
if '// --- Trailing Stop Logic ---' not in ea:
    # Insert at start of OnTick
    ea = ea.replace('void OnTick(){', 'void OnTick(){\n' + trailing_logic)
    print("✓ Added OnTick trailing logic")

open("mt4/Experts/AegisMT4.mq4", "w", encoding="utf-8").write(ea)
PY

echo "✓ EA patched. Please recompile in MetaEditor."
echo "Done."
