//+------------------------------------------------------------------+
//|                                                   AegisMT4.mq4   |
//|                                  Aegis Trading System v0.17.76    |
//+------------------------------------------------------------------+
#property copyright "Aegis MT4"
#property link      "https://github.com/bhadip/aegis-mt4"
#property version "0.17.76"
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
    Print("[AegisMT4 v0.17.76] Init. Account=",RealAccountId," Symbol=",Symbol());
    WriteAtomic("version_"+RealAccountId+".json", "{\"version\":\"0.17.76\",\"accountId\":\""+RealAccountId+"\",\"symbol\":\""+Symbol()+"\"}");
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
    string trailFile="trailing_"+RealAccountId+".csv";
    if(FileIsExist(trailFile, 0)){
        int h=FileOpen(trailFile, FILE_READ|FILE_CSV|FILE_ANSI, ',');
        if(h!=INVALID_HANDLE){
            int tickets[]; int starts[]; int stops[]; int steps[]; int n=0;
            while(!FileIsEnding(h)){
                int t=(int)FileReadNumber(h);
                int ts=(int)FileReadNumber(h);
                int tstp=(int)FileReadNumber(h);
                int tstep=(int)FileReadNumber(h);
                if(t<=0) continue;
                if(OrderSelect(t, SELECT_BY_TICKET) && OrderCloseTime()==0){
                    double curSL=OrderStopLoss();
                    double curPrice=(OrderType()==OP_BUY)?MarketInfo(OrderSymbol(),MODE_BID):MarketInfo(OrderSymbol(),MODE_ASK);
                    double openPrice=OrderOpenPrice();
                    double pts=MarketInfo(OrderSymbol(),MODE_POINT);
                    double profitPts=(OrderType()==OP_BUY)?((curPrice-openPrice)/pts):((openPrice-curPrice)/pts);
                    if(profitPts >= ts){
                        double newSL=(OrderType()==OP_BUY)?(curPrice-tstp*pts):(curPrice+tstp*pts);
                        newSL=NormalizeDouble(newSL,(int)MarketInfo(OrderSymbol(),MODE_DIGITS));
                        bool shouldMove=false;
                        if(OrderType()==OP_BUY){ shouldMove=(newSL>curSL && (newSL-curSL)/pts>=tstep); }
                        else { shouldMove=(newSL<curSL && (curSL-newSL)/pts>=tstep); }
                        if(shouldMove){ bool res=OrderModify(t, OrderOpenPrice(), newSL, OrderTakeProfit(), 0, CLR_NONE); if(res) Print("[AegisMT4] TRAILING ticket=",t," newSL=",newSL); }
                    }
                    ArrayResize(tickets,n+1); ArrayResize(starts,n+1); ArrayResize(stops,n+1); ArrayResize(steps,n+1);
                    tickets[n]=t; starts[n]=ts; stops[n]=tstp; steps[n]=tstep; n++;
                }
            }
            FileClose(h);
            if(n>0){
                int w=FileOpen(trailFile, FILE_WRITE|FILE_CSV|FILE_ANSI, ',');
                if(w!=INVALID_HANDLE){ for(int k=0;k<n;k++) FileWrite(w, tickets[k], starts[k], stops[k], steps[k]); FileClose(w); }
            } else { FileDelete(trailFile, 0); }
        }
    }
    StateC+=InpPollMs; CandleC+=InpPollMs;
    HandleCommand(); HandleCandleReq();
    if(StateC>=InpStatePushMs){ WriteState(); WritePositions(); WriteOrders(); WriteDistances(); WriteLR(); WriteAtomic("version_"+RealAccountId+".json", "{\"version\":\"0.17.76\",\"accountId\":\""+RealAccountId+"\",\"symbol\":\""+Symbol()+"\"}"); StateC=0; }
    if(CandleC>=InpCandlePushMs){
        string syms[];
        string symFile="symbols_"+RealAccountId+".txt";
        if(FileIsExist(symFile,0)){
            int h=FileOpen(symFile,FILE_READ|FILE_TXT);
            if(h!=INVALID_HANDLE){
                while(!FileIsEnding(h)){
                    string s=FileReadString(h);
                    if(StringLen(s)>0){ int n=ArraySize(syms); ArrayResize(syms,n+1); syms[n]=s; }
                }
                FileClose(h);
            }
        }
        if(ArraySize(syms)==0){ ArrayResize(syms,2); syms[0]="XAUUSD"; syms[1]=".ND-"; }
        for(int s=0;s<ArraySize(syms);s++){
            PushCandles(syms[s],"M1",300); PushCandles(syms[s],"M5",300); PushCandles(syms[s],"M15",300);
            PushCandles(syms[s],"M30",300); PushCandles(syms[s],"H1",300); PushCandles(syms[s],"H4",300);
            PushCandles(syms[s],"D1",300); PushCandles(syms[s],"W1",300); PushCandles(syms[s],"MN1",300);
        }
        CandleC=0;
    }
}


void PushAllTFs(string symbol){ int total=0; for(int i=0;i<9;i++) total+=PushCandles(symbol,TFs[i],300); if(total>0) Print("[AegisMT4] Wrote all TFs for ",symbol," (",total," bars)"); }


double ExtractJsonNumber(string json, string key){
    string search="""+key+""";
    int pos=StringFind(json, search);
    if(pos<0) return 0.0;
    pos=StringFind(json, ":", pos);
    if(pos<0) return 0.0;
    pos++;
    while(pos<StringLen(json) && (StringGetChar(json,pos)==' ' || StringGetChar(json,pos)=='\t')) pos++;
    string num="";
    while(pos<StringLen(json)){
        int ch=StringGetChar(json,pos);
        if((ch>='0' && ch<='9') || ch=='.' || ch=='-' || ch=='+' || ch=='e' || ch=='E') num+=CharToString(ch);
        else break;
        pos++;
    }
    return StringToDouble(num);
}

void HandleCommand(){
    string f = "command_"+RealAccountId+".json";
    string c = ReadFile(f);
    if(c=="") return;
    //DBG_RAW_V56
    WriteAtomic("debug_raw_"+RealAccountId+".json", c);
    string action=ExtractJsonString(c,"action");
//DBG_ACTION_V55
    WriteAtomic("debug_action_"+RealAccountId+".json", "action=["+action+"] len="+IntegerToString(StringLen(c)));
    string id=ExtractJsonString(c,"id");
    
    if(action=="OPEN"){
        string symbol=ExtractJsonString(c,"symbol");
        string type=ExtractJsonString(c,"type");
        double lots=StrToDouble(ExtractJsonString(c,"lots"));
        double sl=StrToDouble(ExtractJsonString(c,"sl"));
        double tp=StrToDouble(ExtractJsonString(c,"tp"));
        double reqPrice=StrToDouble(ExtractJsonString(c,"price"));
        
        int orderType=-1; double price=0;
        if(type=="BUY"){ orderType=OP_BUY; price=MarketInfo(symbol,MODE_ASK); }
        else if(type=="BUY_LIMIT"){ orderType=OP_BUYLIMIT; price=NormalizeDouble(reqPrice,(int)MarketInfo(symbol,MODE_DIGITS)); }
        else { WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":100,\"msg\":\"Unsupported type\"}"); FileDelete(f,0); return; }
        
        double eq=AccountEquity(); double mult=ReadConfigNum("equityMultiplier",2500.0);
        double maxLots=MathFloor(eq/mult)*0.01;
        if(lots>maxLots){ WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":101,\"msg\":\"Exposure cap\"}"); FileDelete(f,0); return; }
        
        string gc=ReadFile("grid_config_"+RealAccountId+"_"+symbol+".json");
        int posCount=CountOpenPositions(symbol);
        if(posCount>0 && StringLen(gc)>0){
            double minDist=GridMinForLevel(gc,posCount+1);
            double refPrice=(orderType==OP_BUYLIMIT)?price:MarketInfo(symbol,MODE_BID);
            double nearest=1e9;
            for(int i=0;i<OrdersTotal();i++){ if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES)&&OrderSymbol()==symbol&&OrderType()==OP_BUY){ double d=MathAbs(refPrice-OrderOpenPrice()); if(d<nearest) nearest=d; } }
            double pts=nearest/Point;
            if(pts < minDist){ WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":102,\"msg\":\"Grid distance\"}"); FileDelete(f,0); return; }
        }
        
        double lr=ReadLR(symbol);
        if(lr>0){ double thr=lr*InpATRPct/100.0; double refPrice2=(orderType==OP_BUYLIMIT)?price:MarketInfo(symbol,MODE_BID); double ath=ReadLRATH(symbol); if(ath>0 && refPrice2 > (ath - lr) + thr){ WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":103,\"msg\":\"LR% breach\"}"); FileDelete(f,0); return; } }
        
        int ticket=OrderSend(symbol,orderType,lots,NormalizeDouble(price,(int)MarketInfo(symbol,MODE_DIGITS)),3,sl,tp,"AegisMT4",0,0,clrBlue);
        int err=GetLastError();

        Print("[AegisMT4] OPEN ticket=",ticket," err=",err," type=",type," price=",price);
    }
    else if(action=="MODIFY"){
        int ticket=(int)StringToInteger(ExtractJsonString(c,"ticket"));
        double price=StrToDouble(ExtractJsonString(c,"price"));
        double sl=StrToDouble(ExtractJsonString(c,"sl"));
        double tp=StrToDouble(ExtractJsonString(c,"tp"));
        if(OrderSelect(ticket, SELECT_BY_TICKET)){
            double curPrice=OrderOpenPrice(); double curSL=OrderStopLoss(); double curTP=OrderTakeProfit();
            int digits=(int)MarketInfo(OrderSymbol(), MODE_DIGITS);
            double newPrice = (OrderType()>1 && price>0) ? NormalizeDouble(price,digits) : curPrice;
            double newSL = (sl>0) ? NormalizeDouble(sl,digits) : curSL;
            double newTP = (tp>0) ? NormalizeDouble(tp,digits) : curTP;
            WriteAtomic("debug_modify_"+RealAccountId+".json", "ticket="+IntegerToString(ticket)+" type="+IntegerToString(OrderType())+" newPrice="+DoubleToString(newPrice,digits)+" newSL="+DoubleToString(newSL,digits)+" newTP="+DoubleToString(newTP,digits));
            Print("[AegisMT4] MODIFY DEBUG: ticket=",ticket," type=",OrderType()," newPrice=",DoubleToString(newPrice,digits)," newSL=",DoubleToString(newSL,digits)," newTP=",DoubleToString(newTP,digits)," digits=",digits," curPrice=",curPrice," curSL=",curSL," curTP=",curTP);
            if(newPrice!=curPrice || newSL!=curSL || newTP!=curTP){
                bool res=OrderModify(ticket, newPrice, newSL, newTP, 0, CLR_NONE);
                int err=GetLastError();
                WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"action\":\"MODIFY\",\"ticket\":"+IntegerToString((long)ticket)+",\"symbol\":\""+OrderSymbol()+"\",\"error\":"+IntegerToString(err)+",\"oldPrice\":"+DoubleToString(curPrice,digits)+",\"oldSL\":"+DoubleToString(curSL,digits)+",\"oldTP\":"+DoubleToString(curTP,digits)+",\"newPrice\":"+DoubleToString(newPrice,digits)+",\"newSL\":"+DoubleToString(newSL,digits)+",\"newTP\":"+DoubleToString(newTP,digits)+"}");
                Print("[AegisMT4] MODIFY ticket=",ticket," res=",res," err=",err);
            } else { WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"action\":\"MODIFY\",\"ticket\":"+IntegerToString((long)ticket)+",\"symbol\":\""+OrderSymbol()+"\",\"error\":0,\"msg\":\"No change\",\"oldPrice\":"+DoubleToString(curPrice,digits)+",\"oldSL\":"+DoubleToString(curSL,digits)+",\"oldTP\":"+DoubleToString(curTP,digits)+",\"newPrice\":"+DoubleToString(newPrice,digits)+",\"newSL\":"+DoubleToString(newSL,digits)+",\"newTP\":"+DoubleToString(newTP,digits)+"}"); }
        } else { WriteAtomic("command_result_"+RealAccountId+".json","{\"id\":\""+id+"\",\"ticket\":-1,\"error\":4054,\"msg\":\"Ticket not found\"}"); }
    }
        else if(action=="MONITOR_SL"){
        int ticket=(int)StringToInteger(ExtractJsonString(c,"ticket"));
        int trailingStart=(int)StringToInteger(ExtractJsonString(c,"trailingStart"));
        int trailingStop=(int)StringToInteger(ExtractJsonString(c,"trailingStop"));
        int trailingStep=(int)StringToInteger(ExtractJsonString(c,"trailingStep"));
        string resultFile="command_result_"+RealAccountId+".json";
        if(!OrderSelect(ticket, SELECT_BY_TICKET)){
            WriteAtomic(resultFile,"{\"id\":\""+id+"\",\"action\":\"MONITOR_SL\",\"ticket\":-1,\"error\":4054,\"msg\":\"Ticket not found\"}");
            FileDelete(f,0); return;
        }
        if(OrderCloseTime()!=0){
            WriteAtomic(resultFile,"{\"id\":\""+id+"\",\"action\":\"MONITOR_SL\",\"ticket\":"+IntegerToString((long)ticket)+",\"symbol\":\""+OrderSymbol()+"\",\"error\":5,\"msg\":\"Ticket already closed\"}");
            FileDelete(f,0); return;
        }
        if(trailingStop<=0){ WriteAtomic(resultFile,"{\"id\":\""+id+"\",\"action\":\"MONITOR_SL\",\"ticket\":-1,\"error\":1,\"msg\":\"trailingStop must be > 0\"}"); FileDelete(f,0); return; }
        if(trailingStep<=0){ WriteAtomic(resultFile,"{\"id\":\""+id+"\",\"action\":\"MONITOR_SL\",\"ticket\":-1,\"error\":2,\"msg\":\"trailingStep must be > 0\"}"); FileDelete(f,0); return; }
        if(trailingStart<trailingStop){ WriteAtomic(resultFile,"{\"id\":\""+id+"\",\"action\":\"MONITOR_SL\",\"ticket\":-1,\"error\":3,\"msg\":\"trailingStart ("+IntegerToString(trailingStart)+") must be >= trailingStop ("+IntegerToString(trailingStop)+")\"}"); FileDelete(f,0); return; }
        if(trailingStep>trailingStop){ WriteAtomic(resultFile,"{\"id\":\""+id+"\",\"action\":\"MONITOR_SL\",\"ticket\":-1,\"error\":4,\"msg\":\"trailingStep ("+IntegerToString(trailingStep)+") must be <= trailingStop ("+IntegerToString(trailingStop)+")\"}"); FileDelete(f,0); return; }
        string trailFile="trailing_"+RealAccountId+".csv";
        int h=FileOpen(trailFile, FILE_WRITE|FILE_READ|FILE_CSV|FILE_ANSI, ',');
        if(h!=INVALID_HANDLE){
            FileSeek(h, 0, SEEK_END);
            FileWrite(h, ticket, trailingStart, trailingStop, trailingStep);
            FileClose(h);
            WriteAtomic(resultFile,"{\"id\":\""+id+"\",\"action\":\"MONITOR_SL\",\"ticket\":"+IntegerToString((long)ticket)+",\"symbol\":\""+OrderSymbol()+"\",\"error\":0,\"msg\":\"Trailing activated\",\"trailingStart\":"+IntegerToString(trailingStart)+",\"trailingStop\":"+IntegerToString(trailingStop)+",\"trailingStep\":"+IntegerToString(trailingStep)+"}");
            Print("[AegisMT4] MONITOR_SL started ticket=",ticket," sym=",OrderSymbol()," start=",trailingStart," stop=",trailingStop," step=",trailingStep);
        }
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
        if(iVolume(symbol,period,shift)==0) continue;
        if(lastT!=0 && t<=lastT) break;
        MqlDateTime dt; TimeToStruct(t,dt);
        if(dt.day_of_week==0 || dt.day_of_week==6) continue;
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
    double ml=100000.0;
    double m=AccountMargin();
    if(m<=0){ // fallback: sum margin from open orders
        for(int mi=0;mi<OrdersTotal();mi++){
            if(OrderSelect(mi,SELECT_BY_POS,MODE_TRADES)&&OrderType()<=OP_SELL){
                m+=MarketInfo(OrderSymbol(),MODE_MARGINREQUIRED)*OrderLots();
            }
        }
    }
    if(m>0) ml=AccountEquity()/m*100.0;
    long off=(long)(TimeCurrent()-TimeGMT());
    string s="{\"accountId\":\""+RealAccountId+"\",\"balance\":"+DoubleToString(AccountBalance(),2)+",\"equity\":"+DoubleToString(AccountEquity(),2)+",\"margin\":"+DoubleToString(AccountMargin(),2)+",\"freeMargin\":"+DoubleToString(AccountFreeMargin(),2)+",\"marginLevel\":"+DoubleToString(ml,2)+",\"openOrders\":"+IntegerToString(OrdersTotal())+",\"serverOffset\":"+IntegerToString(off)+"}";
    WriteAtomic("state_"+RealAccountId+".json", s);
}
void WritePositions(){
    string listFile="positions_list_"+RealAccountId+".txt";
    string syms[64]; int sn=0;
    if(FileIsExist(listFile,0)){
        int r=FileOpen(listFile,FILE_READ|FILE_TXT);
        if(r!=INVALID_HANDLE){ while(!FileIsEnding(r)){ string s=FileReadString(r); if(StringLen(s)>0){ bool f=false; for(int a=0;a<sn;a++) if(syms[a]==s) f=true; if(!f&&sn<64){syms[sn]=s;sn++;} } } FileClose(r); }
    }
    { bool f=false; for(int a=0;a<sn;a++) if(syms[a]==Symbol()) f=true; if(!f&&sn<64){syms[sn]=Symbol();sn++;} }
    for(int i=0;i<OrdersTotal();i++){ if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES)&&OrderType()==OP_BUY){ string s=OrderSymbol(); bool f=false; for(int a=0;a<sn;a++) if(syms[a]==s) f=true; if(!f&&sn<64){syms[sn]=s;sn++;} } }
    int w=FileOpen(listFile,FILE_WRITE|FILE_TXT); if(w!=INVALID_HANDLE){ for(int a=0;a<sn;a++) FileWrite(w,syms[a]); FileClose(w); }
    for(int a=0;a<sn;a++){
        string sym=syms[a]; string p="["; bool first=true;
        for(int i=0;i<OrdersTotal();i++){
            if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES)&&OrderSymbol()==sym&&OrderType()==OP_BUY){
                if(!first) p+=","; first=false;
                double prof=OrderProfit()+OrderSwap()+OrderCommission();
                p+="{\"ticket\":"+IntegerToString((long)OrderTicket())+",\"symbol\":\""+sym+"\",\"type\":\"BUY\",\"lots\":"+DoubleToString(OrderLots(),2)+",\"openPrice\":"+DoubleToString(OrderOpenPrice(),Digits())+",\"sl\":"+DoubleToString(OrderStopLoss(),Digits())+",\"tp\":"+DoubleToString(OrderTakeProfit(),Digits())+",\"current\":"+DoubleToString(MarketInfo(sym,MODE_BID),Digits())+",\"profit\":"+DoubleToString(prof,2)+",\"openTime\":"+IntegerToString((long)OrderOpenTime())+"}";
            }
        }
        p+="]"; WriteAtomic("positions_"+RealAccountId+"_"+sym+".json", p);
    }
}

void WriteOrders(){
    string listFile="orders_list_"+RealAccountId+".txt";
    string syms[64]; int sn=0;
    if(FileIsExist(listFile,0)){
        int r=FileOpen(listFile,FILE_READ|FILE_TXT);
        if(r!=INVALID_HANDLE){ while(!FileIsEnding(r)){ string s=FileReadString(r); if(StringLen(s)>0){ bool f=false; for(int a=0;a<sn;a++) if(syms[a]==s) f=true; if(!f&&sn<64){syms[sn]=s;sn++;} } } FileClose(r); }
    }
    { bool f=false; for(int a=0;a<sn;a++) if(syms[a]==Symbol()) f=true; if(!f&&sn<64){syms[sn]=Symbol();sn++;} }
    for(int i=0;i<OrdersTotal();i++){ if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES)){ int ot=OrderType(); if(ot==OP_BUYLIMIT||ot==OP_SELLLIMIT||ot==OP_BUYSTOP||ot==OP_SELLSTOP){ string s=OrderSymbol(); bool f=false; for(int a=0;a<sn;a++) if(syms[a]==s) f=true; if(!f&&sn<64){syms[sn]=s;sn++;} } } }
    int w=FileOpen(listFile,FILE_WRITE|FILE_TXT); if(w!=INVALID_HANDLE){ for(int a=0;a<sn;a++) FileWrite(w,syms[a]); FileClose(w); }
    for(int a=0;a<sn;a++){
        string sym=syms[a]; string o="["; bool first=true;
        for(int i=0;i<OrdersTotal();i++){
            if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES)&&OrderSymbol()==sym){
                int ot=OrderType(); string tn="";
                if(ot==OP_BUYLIMIT) tn="BUY LIMIT"; else if(ot==OP_SELLLIMIT) tn="SELL LIMIT";
                else if(ot==OP_BUYSTOP) tn="BUY STOP"; else if(ot==OP_SELLSTOP) tn="SELL STOP"; else continue;
                if(!first) o+=","; first=false;
                o+="{\"ticket\":"+IntegerToString((long)OrderTicket())+",\"symbol\":\""+sym+"\",\"type\":\""+tn+"\",\"lots\":"+DoubleToString(OrderLots(),2)+",\"price\":"+DoubleToString(OrderOpenPrice(),Digits())+",\"sl\":"+DoubleToString(OrderStopLoss(),Digits())+",\"tp\":"+DoubleToString(OrderTakeProfit(),Digits())+",\"openTime\":"+IntegerToString((long)OrderOpenTime())+"}";
            }
        }
        o+="]"; WriteAtomic("orders_"+RealAccountId+"_"+sym+".json", o);
    }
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
    string search="\""+key+"\":";
    int start=StringFind(json,search);
    if(start<0) return "";
    start+=StringLen(search);
    int len=StringLen(json);
    while(start<len && StringGetCharacter(json,start)==32) start++;
    if(start>=len) return "";
    if(StringGetCharacter(json,start)==34){
        start++;
        int end=StringFind(json,"\"",start);
        if(end<0) return "";
        return StringSubstr(json,start,end-start);
    }
    int end=start;
    while(end<len){
        int ch=StringGetCharacter(json,end);
        if(ch==44||ch==125||ch==10||ch==13||ch==32) break;
        end++;
    }
    return StringSubstr(json,start,end-start);
}
