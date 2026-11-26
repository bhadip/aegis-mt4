//+------------------------------------------------------------------+
//|                                                   AegisMT4.mq4   |
//|                                  Aegis Trading System v0.12.2    |
//+------------------------------------------------------------------+
#property strict
input string InpBridgeHost   = "192.168.50.2";
input int    InpBridgePort   = 8765;
input string InpAccountId    = "502563413";
input int    InpStatePushMs  = 1000;
input int    InpCandlePushMs = 30000;
input int    InpPollMs       = 500;

string BridgeBaseURL, BridgeStateURL, BridgeCommandsURL, BridgeCandlePushURL;
string LastCommandId = "0";
int    StatePushCounter = 0;
int    CandlePushCounter = 0;
uint   LastErrPrint = 0;

int OnInit() {
    BridgeBaseURL      = "http://" + InpBridgeHost + ":" + IntegerToString(InpBridgePort);
    BridgeStateURL     = BridgeBaseURL + "/api/state?accountId=" + InpAccountId;
    BridgeCommandsURL  = BridgeBaseURL + "/api/commands?accountId=" + InpAccountId + "&lastId=" + LastCommandId;
    BridgeCandlePushURL= BridgeBaseURL + "/api/candles/push?accountId=" + InpAccountId;
    EventSetMillisecondTimer((uint)InpPollMs);
    Print("[AegisMT4 v0.12.2] Init. Target=", BridgeBaseURL, " Account=", InpAccountId);
    return(INIT_SUCCEEDED);
}
void OnDeinit(const int reason) { EventKillTimer(); }

void MaybeLogErr(string tag, int res) {
    if(res == 200) return;
    if(GetTickCount() - LastErrPrint < 30000) return;   // throttle 30s
    LastErrPrint = GetTickCount();
    Print("[AegisMT4] ", tag, " WebRequest FAILED res=", res, " gle=", GetLastError(), " url=", BridgeBaseURL);
}

void OnTimer() {
    StatePushCounter  += InpPollMs;
    CandlePushCounter += InpPollMs;
    CheckForCommands();
    if(StatePushCounter  >= InpStatePushMs)  { PushStateSnapshot();  StatePushCounter  = 0; }
    if(CandlePushCounter >= InpCandlePushMs) { PushCandles(Symbol(), PeriodToString(Period()), 300); CandlePushCounter = 0; }
}

void CheckForCommands() {
    string headers = "Accept: application/json\r\n";
    char post_data[], result_data[]; string result_headers;
    int res = WebRequest("GET", BridgeCommandsURL, headers, 2000, post_data, result_data, result_headers);
    MaybeLogErr("GET /commands", res);
    if(res != 200) return;
    string json = CharArrayToString(result_data);
    if(StringLen(json) < 5) return;
    string action = ExtractJsonString(json, "action");
    string cmdId  = ExtractJsonString(json, "id");
    if(action == "OPEN") {
        string symbol = ExtractJsonString(json, "symbol");
        string type   = ExtractJsonString(json, "type");
        double lots   = StrToDouble(ExtractJsonString(json, "lots"));
        double sl     = StrToDouble(ExtractJsonString(json, "sl"));
        double tp     = StrToDouble(ExtractJsonString(json, "tp"));
        int cmd = (type == "BUY") ? OP_BUY : OP_SELL;
        double price = (type == "BUY") ? MarketInfo(symbol, MODE_ASK) : MarketInfo(symbol, MODE_BID);
        int ticket = OrderSend(symbol, cmd, lots, NormalizeDouble(price, Digits()), 3, sl, tp, "AegisMT4", 0, 0, clrBlue);
        Print("[AegisMT4] OPEN ticket=", ticket, " err=", GetLastError());
        if(cmdId != "") { LastCommandId = cmdId; BridgeCommandsURL = BridgeBaseURL + "/api/commands?accountId=" + InpAccountId + "&lastId=" + LastCommandId; }
    } else if(action == "CANDLE_REQUEST") {
        string symbol = ExtractJsonString(json, "symbol");
        string tf     = ExtractJsonString(json, "tf");
        int count     = (int)StrToDouble(ExtractJsonString(json, "count"));
        if(count <= 0) count = 300;
        PushCandles(symbol, tf, count);
        if(cmdId != "") { LastCommandId = cmdId; BridgeCommandsURL = BridgeBaseURL + "/api/commands?accountId=" + InpAccountId + "&lastId=" + LastCommandId; }
    }
}

void PushCandles(string symbol, string tf, int count) {
    int period = TfToPeriod(tf);
    string arr = "[";
    int got = 0;
    for(int shift = count - 1; shift >= 0; shift--) {
        datetime t = iTime(symbol, period, shift);
        if(t == 0) continue;
        if(StringLen(arr) > 1) arr += ",";
        arr += "{\"time\":" + IntegerToString((long)t) +
               ",\"open\":"  + DoubleToString(iOpen(symbol, period, shift),  Digits()) +
               ",\"high\":"  + DoubleToString(iHigh(symbol, period, shift),  Digits()) +
               ",\"low\":"   + DoubleToString(iLow(symbol, period, shift),   Digits()) +
               ",\"close\":" + DoubleToString(iClose(symbol, period, shift), Digits()) + "}";
        got++;
    }
    arr += "]";
    string payload = "{\"symbol\":\"" + symbol + "\",\"tf\":\"" + tf + "\",\"candles\":" + arr + "}";
    char post_data[]; StringToCharArray(payload, post_data, 0, WHOLE_ARRAY, CP_UTF8);
    ArrayResize(post_data, ArraySize(post_data) - 1);
    char result_data[]; string result_headers;
    int res = WebRequest("POST", BridgeCandlePushURL + "&symbol=" + symbol + "&tf=" + tf, "Content-Type: application/json\r\n", 2000, post_data, result_data, result_headers);
    MaybeLogErr("POST /candles/push", res);
    if(res == 200) Print("[AegisMT4] Pushed ", got, " candles for ", symbol, " ", tf);
}

void PushStateSnapshot() {
    // MQL4 has no AccountMarginLevel(); compute Equity/Margin*100 (sentinel when no margin used)
    double ml = AccountMargin() > 0 ? AccountEquity() / AccountMargin() * 100.0 : 100000.0;
    string payload = "{\"accountId\":\"" + InpAccountId + "\",";
    payload += "\"balance\":"   + DoubleToString(AccountBalance(), 2) + ",";
    payload += "\"equity\":"    + DoubleToString(AccountEquity(), 2)  + ",";
    payload += "\"margin\":"    + DoubleToString(AccountMargin(), 2)  + ",";
    payload += "\"marginLevel\":"+ DoubleToString(ml, 2) + ",";
    payload += "\"openOrders\":" + IntegerToString(OrdersTotal()) + "}";
    char post_data[]; StringToCharArray(payload, post_data, 0, WHOLE_ARRAY, CP_UTF8);
    ArrayResize(post_data, ArraySize(post_data) - 1);
    char result_data[]; string result_headers;
    int res = WebRequest("POST", BridgeStateURL, "Content-Type: application/json\r\n", 2000, post_data, result_data, result_headers);
    MaybeLogErr("POST /state", res);
}

int TfToPeriod(string tf) {
    if(tf == "M1")  return PERIOD_M1;  if(tf == "M5")  return PERIOD_M5;
    if(tf == "M15") return PERIOD_M15; if(tf == "M30") return PERIOD_M30;
    if(tf == "H1")  return PERIOD_H1;  if(tf == "H4")  return PERIOD_H4;
    if(tf == "D1")  return PERIOD_D1;  if(tf == "W1")  return PERIOD_W1;
    if(tf == "MN1") return PERIOD_MN1; return PERIOD_H1;
}
string PeriodToString(int p) {
    if(p == PERIOD_M1)  return "M1";   if(p == PERIOD_M5)  return "M5";
    if(p == PERIOD_M15) return "M15";  if(p == PERIOD_M30) return "M30";
    if(p == PERIOD_H1)  return "H1";   if(p == PERIOD_H4)  return "H4";
    if(p == PERIOD_D1)  return "D1";   if(p == PERIOD_W1)  return "W1";
    if(p == PERIOD_MN1) return "MN1";  return "H1";
}
string ExtractJsonString(string json, string key) {
    string search = "\"" + key + "\":\"";
    int start = StringFind(json, search);
    if(start < 0) return "";
    start += StringLen(search);
    int end = StringFind(json, "\"", start);
    if(end < 0) return "";
    return StringSubstr(json, start, end - start);
}
