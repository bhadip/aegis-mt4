const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const VERSION = fs.readFileSync(path.join(__dirname, '..', 'VERSION'), 'utf8').trim();
const PORT = process.env.PORT || 8765;
const DATA_DIR = path.join(__dirname, 'data');
const EA_DIR = path.join(__dirname, 'ea_files');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(EA_DIR)) fs.mkdirSync(EA_DIR, { recursive: true });

const app = express();
app.use(express.json({ limit: '2mb' }));

app.use((err, req, res, next) => {
  if (req.path.startsWith('/api/')) {
    console.error('[API ERROR]', req.path, err.message);
    res.status(500).json({ error: err.message });
  } else { next(err); }
});

const commandQueues = new Map();
const suggestions = [];
let modeState = { mode: 'semi', strategy: { name: 'default', baseLot: 0.01, equityMultiplier: 2500, athThreshold: 0.15, h1RSIFilter: true, minH1RSI: 30, basketClose: false, dynamicGrid: true, gridMin: 50, gridMax: 300, gridStepPct: 25, tpMin: 10, tpMax: 100, tier1Mult: 0.60, tpStep: 0.20, tpMaxMult: 1.40, engineRunning: false } };
let newsConfig = { enabled: true, scheduleMin: 15, telegramAlert: false, impactThreshold: 'high', keywords: ['CPI','FOMC','NFP','rate','inflation'], feeds: { '.ND-': ['https://www.investing.com/rss/news_285.rss'], 'XAUUSD': ['https://www.investing.com/rss/news_301.rss'] } };
let accountConfig = { accounts: {} };
let marginAlertState = {};
let eaVersions = {}; // Track margin alert state per account

try { modeState = Object.assign(modeState, JSON.parse(fs.readFileSync(path.join(DATA_DIR,'mode.json'),'utf8'))); } catch(_){}
try { newsConfig = Object.assign(newsConfig, JSON.parse(fs.readFileSync(path.join(DATA_DIR,'news.json'),'utf8'))); } catch(_){}
try { accountConfig = Object.assign(accountConfig, JSON.parse(fs.readFileSync(path.join(DATA_DIR,'accounts.json'),'utf8'))); } catch(_){}
try { marginAlertState = JSON.parse(fs.readFileSync(path.join(DATA_DIR,'margin_alerts.json'),'utf8')); } catch(_){}
function saveJson(name, obj){ try { fs.writeFileSync(path.join(DATA_DIR,name), JSON.stringify(obj)); } catch(e){} }

function getSubdirs(){ try { return fs.readdirSync(EA_DIR).filter(f=>fs.statSync(path.join(EA_DIR,f)).isDirectory()); } catch(e){ return []; } }
function listFilesIn(subdir){ try { return fs.readdirSync(path.join(EA_DIR,subdir)).filter(f=>f.endsWith('.json')); } catch(e){ return []; } }
function fileAgeIn(subdir, name){ try { const p=path.join(EA_DIR,subdir,name); if(!fs.existsSync(p)) return Infinity; return Date.now()-fs.statSync(p).mtimeMs; } catch(e){ return Infinity; } }
function readJsonIn(subdir, name){ try { const p=path.join(EA_DIR,subdir,name); if(!fs.existsSync(p)) return null; return JSON.parse(fs.readFileSync(p,'utf8')); } catch(e){ return null; } }
function atomicWriteIn(subdir, name, obj){ try { const tmp=path.join(EA_DIR,subdir,name+'.tmp'); fs.writeFileSync(tmp, JSON.stringify(obj)); fs.renameSync(tmp, path.join(EA_DIR,subdir,name)); } catch(e){ console.error('atomicWrite', e.message); } }

function cleanupLegacy(){
  for(const subdir of getSubdirs()){
    for(const f of listFilesIn(subdir)){
      if(!/^\d+_/.test(f) && !f.startsWith('command_') && !f.startsWith('candlereq_') && !f.startsWith('command_result_') && !f.startsWith('distances_')){
        try { fs.unlinkSync(path.join(EA_DIR,subdir,f)); } catch(e){}
      }
    }
  }
}
cleanupLegacy();

const FRIENDLY_NAMES = { default: 'Default', uat: 'UAT', ct: 'CT', fct: 'FCT', pct: 'PCT' };

function getInstanceForAccount(acct){
  if(accountConfig.accounts[acct] && accountConfig.accounts[acct].instance) return accountConfig.accounts[acct].instance;
  for(const subdir of getSubdirs()){
    for(const f of listFilesIn(subdir)){
      if(f === 'state_'+acct+'.json' || f.startsWith('candles_'+acct+'_')) return subdir;
    }
  }
  return null;
}

function discoverAccounts(){
  let configChanged = false;
  const out = new Map();
  const STALE_MS = 5 * 60 * 1000;
  for(const subdir of getSubdirs()){
    for(const f of listFilesIn(subdir)){
      const m = f.match(/^state_(\d+)\.json$/);
      if(m && fileAgeIn(subdir, f) < STALE_MS) {
        const acct = m[1];
        const friendly = FRIENDLY_NAMES[subdir] || (subdir.charAt(0).toUpperCase() + subdir.slice(1));
        if(!accountConfig.accounts[acct]) {
          accountConfig.accounts[acct] = { name: friendly, tradeable: true, instance: subdir, engineRunning: false };
          configChanged = true;
        } else {
          if(!accountConfig.accounts[acct].name || accountConfig.accounts[acct].name === acct) {
             accountConfig.accounts[acct].name = friendly;
             configChanged = true;
          }
          accountConfig.accounts[acct].instance = subdir;
        }
        out.set(acct, { connected: true, instance: subdir });
      }
    }
  }
  if(configChanged) saveJson('accounts.json', accountConfig);
  // Read EA version files
  for(const [acct, info] of out){
    if(info.connected){
      const vFile = readJsonIn(info.instance, 'version_'+acct+'.json');
      if(vFile && vFile.version) eaVersions[acct] = vFile.version;
    }
  }
  for(const [acct, cfg] of Object.entries(accountConfig.accounts||{})){
    if(!out.has(acct)) out.set(acct, { connected: false, instance: cfg.instance || getInstanceForAccount(acct) });
  }
  return out;
}

function symbolsFor(acct){
  const syms = new Set();
  const STALE_MS = 60 * 1000;
  const subdir = getInstanceForAccount(acct);
  if(!subdir) return [];
  for(const f of listFilesIn(subdir)){
    if(fileAgeIn(subdir, f) > STALE_MS) continue;
    const m = f.match(new RegExp('^candles_'+acct+'_(.+)_[A-Z0-9]+\\.json$'));
    if(m) syms.add(m[1]);
    const p = f.match(new RegExp('^positions_'+acct+'_(.+)\\.json$'));
    if(p) syms.add(p[1]);
  }
  return Array.from(syms);
}

function serverOffset(acct){
  const subdir = getInstanceForAccount(acct);
  if(!subdir) return 0;
  const st = readJsonIn(subdir, 'state_'+acct+'.json');
  return (st && typeof st.serverOffset==='number') ? st.serverOffset : 0;
}

function pumpCommands(){
  const accounts = discoverAccounts();
  for(const [acct, info] of accounts){
    if(!info.connected) continue;
    const subdir = getInstanceForAccount(acct);
    if(!subdir) continue;
    const cfg = accountConfig.accounts[acct] || {};
    if(cfg.tradeable === false) continue;
    const q = commandQueues.get(acct); if(!q || !q.length) continue;
    const fname = 'command_'+acct+'.json';
    if(fs.existsSync(path.join(EA_DIR, subdir, fname))) continue;
    atomicWriteIn(subdir, fname, q.shift());
  }
}
setInterval(pumpCommands, 500);

// Telegram margin alerts
function checkMarginAlerts(){
  if(!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) return;
  const accounts = discoverAccounts();
  for(const [acct, info] of accounts){
    if(!info.connected) continue;
    const subdir = getInstanceForAccount(acct);
    if(!subdir) continue;
    const st = readJsonIn(subdir, 'state_'+acct+'.json');
    if(!st) continue;
    const ml = st.marginLevel || 0;
    const cfg = accountConfig.accounts[acct] || {};
    if(cfg.tradeable === false) continue; // Only alert for tradeable accounts
    
    const lastAlert = marginAlertState[acct] || { level: 'safe', lastWarning: 0, lastDanger: 0 };
    
    if(ml <= 500){
      if(Date.now() - lastAlert.lastDanger > 5 * 60 * 1000) { // 5 min
        sendTelegram(`🚨 DANGER: Account ${acct} margin level ${ml.toFixed(1)}%`);
        lastAlert.lastDanger = Date.now();
        lastAlert.level = 'danger';
      }
    } else if(ml < 1000){
      if(lastAlert.level !== 'warning') {
        sendTelegram(`⚠️ WARNING: Account ${acct} margin level ${ml.toFixed(1)}%`);
        lastAlert.lastWarning = Date.now();
        lastAlert.level = 'warning';
      }
    } else {
      lastAlert.level = 'safe';
    }
    marginAlertState[acct] = lastAlert;
  }
  saveJson('margin_alerts.json', marginAlertState);
}
setInterval(checkMarginAlerts, 60000); // Check every minute

function sendTelegram(text){
  if(!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) return;
  fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({chat_id:process.env.TELEGRAM_CHAT_ID,text})
  }).catch(e=>console.error('Telegram send failed:', e.message));
}

app.get('/api/ea-versions', (req, res) => res.json(eaVersions));
app.get('/api/health', (req, res) => res.json({ status: 'ok', version: VERSION }));
app.get('/api/accounts', (req, res) => {
  const discovered = discoverAccounts();
  const out = [];
  for(const [acct, info] of discovered){
    const cfg = accountConfig.accounts[acct] || {};
    out.push({ id: acct, name: cfg.name || acct, tradeable: cfg.tradeable !== false, connected: info.connected, instance: info.instance, engineRunning: cfg.engineRunning || false, eaVersion: eaVersions[acct] || 'unknown' });
  }
  res.json(out);
});

app.post('/api/account-config', (req, res) => {
  const inc = (req.body && req.body.accounts) ? req.body.accounts : {};
  if (!accountConfig.accounts) accountConfig.accounts = {};
  for (const [k, v] of Object.entries(inc)) {
    const existing = accountConfig.accounts[k] || {};
    accountConfig.accounts[k] = Object.assign({}, existing, v);
    if(!accountConfig.accounts[k].instance) accountConfig.accounts[k].instance = getInstanceForAccount(k);
  }
  saveJson('accounts.json', accountConfig);
  res.json(accountConfig);
});

app.get('/api/symbols', (req, res) => { const {accountId}=req.query; res.json(accountId?symbolsFor(accountId):[]); });
app.get('/api/mode', (req, res) => res.json(modeState));
app.post('/api/mode', (req, res) => { modeState.mode=(req.body.mode==='auto')?'auto':'semi'; saveJson('mode.json', modeState); res.json(modeState); });
app.post('/api/strategy', (req, res) => { modeState.strategy=Object.assign({},modeState.strategy,req.body.strategy||{}); saveJson('mode.json', modeState); res.json(modeState); });

app.get('/api/news/config', (req, res) => res.json(newsConfig));
app.post('/api/news/config', (req, res) => { newsConfig=Object.assign({},newsConfig,req.body); saveJson('news.json', newsConfig); res.json(newsConfig); });

app.get('/api/ea-config', (req, res) => res.json(modeState.strategy));
app.post('/api/ea-config', (req, res) => { modeState.strategy=Object.assign({},modeState.strategy,req.body); saveJson('mode.json', modeState); res.json(modeState.strategy); });

async function scanInstrument(instrument){
  const feeds=(newsConfig.feeds&&newsConfig.feeds[instrument])||[]; const items=[];
  for(const url of feeds){ try { const ctrl=new AbortController(); const to=setTimeout(()=>ctrl.abort(),3000); const r=await fetch(url,{signal:ctrl.signal}); clearTimeout(to); const txt=await r.text(); const re=/<item>([\s\S]*?)<\/item>/g; let m;
    while((m=re.exec(txt))&&items.length<10){ const b=m[1]; const title=(b.match(/<title>([\s\S]*?)<\/title>/)||[,''])[1].replace(/<!\[CDATA\[|\]\]>/g,'').trim(); const matched=newsConfig.keywords.filter(k=>title.toLowerCase().includes(k.toLowerCase())); if(matched.length) items.push({title,source:url,time:(b.match(/<pubDate>([\s\S]*?)<\/pubDate>/)||[,''])[1].trim(),impact:'high',keywordsMatched:matched}); } } catch(e){} }
  return { instrument, status: items.length?'ok':(feeds.length?'offline':'no_feeds'), items };
}
app.get('/api/news/scan', async (req,res)=>{ if(!newsConfig.enabled) return res.json({enabled:false,scans:[]}); const [a,b]=await Promise.all([scanInstrument('.ND-'),scanInstrument('XAUUSD')]); res.json({enabled:true,scans:[a,b]}); });

function makeSuggestion(text, instrument){ const s={id:Date.now().toString(),text,instrument,ts:Date.now(),status:'PENDING'}; suggestions.unshift(s); if(suggestions.length>20)suggestions.pop(); if(process.env.TELEGRAM_BOT_TOKEN&&newsConfig.telegramAlert){ const kb={inline_keyboard:[[{text:'✅ Execute',callback_data:'EXEC:'+s.id},{text:'✋ Dismiss',callback_data:'LEAVE:'+s.id}]]}; fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:process.env.TELEGRAM_CHAT_ID,text:'🚨 Aegis suggestion ['+instrument+']\n'+text,reply_markup:kb})}).catch(()=>{}); } return s; }
app.get('/api/suggestion/latest', (req,res)=> res.json(suggestions.find(s=>s.status==='PENDING')||null));
app.post('/api/suggestion/:id/execute', (req,res)=>{
  const s=suggestions.find(x=>x.id===req.params.id); if(!s) return res.status(404).json({error:'not found'});
  const acct=req.body.accountId||'502563413';
  const subdir = getInstanceForAccount(acct);
  const cfg = accountConfig.accounts[acct] || {};
  if(!subdir || cfg.tradeable === false) return res.status(403).json({error:'Account is monitoring-only or not found'});
  const cmd={id:(Date.now()+1).toString(),accountId:acct,action:'OPEN',symbol:s.instrument,type:'BUY',lots:modeState.strategy.baseLot||0.01,sl:0,tp:0,status:'PENDING',createdAt:Date.now()};
  const q=commandQueues.get(acct)||[]; q.push(cmd); commandQueues.set(acct,q); pumpCommands(); s.status='EXECUTED'; res.json({status:'queued',command:cmd,suggestion:s});
});
app.post('/api/suggestion/:id/dismiss', (req,res)=>{ const s=suggestions.find(x=>x.id===req.params.id); if(!s) return res.status(404).json({error:'not found'}); s.status='DISMISSED'; res.json({status:'dismissed',suggestion:s}); });
app.get('/api/command/result', (req,res)=>{
  const {accountId}=req.query;
  const acct = accountId || '502563413';
  const subdir = getInstanceForAccount(acct);
  if(!subdir) return res.json(null);
  res.json(readJsonIn(subdir, 'command_result_'+acct+'.json'));
});

app.get('/api/commands', (req,res)=>{ const {accountId,lastId}=req.query; if(!accountId) return res.status(400).json({error:'accountId required'}); const q=commandQueues.get(accountId)||[]; res.json(q.find(c=>c.id>(lastId||'0'))||{}); });
app.post('/api/commands', (req,res)=>{
  const {accountId,action}=req.body; if(!accountId||!action) return res.status(400).json({error:'accountId and action required'});
  const subdir = getInstanceForAccount(accountId);
  const cfg = accountConfig.accounts[accountId] || {};
  if(!subdir || cfg.tradeable === false) return res.status(403).json({error:'Account is monitoring-only or not found'});
  const command={id:Date.now().toString(),...req.body,status:'PENDING',createdAt:Date.now()};
  const q=commandQueues.get(accountId)||[]; q.push(command); commandQueues.set(accountId,q); pumpCommands(); res.json({status:'queued',command});
});

app.get('/api/candles', (req,res)=>{
  const {symbol='.ND-', tf='H1', accountId='502563413'}=req.query;
  const subdir = getInstanceForAccount(accountId);
  if(!subdir) return res.json({symbol,tf,source:'none',serverOffset:0,candles:[]});
  const fname='candles_'+accountId+'_'+symbol+'_'+tf+'.json';
  const data=readJsonIn(subdir, fname);
  let candles=null;
  if(Array.isArray(data)) candles=data; else if(data&&Array.isArray(data.candles)) candles=data.candles;
  if(candles&&candles.length) return res.json({symbol,tf,source:fileAgeIn(subdir,fname)<60000?'mt4':'mt4-stale',serverOffset:serverOffset(accountId),candles});
  if(!fs.existsSync(path.join(EA_DIR,subdir,'candlereq_'+accountId+'.json'))) atomicWriteIn(subdir,'candlereq_'+accountId+'.json',{symbol,tf,count:300,id:Date.now().toString()});
  res.json({symbol,tf,source:'none',serverOffset:serverOffset(accountId),candles:[]});
});

function mergeFiles(prefix,acct){
  const subdir = getInstanceForAccount(acct); if(!subdir) return [];
  let out=[];
  for(const f of listFilesIn(subdir)){
    if(!f.startsWith(prefix+acct+'_')) continue;
    const j=readJsonIn(subdir, f); if(Array.isArray(j)) out=out.concat(j);
  }
  return out;
}
app.get('/api/positions', (req,res)=>{ const {accountId='502563413'}=req.query; res.json(mergeFiles('positions_',accountId)); });
app.get('/api/orders', (req,res)=>{ const {accountId='502563413'}=req.query; res.json(mergeFiles('orders_',accountId)); });
app.get('/api/distances', (req,res)=>{ const {accountId='502563413'}=req.query; res.json(mergeFiles('distances_',accountId)); });

app.get('/api/gates', (req,res)=>{
  const {accountId='502563413'}=req.query;
  const subdir = getInstanceForAccount(accountId);
  if(!subdir) return res.json({connected:false,gates:{}});
  const st=readJsonIn(subdir,'state_'+accountId+'.json');
  if(!st) return res.json({connected:false,gates:{}});
  const eq=st.equity||0, ml=st.marginLevel||0, open=st.openOrders||0;
  const strat = modeState.strategy;
  const maxLots=Math.floor(eq/(strat.equityMultiplier||2500))*0.01;
  let ms='safe'; if(ml<500)ms='danger'; else if(ml<1000)ms='warning'; else if(ml>=2000)ms='very-safe';
  const cfg = accountConfig.accounts[accountId] || {};
  res.json({connected:true,balance:st.balance,equity:eq,margin:st.margin,freeMargin:st.freeMargin,marginLevel:ml,openOrders:open,maxLots,marginStatus:ms,serverOffset:st.serverOffset||0,tradeable:cfg.tradeable!==false,engineRunning:cfg.engineRunning||false,gates:{systemActive:cfg.engineRunning||false,marginSafe:ml>=1000,exposureOK:true,h1TrendOK:true,athZoneOK:true,gridDistanceOK:true}});
});

app.post('/api/suggestion/demo', (req,res)=> res.json(makeSuggestion(req.body.text||'Demo suggestion', req.body.instrument||'.ND-')));
app.use(express.static(path.join(__dirname,'..','web')));

const server=http.createServer(app);
const wss=new WebSocket.Server({server});
wss.on('connection',()=>console.log('WS client connected'));

if(process.env.TELEGRAM_BOT_TOKEN){ let offset=0; (async function poll(){ while(true){ try{ const r=await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getUpdates?offset=${offset}&timeout=30`); const j=await r.json(); for(const u of (j.result||[])){ offset=u.update_id+1; const cb=u.callback_query; if(!cb)continue; const [act,id]=(cb.data||'').split(':'); if(act==='EXEC'){ const cmd={id:(Date.now()+1).toString(),accountId:'502563413',action:'OPEN',symbol:'.ND-',type:'BUY',lots:0.01,sl:0,tp:0,status:'PENDING',createdAt:Date.now()}; const q=commandQueues.get(cmd.accountId)||[]; q.push(cmd); commandQueues.set(cmd.accountId,q); pumpCommands(); } await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/answerCallbackQuery`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({callback_query_id:cb.id,text:act==='EXEC'?'Queued to MT4':'Dismissed'})}).catch(()=>{}); } } catch(e){ await new Promise(r=>setTimeout(r,5000)); } } })(); }
server.listen(PORT,()=>console.log(`Aegis MT4 Bridge v${VERSION} on :${PORT}`));
