//+------------------------------------------------------------------+
//|                                                TestWebRequest.mq4|
//|                          Minimal WebRequest diagnostic           |
//+------------------------------------------------------------------+
#property strict
input string InpTestURL = "http://172.18.0.4:8765/api/health";

int OnInit() {
    Print("[TEST] Attempting WebRequest to: ", InpTestURL);
    char post_data[], result_data[];
    string result_headers;
    int res = WebRequest("GET", InpTestURL, "", 5000, post_data, result_data, result_headers);
    Print("[TEST] WebRequest result=", res, " gle=", GetLastError());
    if(res == 200) {
        Print("[TEST] SUCCESS: ", CharArrayToString(result_data));
    } else {
        Print("[TEST] FAILED. Check: Tools>Options>ExpertAdvisors>AllowWebRequest checkbox + URL list.");
    }
    return(INIT_SUCCEEDED);
}
