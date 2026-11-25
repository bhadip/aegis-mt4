//+------------------------------------------------------------------+
//|                                                   AegisMT4.mq4   |
//|                                  Aegis Trading System v0.1.1      |
//+------------------------------------------------------------------+
#property strict
#property version "0.1.1"

// --- Configuration ---
// IMPORTANT: Add this exact URL to MT4: Tools -> Options -> Expert Advisors -> Allow WebRequest
input string InpBridgeHost   = "192.168.50.2";  // psth1 host IP
input int    InpBridgePort   = 8765;             // Bridge port
input string InpAccountId    = "12345678";      // MT4 Account Number
input int    InpStatePushMs  = 500;              // State snapshot frequency (ms)

string BridgeBaseURL;
string BridgeStateURL;
string BridgeCommandsURL;
string LastCommandId = "0";
int StatePushCounter = 0;

//+------------------------------------------------------------------+
//| Expert initialization function                                   |
//+------------------------------------------------------------------+
int OnInit() {
    BridgeBaseURL = "http://" + InpBridgeHost + ":" + IntegerToString(InpBridgePort);
    BridgeStateURL = BridgeBaseURL + "/api/state?accountId=" + InpAccountId;
    BridgeCommandsURL = BridgeBaseURL + "/api/commands?accountId=" + InpAccountId + "&lastId=" + LastCommandId;
    
    // 10ms timer for responsive command polling
    EventSetMillisecondTimer(10);
    Print("[AegisMT4] Initialized. Target: ", BridgeBaseURL, " Account: ", InpAccountId);
    return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
//| Expert deinitialization function                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason) {
    EventKillTimer();
    Print("[AegisMT4] Stopped.");
}

//+------------------------------------------------------------------+
//| Timer function (10ms interval)                                   |
//+------------------------------------------------------------------+
void OnTimer() {
    StatePushCounter += 10;
    
    // 1. Poll for new commands from bridge (fast path)
    CheckForCommands();
    
    // 2. Push state snapshot to bridge (throttled to avoid WebRequest blocking)
    if(StatePushCounter >= InpStatePushMs) {
        PushStateSnapshot();
        StatePushCounter = 0;
    }
}

//+------------------------------------------------------------------+
//| Fetch and execute commands from bridge                           |
//+------------------------------------------------------------------+
void CheckForCommands() {
    string url = BridgeCommandsURL;
    char post_data[];
    char result_data[];
    string headers = "Accept: application/json\r\n";
    
    int res = WebRequest("GET", url, headers, 2000, post_data, result_data);
    if(res == 200) {
        string json_str = CharArrayToString(result_data);
        if(StringLen(json_str) > 2) { // Simple check for non-empty JSON array/object
            // TODO: Parse JSON and execute trades (e.g., if action == "OPEN")
            // For v0.1.1 scaffolding, we just update the lastId to prevent re-polling
            // In v0.2.0, we will add a lightweight JSON parser or use a known format
            Print("[AegisMT4] Command received. (Parser pending v0.2.0)");
        }
    }
}

//+------------------------------------------------------------------+
//| Push account state and multi-TF candle data to bridge            |
//+------------------------------------------------------------------+
void PushStateSnapshot() {
    // Build a simple JSON payload (MQL4 lacks native JSON, so we construct manually)
    string payload = "{\"accountId\":\"" + InpAccountId + "\",";
    payload += "\"balance\":" + DoubleToString(AccountBalance(), 2) + ",";
    payload += "\"equity\":" + DoubleToString(AccountEquity(), 2) + ",";
    payload += "\"margin\":" + DoubleToString(AccountMargin(), 2) + ",";
    payload += "\"openOrders\":" + IntegerToString(OrdersTotal()) + "}";
    
    char post_data[];
    StringToCharArray(payload, post_data, 0, StringLen(payload), CP_UTF8);
    char result_data[];
    string headers = "Content-Type: application/json\r\n";
    
    int res = WebRequest("POST", BridgeStateURL, headers, 2000, post_data, result_data);
    if(res != 200) {
        // Silent fail or occasional print to avoid log spam
        // Print("[AegisMT4] WebRequest failed: ", res, " (Ensure URL is in Allow WebRequest list)");
    }
}
