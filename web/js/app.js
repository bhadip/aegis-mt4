
let chart, candleSeries, blLine=null, tpLine=null;
let highTrendSeries=null, lowTrendSeries=null;
let focusEntrySeries=null, focusTpSeries=null;
let colors = { buyLimit:'#06b6d4', tp:'#eab308', support:'#8b5cf6', resistance:'#ec4899', highTrend:'#f97316', lowTrend:'#14b8a6', focusEntry:'#22d3ee', focusTp:'#a3e635' };
let chartMode='overview', tradingMode='ai_assist';
let currentAccountId = localStorage.getItem('lastAccountId') || '502563413';
let currentAccountTradeable=true;
let isDrawing=false, drawMode=null;
let userHighPoints=[], userLowPoints=[];
let candleData=[], barInterval=3600;
let suggestedBL=0, suggestedTP=0, blPrice=0, tpPrice=0;
let dragTarget=null; const GRAB_PX=10;
let currentSuggestion=null, currentAlert=null;
let currentSymbol = localStorage.getItem('lastSymbol') || '', currentTF = localStorage.getItem('lastTF') || 'M15';
let initialLoad=true, loadSeq=0, serverOffset=0;
let srLines=[];
let focusPosition=null;
let currentNewsInst='.ND-';
let sortState={positions:{col:null,dir:'asc'},orders:{col:null,dir:'asc'}};
let detailsView='positions';
let userZoomed=false;
let riskScores={};
let chartKey='';           // symbol|tf|account -> rebuild S/R only when changes
let lastFocusTicket=null;
let gridSettingsDirty=false;

function formatCurrency(v){ if(v==null) return '-'; return '$'+Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function formatPercent(v){ if(v==null) return '-'; return Math.round(v).toLocaleString('en-US')+'%'; }
function formatSymbol(s){ if(!s) return '\u2014'; if(s==='.ND-') return 'ND100'; if(s==='XAUUSD'||s==='XAUUSD-') return 'Gold'; return s.replace(/^\./,''); }
function setStatus(m,e){ const s=document.getElementById('account-status'); if(s){s.textContent=m; s.style.color=e?'#ef4444':'';} }
function setDrawStatus(m){ document.getElementById('draw-status').textContent='Mode: '+m; }
function formatTime(ts){ if(!ts) return '-'; return new Date(ts*1000).toLocaleString('en-US',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}); }
function getMarginLevelClass(ml){ if(ml>2000) return 'margin-very-safe'; if(ml>1000) return 'margin-safe'; if(ml>500) return 'margin-warning'; if(ml>300) return 'margin-danger'; return 'margin-critical'; }
function getSymbolInstrument(s){ return (s==='XAUUSD'||s==='XAUUSD-')?'XAUUSD':'.ND-'; }
function biasEmoji(s){ return s>60?'🔴':s<40?'🟢':'🟡'; }
function biasText(s){ return s>60?'Bearish':s<40?'Bullish':'Neutral'; }

function getPriorDayLevels(candles){
  if(!candles||!candles.length) return null;
  const now=new Date(); const todayStart=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate())/1000; const yStart=todayStart-86400;
  let H=-Infinity,L=Infinity,C=null,found=false;
  for(let i=candles.length-1;i>=0;i--){ const t=candles[i].time; if(t<todayStart&&t>=yStart){ if(candles[i].high>H)H=candles[i].high; if(candles[i].low<L)L=candles[i].low; C=candles[i].close; found=true;} else if(t<yStart) break; }
  if(!found||H===-Infinity) return null; return {H,L,C};
}
function calculatePivots(H,L,C){ const P=(H+L+C)/3; return {P,R1:2*P-L,S1:2*P-H,R2:P+(H-L),S2:P-(H-L)}; }
function drawSupportResistance(){
  for(const l of srLines){ try{candleSeries.removePriceLine(l);}catch(e){} } srLines=[];
  if(!candleData||candleData.length<20) return;
  const lastClose=candleData[candleData.length-1].close; const prior=getPriorDayLevels(candleData); let levels=[];
  if(prior){ const p=calculatePivots(prior.H,prior.L,prior.C);
    if(prior.H>lastClose) levels.push({price:prior.H,label:'R1',type:'resistance',style:0});
    if(p.R1>lastClose&&p.R1!==prior.H) levels.push({price:p.R1,label:'R2',type:'resistance',style:1});
    if(p.R2>lastClose&&p.R2!==prior.H&&p.R2!==p.R1) levels.push({price:p.R2,label:'R3',type:'resistance',style:2});
    if(prior.L<lastClose) levels.push({price:prior.L,label:'S1',type:'support',style:0});
    if(p.S1<lastClose&&p.S1!==prior.L) levels.push({price:p.S1,label:'S2',type:'support',style:1});
    if(p.S2<lastClose&&p.S2!==prior.L&&p.S2!==p.S1) levels.push({price:p.S2,label:'S3',type:'support',style:2});
  } else { const r=candleData.slice(-50); let mn=Infinity,mx=-Infinity; for(const c of r){if(c.low<mn)mn=c.low;if(c.high>mx)mx=c.high;} const rng=mx-mn;
    if(mn<lastClose) levels.push({price:mn,label:'S1',type:'support',style:0});
    if(mn-rng*0.2<lastClose) levels.push({price:mn-rng*0.2,label:'S2',type:'support',style:1});
    if(mn-rng*0.4<lastClose) levels.push({price:mn-rng*0.4,label:'S3',type:'support',style:2});
    if(mx>lastClose) levels.push({price:mx,label:'R1',type:'resistance',style:0});
    if(mx+rng*0.2>lastClose) levels.push({price:mx+rng*0.2,label:'R2',type:'resistance',style:1});
    if(mx+rng*0.4>lastClose) levels.push({price:mx+rng*0.4,label:'R3',type:'resistance',style:2});
  }
  const res=levels.filter(l=>l.type==='resistance').sort((a,b)=>a.price-b.price);
  const sup=levels.filter(l=>l.type==='support').sort((a,b)=>b.price-a.price);
  res.forEach((r,i)=>{if(i<3)r.label='R'+(i+1);}); sup.forEach((s,i)=>{if(i<3)s.label='S'+(i+1);});
  const styles=[LightweightCharts.LineStyle.Solid,LightweightCharts.LineStyle.Dashed,LightweightCharts.LineStyle.Dotted];
  for(const s of sup){ if(!s.label)continue; srLines.push(candleSeries.createPriceLine({price:s.price,color:colors.support,lineWidth:2,lineStyle:styles[parseInt(s.label.charAt(1))-1],axisLabelVisible:true,title:s.label})); }
  for(const r of res){ if(!r.label)continue; srLines.push(candleSeries.createPriceLine({price:r.price,color:colors.resistance,lineWidth:2,lineStyle:styles[parseInt(r.label.charAt(1))-1],axisLabelVisible:true,title:r.label})); }
  const s1=sup.find(s=>s.label==='S1'); const r1=res.find(r=>r.label==='R1');
  if(s1){ suggestedBL=s1.price; blPrice=s1.price; const el=document.getElementById('buy-limit'); if(el)el.value=s1.price.toFixed(2); }
  if(r1){ suggestedTP=r1.price; tpPrice=r1.price; const el=document.getElementById('take-profit'); if(el)el.value=r1.price.toFixed(2); }
}

function getSplinePoints(points){
  if(points.length<2) return points.slice();
  const base=candleData.length?candleData[0].time:points[0].time; const idxs=points.map(p=>(p.time-base)/barInterval); const n=points.length,out=[];
  const i0=Math.floor(idxs[0]),i1=Math.ceil(idxs[n-1]);
  for(let i=i0;i<=i1;i++){ let k; if(i<=idxs[0])k=0; else if(i>=idxs[n-1])k=n-2; else {k=0; for(let j=0;j<n-1;j++){if(i>=idxs[j]&&i<idxs[j+1]){k=j;break;}}}
    const p0=points[Math.max(0,k-1)],p1=points[k],p2=points[k+1],p3=points[Math.min(n-1,k+2)];
    const span=(idxs[k+1]-idxs[k])||1; const t=(i-idxs[k])/span,t2=t*t,t3=t2*t;
    const q0=-t3+2*t2-t,q1=3*t3-5*t2+2,q2=-3*t3+4*t2+t,q3=t3-t2;
    out.push({time:base+i*barInterval,value:0.5*(q0*p0.value+q1*p1.value+q2*p2.value+q3*p3.value)}); }
  return out;
}
function snapPrice(c,clickPrice,mode){ const isBull=c.close>c.open; let primary,secondary; if(mode==='high'){primary=c.high;secondary=isBull?c.close:c.open;} else {primary=c.low;secondary=isBull?c.open:c.close;} return Math.abs(clickPrice-primary)<Math.abs(clickPrice-secondary)?primary:secondary; }
function detectPatterns(candles){
  const out=[]; const tol=(a,b,r)=>Math.abs(a-b)<=r*0.05;
  for(let i=2;i<candles.length;i++){ const c=candles[i],p=candles[i-1],p2=candles[i-2];
    const body=Math.abs(c.close-c.open),range=(c.high-c.low)||1e-9; const upper=c.high-Math.max(c.open,c.close),lower=Math.min(c.open,c.close)-c.low;
    const pBody=Math.abs(p.close-p.open); const pBull=p.close>p.open,cBull=c.close>c.open; const priorUp=candles[i-1].close>candles[Math.max(0,i-6)].close;
    if(body/range<0.1) out.push({name:'Doji',type:'neutral',time:c.time});
    if(lower>=2*body&&upper<=body*0.5&&body/range<0.35) out.push({name:priorUp?'Hanging Man':'Hammer',type:priorUp?'bearish':'bullish',time:c.time});
    if(upper>=2*body&&lower<=body*0.5&&body/range<0.35) out.push({name:priorUp?'Shooting Star':'Inverted Hammer',type:priorUp?'bearish':'bullish',time:c.time});
    if(upper/range<0.05&&lower/range<0.05&&body/range>0.9) out.push({name:'Marubozu',type:cBull?'bullish':'bearish',time:c.time});
    if(cBull&&!pBull&&c.open<=p.close&&c.close>=p.open&&body>pBody) out.push({name:'Bullish Engulfing',type:'bullish',time:c.time});
    if(!cBull&&pBull&&c.open>=p.close&&c.close<=p.open&&body>pBody) out.push({name:'Bearish Engulfing',type:'bearish',time:c.time});
    if(cBull&&!pBull&&c.open<p.close&&c.close>(p.open+p.close)/2&&c.close<p.open) out.push({name:'Piercing Line',type:'bullish',time:c.time});
    if(!cBull&&pBull&&c.open>p.close&&c.close<(p.open+p.close)/2&&c.close>p.open) out.push({name:'Dark Cloud Cover',type:'bearish',time:c.time});
    if(tol(c.low,p.low,range)) out.push({name:'Tweezer Bottom',type:'bullish',time:c.time});
    if(tol(c.high,p.high,range)) out.push({name:'Tweezer Top',type:'bearish',time:c.time});
    if(!pBull&&Math.abs(p2.close-p2.open)/((p2.high-p2.low)||1)>0.6&&cBull&&Math.abs(c.close-c.open)/range>0.5&&c.close>(p2.open+p2.close)/2) out.push({name:'Morning Star',type:'bullish',time:c.time});
    if(pBull&&Math.abs(p2.close-p2.open)/((p2.high-p2.low)||1)>0.6&&!cBull&&Math.abs(c.close-c.open)/range>0.5&&c.close<(p2.open+p2.close)/2) out.push({name:'Evening Star',type:'bearish',time:c.time});
    if(i>=2&&cBull&&pBull&&p2Bull(candles,i)&&c.close>p.close&&p.close>p2.close) out.push({name:'Three White Soldiers',type:'bullish',time:c.time});
    if(i>=2&&!cBull&&!pBull&&!p2Bull(candles,i)&&c.close<p.close&&p.close<p2.close) out.push({name:'Three Black Crows',type:'bearish',time:c.time});
  } return out;
}
function p2Bull(candles,i){ return candles[i-2].close>candles[i-2].open; }
function renderPatterns(patterns){
  const recent=patterns.slice(-12).reverse(); const fmt=t=>{const d=new Date(t*1000);return d.getHours().toString().padStart(2,'0')+':'+d.getMinutes().toString().padStart(2,'0');};
  document.getElementById('patterns-list').innerHTML=recent.length?recent.map(p=>{const tip=(p.name||'').replace(/"/g,'&quot;');return `<div class="pattern-item" data-tip="${tip}"><span class="pattern-name">${p.name}<span class="pattern-time">${fmt(p.time)}</span></span><span class="pattern-type ${p.type}">${p.type.toUpperCase()}</span></div>`;}).join(''):'<p class="hint">No patterns detected.</p>';
  candleSeries.setMarkers(patterns.map(p=>({time:p.time,position:p.type==='bullish'?'belowBar':'aboveBar',color:p.type==='bullish'?'#10b981':p.type==='bearish'?'#ef4444':'#eab308',shape:p.type==='bullish'?'arrowUp':p.type==='bearish'?'arrowDown':'circle',text:''})).sort((a,b)=>a.time-b.time));
}
function initTooltip(){
  const tip=document.getElementById('tooltip'); const show=(t,x,y)=>{tip.textContent=t;tip.hidden=false;const r=tip.getBoundingClientRect();tip.style.left=Math.min(x+12,window.innerWidth-r.width-8)+'px';tip.style.top=Math.max(8,Math.min(y-r.height-10,window.innerHeight-r.height-8))+'px';};
  document.addEventListener('pointerover',e=>{const it=e.target.closest('.pattern-item');if(it&&it.dataset.tip)show(it.dataset.tip,e.clientX,e.clientY);});
  document.addEventListener('pointermove',e=>{const it=e.target.closest('.pattern-item');if(it&&it.dataset.tip)show(it.dataset.tip,e.clientX,e.clientY);else tip.hidden=true;});
  document.addEventListener('pointerout',e=>{if(e.target.closest('.pattern-item'))tip.hidden=true;});
}
function chartY(e){ return e.clientY-document.getElementById('chart').getBoundingClientRect().top; }
function nearLineY(e,price){ const c=candleSeries.priceToCoordinate(price); if(c==null) return false; return Math.abs(chartY(e)-c)<=GRAB_PX; }
function initDrag(){
  const el=document.getElementById('chart');
  el.addEventListener('pointerdown',e=>{ if(isDrawing)return; if(nearLineY(e,blPrice)){dragTarget='bl';el.setPointerCapture(e.pointerId);e.preventDefault();e.stopPropagation();} else if(nearLineY(e,tpPrice)){dragTarget='tp';el.setPointerCapture(e.pointerId);e.preventDefault();e.stopPropagation();} },{capture:true});
  el.addEventListener('pointermove',e=>{ if(dragTarget){ const price=candleSeries.coordinateToPrice(chartY(e)); if(price!=null){ if(dragTarget==='bl'){blPrice=price;blLine.applyOptions({price});document.getElementById('buy-limit').value=price.toFixed(2);} else {tpPrice=price;tpLine.applyOptions({price});document.getElementById('take-profit').value=price.toFixed(2);} } calculateTargetProfit(); e.preventDefault();e.stopPropagation(); } else if(!isDrawing){ el.style.cursor=(nearLineY(e,blPrice)||nearLineY(e,tpPrice))?'ns-resize':''; } },{capture:true});
  const end=e=>{ if(dragTarget){dragTarget=null; try{el.releasePointerCapture(e.pointerId);}catch(_){}} };
  el.addEventListener('pointerup',end,{capture:true}); el.addEventListener('pointercancel',end,{capture:true});
}

function initSplitter(){
  const splitter=document.getElementById('splitter'), chartFrame=document.getElementById('chart-frame'), detailsFrame=document.getElementById('details-frame'), main=document.querySelector('.main-area');
  if(!splitter||!chartFrame||!detailsFrame) return;
  let dragging=false;
  const onMove=(clientY)=>{
    const rect=main.getBoundingClientRect(); let pct=((clientY-rect.top)/rect.height)*100;
    const inner=detailsFrame.querySelector('.details-inner'); const contentH=inner?inner.scrollHeight:0;
    const maxDetailsPct=Math.max(25,Math.min(70,(contentH/rect.height)*100));
    const minChartPct=30;
    pct=Math.max(minChartPct,Math.min(100-maxDetailsPct,pct));
    chartFrame.style.flex=`0 0 ${pct}%`; detailsFrame.style.flex=`0 0 ${100-pct}%`;
    if(chart) chart.applyOptions({width:chartFrame.clientWidth,height:chartFrame.clientHeight});
  };
  splitter.addEventListener('mousedown',e=>{dragging=true;e.preventDefault();});
  document.addEventListener('mousemove',e=>{if(dragging)onMove(e.clientY);});
  document.addEventListener('mouseup',()=>{dragging=false;});
  splitter.addEventListener('touchstart',()=>{dragging=true;},{passive:true});
  document.addEventListener('touchmove',e=>{if(dragging&&e.touches[0])onMove(e.touches[0].clientY);},{passive:true});
  document.addEventListener('touchend',()=>{dragging=false;});
}

async function init(){
  try{ const h=await(await fetch('/api/health')).json(); document.getElementById('version').textContent='v'+h.version; setStatus('Connected to Bridge (v'+h.version+')'); }catch(e){ setStatus('Bridge unreachable: '+e.message,true); }
  try{
    chart=LightweightCharts.createChart(document.getElementById('chart'),{layout:{background:{color:'#0a0e1a'},textColor:'#e5e7eb'},grid:{vertLines:{color:'#1f2a3a'},horzLines:{color:'#1f2a3a'}},crosshair:{mode:LightweightCharts.CrosshairMode.Normal},timeScale:{timeVisible:true,secondsVisible:false,rightOffset:12}});
    candleSeries=chart.addCandlestickSeries({upColor:'#10b981',downColor:'#ef4444',borderVisible:false,wickUpColor:'#10b981',wickDownColor:'#ef4444'});
    highTrendSeries=chart.addLineSeries({color:colors.highTrend,lineWidth:2,lineStyle:LightweightCharts.LineStyle.Solid,crosshairMarkerVisible:false,title:'High Trend'});
    lowTrendSeries=chart.addLineSeries({color:colors.lowTrend,lineWidth:2,lineStyle:LightweightCharts.LineStyle.Solid,crosshairMarkerVisible:false,title:'Low Trend'});
    chart.timeScale().subscribeVisibleLogicalRangeChange(()=>{ userZoomed=true; });
  }catch(e){ setStatus('Chart init failed: '+e.message,true); console.error(e); }
  chart.subscribeCrosshairMove(param=>{ const legend=document.getElementById('crosshair-legend'); if(!legend)return; if(!param.point){legend.style.display='none';return;} const price=candleSeries.coordinateToPrice(param.point.y); if(price==null){legend.style.display='none';return;} legend.textContent=price.toFixed(2); legend.style.display='block'; const rect=document.getElementById('chart').getBoundingClientRect(); legend.style.left=Math.min(param.point.x+24,rect.width-130)+'px'; legend.style.top=Math.max(param.point.y-36,10)+'px'; });
  wireUI(); setupDrawing(); setupSidebar(); setupModeSwitch(); setupNews(); setupAccountConfig(); setupStrategy(); initTooltip(); initDrag(); initSplitter();
  await loadAccounts(); await loadSymbols(); await loadMode(); await loadCandles(); await loadPositions(); await loadOrders(); await loadGates(); await loadGridTable(); await loadLR(); await loadNewsConfig(); await loadNewsDetail();
  pollSuggestion(); setInterval(pollSuggestion,5000); setInterval(loadCandles,5000); setInterval(loadGates,5000); setInterval(loadAccounts,15000); setInterval(loadGridTable,10000); setInterval(loadLR,10000); setInterval(pollAlerts,4000); setInterval(loadNewsDetail,30000);
}

async function saveAccountTradeable(t){ const payload={accounts:{}}; payload.accounts[currentAccountId]={tradeable:t}; try{ await fetch('/api/account-config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}); currentAccountTradeable=t; updateTradeableUI(); updateToggleButton(); }catch(e){console.error(e);} }
function setupAccountConfig(){  }
function updateToggleButton(){ const t=document.getElementById('account-mode-toggle'); if(!t)return; if(currentAccountTradeable){t.textContent='✅ Allow Trading';t.style.background='#10b981';t.style.color='#fff';} else {t.textContent='🔒 Monitoring-only';t.style.background='#ef4444';t.style.color='#fff';} }

async function loadAccounts(){
  try{ const accounts=await(await fetch('/api/accounts')).json(); const select=document.getElementById('account-id-select'); if(!select||!accounts.length)return;
    const prev=select.value||currentAccountId;
    select.innerHTML=accounts.map(a=>{const label=(a.name&&a.name!==a.id)?`${a.name} (${a.id})`:a.id; return `<option value="${a.id}">${label}${a.tradeable?'':' 🔒'}${a.connected?'':' (offline)'}</option>`;}).join('');
    const last=localStorage.getItem('lastAccountId');
    const chosen=accounts.find(a=>a.id===prev)?prev:(accounts.find(a=>a.id===last)?last:(accounts.find(a=>a.connected)||accounts[0]).id);
    select.value=chosen; const acct=accounts.find(a=>a.id===chosen); currentAccountTradeable=acct?acct.tradeable!==false:true;
    updateTradeableUI(); updateToggleButton();
    if(chosen!==currentAccountId){ currentAccountId=chosen; await loadSymbols(); initialLoad=true; chartKey=''; await loadCandles(); await loadPositions(); await loadOrders(); await loadGates(); await loadGridTable(); await loadLR(); await loadNewsConfig(); }
  }catch(e){console.error(e);}
}
function updateTradeableUI(){ const b=document.getElementById('place-order'); if(b){b.disabled=!currentAccountTradeable;b.textContent=currentAccountTradeable?'Place Order & Monitor':'🔒 Monitoring Only';b.style.opacity=currentAccountTradeable?'1':'0.5';} }
async function loadSymbols(){
  try{ const syms=await(await fetch('/api/symbols?accountId='+currentAccountId)).json(); const select=document.getElementById('symbol-select'); if(!select)return;
    const prev=select.value||currentSymbol;
    const opts=(syms.length?syms:['.ND-']).map(s=>`<option value="${s}" title="${s}">${formatSymbol(s)}</option>`).join('');
    select.innerHTML=opts; const fl=document.getElementById('float-symbol-select'); if(fl) fl.innerHTML=opts; const ft=document.getElementById('float-tf-select'); if(ft) ft.value=currentTF;
    currentSymbol=syms.includes(prev)?prev:(syms[0]||'.ND-'); select.value=currentSymbol; if(fl) fl.value=currentSymbol; currentNewsInst=getSymbolInstrument(currentSymbol);
    document.getElementById('news-current-symbol').textContent=`(${formatSymbol(currentSymbol)})`; updateNewsDetailTitle();
  }catch(e){console.error(e);}
}

function setupSidebar(){ const sb=document.getElementById('sidebar'),bd=document.getElementById('sidebar-backdrop'); const open=()=>{sb.classList.add('open');bd.classList.add('active');}; const close=()=>{sb.classList.remove('open');bd.classList.remove('active');}; document.getElementById('sidebar-toggle').addEventListener('click',()=>sb.classList.contains('open')?close():open()); document.getElementById('sidebar-close').addEventListener('click',close); bd.addEventListener('click',close); }
function setupModeSwitch(){ document.getElementById('mode-toggle').addEventListener('click',()=>setTradingMode(tradingMode==='ai_assist'?'auto':'ai_assist')); document.getElementById('chart-mode-toggle').addEventListener('click',()=>setMode(chartMode==='overview'?'focus':'overview')); }
async function loadMode(){ try{ const m=await(await fetch('/api/mode')).json(); setTradingMode(m.mode||'ai_assist',false); }catch(e){console.error(e);} }
function setTradingMode(mode,persist=true){
  tradingMode=mode; const mt=document.getElementById('mode-toggle'); if(mt){ if(mode==='ai_assist'){mt.textContent='🤖 AI Assist';mt.style.background='#3b82f6';} else {mt.textContent='⚡ Autonomous';mt.style.background='#8b5cf6';} mt.style.color='#fff'; }
  const ai=mode==='ai_assist'; document.getElementById('semi-panels').hidden=!ai; document.getElementById('auto-panels').hidden=ai; document.getElementById('semi-drawing').hidden=!ai; document.getElementById('semi-patterns').hidden=!ai;
  if(persist) fetch('/api/mode',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:mode==='auto'?'auto':'ai_assist'})});
}
function setMode(mode){
  chartMode=mode; const ct=document.getElementById('chart-mode-toggle'); if(ct){ if(mode==='overview'){ct.textContent='👁️ Overview';ct.style.background='#3b82f6';} else {ct.textContent='🎯 Focus';ct.style.background='#8b5cf6';} ct.style.color='#fff'; }
  if(mode==='overview'){ clearFocusLines(); focusPosition=null; lastFocusTicket=null; userZoomed=false; chart.timeScale().fitContent(); }
}

function setupNews(){
  document.getElementById('news-save').addEventListener('click',saveNewsConfig);
  document.getElementById('news-scan-now').addEventListener('click',runNewsScan);
  document.getElementById('details-toggle').addEventListener('click',()=>switchDetailsView(detailsView==='positions'?'news':'positions'));
  
}
function switchDetailsView(view){
  detailsView=view; const t=document.getElementById('details-toggle');
  if(view==='positions'){ t.textContent='📊 Open Positions'; t.style.background='#3b82f6'; document.getElementById('positions-view').style.display='block'; document.getElementById('news-view').style.display='none'; }
  else { t.textContent='📰 '+formatSymbol(currentSymbol)+' News'; t.style.background='#f59e0b'; document.getElementById('positions-view').style.display='none'; document.getElementById('news-view').style.display='block'; }
  t.style.color='#fff';
  setTimeout(()=>{ const df=document.getElementById('details-frame'); const inner=df.querySelector('.details-inner'); const main=document.querySelector('.main-area'); if(inner&&main){ const ch=inner.scrollHeight; const mh=main.clientHeight; const dp=Math.min(70,Math.max(25,(ch/mh)*100)); const cp=100-dp; document.getElementById('chart-frame').style.flex=`0 0 ${cp}%`; df.style.flex=`0 0 ${dp}%`; if(chart) chart.applyOptions({width:document.getElementById('chart-frame').clientWidth,height:document.getElementById('chart-frame').clientHeight}); } },120);
}
function updateNewsDetailTitle(){ const el=document.getElementById('news-detail-title'); if(el) el.textContent=formatSymbol(currentSymbol)+' News Detail'; }
async function loadNewsConfig(){
  try{ const c=await(await fetch('/api/news/config')).json(); const nt=document.getElementById('news-toggle');
    if(nt){ if(c.enabled){nt.textContent='✅ News Enabled';nt.style.background='#10b981';} else {nt.textContent='❌ News Disabled';nt.style.background='#ef4444';} nt.style.color='#fff'; }
    document.getElementById('news-tg').checked=!!c.telegramAlert;
    const p=(c.presets&&c.presets[currentNewsInst])||{};
    document.getElementById('news-busy').value=p.busyMin||60; document.getElementById('news-quiet').value=p.quietMin||120;
    document.getElementById('news-active-kw').value=(p.activeKeywords||[]).join(', '); document.getElementById('news-inactive-kw').value=(p.inactiveKeywords||[]).join(', ');
    document.getElementById('news-active-feeds').value=(p.activeFeeds||[]).join('\n');
  }catch(e){console.error(e);}
}
async function saveNewsConfig(){
  const activeKw=document.getElementById('news-active-kw').value.split(',').map(s=>s.trim()).filter(Boolean);
  const inactiveKw=document.getElementById('news-inactive-kw').value.split(',').map(s=>s.trim()).filter(Boolean);
  const activeFeeds=document.getElementById('news-active-feeds').value.split('\n').map(s=>s.trim()).filter(Boolean);
  const customKw=document.getElementById('news-custom-kw').value.trim(); const customFeed=document.getElementById('news-custom-feed').value.trim();
  const preset={activeKeywords:activeKw,inactiveKeywords:inactiveKw,activeFeeds,busyMin:parseInt(document.getElementById('news-busy').value),quietMin:parseInt(document.getElementById('news-quiet').value)};
  if(customKw) preset.customKeywords=[customKw];
  if(customFeed){ try{ new URL(customFeed); preset.customFeeds=[customFeed]; }catch{ alert('Invalid RSS URL'); return; } }
  const body={enabled:document.getElementById('news-toggle').textContent.includes('Enabled'),telegramAlert:document.getElementById('news-tg').checked,presets:{[currentNewsInst]:preset}};
  await fetch('/api/news/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  document.getElementById('news-custom-kw').value=''; document.getElementById('news-custom-feed').value='';
  runNewsScan();
}
async function runNewsScan(){
  try{ const r=await(await fetch('/api/news/scan')).json(); riskScores=r.riskScores||{}; updateNewsHeader(); loadNewsDetail(); }catch(e){console.error(e);}
}
function updateNewsHeader(){
  const el=document.getElementById('news-summary'); if(!el)return;
  const inst=currentNewsInst; const d=riskScores[inst];
  if(d){ const stale=d.stale?` · ⏳STALE ${((Date.now()-d.lastScan)/3600000).toFixed(1)}h`:''; const ls=new Date(d.lastScan).toLocaleTimeString(); el.innerHTML=`<div>${biasEmoji(d.score)} <strong>${formatSymbol(currentSymbol)}</strong> Risk ${d.score}/100 ${biasText(d.score)}${stale}</div><div style="font-size:0.75rem;color:#94a3b8;">Last scan: ${ls}</div>`; }
  else el.innerHTML=`<div>No news for ${formatSymbol(currentSymbol)}</div>`;
}
async function loadNewsDetail(){
  const el=document.getElementById('news-detail-content'); if(!el)return;
  try{ const r=await(await fetch('/api/news/scan')).json(); riskScores=r.riskScores||{}; const d=riskScores[currentNewsInst];
    if(!d){ el.innerHTML='<p class="hint">No news data</p>'; return; }
    const stale=d.stale?' <span class="stale">STALE</span>':''; const ls=new Date(d.lastScan).toLocaleString();
    const heads=(d.headlines||[]).map(h=>`<div class="news-head"><a href="${h.link}" target="_blank">${h.title}</a><br><small>${h.pub}</small></div>`).join('');
    el.innerHTML=`<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">${formatSymbol(currentSymbol)}</span><span class="risk-badge">Risk ${d.score}/100 ${biasEmoji(d.score)} ${biasText(d.score)}</span></div><div class="data-item-details"><small>Last scan: ${ls}${stale}</small>${heads||'<br>no matched articles'}</div></div>`;
    updateNewsHeader();
  }catch(e){console.error(e);}
}

function setupStrategy(){
  const saveStrategy=async()=>{ const strat={ baseLot:parseFloat(document.getElementById('strat-base-lot').value), h1RSIFilter:document.getElementById('strat-h1rsi').checked, dynamicGrid:document.getElementById('strat-dynamic-grid').checked }; await fetch('/api/strategy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({strategy:strat})}); alert('Strategy saved.'); };
  const saveGrid=async()=>{ const symbol=document.getElementById('symbol-select').value||'.ND-'; const settings={ symbol, baseLot:parseFloat(document.getElementById('strat-base-lot-grid').value), equityMultiplier:parseFloat(document.getElementById('strat-equity-mult').value), gridMin:parseFloat(document.getElementById('strat-grid-min').value), gridMax:parseFloat(document.getElementById('strat-grid-max').value), lrWeeks:parseInt(document.getElementById('strat-lr-weeks').value), atrPct:parseFloat(document.getElementById('strat-atr-pct').value) }; await fetch('/api/grid-settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(settings)}); gridSettingsDirty=false; alert('Grid settings saved for '+symbol); loadGridTable(); };
  document.getElementById('strat-save').addEventListener('click',saveStrategy);
  document.getElementById('strat-save-grid').addEventListener('click',saveGrid);
  ['strat-base-lot-grid','strat-equity-mult','strat-grid-min','strat-grid-max','strat-lr-weeks','strat-atr-pct'].forEach(id=>{ const el=document.getElementById(id); if(el) el.addEventListener('input',()=>{ gridSettingsDirty=true; }); });
}
async function loadLR(){
  try{ const d=await(await fetch('/api/lr?accountId='+currentAccountId)).json(); const el=document.getElementById('lr-display'); if(!el)return; if(!d||!Object.keys(d).length){el.textContent='LR: no data';return;} el.innerHTML=Object.entries(d).map(([s,v])=>`<div>${formatSymbol(s)}: LR=${v.lr} (ATH ${v.ath} / ATL ${v.atl}, ${v.weeks}w)</div>`).join(''); }catch(e){console.error(e);}
}
async function loadGridTable(){
  try{
    const symbol=document.getElementById('symbol-select').value||'.ND-';
    const d=await(await fetch('/api/grid-config?accountId='+currentAccountId+'&symbol='+symbol+'&t='+Date.now())).json();
    const sl=document.getElementById('grid-symbol-label'); if(sl) sl.textContent=`(${d.symbol})`;
    // Only overwrite inputs when NOT dirty (user hasn't edited)
    if(!gridSettingsDirty){
      if(d.baseLot!==undefined) document.getElementById('strat-base-lot-grid').value=d.baseLot;
      if(d.equityMultiplier!==undefined) document.getElementById('strat-equity-mult').value=d.equityMultiplier;
      if(d.gridMin!==undefined) document.getElementById('strat-grid-min').value=d.gridMin;
      if(d.gridMax!==undefined) document.getElementById('strat-grid-max').value=d.gridMax;
      if(d.lrWeeks!==undefined) document.getElementById('strat-lr-weeks').value=d.lrWeeks;
      if(d.atrPct!==undefined) document.getElementById('strat-atr-pct').value=d.atrPct;
    }
    const el=document.getElementById('grid-table'); if(!el)return;
    if(!d||!d.grids||!d.grids.length){ el.innerHTML='<p class="hint">No grid config</p>'; return; }
    el.innerHTML=`<div style="font-size:0.85rem;color:var(--accent);margin-bottom:0.5rem;">Risk ${d.riskScore||50}/100 · Grids ${d.numGrids||d.grids.length} · Max Pos ${d.maxPositions||'N/A'}</div><table class="grid-tbl"><tr><th>Grid</th><th>Min</th><th>Max</th><th>Current</th></tr>${d.grids.map(g=>`<tr><td>${g.level}</td><td>${g.min||0}</td><td>${g.max||0}</td><td><strong>${g.final||0}</strong></td></tr>`).join('')}</table>`;
  }catch(e){console.error(e);}
}

async function loadGates(){
  try{
    const r=await(await fetch('/api/gates?accountId='+currentAccountId)).json();
    if(!r.connected) return;
    document.getElementById('detail-balance').textContent=formatCurrency(r.balance);
    document.getElementById('detail-equity').textContent=formatCurrency(r.equity);
    document.getElementById('detail-free-margin').textContent=formatCurrency((r.equity||0)-(r.margin||0));
    document.getElementById('detail-margin').textContent=formatCurrency(r.margin);
    const mlEl=document.getElementById('detail-margin-level'); mlEl.textContent=formatPercent(r.marginLevel); mlEl.className='num '+getMarginLevelClass(r.marginLevel);
    document.getElementById('detail-trades').textContent=(r.positionCount||0)+'+'+(r.orderCount||0);
    // Risk score removed from Account Detail (redundant with header)
    fetch('/api/ea-versions').then(x=>x.json()).then(versions=>{ const ver=versions[currentAccountId]||'unknown'; const e=document.getElementById('ea-version-display'); if(e) e.textContent='[EA v'+ver+']'; }).catch(()=>{});
  }catch(e){console.error(e);}
}
function pollSuggestion(){ fetch('/api/suggestion/latest').then(r=>r.json()).then(s=>{ const b=document.getElementById('suggestion-banner'); if(s){currentSuggestion=s;document.getElementById('suggestion-text').textContent=s.text;b.hidden=false;} else {b.hidden=true;currentSuggestion=null;} }).catch(()=>{}); }
async function pollAlerts(){
  try{ const list=await(await fetch('/api/alerts')).json(); const banner=document.getElementById('alert-banner'); const pending=list.filter(a=>a.status==='PENDING');
    if(pending.length){ currentAlert=pending[0]; document.getElementById('alert-type-badge').textContent='⚡ '+(currentAlert.type||'AI').toUpperCase(); document.getElementById('alert-instrument').textContent=currentAlert.instrument?formatSymbol(currentAlert.instrument):''; document.getElementById('alert-risk').textContent=currentAlert.riskScore!==undefined?'Risk '+currentAlert.riskScore:''; document.getElementById('alert-text').textContent=currentAlert.message||''; banner.hidden=false; }
    else { banner.hidden=true; currentAlert=null; }
  }catch(e){console.error(e);}
}
window.executeAlert=function(){ if(!currentAlert)return; fetch('/api/alert/'+currentAlert.id+'/execute',{method:'POST'}).then(()=>{document.getElementById('alert-banner').hidden=true;currentAlert=null;}); };
window.dismissAlert=function(){ if(!currentAlert)return; fetch('/api/alert/'+currentAlert.id+'/dismiss',{method:'POST'}).then(()=>{document.getElementById('alert-banner').hidden=true;currentAlert=null;}); };
window.executeSuggestion=function(){ if(!currentSuggestion)return; if(!currentAccountTradeable){alert('monitoring-only');return;} fetch('/api/suggestion/'+currentSuggestion.id+'/execute',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accountId:currentAccountId})}).then(()=>{document.getElementById('suggestion-banner').hidden=true;currentSuggestion=null;}); };
window.dismissSuggestion=function(){ if(!currentSuggestion)return; fetch('/api/suggestion/'+currentSuggestion.id+'/dismiss',{method:'POST'}).then(()=>{document.getElementById('suggestion-banner').hidden=true;currentSuggestion=null;}); };

function setupDrawing(){
  chart.subscribeClick(param=>{ if(!isDrawing&&window.innerWidth<=768){document.getElementById('sidebar').classList.remove('open');document.getElementById('sidebar-backdrop').classList.remove('active');return;} if(!isDrawing||!param.point)return; const logical=chart.timeScale().coordinateToLogical(param.point.x); if(logical==null)return; const idx=Math.round(logical); if(idx<0||!candleData.length)return; const price=candleSeries.coordinateToPrice(param.point.y); if(price==null)return; let time,value; if(idx<candleData.length){const c=candleData[idx];time=c.time;value=snapPrice(c,price,drawMode);} else {time=candleData[0].time+idx*barInterval;value=price;} const pt={time,value}; if(drawMode==='high'){userHighPoints.push(pt);userHighPoints.sort((a,b)=>a.time-b.time);updateTrendSeries('high');} else if(drawMode==='low'){userLowPoints.push(pt);userLowPoints.sort((a,b)=>a.time-b.time);updateTrendSeries('low');} });
  document.getElementById('btn-draw-high').addEventListener('click',()=>{isDrawing=true;drawMode='high';document.getElementById('btn-draw-high').classList.add('active');document.getElementById('btn-draw-low').classList.remove('active');document.getElementById('btn-stop-draw').classList.remove('inactive');setDrawStatus('Drawing HIGH Trend');});
  document.getElementById('btn-draw-low').addEventListener('click',()=>{isDrawing=true;drawMode='low';document.getElementById('btn-draw-low').classList.add('active');document.getElementById('btn-draw-high').classList.remove('active');document.getElementById('btn-stop-draw').classList.remove('inactive');setDrawStatus('Drawing LOW Trend');});
  document.getElementById('btn-stop-draw').addEventListener('click',()=>{isDrawing=false;drawMode=null;document.getElementById('btn-draw-high').classList.remove('active');document.getElementById('btn-draw-low').classList.remove('active');document.getElementById('btn-stop-draw').classList.add('inactive');setDrawStatus('Inactive');});
  document.getElementById('btn-clear-high').addEventListener('click',()=>{userHighPoints=[];highTrendSeries.setData([]);});
  document.getElementById('btn-clear-low').addEventListener('click',()=>{userLowPoints=[];lowTrendSeries.setData([]);});
}
function updateTrendSeries(type){ const points=type==='high'?userHighPoints:userLowPoints; const series=type==='high'?highTrendSeries:lowTrendSeries; const color=type==='high'?colors.highTrend:colors.lowTrend; if(!points.length){series.setData([]);return;} series.applyOptions({color}); series.setData(getSplinePoints(points)); }

function updateOrderButton(){ const b=document.getElementById('place-order'); if(b){ b.disabled=!currentAccountTradeable; b.style.opacity=currentAccountTradeable?'1':'0.5'; b.style.cursor=currentAccountTradeable?'pointer':'not-allowed'; } }
function openBalanceSlider(){ const modal=document.getElementById('balance-slider-modal'); modal.style.display='flex'; const slider=document.getElementById('balance-slider'); slider.value=0; updateSliderValues(0); }
function closeBalanceSlider(){ document.getElementById('balance-slider-modal').style.display='none'; loadGates(); }
function updateSliderValues(val){ const bal=parseFloat(document.getElementById('detail-balance').textContent.replace(/[^0-9.-]/g,''))||0; const margin=parseFloat(document.getElementById('detail-margin').textContent.replace(/[^0-9.-]/g,''))||0; const trade=val; const equity=bal+trade; const freeMargin=equity-margin; const ml=margin>0?(freeMargin/margin*100):0; document.getElementById('detail-trade').textContent=(trade>=0?'+':'')+trade.toFixed(2); document.getElementById('detail-equity').textContent=formatCurrency(equity); document.getElementById('detail-free-margin').textContent=formatCurrency(freeMargin); const mlEl=document.getElementById('detail-margin-level'); mlEl.textContent=formatPercent(ml); mlEl.className='num '+getMarginLevelClass(ml); }
document.getElementById('balance-slider').addEventListener('input',e=>updateSliderValues(parseFloat(e.target.value)));
function wireUI(){
  const bl=document.getElementById('buy-limit'), tp=document.getElementById('take-profit');
  if(bl) bl.addEventListener('input',e=>{const v=parseFloat(e.target.value); if(!isNaN(v)){blPrice=v; if(blLine)blLine.applyOptions({price:v});} calculateTargetProfit();});
  if(tp) tp.addEventListener('input',e=>{const v=parseFloat(e.target.value); if(!isNaN(v)){tpPrice=v; if(tpLine)tpLine.applyOptions({price:v});} calculateTargetProfit();});
  document.getElementById('reset-lines').addEventListener('click',()=>{ drawSupportResistance(); blPrice=suggestedBL; tpPrice=suggestedTP; if(blLine)blLine.applyOptions({price:suggestedBL}); if(tpLine)tpLine.applyOptions({price:suggestedTP}); document.getElementById('buy-limit').value=suggestedBL.toFixed(2); document.getElementById('take-profit').value=suggestedTP.toFixed(2); calculateTargetProfit(); });
  document.getElementById('color-buy-limit').addEventListener('input',e=>{colors.buyLimit=e.target.value; if(blLine)blLine.applyOptions({color:e.target.value});});
  document.getElementById('color-tp').addEventListener('input',e=>{colors.tp=e.target.value; if(tpLine)tpLine.applyOptions({color:e.target.value});});
  document.getElementById('color-support').addEventListener('input',e=>{colors.support=e.target.value; for(const l of srLines){try{if(l._options&&l._options.title&&l._options.title.startsWith('S'))l.applyOptions({color:e.target.value});}catch(e){}}});
  document.getElementById('color-resistance').addEventListener('input',e=>{colors.resistance=e.target.value; for(const l of srLines){try{if(l._options&&l._options.title&&l._options.title.startsWith('R'))l.applyOptions({color:e.target.value});}catch(e){}}});
  document.getElementById('color-focus-entry').addEventListener('input',e=>{colors.focusEntry=e.target.value; if(focusEntrySeries)focusEntrySeries.applyOptions({color:e.target.value});});
  document.getElementById('color-focus-tp').addEventListener('input',e=>{colors.focusTp=e.target.value; if(focusTpSeries)focusTpSeries.applyOptions({color:e.target.value});});
  document.getElementById('color-high-trend').addEventListener('input',e=>{colors.highTrend=e.target.value; if(userHighPoints.length)updateTrendSeries('high');});
  document.getElementById('color-low-trend').addEventListener('input',e=>{colors.lowTrend=e.target.value; if(userLowPoints.length)updateTrendSeries('low');});
  document.getElementById('account-id-select').addEventListener('change',async()=>{ currentAccountId=document.getElementById('account-id-select').value; localStorage.setItem('lastAccountId',currentAccountId); const sel=document.getElementById('account-id-select'); const opt=sel.options[sel.selectedIndex]; currentAccountTradeable=opt&&!opt.textContent.includes('🔒'); updateTradeableUI(); updateToggleButton(); await loadSymbols(); initialLoad=true; chartKey=''; userZoomed=false; await loadCandles(); await loadPositions(); await loadOrders(); await loadGates(); await loadGridTable(); await loadLR(); await loadNewsConfig(); });
  document.getElementById('symbol-select').addEventListener('change',e=>applySymbolChange(e.target.value));
  const fl=document.getElementById('float-symbol-select'); if(fl) fl.addEventListener('change',e=>applySymbolChange(e.target.value));
  const ft=document.getElementById('float-tf-select'); if(ft){ ft.value=currentTF; ft.addEventListener('change',()=>{ currentTF=ft.value; localStorage.setItem('lastTF',currentTF); initialLoad=true; chartKey=''; userZoomed=false; loadCandles(); }); }
  const rf=document.getElementById('float-refresh'); if(rf) rf.addEventListener('click',()=>{ window._forceRefresh=true; window._autoRefreshed=false; loadCandles(); });
  const rz=document.getElementById('reset-zoom'); if(rz) rz.addEventListener('click',()=>{ userZoomed=false; chart.timeScale().fitContent(); });
  document.getElementById('tf-select').addEventListener('change',()=>{ currentTF=document.getElementById('tf-select').value; localStorage.setItem('lastTF',currentTF); initialLoad=true; chartKey=''; userZoomed=false; loadCandles(); });
  document.getElementById('place-order').addEventListener('click',placeOrder);
}

function calculateTargetProfit(){
  const bl=parseFloat(document.getElementById('buy-limit').value)||0; const tp=parseFloat(document.getElementById('take-profit').value)||0; const lots=parseFloat(document.getElementById('lot-size').value)||0.01;
  const isGold=currentSymbol.includes('XAU'); const perPointPerLot=isGold?100:10; const profit=(tp-bl)*lots*perPointPerLot;
  document.getElementById('target-profit').value=profit.toFixed(2);
}

function sanitizeCandles(arr){
  if(!Array.isArray(arr)) return {clean:[],corrupt:true};
  let prev=-Infinity; const clean=[]; let bad=0;
  for(const c of arr){
    const t=c.time;
    if(!isFinite(t)||t<=0){ bad++; continue; }
    if(t<=prev){ bad++; continue; }
    prev=t; clean.push(c);
  }
  const corrupt = arr.length>10 && clean.length < arr.length*0.5;
  return {clean,corrupt};
}
function applySymbolChange(value){
  currentSymbol=value; localStorage.setItem('lastSymbol',value); currentNewsInst=getSymbolInstrument(value);
  const ss=document.getElementById('symbol-select'); if(ss) ss.value=value;
  const fl=document.getElementById('float-symbol-select'); if(fl) fl.value=value;
  const ft=document.getElementById('float-tf-select'); if(ft) ft.value=currentTF;
  document.getElementById('news-current-symbol').textContent='('+formatSymbol(value)+')'; updateNewsDetailTitle();
  initialLoad=true; chartKey=''; userZoomed=false; gridSettingsDirty=false; window._autoRefreshed=false;
  loadCandles(); loadNewsConfig(); loadNewsDetail(); loadGridTable();
}
async function loadCandles(){
  const symbol=document.getElementById('symbol-select').value; const tf=document.getElementById('tf-select').value;
  currentSymbol=symbol; currentTF=tf; const mySeq=++loadSeq;
  try{
    const refresh = window._forceRefresh?1:0; window._forceRefresh=false;
    const url='/api/candles?symbol='+encodeURIComponent(symbol)+'&tf='+tf+'&accountId='+currentAccountId+(refresh?'&refresh=1':'');
    const data=await(await fetch(url)).json(); if(mySeq!==loadSeq)return;
    serverOffset=data.serverOffset||0;
    const {clean,corrupt}=sanitizeCandles((data.candles||[]).map(c=>({time:c.time-serverOffset,open:c.open,high:c.high,low:c.low,close:c.close})));
    const hasData=clean.length>0 && !corrupt;
    if(!hasData){
      candleSeries.setData([]);
      if(blLine){candleSeries.removePriceLine(blLine);blLine=null;} if(tpLine){candleSeries.removePriceLine(tpLine);tpLine=null;}
      for(const l of srLines){try{candleSeries.removePriceLine(l);}catch(e){}} srLines=[];
      clearFocusLines(); chartKey='';
      setStatus(corrupt?('\u26a0\ufe0f '+formatSymbol(symbol)+' '+tf+' history loading - click \u21bb'):'No data for '+tf+' - click \u21bb',true);
      if(!window._autoRefreshed){ window._autoRefreshed=true; setTimeout(()=>{ window._forceRefresh=true; loadCandles(); },1500); }
      return;
    }
    window._autoRefreshed=false;
    candleData=clean;
    if(candleData.length>=2) barInterval=candleData[1].time-candleData[0].time;
    const newKey=symbol+'|'+tf+'|'+currentAccountId;
    if(newKey!==chartKey){
      chartKey=newKey;
      if(blLine){candleSeries.removePriceLine(blLine);blLine=null;} if(tpLine){candleSeries.removePriceLine(tpLine);tpLine=null;}
      for(const l of srLines){try{candleSeries.removePriceLine(l);}catch(e){}} srLines=[];
      candleSeries.setData([]);
      candleSeries.setData(candleData);
      blLine=candleSeries.createPriceLine({price:suggestedBL||candleData[candleData.length-1].close,color:colors.buyLimit,lineWidth:2,lineStyle:LightweightCharts.LineStyle.Solid,axisLabelVisible:true,title:'Buy-Limit'});
      tpLine=candleSeries.createPriceLine({price:suggestedTP||candleData[candleData.length-1].close,color:colors.tp,lineWidth:2,lineStyle:LightweightCharts.LineStyle.Dashed,axisLabelVisible:true,title:'Take Profit'});
      drawSupportResistance(); renderPatterns(detectPatterns(candleData));
      if(initialLoad){ setTimeout(()=>{ chart.timeScale().fitContent(); },80); initialLoad=false; }
      if(chartMode==='focus'&&focusPosition){ applyFocusLines(); }
      calculateTargetProfit();
    } else {
      // Live update: only update last candle, NO line rebuild (prevents flicker)
      candleSeries.update(candleData[candleData.length-1]);
      if(blLine) blLine.applyOptions({price:blPrice});
      if(tpLine) tpLine.applyOptions({price:tpPrice});
    }
    setStatus('✅ Live MT4 candles ['+tf+']');
    document.getElementById('current-symbol').textContent='Account '+currentAccountId+' | ['+symbol+' '+tf+']';
  }catch(e){ if(mySeq===loadSeq){ setStatus('Candle load failed: '+e.message,true); console.error(e);} }
}
function clearFocusLines(){ if(focusEntrySeries){try{chart.removeSeries(focusEntrySeries);}catch(e){}focusEntrySeries=null;} if(focusTpSeries){try{chart.removeSeries(focusTpSeries);}catch(e){}focusTpSeries=null;} }
function applyFocusLines(){
  if(!focusPosition||!candleData.length) return;
  if(String(focusPosition.ticket)===String(lastFocusTicket)&&focusEntrySeries) return;
  lastFocusTicket=focusPosition.ticket;
  clearFocusLines();
  const openT=focusPosition.openTime-serverOffset;
  const startT=Math.max(openT,candleData[0].time);
  const eData=[],tData=[];
  for(const c of candleData){ if(c.time>=startT){ eData.push({time:c.time,value:focusPosition.openPrice}); tData.push({time:c.time,value:focusPosition.tp}); } }
  if(!eData.length) return;
  focusEntrySeries=chart.addLineSeries({color:colors.focusEntry,lineWidth:2,lineStyle:LightweightCharts.LineStyle.Solid,crosshairMarkerVisible:false,title:'Entry',lastValueVisible:false});
  focusTpSeries=chart.addLineSeries({color:colors.focusTp,lineWidth:2,lineStyle:LightweightCharts.LineStyle.Solid,crosshairMarkerVisible:false,title:'TP',lastValueVisible:false});
  focusEntrySeries.setData(eData); focusTpSeries.setData(tData);
  const idx=candleData.findIndex(c=>c.time>=startT);
  if(idx>=0){ userZoomed=true; chart.timeScale().setVisibleLogicalRange({from:Math.max(0,idx-20),to:Math.min(candleData.length,idx+80)}); }
}
async function loadPositions(){ try{ const positions=await(await fetch('/api/positions?accountId='+currentAccountId)).json(); renderPositionsTable(positions); window._positions=positions; }catch(e){console.error(e);} }
async function loadOrders(){ try{ const orders=await(await fetch('/api/orders?accountId='+currentAccountId)).json(); renderOrdersTable(orders); window._orders=orders; }catch(e){console.error(e);} }
function sortData(data,col,dir){ if(!col)return data; return [...data].sort((a,b)=>{ let va=a[col],vb=b[col]; if(typeof va==='number'&&typeof vb==='number') return dir==='asc'?va-vb:vb-va; va=String(va||'');vb=String(vb||''); return dir==='asc'?va.localeCompare(vb):vb.localeCompare(va); }); }
function renderPositionsTable(positions){ const el=document.getElementById('positions-table'); if(!el)return; if(!positions.length){el.innerHTML='<p class="hint">No positions</p>';return;} const sorted=sortData(positions,sortState.positions.col,sortState.positions.dir); const si=c=>sortState.positions.col===c?(sortState.positions.dir==='asc'?' ▲':' ▼'):''; el.innerHTML=`<table class="pos-tbl"><thead><tr><th>#</th><th onclick="sortPositions('ticket')">Ticket${si('ticket')}</th><th onclick="sortPositions('symbol')">Symbol${si('symbol')}</th><th onclick="sortPositions('openTime')">Open Time${si('openTime')}</th><th onclick="sortPositions('openPrice')">Entry${si('openPrice')}</th><th onclick="sortPositions('tp')">TP${si('tp')}</th><th onclick="sortPositions('sl')">SL${si('sl')}</th><th onclick="sortPositions('current')">Current${si('current')}</th><th onclick="sortPositions('profit')">Floating $${si('profit')}</th><th>Action</th></tr></thead><tbody>${sorted.map((p,i)=>`<tr><td>${i+1}</td><td>${p.ticket}</td><td>${p.symbol}</td><td>${formatTime(p.openTime)}</td><td>${p.openPrice}</td><td>${p.tp}</td><td>${p.sl}</td><td>${p.current}</td><td class="${p.profit>=0?'positive':'negative'}">${p.profit>=0?'+':''}${p.profit.toFixed(2)}</td><td><button class="btn-focus" onclick="focusTrade(${p.ticket})">Focus</button></td></tr>`).join('')}</tbody></table>`; }
function renderOrdersTable(orders){ const el=document.getElementById('orders-table'); if(!el)return; if(!orders.length){el.innerHTML='<p class="hint">No pending orders</p>';return;} const sorted=sortData(orders,sortState.orders.col,sortState.orders.dir); const si=c=>sortState.orders.col===c?(sortState.orders.dir==='asc'?' ▲':' ▼'):''; el.innerHTML=`<table class="pos-tbl"><thead><tr><th>#</th><th onclick="sortOrders('ticket')">Ticket${si('ticket')}</th><th onclick="sortOrders('symbol')">Symbol${si('symbol')}</th><th onclick="sortOrders('type')">Type${si('type')}</th><th onclick="sortOrders('openTime')">Open Time${si('openTime')}</th><th onclick="sortOrders('price')">Price${si('price')}</th><th onclick="sortOrders('tp')">TP${si('tp')}</th><th onclick="sortOrders('sl')">SL${si('sl')}</th><th>Action</th></tr></thead><tbody>${sorted.map((o,i)=>`<tr><td>${i+1}</td><td>${o.ticket}</td><td>${o.symbol}</td><td>${o.type}</td><td>${formatTime(o.openTime)}</td><td>${o.price}</td><td>${o.tp}</td><td>${o.sl}</td><td><button class="btn-focus" onclick="focusTrade(${o.ticket})">Focus</button></td></tr>`).join('')}</tbody></table>`; }
window.sortPositions=function(col){ sortState.positions.dir=sortState.positions.col===col&&sortState.positions.dir==='asc'?'desc':'asc'; sortState.positions.col=col; renderPositionsTable(window._positions||[]); };
window.sortOrders=function(col){ sortState.orders.dir=sortState.orders.col===col&&sortState.orders.dir==='asc'?'desc':'asc'; sortState.orders.col=col; renderOrdersTable(window._orders||[]); };
window.focusTrade=function(ticket){
  setMode('focus'); const all=[...(window._positions||[]),...(window._orders||[])]; const p=all.find(x=>String(x.ticket)===String(ticket));
  if(p){ focusPosition=p;
    if(p.symbol!==currentSymbol){ currentSymbol=p.symbol; document.getElementById('symbol-select').value=p.symbol; localStorage.setItem('lastSymbol',p.symbol); currentNewsInst=getSymbolInstrument(p.symbol); document.getElementById('news-current-symbol').textContent=`(${formatSymbol(p.symbol)})`; updateNewsDetailTitle(); chartKey=''; initialLoad=true; userZoomed=false; gridSettingsDirty=false; loadNewsConfig(); loadNewsDetail(); loadGridTable(); }
    loadCandles().then(()=>{ if(chartMode==='focus') applyFocusLines(); });
    setStatus('Focus Mode: Trade #'+ticket,false);
  }
};
async function placeOrder(){ if(!currentAccountTradeable){alert('monitoring-only');return;} const symbol=document.getElementById('symbol-select').value; const bl=parseFloat(document.getElementById('buy-limit').value); const tp=parseFloat(document.getElementById('take-profit').value); const lots=parseFloat(document.getElementById('lot-size').value); if(confirm('Place BUY LIMIT on '+symbol+' at '+bl+' TP '+tp+' '+lots+' lots?')){ await fetch('/api/commands',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accountId:currentAccountId,action:'OPEN',symbol,type:'BUY',lots,sl:0,tp})}); document.getElementById('lot-size').value=0.01; alert('Order queued.'); } }
window.addEventListener('resize',()=>chart&&chart.applyOptions({width:document.getElementById('chart').clientWidth,height:document.getElementById('chart').clientHeight}));
init();
