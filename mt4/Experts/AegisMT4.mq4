//+------------------------------------------------------------------+
//|                                                   AegisMT4.mq4   |
//|                                  Aegis Trading System v0.2.0     |
//+------------------------------------------------------------------+
#property strict

input string InpBridgeHost   = "192.168.50.2";
input int    InpBridgePort   = 8765;
input string InpAccountId    = "502563413";  // Updated to user's actual account
input int    InpStatePushMs  = 500;

string BridgeBaseURL, BridgeStateURL, BridgeCommandsURL;
string LastCommandId = "0";
int    StatePushCounter = 0;

int OnInit() {
    BridgeBaseURL    = "http://" + InpBridgeHost + ":" + IntegerToString(InpBridgePort);
    BridgeStateURL   = BridgeBaseURL + "/api/state?accountId=" + InpAccountId;
    BridgeCommandsURL= BridgeBaseURL + "/api/commands?accountId=" + InpAccountId + "&lastId=" + LastCommandId;
    EventSetMillisecondTimer(10);
    Print("[AegisMT4 v0.2.0] Initialized. Account=", InpAccountId);
    return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason) { EventKillTimer(); }

void OnTimer() {
    StatePushCounter += 10;
    CheckForCommands();
    if(StatePushCounter >= InpStatePushMs) { PushStateSnapshot(); StatePushCounter = 0; }
}

void CheckForCommands() {
    string headers = "Accept: application/json\r\n";
    char post_data[], result_data[];
    string result_headers;
    int res = WebRequest("GET", BridgeCommandsURL, headers, 2000, post_data, result_data, result_headers);
    
    if(res == 200) {
        string json_str = CharArrayToString(result_data);
        if(StringLen(json_str) > 2 && StringFind(json_str, "\"id\"") >= 0) {
            // Simple MQL4 JSON extraction (v0.2.0 parser)
            string cmdId = ExtractJsonString(json_str, "id");
            string action = ExtractJsonString(json_str, "action");
            string symbol = ExtractJsonString(json_str, "symbol");
            string type = ExtractJsonString(json_str, "type");
            double lots = StrToDouble(ExtractJsonString(json_str, "lots"));
            double sl = StrToDouble(ExtractJsonString(json_str, "sl"));
            double tp = StrToDouble(ExtractJsonString(json_str, "tp"));
            
            if(action == "OPEN" && symbol != "") {
                int cmd = (type == "BUY") ? OP_BUY : OP_SELL;
                double price = (type == "BUY") ? MarketInfo(symbol, MODE_ASK) : MarketInfo(symbol, MODE_BID);
                int ticket = OrderSend(symbol, cmd, lots, price, 3, sl, tp, "AegisMT4", 0, 0, clrBlue);
                if(ticket > 0) {
                    Print("[AegisMT4] Order opened: Ticket=", ticket);
                    LastCommandId = cmdId; // Acknowledge command
                    BridgeCommandsURL = BridgeBaseURL + "/api/commands?accountId=" + InpAccountId + "&lastId=" + LastCommandId;
                } else {
                    Print("[AegisMT4] OrderSend failed: ", GetLastError());
                }
            }
        }
    }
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

void PushStateSnapshot() {
    string payload = "{\"accountId\":\"" + InpAccountId + "\",";
    payload += "\"balance\":" + DoubleToString(AccountBalance(), 2) + ",";
    payload += "\"equity\":" + DoubleToString(AccountEquity(), 2) + ",";
    payload += "\"margin\":" + DoubleToString(AccountMargin(), 2) + ",";
    payload += "\"openOrders\":" + IntegerToString(OrdersTotal()) + "}";
    char post_data[]; StringToCharArray(payload, post_data, 0, WHOLE_ARRAY, CP_UTF8);
    ArrayResize(post_data, ArraySize(post_data) - 1);
    char result_data[]; string result_headers;
    WebRequest("POST", BridgeStateURL, "Content-Type: application/json\r\n", 2000, post_data, result_data, result_headers);
}
