//+------------------------------------------------------------------+
//|                                                   AegisMT4.mq4   |
//|                                  Aegis Trading System v0.17.25    |
//+------------------------------------------------------------------+
#property copyright "Aegis MT4"
#property link      "https://github.com/bhadip/aegis-mt4"
#property version    "0.17.25"
#property description "Autonomous Execution & Grid Intelligence System - AI Assist"
#property strict
input int    InpStatePushMs  = 1000;
input int    InpCandlePushMs = 10000;
input int    InpPollMs       = 500;
input int    InpLRWeeks      = 4;
input double InpATRPct       = 85.0;

string RealAccountId;
int StateC=0, CandleC=0;
string TFs[9] = {"M1","M5","M15","M30","H1","H4","D1","W1","MN1"};

int OnInit(){
    RealAccountId = IntegerToString(AccountNumber());
    EventSetMillisecondTimer((uint)InpPollMs);
    Print("[AegisMT4 v0.17.25] Init. Account=",RealAccountId," Symbol=",Symbol());
    WriteAtomic("version_"+RealAccountId+".json", "{\"version\":\"0.17.24\",\"accountId\":\""+RealAccountId+"\",\"symbol\":\""+Symbol()+"\"}");
    return(INIT_SUCCEEDED);
}
void OnDeinit(const int r){ EventKillTimer(); }

void WriteAtomic(string fname, string content){
    string tmp = fname + ".tmp";
    int h = FileOpen(tmp, FILE_WRITE|FILE_TXT|FILE_ANSI);
    if(h==INVALID_HANDLE){ Print("[AegisMT4] FileOpen fail ",tmp," err=",GetLastError()); return; }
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
    HandleCommand(); HandleCandleReq();
    if(StateC>=InpStatePushMs){ WriteState(); WritePositions(); WriteOrders(); WriteDistances(); WriteLR(); WriteAtomic("version_"+RealAccountId+".json", "{\"version\":\"0.17.24\",\"accountId\":\""+RealAccountId+"\",\"symbol\":\""+Symbol()+"\"}"); StateC=0; }
    if(CandleC>=InpCandlePushMs){ PushAllTFs(Symbol()); CandleC=0; }
}

void PushAllTFs(string symbol){ int total=0; for(int i=0;i<9;i++) total+=PushCandles(symbol,TFs[i],300); if(total>0) Print("[AegisMT4] Wrote all TFs for ",symbol," (",total," bars)"); }

void HandleCommand(){
    string f = "command_"+RealAccountId+".json";
    string c = ReadFile(f); if(c=="") return;
    Print("[AegisMT4 v0.17.25] CMD received: "+c);
    string action=ExtractJsonString(c,"action"); string id=ExtractJsonString(c,"id");
    if(action=="OPEN"){
        string symbol=ExtractJsonString(c,"symbol"); string type=ExtractJsonString(c,"type");
        double lots=StrToDouble(ExtractJsonString(c,"lots")); double sl=StrToDouble(ExtractJsonString(c,"sl")); double tp=StrToDouble(ExtractJsonString(c,"tp"));
        double limPrice=StrToDouble(ExtractJsonString(c,"price"));
        
        if(type!="BUY"){ WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":100,\"msg\":\"LONG ONLY\"}"); Print("[AegisMT4] CMD REJECT LONG ONLY id="+id); FileDelete(f,0); return; }
        
        double eq=AccountEquity(); double mult=ReadConfigNum("equityMultiplier",2500.0);
        double maxLots=MathFloor(eq/mult)*0.01;
        if(lots>maxLots){ WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":101,\"msg\":\"Exposure cap\"}"); Print("[AegisMT4] CMD REJECT Exposure cap id="+id); FileDelete(f,0); return; }
        
        string gc=ReadFile("grid_config_"+RealAccountId+".json");
        int posCount=CountOpenPositions(symbol);
        if(posCount>0 && StringLen(gc)>0){
            double minDist=GridMinForLevel(gc,posCount+1);
            double cur=MarketInfo(symbol,MODE_BID);
            double nearest=1e9;
            for(int i=0;i<OrdersTotal();i++){ if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES)&&OrderSymbol()==symbol&&OrderType()==OP_BUY){ double d=MathAbs(cur-OrderOpenPrice()); if(d<nearest) nearest=d; } }
            double pts=nearest/Point;
            if(pts < minDist){ WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":102,\"msg\":\"Grid distance\"}"); Print("[AegisMT4] CMD REJECT Grid distance id="+id); FileDelete(f,0); return; }
        }
        
        double lr=ReadLR(symbol);
        if(lr>0){ double thr=lr*InpATRPct/100.0; double ath=ReadLRATH(symbol); double chk=(limPrice>0)?limPrice:MarketInfo(symbol,MODE_BID); if(ath>0 && chk > ath - thr){ WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":103,\"msg\":\"LR% breach\"}"); Print("[AegisMT4] CMD REJECT LR% breach id="+id); FileDelete(f,0); return; } }
        
        int otype=(limPrice>0)?OP_BUYLIMIT:OP_BUY;
        double oprice=(limPrice>0)?limPrice:MarketInfo(symbol,MODE_ASK);
        int ticket=OrderSend(symbol,otype,lots,NormalizeDouble(oprice,Digits()),3,sl,tp,"AegisMT4",0,0,clrBlue);
        int err=GetLastError();
        WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":"+IntegerToString((long)ticket)+",\"error\":"+IntegerToString(err)+"}");
        Print("[AegisMT4] OPEN ticket=",ticket," err=",err," type=",otype," price=",oprice);
    }
    FileDelete(f,0);
}
    string c = ReadFile(f); if(c=="") return;
    Print("[AegisMT4] CMD received: "+c);
    string action=ExtractJsonString(c,"action"); string id=ExtractJsonString(c,"id");
    if(action=="OPEN"){
        string symbol=ExtractJsonString(c,"symbol"); string type=ExtractJsonString(c,"type");
        double lots=StrToDouble(ExtractJsonString(c,"lots")); double sl=StrToDouble(ExtractJsonString(c,"sl")); double tp=StrToDouble(ExtractJsonString(c,"tp"));
        double cmdPrice=StrToDouble(ExtractJsonString(c,"price"));
        
        if(type!="BUY"){ WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":100,\"msg\":\"LONG ONLY\"}"); Print("[AegisMT4] CMD REJECT LONG ONLY id="+id); FileDelete(f,0); return; }
        
        double eq=AccountEquity(); double mult=ReadConfigNum("equityMultiplier",2500.0);
        double maxLots=MathFloor(eq/mult)*0.01;
        if(lots>maxLots){ WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":101,\"msg\":\"Exposure cap\"}"); Print("[AegisMT4] CMD REJECT Exposure cap id="+id); FileDelete(f,0); return; }
        
        string gc=ReadFile("grid_config_"+RealAccountId+".json");
        int posCount=CountOpenPositions(symbol);
        if(posCount>0 && StringLen(gc)>0){
            double minDist=GridMinForLevel(gc,posCount+1);
            double cur=MarketInfo(symbol,MODE_BID);
            double nearest=1e9;
            for(int i=0;i<OrdersTotal();i++){ if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES)&&OrderSymbol()==symbol&&OrderType()==OP_BUY){ double d=MathAbs(cur-OrderOpenPrice()); if(d<nearest) nearest=d; } }
            double pts=nearest/Point;
            if(pts < minDist){ WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":102,\"msg\":\"Grid distance\"}"); Print("[AegisMT4] CMD REJECT Grid distance id="+id); FileDelete(f,0); return; }
        }
        
        double lr=ReadLR(symbol);
        double entryPrice = (cmdPrice > 0) ? cmdPrice : MarketInfo(symbol, MODE_BID);
        if(lr>0){ double thr=lr*InpATRPct/100.0; double ath=ReadLRATH(symbol); if(ath>0 && entryPrice > ath - thr){ WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":103,\"msg\":\"LR% breach\"}"); Print("[AegisMT4] CMD REJECT LR% breach id="+id); FileDelete(f,0); return; } }
        
        int orderType = (cmdPrice > 0) ? OP_BUYLIMIT : OP_BUY;
        double execPrice = (cmdPrice > 0) ? cmdPrice : MarketInfo(symbol, MODE_ASK);
        int ticket=OrderSend(symbol,orderType,lots,NormalizeDouble(execPrice,Digits()),3,sl,tp,"AegisMT4",0,0,clrBlue);
        int err=GetLastError();
        WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":"+IntegerToString((long)ticket)+",\"error\":"+IntegerToString(err)+"}");
        Print("[AegisMT4] OPEN ticket=",ticket," err=",err," type=",orderType," price=",execPrice);
    }
    FileDelete(f,0);
}
        
        double lr=ReadLR(symbol);
        double entryPrice = (cmdPrice > 0) ? cmdPrice : MarketInfo(symbol, MODE_BID);
        if(lr>0){ double thr=lr*InpATRPct/100.0; double ath=ReadLRATH(symbol); if(ath>0 && entryPrice > ath - thr){ WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":103,\"msg\":\"LR% breach\"}"); Print("[AegisMT4] CMD REJECT LR% breach id="+id); FileDelete(f,0); return; } }
        
        int orderType = (cmdPrice > 0) ? OP_BUYLIMIT : OP_BUY;
        double execPrice = (cmdPrice > 0) ? cmdPrice : MarketInfo(symbol, MODE_ASK);
        int ticket=OrderSend(symbol,orderType,lots,NormalizeDouble(execPrice,Digits()),3,sl,tp,"AegisMT4",0,0,clrBlue);
        int err=GetLastError();
        WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":"+IntegerToString((long)ticket)+",\"error\":"+IntegerToString(err)+"}");
        Print("[AegisMT4] OPEN ticket=",ticket," err=",err," type=",orderType," price=",execPrice);
    }
    FileDelete(f,0);
}
void HandleCandleReq(){
    string f="candlereq_"+RealAccountId+".json"; string r=ReadFile(f); if(r=="") return;
    PushCandles(ExtractJsonString(r,"symbol"),ExtractJsonString(r,"tf"),300);
    FileDelete(f,0);
}

int CountOpenPositions(string symbol){ int n=0; for(int i=0;i<OrdersTotal();i++){ if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES)&&OrderSymbol()==symbol&&OrderType()==OP_BUY) n++; } return n; }
double GridMinForLevel(string gc, int level){
    string key="\"level\":"+IntegerToString((long)level);
    int idx=StringFind(gc,key); if(idx<0) return 0;
    int fidx=StringFind(gc,"\"final\":",idx); if(fidx<0) return 0;
    fidx+=8; string num=""; for(int i=fidx;i<StringLen(gc);i++){ string ch=StringSubstr(gc,i,1); if((ch>="0"&&ch<="9")||ch==".") num+=ch; else break; }
    return StrToDouble(num);
}
double ReadConfigNum(string key, double def){
    string c=ReadFile("strategy_"+RealAccountId+".json"); if(StringLen(c)==0) return def;
    string s="\""+key+"\":"; int idx=StringFind(c,s); if(idx<0) return def;
    idx+=StringLen(s); string num=""; for(int i=idx;i<StringLen(c);i++){ string ch=StringSubstr(c,i,1); if((ch>="0"&&ch<="9")||ch=="."||ch=="-") num+=ch; else break; }
    return StrToDouble(num);
}
double ReadLR(string symbol){ string c=ReadFile("lr_"+RealAccountId+"_"+symbol+".json"); if(StringLen(c)==0) return 0; int idx=StringFind(c,"\"lr\":"); if(idx<0) return 0; idx+=5; string num=""; for(int i=idx;i<StringLen(c);i++){ string ch=StringSubstr(c,i,1); if((ch>="0"&&ch<="9")||ch==".") num+=ch; else break; } return StrToDouble(num); }
double ReadLRATH(string symbol){ string c=ReadFile("lr_"+RealAccountId+"_"+symbol+".json"); if(StringLen(c)==0) return 0; int idx=StringFind(c,"\"ath\":"); if(idx<0) return 0; idx+=6; string num=""; for(int i=idx;i<StringLen(c);i++){ string ch=StringSubstr(c,i,1); if((ch>="0"&&ch<="9")||ch==".") num+=ch; else break; } return StrToDouble(num); }

int PushCandles(string symbol, string tf, int count){
    int period=TfToPeriod(tf); string arr="["; int got=0;
    datetime lastT=0;
    for(int shift=count-1; shift>=0; shift--){
        datetime t=iTime(symbol,period,shift); if(t==0) continue;
        if(lastT!=0 && t<=lastT) break;
        lastT=t;
        if(StringLen(arr)>1) arr+=",";
        arr+="{\"time\":"+IntegerToString((long)t)+",\"open\":"+DoubleToString(iOpen(symbol,period,shift),Digits())+",\"high\":"+DoubleToString(iHigh(symbol,period,shift),Digits())+",\"low\":"+DoubleToString(iLow(symbol,period,shift),Digits())+",\"close\":"+DoubleToString(iClose(symbol,period,shift),Digits())+"}";
        got++;
    }
    arr+="]";
    if(got>0) WriteAtomic("candles_"+RealAccountId+"_"+symbol+"_"+tf+".json", arr);
    return got;
}

void WriteState(){
    double ml=AccountMargin()>0?AccountEquity()/AccountMargin()*100.0:100000.0;
    long off=(long)(TimeCurrent()-TimeGMT());
    string s="{\"accountId\":\""+RealAccountId+"\",\"balance\":"+DoubleToString(AccountBalance(),2)+",\"equity\":"+DoubleToString(AccountEquity(),2)+",\"margin\":"+DoubleToString(AccountMargin(),2)+",\"freeMargin\":"+DoubleToString(AccountFreeMargin(),2)+",\"marginLevel\":"+DoubleToString(ml,2)+",\"openOrders\":"+IntegerToString(OrdersTotal())+",\"serverOffset\":"+IntegerToString(off)+"}";
    WriteAtomic("state_"+RealAccountId+".json", s);
}
void WritePositions(){
    string p="["; bool first=true;
    for(int i=0;i<OrdersTotal();i++){
        if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES) && OrderSymbol()==Symbol()){
            int ot=OrderType(); if(ot!=OP_BUY) continue;
            if(!first) p+=","; first=false;
            double prof=OrderProfit()+OrderSwap()+OrderCommission();
            p+="{\"ticket\":"+IntegerToString((long)OrderTicket())+",\"symbol\":\""+Symbol()+"\",\"type\":\"BUY\",\"lots\":"+DoubleToString(OrderLots(),2)+",\"openPrice\":"+DoubleToString(OrderOpenPrice(),Digits())+",\"sl\":"+DoubleToString(OrderStopLoss(),Digits())+",\"tp\":"+DoubleToString(OrderTakeProfit(),Digits())+",\"current\":"+DoubleToString(MarketInfo(Symbol(),MODE_BID),Digits())+",\"profit\":"+DoubleToString(prof,2)+",\"openTime\":"+IntegerToString((long)OrderOpenTime())+"}";
        }
    }
    p+="]"; WriteAtomic("positions_"+RealAccountId+"_"+Symbol()+".json", p);
}
void WriteOrders(){
    string o="["; bool first=true;
    for(int i=0;i<OrdersTotal();i++){
        if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES) && OrderSymbol()==Symbol()){
            int ot=OrderType(); string tn="";
            if(ot==OP_BUYLIMIT) tn="BUY LIMIT"; else if(ot==OP_SELLLIMIT) tn="SELL LIMIT";
            else if(ot==OP_BUYSTOP) tn="BUY STOP"; else if(ot==OP_SELLSTOP) tn="SELL STOP"; else continue;
            if(!first) o+=","; first=false;
            o+="{\"ticket\":"+IntegerToString((long)OrderTicket())+",\"symbol\":\""+Symbol()+"\",\"type\":\""+tn+"\",\"lots\":"+DoubleToString(OrderLots(),2)+",\"price\":"+DoubleToString(OrderOpenPrice(),Digits())+",\"sl\":"+DoubleToString(OrderStopLoss(),Digits())+",\"tp\":"+DoubleToString(OrderTakeProfit(),Digits())+",\"openTime\":"+IntegerToString((long)OrderOpenTime())+"}";
        }
    }
    o+="]"; WriteAtomic("orders_"+RealAccountId+"_"+Symbol()+".json", o);
}
void WriteDistances(){
    string d="["; bool first=true;
    double cur=MarketInfo(Symbol(),MODE_BID);
    for(int i=0;i<OrdersTotal();i++){
        if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES) && OrderSymbol()==Symbol()){
            int ot=OrderType(); if(ot!=OP_BUY) continue;
            if(!first) d+=","; first=false;
            double dist=MathAbs(cur-OrderOpenPrice())/Point;
            d+="{\"ticket\":"+IntegerToString((long)OrderTicket())+",\"distance\":"+DoubleToString(dist,1)+"}";
        }
    }
    d+="]"; WriteAtomic("distances_"+RealAccountId+"_"+Symbol()+".json", d);
}
void WriteLR(){
    int bars=(int)(InpLRWeeks*5);
    double ath=-1e9, atl=1e9;
    for(int shift=bars-1; shift>=0; shift--){
        double h=iHigh(Symbol(),PERIOD_D1,shift); double l=iLow(Symbol(),PERIOD_D1,shift);
        if(h==0) continue;
        if(h>ath) ath=h; if(l<atl) atl=l;
    }
    double lr=ath-atl;
    string s="{\"accountId\":\""+RealAccountId+"\",\"symbol\":\""+Symbol()+"\",\"weeks\":"+IntegerToString((long)InpLRWeeks)+",\"ath\":"+DoubleToString(ath,Digits())+",\"atl\":"+DoubleToString(atl,Digits())+",\"lr\":"+DoubleToString(lr,Digits())+"}";
    WriteAtomic("lr_"+RealAccountId+"_"+Symbol()+".json", s);
}

int TfToPeriod(string tf){
    if(tf=="M1")return PERIOD_M1; if(tf=="M5")return PERIOD_M5; if(tf=="M15")return PERIOD_M15; if(tf=="M30")return PERIOD_M30;
    if(tf=="H1")return PERIOD_H1; if(tf=="H4")return PERIOD_H4; if(tf=="D1")return PERIOD_D1; if(tf=="W1")return PERIOD_W1; if(tf=="MN1")return PERIOD_MN1; return PERIOD_H1;
}
string ExtractJsonString(string json, string key){
    string search="\""+key+"\":\""; int start=StringFind(json,search); if(start<0) return "";
    start+=StringLen(search); int end=StringFind(json,"\"",start); if(end<0) return "";
    return StringSubstr(json,start,end-start);
}
