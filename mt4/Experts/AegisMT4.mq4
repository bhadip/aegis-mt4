//+------------------------------------------------------------------+
//|                                                   AegisMT4.mq4   |
//|                                  Aegis Trading System v0.1.2     |
//+------------------------------------------------------------------+
#property strict

// --- Configuration ---
// IMPORTANT: add this exact URL to MT4: Tools -> Options -> Expert Advisors -> Allow WebRequest
input string InpBridgeHost   = "192.168.50.2";  // psth1 host IP
input int    InpBridgePort   = 8765;            // Bridge port
input string InpAccountId    = "12345678";      // MT4 Account Number
input int    InpStatePushMs  = 500;             // State snapshot frequency (ms)

string BridgeBaseURL;
string BridgeStateURL;
string BridgeCommandsURL;
string LastCommandId = "0";
int    StatePushCounter = 0;

//+------------------------------------------------------------------+
//| Expert initialization                                            |
//+------------------------------------------------------------------+
int OnInit() {
    BridgeBaseURL    = "http://" + InpBridgeHost + ":" + IntegerToString(InpBridgePort);
    BridgeStateURL   = BridgeBaseURL + "/api/state?accountId=" + InpAccountId;
    BridgeCommandsURL= BridgeBaseURL + "/api/commands?accountId=" + InpAccountId + "&lastId=" + LastCommandId;

    EventSetMillisecondTimer(10);   // 10ms command polling
    Print("[AegisMT4] Initialized. Target=", BridgeBaseURL, " Account=", InpAccountId);
    return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
//| Expert deinitialization                                          |
//+------------------------------------------------------------------+
void OnDeinit(const int reason) {
    EventKillTimer();
    Print("[AegisMT4] Stopped.");
}

//+------------------------------------------------------------------+
//| Timer (10ms)                                                     |
//+------------------------------------------------------------------+
void OnTimer() {
    StatePushCounter += 10;
    CheckForCommands();
    if(StatePushCounter >= InpStatePushMs) {
        PushStateSnapshot();
        StatePushCounter = 0;
    }
}

//+------------------------------------------------------------------+
//| Poll bridge for new commands (GET)                               |
//+------------------------------------------------------------------+
void CheckForCommands() {
    string headers = "Accept: application/json\r\n";
    char   post_data[];          // empty body for GET
    char   result_data[];
    string result_headers;       // 7th arg required by MQL4 overload

    int res = WebRequest("GET", BridgeCommandsURL, headers, 2000, post_data, result_data, result_headers);
    if(res == 200) {
        string json_str = CharArrayToString(result_data);
        if(StringLen(json_str) > 2) {
            // TODO v0.2.0: parse command JSON and execute OrderSend(), then update LastCommandId
            Print("[AegisMT4] Command received. (Parser pending v0.2.0)");
        }
    }
}

//+------------------------------------------------------------------+
//| Push account state snapshot to bridge (POST)                     |
//+------------------------------------------------------------------+
void PushStateSnapshot() {
    string payload = "{\"accountId\":\"" + InpAccountId + "\",";
    payload += "\"balance\":"  + DoubleToString(AccountBalance(), 2) + ",";
    payload += "\"equity\":"   + DoubleToString(AccountEquity(), 2)  + ",";
    payload += "\"margin\":"   + DoubleToString(AccountMargin(), 2)  + ",";
    payload += "\"openOrders\":"+ IntegerToString(OrdersTotal()) + "}";

    char   post_data[];
    StringToCharArray(payload, post_data, 0, WHOLE_ARRAY, CP_UTF8);
    ArrayResize(post_data, ArraySize(post_data) - 1);   // drop trailing null

    char   result_data[];
    string result_headers;       // 7th arg required by MQL4 overload
    string headers = "Content-Type: application/json\r\n";

    int res = WebRequest("POST", BridgeStateURL, headers, 2000, post_data, result_data, result_headers);
    if(res != 200) {
        // silent; check MT4 "Allow WebRequest" whitelist if state never arrives
    }
}
