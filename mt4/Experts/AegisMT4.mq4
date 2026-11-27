//+------------------------------------------------------------------+
//|                                                   AegisMT4.mq4   |
//|                                  Aegis Trading System v0.13.0    |
//|          File-transport IPC, writes ALL timeframes for symbol    |
//+------------------------------------------------------------------+
#property strict
input string InpAccountId    = "502563413";
input int    InpStatePushMs  = 1000;
input int    InpCandlePushMs = 10000;
input int    InpPollMs       = 500;

int StateC=0, CandleC=0;
string TFs[9] = {"M1","M5","M15","M30","H1","H4","D1","W1","MN1"};

int OnInit(){ EventSetMillisecondTimer((uint)InpPollMs); Print("[AegisMT4 v0.13.0] Init (file transport, multi-TF). Account=",InpAccountId," Symbol=",Symbol()); return(INIT_SUCCEEDED); }
void OnDeinit(const int r){ EventKillTimer(); }

void WriteAtomic(string fname, string content){
    string tmp = fname + ".tmp";
    int h = FileOpen(tmp, FILE_WRITE|FILE_TXT|FILE_ANSI);
    if(h==INVALID_HANDLE){ Print("[AegisMT4] FileOpen write fail ",tmp," err=",GetLastError()); return; }
    FileWriteString(h, content); FileClose(h);
    if(FileIsExist(fname,0)) FileDelete(fname,0);
    if(!FileMove(tmp,0,fname,0)){ Print("[AegisMT4] FileMove fail ",tmp,"->",fname," err=",GetLastError()); FileDelete(tmp,0); }
}
string ReadFile(string fname){
    if(!FileIsExist(fname,0)) return "";
    int h = FileOpen(fname, FILE_READ|FILE_TXT|FILE_ANSI);
    if(h==INVALID_HANDLE) return "";
    string s=""; while(!FileIsEnding(h)) s+=FileReadString(h); FileClose(h); return s;
}

void OnTimer(){
    StateC+=InpPollMs; CandleC+=InpPollMs;
    HandleCommand();
    HandleCandleReq();
    if(StateC>=InpStatePushMs){ WriteState(); WritePositions(); WriteOrders(); StateC=0; }
    if(CandleC>=InpCandlePushMs){ PushAllTFs(Symbol()); CandleC=0; }
}

void PushAllTFs(string symbol){
    int total=0;
    for(int i=0;i<9;i++){
        int got = PushCandles(symbol, TFs[i], 300);
        total+=got;
    }
    if(total>0) Print("[AegisMT4] Wrote all TFs for ",symbol," (",total," bars)");
}

void HandleCommand(){
    string c = ReadFile("command.json");
    if(c=="") return;
    string action = ExtractJsonString(c,"action");
    string id     = ExtractJsonString(c,"id");
    if(action=="OPEN"){
        string symbol=ExtractJsonString(c,"symbol"); string type=ExtractJsonString(c,"type");
        double lots=StrToDouble(ExtractJsonString(c,"lots")); double sl=StrToDouble(ExtractJsonString(c,"sl")); double tp=StrToDouble(ExtractJsonString(c,"tp"));
        int cmd=(type=="BUY")?OP_BUY:OP_SELL;
        double price=(type=="BUY")?MarketInfo(symbol,MODE_ASK):MarketInfo(symbol,MODE_BID);
        int ticket=OrderSend(symbol,cmd,lots,NormalizeDouble(price,Digits()),3,sl,tp,"AegisMT4",0,0,clrBlue);
        int err=GetLastError();
        WriteAtomic("command_result.json","{\"id\":\""+id+"\",\"ticket\":"+IntegerToString((long)ticket)+",\"error\":"+IntegerToString(err)+"}");
        Print("[AegisMT4] OPEN ticket=",ticket," err=",err);
    }
    FileDelete("command.json",0);
}
void HandleCandleReq(){
    string r = ReadFile("candlereq.json");
    if(r=="") return;
    string sym=ExtractJsonString(r,"symbol"); string tf=ExtractJsonString(r,"tf");
    PushCandles(sym,tf,300);
    FileDelete("candlereq.json",0);
}

int PushCandles(string symbol, string tf, int count){
    int period=TfToPeriod(tf); string arr="["; int got=0;
    for(int shift=count-1; shift>=0; shift--){
        datetime t=iTime(symbol,period,shift); if(t==0) continue;
        if(StringLen(arr)>1) arr+=",";
        arr+="{\"time\":"+IntegerToString((long)t)+
             ",\"open\":"+DoubleToString(iOpen(symbol,period,shift),Digits())+
             ",\"high\":"+DoubleToString(iHigh(symbol,period,shift),Digits())+
             ",\"low\":"+DoubleToString(iLow(symbol,period,shift),Digits())+
             ",\"close\":"+DoubleToString(iClose(symbol,period,shift),Digits())+"}";
        got++;
    }
    arr+="]";
    if(got>0) WriteAtomic("candles_"+symbol+"_"+tf+".json", arr);
    return got;
}

void WriteState(){
    double ml=AccountMargin()>0?AccountEquity()/AccountMargin()*100.0:100000.0;
    string s="{\"accountId\":\""+InpAccountId+"\",\"balance\":"+DoubleToString(AccountBalance(),2)+
             ",\"equity\":"+DoubleToString(AccountEquity(),2)+",\"margin\":"+DoubleToString(AccountMargin(),2)+
             ",\"marginLevel\":"+DoubleToString(ml,2)+",\"openOrders\":"+IntegerToString(OrdersTotal())+"}";
    WriteAtomic("state.json", s);
}
void WritePositions(){
    string p="["; bool first=true;
    for(int i=0;i<OrdersTotal();i++){
        if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES) && OrderSymbol()==Symbol()){
            int ot=OrderType(); if(ot==OP_BUYLIMIT||ot==OP_SELLLIMIT||ot==OP_BUYSTOP||ot==OP_SELLSTOP) continue;
            if(!first) p+=","; first=false;
            double cur=MarketInfo(Symbol(),MODE_BID);
            double prof=OrderProfit()+OrderSwap()+OrderCommission();
            string tn=(ot==OP_BUY)?"BUY":"SELL";
            p+="{\"ticket\":"+IntegerToString((long)OrderTicket())+",\"symbol\":\""+Symbol()+
               "\",\"type\":\""+tn+"\",\"lots\":"+DoubleToString(OrderLots(),2)+
               ",\"openPrice\":"+DoubleToString(OrderOpenPrice(),Digits())+
               ",\"sl\":"+DoubleToString(OrderStopLoss(),Digits())+
               ",\"tp\":"+DoubleToString(OrderTakeProfit(),Digits())+
               ",\"current\":"+DoubleToString(cur,Digits())+
               ",\"profit\":"+DoubleToString(prof,2)+"}";
        }
    }
    p+="]"; WriteAtomic("positions_"+Symbol()+".json", p);
}
void WriteOrders(){
    string o="["; bool first=true;
    for(int i=0;i<OrdersTotal();i++){
        if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES) && OrderSymbol()==Symbol()){
            int ot=OrderType(); string tn="";
            if(ot==OP_BUYLIMIT) tn="BUY LIMIT"; else if(ot==OP_SELLLIMIT) tn="SELL LIMIT";
            else if(ot==OP_BUYSTOP) tn="BUY STOP"; else if(ot==OP_SELLSTOP) tn="SELL STOP"; else continue;
            if(!first) o+=","; first=false;
            o+="{\"ticket\":"+IntegerToString((long)OrderTicket())+",\"symbol\":\""+Symbol()+
               "\",\"type\":\""+tn+"\",\"lots\":"+DoubleToString(OrderLots(),2)+
               ",\"price\":"+DoubleToString(OrderOpenPrice(),Digits())+
               ",\"sl\":"+DoubleToString(OrderStopLoss(),Digits())+
               ",\"tp\":"+DoubleToString(OrderTakeProfit(),Digits())+"}";
        }
    }
    o+="]"; WriteAtomic("orders_"+Symbol()+".json", o);
}

int TfToPeriod(string tf){
    if(tf=="M1")return PERIOD_M1; if(tf=="M5")return PERIOD_M5; if(tf=="M15")return PERIOD_M15; if(tf=="M30")return PERIOD_M30;
    if(tf=="H1")return PERIOD_H1; if(tf=="H4")return PERIOD_H4; if(tf=="D1")return PERIOD_D1; if(tf=="W1")return PERIOD_W1; if(tf=="MN1")return PERIOD_MN1; return PERIOD_H1;
}
string PeriodToString(int p){
    if(p==PERIOD_M1)return "M1"; if(p==PERIOD_M5)return "M5"; if(p==PERIOD_M15)return "M15"; if(p==PERIOD_M30)return "M30";
    if(p==PERIOD_H1)return "H1"; if(p==PERIOD_H4)return "H4"; if(p==PERIOD_D1)return "D1"; if(p==PERIOD_W1)return "W1"; if(p==PERIOD_MN1)return "MN1"; return "H1";
}
string ExtractJsonString(string json, string key){
    string search="\""+key+"\":\""; int start=StringFind(json,search); if(start<0) return "";
    start+=StringLen(search); int end=StringFind(json,"\"",start); if(end<0) return "";
    return StringSubstr(json,start,end-start);
}
