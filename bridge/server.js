const express = require('express')
const auth=require('./auth');;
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
  if (req.path.startsWith('/api/')) { console.error('[API ERROR]', req.path, err.message); res.status(500).json({ error: err.message }); } else next(err);
});

const suggestions = [];
const alerts = [];
let modeState = { mode: 'ai_assist', strategy: { name: 'default', baseLot: 0.01, equityMultiplier: 2500, athThreshold: 0.15, h1RSIFilter: true, minH1RSI: 30, basketClose: false, dynamicGrid: true, gridMin: 60, gridMax: 170, tpMin: 10, tpMax: 100, tier1Mult: 0.60, tpStep: 0.20, tpMaxMult: 1.40, engineRunning: false, lrWeeks: 4, atrPct: 85 } };
let newsConfig = { enabled: true, telegramAlert: true, global: {event_telegram_alert_mins:15, event_dashboard_past_mins:120}, presets: {
  '.ND-': { activeKeywords: ['Tech','AI','Earnings','FOMC','Powell','Semiconductor'], inactiveKeywords: ['Apple','Cloud','Microsoft','Nvidia','Software'], activeFeeds: ['https://www.cnbc.com/id/100003114/device/rss/rss.html','https://www.investing.com/rss/news.rss'], inactiveFeeds: ['https://feeds.a.dj.com/rss/RSSMarketsMain.xml'], busyMin: 120, quietMin: 240, customKeywords: [], customFeeds: [] },
  'XAUUSD': { activeKeywords: ['Inflation','Fed','Interest Rates','DXY','Treasury Yields','Safe Haven','CPI','NFP'], inactiveKeywords: ['BRICS','Central Bank','Dollar Index','Geopolitics','Gold ETF','Mining','Oil','Silver'], activeFeeds: ['https://www.forexlive.com/feed/','https://www.investing.com/rss/commodities.rss'], inactiveFeeds: [], busyMin: 60, quietMin: 120, customKeywords: [], customFeeds: [] }
} };
let accountConfig = { accounts: {} };
let marginAlertState = {};
let eaVersions = {};
let riskScores = {};
let riskScoreHistory = {};
let gridConfigs = {};
let gridSettings = {};

try { const lm = JSON.parse(fs.readFileSync(path.join(DATA_DIR,'mode.json'),'utf8')); if(lm.mode) modeState.mode = lm.mode; if(lm.strategy) modeState.strategy = Object.assign({}, modeState.strategy, lm.strategy); } catch(_){}
try { newsConfig = Object.assign(newsConfig, JSON.parse(fs.readFileSync(path.join(DATA_DIR,'news.json'),'utf8'))); } catch(_){}
try { accountConfig = Object.assign(accountConfig, JSON.parse(fs.readFileSync(path.join(DATA_DIR,'accounts.json'),'utf8'))); } catch(_){}


try { marginAlertState = JSON.parse(fs.readFileSync(path.join(DATA_DIR,'margin_alerts.json'),'utf8')); } catch(_){}
try { gridSettings = JSON.parse(fs.readFileSync(path.join(DATA_DIR,'grid-settings.json'),'utf8')); } catch(_){}
try { const saved = JSON.parse(fs.readFileSync(path.join(DATA_DIR,'alerts.json'),'utf8')); if(Array.isArray(saved)) alerts.push(...saved); } catch(_){}
function saveJson(name, obj){ try { fs.writeFileSync(path.join(DATA_DIR,name), JSON.stringify(obj)); } catch(e){} }
function loadJson(name, def){ try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR,name),'utf8')); } catch(e){ return def; } }

function getSubdirs(){ try { return fs.readdirSync(EA_DIR).filter(f=>fs.statSync(path.join(EA_DIR,f)).isDirectory()); } catch(e){ return []; } }
function listFilesIn(subdir){ try { return fs.readdirSync(path.join(EA_DIR,subdir)).filter(f=>f.endsWith('.json')); } catch(e){ return []; } }
function fileAgeIn(subdir, name){ try { const p=path.join(EA_DIR,subdir,name); if(!fs.existsSync(p)) return Infinity; return Date.now()-fs.statSync(p).mtimeMs; } catch(e){ return Infinity; } }
function readJsonIn(subdir, name){ try { const p=path.join(EA_DIR,subdir,name); if(!fs.existsSync(p)) return null; return JSON.parse(fs.readFileSync(p,'utf8')); } catch(e){ return null; } }
function atomicWriteIn(subdir, name, obj){ try { const tmp=path.join(EA_DIR,subdir,name+'.tmp'); fs.writeFileSync(tmp, JSON.stringify(obj)); fs.renameSync(tmp, path.join(EA_DIR,subdir,name)); } catch(e){ console.error('atomicWrite', e.message); } }

// cleanupLegacy: NEVER delete version_/state_/candles_/positions_/orders_/distances_/lr_/grid_config_/risk_score_/strategy_/command_*
function cleanupLegacy(){
  const KEEP = /^(state_|candles_|positions_|orders_|distances_|lr_|grid_config_|risk_score_|strategy_|command_|candlereq_|version_)/;
  for(const subdir of getSubdirs()){
    for(const f of listFilesIn(subdir)){
      if(!KEEP.test(f) && !/^\d+_/.test(f)){
        try { fs.unlinkSync(path.join(EA_DIR,subdir,f)); } catch(e){}
      }
    }
  }
}
cleanupLegacy();

const FRIENDLY_NAMES = { default: 'Default', uat: 'UAT', ct: 'CT', fct: 'FCT', pct: 'PCT' };
function getInstanceForAccount(acct){
  for(const subdir of getSubdirs()){ if(fs.existsSync(path.join(EA_DIR,subdir,'state_'+acct+'.json'))) return subdir; }
  return null;
}
function discoverAccounts(){
  let configChanged = false; const out = new Map(); const STALE_MS = 5 * 60 * 1000;
  for(const subdir of getSubdirs()){
    for(const f of listFilesIn(subdir)){
      const m = f.match(/^state_(\d+)\.json$/);
      if(m && fileAgeIn(subdir, f) < STALE_MS){
        const acct = m[1]; const friendly = FRIENDLY_NAMES[subdir] || (subdir.charAt(0).toUpperCase() + subdir.slice(1));
        if(!accountConfig.accounts[acct]){ accountConfig.accounts[acct] = { tradeable: true, engineRunning: false }; configChanged = true; }
        if(accountConfig.accounts[acct].name !== friendly){ accountConfig.accounts[acct].name = friendly; configChanged = true; }
        if(accountConfig.accounts[acct].instance !== subdir){ accountConfig.accounts[acct].instance = subdir; configChanged = true; }
        out.set(acct, { connected: true, instance: subdir });
      }
    }
  }
  if(configChanged) saveJson('accounts.json', accountConfig);
  for(const [acct, cfg] of Object.entries(accountConfig.accounts||{})){ if(!out.has(acct)) out.set(acct, { connected: false, instance: cfg.instance || getInstanceForAccount(acct) }); }
  return out;
}
function symbolsFor(acct){
  const syms = new Set(); const subdir = getInstanceForAccount(acct); if(!subdir) return [];
  for(const f of listFilesIn(subdir)){
    const m = f.match(new RegExp('^candles_'+acct+'_(.+)_[A-Z0-9]+\\.json$')); if(m) syms.add(m[1]);
  } return Array.from(syms);
}
function serverOffset(acct){ const subdir = getInstanceForAccount(acct); if(!subdir) return 0; const st = readJsonIn(subdir, 'state_'+acct+'.json'); return (st && typeof st.serverOffset==='number') ? st.serverOffset : 0; }

function pumpCommands(){
  const accounts = discoverAccounts();
  for(const [acct, info] of accounts){
    const dbg = (String(acct)==='502575808');
    if(!info.connected){ if(dbg) console.log('[PUMP] skip '+acct+' connected=false'); continue; }
    const subdir = getInstanceForAccount(acct); if(!subdir){ if(dbg) console.log('[PUMP] skip '+acct+' subdir=null'); continue; }
    const cfg = accountConfig.accounts[acct] || {}; if(cfg.tradeable === false){ if(dbg) console.log('[PUMP] skip '+acct+' tradeable=false'); continue; }
    const q = commandQueues.get(String(acct)); if(!q || !q.length){ if(dbg) console.log('[PUMP] skip '+acct+' queue='+(q?q.length:'null')); continue; }
    const fname = 'command_'+acct+'.json'; if(fs.existsSync(path.join(EA_DIR, subdir, fname))){ if(dbg) console.log('[PUMP] skip '+acct+' file-exists'); continue; }
    q = q.filter(x=>!(x && x.action==='OPEN' && (!x.lots || Number(x.lots)<=0)));
    if(dbg) console.log('[PUMP] WRITING '+acct+' -> '+subdir+'/'+fname+' (qLen='+q.length+')');
    const _pi=q.findIndex(x=>x&&x.action&&x.action!=='OPEN'); if(_pi>0){ const _pm=q.splice(_pi,1)[0]; q.unshift(_pm); } atomicWriteIn(subdir, fname, q.shift());
  }
}
setInterval(pumpCommands, 500);

// ---- News Sentiment Engine ----
const BULLISH_WORDS = ['beat','higher','growth','surge','rally','record','bullish','up','gain','soar','rise','positive','strong','rebound'];
const BEARISH_WORDS = ['miss','lower','fall','drop','bearish','down','loss','plunge','slump','jitters','weak','negative','cut','selloff','hike','tariff'];
function scoreHeadline(title, activeKw){
  let score = 0; const t = title.toLowerCase();
  for(const w of activeKw){ if(t.includes(w.toLowerCase())) score += 1; }
  let sent = 0;
  for(const w of BULLISH_WORDS){ if(t.includes(w)) sent += 1; }
  for(const w of BEARISH_WORDS){ if(t.includes(w)) sent -= 1; }
  return { matched: score > 0, sentiment: sent };
}
async function fetchRSS(url){
  try { const ctrl=new AbortController(); const to=setTimeout(()=>ctrl.abort(),5000); const r=await fetch(url,{signal:ctrl.signal}); clearTimeout(to); const txt=await r.text();
    const items=[]; const re=/<item>([\s\S]*?)<\/item>/g; let m;
    while((m=re.exec(txt))&&items.length<15){ const b=m[1]; const title=(b.match(/<title>([\s\S]*?)<\/title>/)||[,''])[1].replace(/<!\[CDATA\[|\]\]>/g,'').trim(); const link=(b.match(/<link>([\s\S]*?)<\/link>/)||[,''])[1].trim(); const pub=(b.match(/<pubDate>([\s\S]*?)<\/pubDate>/)||[,''])[1].trim(); items.push({title,link,pub}); }
    return items;
  } catch(e){ return []; }
}
async function scanNews(instrument){
  const cfg = newsConfig.presets[instrument]; if(!cfg) return null;
  const allFeeds = [...(cfg.activeFeeds||[]), ...(cfg.customFeeds||[])];
  const activeKw = [...(cfg.activeKeywords||[]), ...(cfg.customKeywords||[])];
  let totalSent = 0, matchedCount = 0; const headlines = [];
  for(const url of allFeeds){
    const items = await fetchRSS(url);
    for(const it of items){
      const res = scoreHeadline(it.title, activeKw);
      if(res.matched){ matchedCount++; totalSent += res.sentiment; headlines.push({title: it.title, link: it.link, pub: it.pub, sentiment: res.sentiment}); }
    }
  }
  let risk = 50 - (totalSent * 10); risk = Math.max(0, Math.min(100, risk));
  const avgSent = matchedCount ? (totalSent/matchedCount) : 0;
  const prev = riskScores[instrument] || {};
  const stale = prev.score === risk && prev.headlineCount === matchedCount;
  riskScores[instrument] = { score: risk, headlines: headlines.slice(0,50), avgSent, headlineCount: matchedCount, lastScan: (matchedCount > 0 ? Date.now() : (riskScores[instrument] ? riskScores[instrument].lastScan : Date.now())), stale };
  if(!riskScoreHistory[instrument]) riskScoreHistory[instrument] = [];
  riskScoreHistory[instrument].push({ score: risk, timestamp: Date.now() });
  const cutoff = Date.now() - (28*24*60*60*1000);
  riskScoreHistory[instrument] = riskScoreHistory[instrument].filter(h => h.timestamp > cutoff);
  return riskScores[instrument];
}
function biasFromScore(s){ return s > 60 ? 'Bearish' : s < 40 ? 'Bullish' : 'Neutral'; }
function biasEmoji(s){ return s > 60 ? '🔴' : s < 40 ? '🟢' : '🟡'; }
function isBusy(){ const h = new Date().getUTCHours(); return h >= 13 && h <= 21; }
function getSchedule(instrument){ const cfg = newsConfig.presets[instrument] || {}; return isBusy() ? (cfg.busyMin||60) : (cfg.quietMin||120); }

// Single scheduler: each instrument scans only when its OWN schedule elapsed. No 5-min global override.
// ===== Absolute-Time News Scheduler (v0.18.3) =====
const NEWS_SCHEDULE_FILE = path.join(DATA_DIR, 'news_schedule.json');
function readNewsSchedule() {
  try { return JSON.parse(fs.readFileSync(NEWS_SCHEDULE_FILE, 'utf8')); }
  catch(e) { return { '.ND-': 0, 'XAUUSD': 0 }; }
}
function writeNewsSchedule(sched) {
  try { fs.writeFileSync(NEWS_SCHEDULE_FILE, JSON.stringify(sched)); } catch(e) {}
}
let newsSchedule = readNewsSchedule();
// Initialize future times if 0 (first run or after reset)
const now = Date.now();
for (const inst of ['.ND-', 'XAUUSD']) {
  if (newsSchedule[inst] === 0 || newsSchedule[inst] < now) {
    const mins = getSchedule(inst);
    newsSchedule[inst] = now + mins * 60000;
  }
}
writeNewsSchedule(newsSchedule);

async function newsSchedulerTick() {
  if (!newsConfig.enabled) return;
  const now = Date.now();
  for (const inst of ['.ND-', 'XAUUSD']) {
    if (now >= newsSchedule[inst]) {
      const mins = getSchedule(inst);
      newsSchedule[inst] = now + mins * 60000; // schedule NEXT scan
      writeNewsSchedule(newsSchedule);
      const res = await scanNews(inst);
      if (res) {
        const bias = biasFromScore(res.score);
        if (!res.stale) {
          const msg = '📰 ' + inst + ' News Scan\n⚠️ Risk: ' + res.score + '/100 (' + bias + ')\n📊 Scored: ' + res.headlineCount + ' articles | Avg Sent: ' + res.avgSent.toFixed(1) + '\n\nHeadlines:\n' + res.headlines.map(h => '• ' + h.title).join('\n');
          if (process.env.TELEGRAM_BOT_TOKEN && newsConfig.telegramAlert) {
            sendTelegram(msg);
          }
        } else {
          const _last=(res.headlines&&res.headlines[0])?Date.parse(res.headlines[0].pub):res.lastScan;const hrs = Math.max(0,((Date.now() - _last) / 3600000)).toFixed(1);const lastH = (res.headlines&&res.headlines[0])?res.headlines[0].title:'(none)';
          const msg = '📰 ' + inst + ' News Scan\n⚠️ Risk: ' + res.score + '/100 (' + bias + ')\n⏳ No new articles for ' + hrs + 'h\n🗞️ Last: ' + lastH;
          if (process.env.TELEGRAM_BOT_TOKEN && newsConfig.telegramAlert) {
            sendTelegram(msg);
          }
        }
      }
    }
  }
}
setInterval(newsSchedulerTick, 60000);
newsSchedulerTick();

// ---- Grid Distance (ALL settings per-symbol) ----
function calculateGrids(gridMin, gridMax, numGrids, symbol){
  const min = gridMin || 60;
  const max = gridMax || 170;
  const n = Math.max(1, numGrids || 3);
  const totalDist = max - min;
  const perGrid = totalDist / n;
  const risk = riskScores[symbol] ? (riskScores[symbol].score || 50) : 50;
  const grids = [];
  for(let i=1; i<=n; i++){
    const gMin = min + (i-1)*perGrid;
    const gMax = min + i*perGrid;
    const gCurrent = gMin + perGrid*(risk/100);
    grids.push({ level:i, base:Math.round((gMin+gMax)/2), min:Math.round(gMin), max:Math.round(gMax), final:Math.round(gCurrent) });
  }
  return grids;
}
function buildGridConfig(acct, symbol){
  const subdir = getInstanceForAccount(acct);
  const s = gridSettings[symbol] || {};
  const gridMin = s.gridMin !== undefined ? s.gridMin : modeState.strategy.gridMin;
  const gridMax = s.gridMax !== undefined ? s.gridMax : modeState.strategy.gridMax;
  const lrWeeks = s.lrWeeks !== undefined ? s.lrWeeks : modeState.strategy.lrWeeks;
  const atrPct = s.atrPct !== undefined ? s.atrPct : modeState.strategy.atrPct;
  const equityMultiplier = s.equityMultiplier !== undefined ? s.equityMultiplier : modeState.strategy.equityMultiplier;
  const baseLot = s.baseLot !== undefined ? s.baseLot : modeState.strategy.baseLot;
  const safeCushion = s.safeCushion !== undefined ? s.safeCushion : 0;
  const st = subdir ? readJsonIn(subdir, 'state_'+acct+'.json') : null;
  const equity = st ? st.equity : 3000;
  const cappedLot = Math.floor(equity / equityMultiplier) * 0.01;
  const maxPositions = Math.max(1, Math.floor(cappedLot / baseLot));
  const numGrids = Math.max(1, maxPositions - 1);
  const grids = calculateGrids(gridMin, gridMax, numGrids, symbol);
  const result = { symbol, riskScore:(riskScores[symbol]?riskScores[symbol].score:50), grids, numGrids, maxPositions, cappedLot: cappedLot.toFixed(2), gridMin, gridMax, lrWeeks, atrPct, equityMultiplier, baseLot , safeCushion };
  gridConfigs[acct+'_'+symbol] = result;
  if(subdir) atomicWriteIn(subdir, 'grid_config_'+acct+'_'+symbol+'.json', result);
  return result;
}
function updateGridConfigs(){
  const accounts = discoverAccounts();
  for(const [acct, info] of accounts){
    if(!info.connected) continue;
    const syms = symbolsFor(acct);
    if(syms.length) for(const sym of syms) buildGridConfig(acct, sym);
    else buildGridConfig(acct, '.ND-');
  }
}
setInterval(updateGridConfigs, 10000);

// ---- Alerts (non-news only) ----
function pushAlert(a){ if(a.type==='news') return; a.id = Date.now().toString()+Math.random().toString(36).slice(2,6); a.ts = Date.now(); a.status='PENDING'; alerts.unshift(a); if(alerts.length>50) alerts.pop(); saveJson('alerts.json', alerts.slice(0,50)); }

// ---- Margin Alerts ----
function checkMarginAlerts(){
  if(!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) return;
  const accounts = discoverAccounts();
  for(const [acct, info] of accounts){
    if(!info.connected) continue; const subdir = getInstanceForAccount(acct); if(!subdir) continue;
    const st = readJsonIn(subdir, 'state_'+acct+'.json'); if(!st) continue;
    const ml = st.marginLevel || 0; const cfg = accountConfig.accounts[acct] || {}; if(cfg.tradeable === false) continue;
    const lastAlert = marginAlertState[acct] || { level: 'safe', lastWarning: 0, lastDanger: 0 };
    if(ml <= 500){ if(Date.now() - lastAlert.lastDanger > 5*60*1000){ sendTelegram(`🚨 DANGER: Account ${acct} margin level ${ml.toFixed(1)}%`); lastAlert.lastDanger = Date.now(); lastAlert.level = 'danger'; } }
    else if(ml < 1000){ if(lastAlert.level !== 'warning'){ sendTelegram(`⚠️ WARNING: Account ${acct} margin level ${ml.toFixed(1)}%`); lastAlert.lastWarning = Date.now(); lastAlert.level = 'warning'; } }
    else { lastAlert.level = 'safe'; }
    marginAlertState[acct] = lastAlert;
  }
  saveJson('margin_alerts.json', marginAlertState);
}
setInterval(checkMarginAlerts, 60000);
function sendTelegram(text){ if(!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) return; fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:process.env.TELEGRAM_CHAT_ID,text})}).catch(e=>console.error('TG',e.message)); }

// ---- APIs ----
app.get('/api/health', (req, res) => res.json({ status: 'ok', version: VERSION }));
app.get('/api/ea-versions', (req, res) => {
  for(const subdir of getSubdirs()){ for(const f of listFilesIn(subdir)){ const m = f.match(/^version_(\d+)\.json$/); if(m){ const v = readJsonIn(subdir, f); if(v && v.version) eaVersions[m[1]] = v.version; } } }
  res.json(eaVersions);
});
app.get('/api/accounts', (req, res) => {
  const discovered = discoverAccounts(); const out = [];
  for(const [acct, info] of discovered){ const cfg = accountConfig.accounts[acct] || {}; out.push({ id: acct, name: cfg.name || acct, tradeable: cfg.tradeable !== false, connected: info.connected, instance: info.instance, engineRunning: cfg.engineRunning || false, eaVersion: eaVersions[acct] || 'unknown' }); }
  res.json(out);
});
app.post('/api/account-config', (req, res) => {
  const inc = (req.body && req.body.accounts) ? req.body.accounts : {}; if (!accountConfig.accounts) accountConfig.accounts = {};
  for (const [k, v] of Object.entries(inc)){ const existing = accountConfig.accounts[k] || {}; accountConfig.accounts[k] = Object.assign({}, existing, v); if(!accountConfig.accounts[k].instance) accountConfig.accounts[k].instance = getInstanceForAccount(k); }
  saveJson('accounts.json', accountConfig); res.json(accountConfig);
});
app.get('/api/symbols', (req, res) => { const {accountId}=req.query; res.json(accountId?symbolsFor(accountId):[]); });
app.get('/api/mode', (req, res) => res.json(modeState));
app.post('/api/mode', (req, res) => { modeState.mode=(req.body.mode==='auto')?'auto':'ai_assist'; saveJson('mode.json', modeState); res.json(modeState); });
app.post('/api/strategy', (req, res) => { modeState.strategy=Object.assign({},modeState.strategy,req.body.strategy||{}); saveJson('mode.json', modeState); updateGridConfigs(); res.json(modeState); });

app.get('/api/news/config', (req, res) => res.json(newsConfig));
app.post('/api/news/config', (req, res) => {
  const inc = req.body || {};
  if(inc.enabled !== undefined) newsConfig.enabled = inc.enabled;
  if(inc.telegramAlert !== undefined) newsConfig.telegramAlert = inc.telegramAlert;
  if(inc.presets){ for(const [inst, p] of Object.entries(inc.presets)){ newsConfig.presets[inst] = Object.assign({}, newsConfig.presets[inst]||{}, p); } }
  if(inc.global) newsConfig.global = Object.assign({}, newsConfig.global||{}, inc.global);
  saveJson('news.json', newsConfig); res.json(newsConfig);
});
app.get('/api/risk-score', (req, res) => res.json(riskScores));
app.get('/api/grid-config', (req, res) => {
  const {accountId, symbol}=req.query;
  if(!accountId) return res.json(Object.values(gridConfigs));
  const sym = symbol || (symbolsFor(accountId)[0]) || '.ND-';
  res.json(gridConfigs[accountId+'_'+sym] || buildGridConfig(accountId, sym));
});
app.post('/api/grid-settings', (req, res) => {
  const {symbol} = req.body; if(!symbol) return res.status(400).json({error:'symbol required'});
  if(!gridSettings[symbol]) gridSettings[symbol] = {};
  ['gridMin','gridMax','lrWeeks','atrPct','equityMultiplier','baseLot','safeCushion'].forEach(k => { if(req.body[k] !== undefined) gridSettings[symbol][k] = req.body[k]; });
  saveJson('grid-settings.json', gridSettings);
  saveJson('grid-settings.json', gridSettings);
  const accounts = discoverAccounts();
  for(const [acct, info] of accounts){ if(info.connected && symbolsFor(acct).includes(symbol)) buildGridConfig(acct, symbol); }
  res.json({success:true, gridSettings});
});
app.get('/api/lr', (req, res) => { const {accountId}=req.query; const subdir=getInstanceForAccount(accountId); if(!subdir) return res.json(null); const syms=symbolsFor(accountId); const out={}; for(const s of syms){ const d=readJsonIn(subdir,'lr_'+accountId+'_'+s+'.json'); if(d) out[s]=d; } res.json(out); });

app.get('/api/news/scan', async (req,res)=>{ if(!newsConfig.enabled) return res.json({enabled:false,scans:[],riskScores}); if(Object.keys(riskScores).length===0 && !globalThis.__newsScanning){ globalThis.__newsScanning=true; try{ for(const inst of Object.keys(newsConfig.presets||{})){ try{ await scanNews(inst); }catch(e){} } } finally{ globalThis.__newsScanning=false; } } res.json({enabled:true, riskScores}); });

function makeSuggestion(text, instrument){ const s={id:Date.now().toString(),text,instrument,ts:Date.now(),status:'PENDING'}; suggestions.unshift(s); if(suggestions.length>20)suggestions.pop(); return s; }
app.get('/api/suggestion/latest', (req,res)=> res.json(suggestions.find(s=>s.status==='PENDING')||null));
app.post('/api/suggestion/:id/execute',async(req,res)=>{const s=suggestions.find(x=>x.id===req.params.id);if(!s)return res.status(404).json({error:'not found'});const acct=req.body.accountId||'502563413';const out=await queueSuggestionOrder({id:s.id,accountId:acct,symbol:s.instrument,lots:modeState.strategy.baseLot||0.01,bl:0,tp:0,sl:0},'API',null,null);res.json(out);});
app.get('/api/command/result', (req,res)=>{ const {accountId}=req.query; const acct=accountId||'502563413'; const subdir=getInstanceForAccount(acct); if(!subdir) return res.json(null); res.json(readJsonIn(subdir, 'command_result_'+acct+'.json')); });

app.get('/api/commands', (req,res)=>{ const {accountId,lastId}=req.query; if(!accountId) return res.status(400).json({error:'accountId required'}); const q=commandQueues.get(accountId)||[]; res.json(q.find(c=>c.id>(lastId||'0'))||{}); });
app.post('/api/commands', (req,res)=>{ const {action}=req.body; const accountId=String(req.body.accountId||''); if(!accountId||!action) return res.status(400).json({error:'accountId and action required'}); const subdir=getInstanceForAccount(accountId); const cfg=accountConfig.accounts[accountId]||{}; if(!subdir||cfg.tradeable===false) return res.status(403).json({error:'monitoring-only'}); const command={id:Date.now().toString(),type:req.body.type||'BUY',...req.body,status:'PENDING',createdAt:Date.now()}; const q=commandQueues.get(accountId)||[]; q.push(command); commandQueues.set(String(accountId),q); pumpCommands(); res.json({status:'queued',command}); });

app.get('/api/candles', (req,res)=>{
  const {symbol='.ND-', tf='H1', accountId='502563413'}=req.query; const subdir=getInstanceForAccount(accountId);
  if(!subdir) return res.json({symbol,tf,source:'none',serverOffset:0,candles:[]});
  const fname='candles_'+accountId+'_'+symbol+'_'+tf+'.json';
  if(req.query.refresh==='1'){ try{ fs.unlinkSync(path.join(EA_DIR,subdir,fname)); }catch(e){} }
  const data=readJsonIn(subdir, fname);
  let candles=null; if(Array.isArray(data)) candles=data; else if(data&&Array.isArray(data.candles)) candles=data.candles;
  const age=fileAgeIn(subdir,fname);
  if(candles&&candles.length){
    const isWeekend=c=>{const d=new Date(c.time*1000); const dow=d.getUTCDay(); return dow===0||dow===6;};
    const filtered=candles.filter(c=>!isWeekend(c));
    return res.json({symbol,tf,source:age<60000?'mt4':'mt4-stale',serverOffset:serverOffset(accountId),candles:filtered});
  }
  if(!fs.existsSync(path.join(EA_DIR,subdir,'candlereq_'+accountId+'.json'))) atomicWriteIn(subdir,'candlereq_'+accountId+'.json',{symbol,tf,count:500,id:Date.now().toString()});
  res.json({symbol,tf,source:'none',serverOffset:serverOffset(accountId),candles:[]});
});
function mergeFiles(prefix,acct){ const subdir=getInstanceForAccount(acct); if(!subdir) return []; let out=[]; for(const f of listFilesIn(subdir)){ if(!f.startsWith(prefix+acct+'_')) continue; const j=readJsonIn(subdir,f); if(Array.isArray(j)) out=out.concat(j); } return out; }
app.get('/api/positions', (req,res)=>{ const {accountId='502563413'}=req.query; res.json(mergeFiles('positions_',accountId)); });
app.get('/api/orders', (req,res)=>{ const {accountId='502563413'}=req.query; res.json(mergeFiles('orders_',accountId)); });
app.get('/api/distances', (req,res)=>{ const {accountId='502563413'}=req.query; res.json(mergeFiles('distances_',accountId)); });

app.get('/api/alerts', (req,res)=>{ res.json(alerts.filter(a=>a.status==='PENDING' && a.type!=='news').slice(0,10)); });
app.post('/api/alert/:id/execute', (req,res)=>{ const a=alerts.find(x=>x.id===req.params.id); if(!a) return res.status(404).json({error:'not found'}); a.status='EXECUTED'; res.json({status:'executed',alert:a}); });
app.post('/api/alert/:id/dismiss', (req,res)=>{ const a=alerts.find(x=>x.id===req.params.id); if(!a) return res.status(404).json({error:'not found'}); a.status='DISMISSED'; res.json({status:'dismissed',alert:a}); });

app.get('/api/max-price', (req,res)=>{
  const {accountId}=req.query; const subdir=getInstanceForAccount(accountId); if(!subdir) return res.json({});
  const syms=symbolsFor(accountId); const out={};
  for(const sym of syms){
    const lr=readJsonIn(subdir,'lr_'+accountId+'_'+sym+'.json');
    const gs=gridSettings[sym]||{};
    const atrPct=gs.atrPct!==undefined?gs.atrPct:modeState.strategy.atrPct||85;
    const lrWeeks=gs.lrWeeks!==undefined?gs.lrWeeks:modeState.strategy.lrWeeks||4;
    if(lr&&lr.ath){ out[sym]={maxPrice:lr.atl+(lr.lr*atrPct/100),ath:lr.ath,atl:lr.atl,lr:lr.lr,atrPct,lrWeeks}; }
  }
  res.json(out);
});
app.get('/api/gates', (req,res)=>{
  const {accountId='502563413'}=req.query; const subdir=getInstanceForAccount(accountId); if(!subdir) return res.json({connected:false,gates:{}});
  const st=readJsonIn(subdir,'state_'+accountId+'.json'); if(!st) return res.json({connected:false,gates:{}});
  const eq=st.equity||0, ml=st.marginLevel||0, open=st.openOrders||0; const strat=modeState.strategy;
  const maxLots=Math.floor(eq/(strat.equityMultiplier||2500))*0.01;
  let ms='safe'; if(ml<500)ms='danger'; else if(ml<1000)ms='warning'; else if(ml>=2000)ms='very-safe';
  const cfg=accountConfig.accounts[accountId]||{}; const positions=mergeFiles('positions_',accountId); const orders=mergeFiles('orders_',accountId);
  res.json({connected:true,balance:st.balance,equity:eq,margin:st.margin,freeMargin:st.freeMargin,marginLevel:ml,openOrders:open,maxLots,marginStatus:ms,serverOffset:st.serverOffset||0,tradeable:cfg.tradeable!==false,engineRunning:cfg.engineRunning||false,riskScore:(riskScores['.ND-']?riskScores['.ND-'].score:50),positionCount:positions.length,orderCount:orders.length,gates:{systemActive:cfg.engineRunning||false,marginSafe:ml>=1000,exposureOK:true,h1TrendOK:true,athZoneOK:true,gridDistanceOK:true}});
});


// ===== Economic Events (ForexFactory) =====
const FF_URLS=["https://nfs.faireconomy.media/ff_calendar_thisweek.json","https://cdn-nfs.faireconomy.media/ff_calendar_thisweek.json"];
const EVENTS_CACHE=path.join(DATA_DIR,'events_cache.json');
const EVENTS_LEDGER=path.join(DATA_DIR,'event_alerts_sent.json');
function readJsonSafe(p,def){try{return JSON.parse(fs.readFileSync(p,'utf8'))}catch(e){return def}}
function parseFFNumber(s){if(s==null)return null;const t=String(s).trim();if(/unretrievable|none|n\/a/i.test(t))return null;const m=t.match(/-?\d+(?:\.\d+)?/);if(!m)return null;let v=parseFloat(m[0]);if(/%/.test(t))return {v,unit:'%'};if(/[Kk]\b|K$/.test(t))return {v,unit:'K'};if(/[Bb]\b|B$/.test(t))return {v,unit:'B'};return {v,unit:''}}
function fmtNumRaw(s){const p=parseFFNumber(s);if(p==null)return (s==null||s==='')?'\u2014':String(s);return p.v+(p.unit==='%'?'%':p.unit==='K'?'K':p.unit==='B'?'B':'')}
function sgtISO(d){return new Date(d.getTime()+8*3600000).toISOString()}
function fmtRel(ms){const a=Math.abs(ms);return Math.floor(a/86400000)+'d '+Math.floor((a%86400000)/3600000)+'h '+Math.floor((a%3600000)/60000)+'m'}
function makeFallback(){const now=Date.now();return [
  {title:'FOMC (fallback)',country:'USD',impact:'High',date:new Date(now+3*86400000).toISOString(),forecast:'Unretrievable',previous:'Unretrievable',actual:null},
  {title:'Non-Farm Payrolls (fallback)',country:'USD',impact:'High',date:new Date(now+10*86400000).toISOString(),forecast:'Unretrievable',previous:'Unretrievable',actual:null},
  {title:'CPI m/m (fallback)',country:'USD',impact:'High',date:new Date(now+17*86400000).toISOString(),forecast:'Unretrievable',previous:'Unretrievable',actual:null}
];}
async function fetchFF(){for(const url of FF_URLS){try{const ctrl=new AbortController();const to=setTimeout(()=>ctrl.abort(),10000);const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0'},signal:ctrl.signal});clearTimeout(to);const ct=r.headers.get('content-type')||'';if(r.status===200&&ct.includes('application/json')){const arr=await r.json();return arr.filter(e=>e&&e.impact==='High'&&e.country==='USD').map(e=>({title:e.title,country:e.country,impact:e.impact,date:e.date,forecast:e.forecast,previous:e.previous,actual:e.actual||null}))}}catch(e){}}return null}
function getEvents(){return readJsonSafe(EVENTS_CACHE,{ts:0,events:[],ok:false}).events}
async function refreshEventsCache(){const cache=readJsonSafe(EVENTS_CACHE,{ts:0,events:[],ok:false});if(Date.now()-cache.ts<15*60000)return;const net=await fetchFF();const ok=!!net;const list=net||makeFallback();const byKey={};for(const e of cache.events)byKey[e.date+'|'+e.title]=e;for(const e of list)byKey[e.date+'|'+e.title]=e;const cutoff=Date.now()-7*86400000;const keep=Object.values(byKey).filter(e=>{const t=Date.parse(e.date);if(isNaN(t))return false;return t>Date.now()||t>cutoff});try{fs.writeFileSync(EVENTS_CACHE,JSON.stringify({ts:Date.now(),events:keep,ok}))}catch(e){}}
function classifyEvent(title){const t=(title||'').toLowerCase();if(/nfp|payroll|employment|jobs|nonfarm/.test(t))return 'higher_bad';if(/cpi|inflation|pce|ppi/.test(t))return 'higher_bad';if(/fomc|rate|interest|fed funds/.test(t))return 'higher_bad';if(/unemployment|jobless|claim/.test(t))return 'higher_good';return 'higher_good'}
function isSignificant(a,f,unit){if(a==null||f==null)return false;const diff=Math.abs(a-f);if(unit==='%')return diff>=0.1||(f!==0&&diff/Math.abs(f)>=0.05);if(unit==='K')return diff>=100;return (f!==0&&diff/Math.abs(f)>=0.05)||diff>=0.1}
function eventEmoji(e){const a=parseFFNumber(e.actual),f=parseFFNumber(e.forecast);if(!a||!f)return '\u2b1c';const sig=isSignificant(a.v,f.v,a.unit);if(!sig)return '\u2b1c';const higherBetter=classifyEvent(e.title)==='higher_good';const good=higherBetter?(a.v>f.v):(a.v<f.v);return good?'\u2b1a':'\u2b1b'}
function buildEventPayload(){const ev=getEvents();const now=Date.now();const wt=ev.map(e=>({e,t:Date.parse(e.date)})).filter(x=>!isNaN(x.t));const up=wt.filter(x=>x.t>now).sort((a,b)=>a.t-b.t);const pa=wt.filter(x=>x.t<=now).sort((a,b)=>b.t-a.t);const g=newsConfig.global||{};const pastMins=(g.event_dashboard_past_mins||120)*60000;const pw=pa.filter(x=>now-x.t<=pastMins);const mk=(x,ago)=>({title:x.e.title,ms:ago?x.t-now:now-x.t,time_sgt:sgtISO(new Date(x.t)),actual:fmtNumRaw(x.e.actual),forecast:fmtNumRaw(x.e.forecast),previous:fmtNumRaw(x.e.previous),emoji:eventEmoji(x.e)});const cache=readJsonSafe(EVENTS_CACHE,{ok:false});return {upcoming:up[0]?mk(up[0],true):null,past:pw[0]?mk(pw[0],false):null,next_events:up.slice(0,8).map(x=>mk(x,true)),past_events:pw.slice(0,8).map(x=>mk(x,false)),calendar_ok:!!cache.ok}}
app.get('/api/events',(req,res)=>{res.json(buildEventPayload())});
app.post('/api/events/refresh',async(req,res)=>{try{fs.unlinkSync(EVENTS_CACHE)}catch(e){}await refreshEventsCache();res.json(buildEventPayload())});
async function eventAlertTick(){await refreshEventsCache();if(!newsConfig.telegramAlert||!process.env.TELEGRAM_BOT_TOKEN||!process.env.TELEGRAM_CHAT_ID)return;const g=newsConfig.global||{};const alertMins=g.event_telegram_alert_mins||15;const ledger=readJsonSafe(EVENTS_LEDGER,{pre:[],release:[]});let changed=false;const now=Date.now();for(const e of getEvents()){const t=Date.parse(e.date);if(isNaN(t))continue;const key=t+'|'+e.title;const dm=(t-now)/60000;if(dm>0&&dm<=alertMins&&!ledger.pre.includes(key)){sendTelegram('\u26a0\ufe0f '+Math.round(dm)+' mins to '+e.title+' (F:'+fmtNumRaw(e.forecast)+' P:'+fmtNumRaw(e.previous)+')');ledger.pre.push(key);changed=true}if(dm<=0&&dm>=-30&&e.actual!=null&&!ledger.release.includes(key)){sendTelegram(eventEmoji(e)+' '+e.title+' released: A:'+fmtNumRaw(e.actual)+' F:'+fmtNumRaw(e.forecast)+' P:'+fmtNumRaw(e.previous));ledger.release.push(key);changed=true}}if(changed)try{fs.writeFileSync(EVENTS_LEDGER,JSON.stringify(ledger))}catch(e){}}
setInterval(eventAlertTick,60000);eventAlertTick();




// ===== Command Result Reader =====



// ===== Command Result Reader =====




// ===== Command Queue Processor (auto-detect Files dir) =====
const commandQueues = new Map();
function resolveFilesDir(subdir, accountId) {
  // EA files are in /app/bridge/ea_files/<subdir>/
  const baseDir = '/app/bridge/ea_files';
  const probe = path.join(baseDir, subdir, 'state_' + accountId + '.json');
  if (fs.existsSync(probe)) return path.dirname(probe);
  // Fallback: try without baseDir
  const probe2 = path.join(subdir, 'state_' + accountId + '.json');
  if (fs.existsSync(probe2)) return path.dirname(probe2);
  return null;
}
function pumpCommands() {
  for (const [accountId, queue] of commandQueues.entries()) {
    if (queue.length === 0) continue;
    const subdir = getInstanceForAccount(accountId); // e.g., 'fct'
    if (!subdir) { console.log('[PUMP] No subdir for', accountId); continue; }
    const cmd = queue.shift();
    const eaCmd = Object.assign({}, cmd, { action: cmd.action || 'OPEN', id: cmd.id || String(Date.now()), price: cmd.price || 0, sl: cmd.sl || 0, tp: cmd.tp || 0 });
    // Write to the same directory where state files live
    const dir = '/app/bridge/ea_files/' + subdir;
    const cmdFile = path.join(dir, 'command_' + accountId + '.json');
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(cmdFile, JSON.stringify(eaCmd, null, 2), { mode: 0o666 });
      console.log('[PUMP] Wrote', cmdFile);
    } catch(e) {
      console.error('[PUMP] Write failed:', e.message);
      queue.unshift(cmd);
    }
  }
}


function checkCommandResults() {
  console.log('[RESULT-CHECK] Starting...');
  // Use accountConfig.accounts instead of discoverAccounts() which returns empty
  const accounts = accountConfig.accounts || {};
  console.log('[RESULT-CHECK] Accounts from config:', Object.keys(accounts));
  for (const accountId of Object.keys(accounts)) {
    const info = accounts[accountId];
    console.log('[RESULT-CHECK] Processing account', accountId, 'tradeable:', info.tradeable);
    const subdir = getInstanceForAccount(accountId);
    console.log('[RESULT-CHECK] subdir:', subdir);
    if (!subdir) continue;
    const dir = '/app/bridge/ea_files/' + subdir;
    const resultFile = path.join(dir, 'command_result_' + accountId + '.json');
    console.log('[RESULT-CHECK] Checking', resultFile, 'exists:', fs.existsSync(resultFile));
    if (fs.existsSync(resultFile)) {
      try {
        const raw = fs.readFileSync(resultFile, 'utf8').trim();
        console.log('[RESULT-CHECK] Raw content:', raw);
        if (!raw) { fs.unlinkSync(resultFile); continue; }
        const result = JSON.parse(raw);
        console.log('[RESULT] Account', accountId, ':', JSON.stringify(result));
        const action = result.action || 'OPEN';
        const sym = result.symbol || '';
        if (result.error === 0 && result.ticket && result.ticket > 0) {
          let msg = '';
          if (action === 'MODIFY') {
            const oldP = result.oldPrice !== undefined ? Number(result.oldPrice).toLocaleString('en-US', {minimumFractionDigits:2}) : '';
            const newP = result.newPrice !== undefined ? Number(result.newPrice).toLocaleString('en-US', {minimumFractionDigits:2}) : '';
            const oldSL = result.oldSL !== undefined ? Number(result.oldSL).toLocaleString('en-US', {minimumFractionDigits:2}) : '';
            const newSL = result.newSL !== undefined ? Number(result.newSL).toLocaleString('en-US', {minimumFractionDigits:2}) : '';
            const oldTP = result.oldTP !== undefined ? Number(result.oldTP).toLocaleString('en-US', {minimumFractionDigits:2}) : '';
            const newTP = result.newTP !== undefined ? Number(result.newTP).toLocaleString('en-US', {minimumFractionDigits:2}) : '';
            const changes = [];
            if (oldP !== '' && newP !== '' && oldP !== newP) changes.push('Price='+oldP+'>'+newP);
            if (oldSL !== '' && newSL !== '' && oldSL !== newSL) changes.push('SL='+oldSL+'>'+newSL);
            if (oldTP !== '' && newTP !== '' && oldTP !== newTP) changes.push('TP='+oldTP+'>'+newTP);
            msg = '✅ [MODIFY] Account ' + accountId + ' Ticket #' + result.ticket + ' (' + sym + '): ' + (changes.length ? changes.join(', ') : 'no change');
          } else if (action === 'MONITOR_SL') {
            const tStart = result.trailingStart || 0;
            const tStop = result.trailingStop || 0;
            const tStep = result.trailingStep || 0;
            msg = '✅ [TRAILING] Account ' + accountId + ' Ticket #' + result.ticket + ' (' + sym + '): Activates at ' + tStart + ' pts profit, SL trails by ' + tStop + ' pts, min move ' + tStep + ' pts';
          } else {
            msg = '✅ Order opened: Account ' + accountId + ' Ticket #' + result.ticket + ' (' + sym + ')';
          }
          sendTelegram(msg);
        } else if (result.error) {
          const actionTag = action !== 'OPEN' ? '[' + action + '] ' : '';
          const fmt=v=>Number(v).toLocaleString('en-US',{minimumFractionDigits:2});
          let attempted='';
          if(result.oldPrice!==undefined&&result.newPrice!==undefined&&String(result.oldPrice)!==String(result.newPrice)) attempted+=' Price='+fmt(result.oldPrice)+'>'+fmt(result.newPrice);
          if(result.oldSL!==undefined&&result.newSL!==undefined&&String(result.oldSL)!==String(result.newSL)) attempted+=' SL='+fmt(result.oldSL)+'>'+fmt(result.newSL);
          if(result.oldTP!==undefined&&result.newTP!==undefined&&String(result.oldTP)!==String(result.newTP)) attempted+=' TP='+fmt(result.oldTP)+'>'+fmt(result.newTP);
          sendTelegram('❌ '+actionTag+'Account '+accountId+' Ticket #'+(result.ticket||'N/A')+' ('+sym+') rejected: '+(result.msg||'Error '+result.error)+(attempted?' [attempted:'+attempted+']':''));
        }
        fs.unlinkSync(resultFile);
        console.log('[RESULT-CHECK] Deleted', resultFile);
      } catch(e) { console.error('[RESULT] Read failed:', e.message); }
    }
  }
  console.log('[RESULT-CHECK] Done');
}


setInterval(checkCommandResults, 3000);

// ===== Suggestion Engine (v0.18.10) =====
const SUGGESTIONS = [];
let riskThresholds=loadJson('risk-thresholds.json',{});
let trailingDefaults=loadJson('trailing-defaults.json',{});
let seenCallbacks=new Set();
const SUGGESTION_LEDGER = path.join(DATA_DIR, 'suggestion_ledger.json');
function readSuggestionLedger() { try { return JSON.parse(fs.readFileSync(SUGGESTION_LEDGER, 'utf8')); } catch(e) { return { sent: [] }; } }
function writeSuggestionLedger(l) { try { fs.writeFileSync(SUGGESTION_LEDGER, JSON.stringify(l)); } catch(e) {} }

function sendTelegramWithButtons(text, buttons) {
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) return;
  const payload = {
    chat_id: process.env.TELEGRAM_CHAT_ID,
    text: text,
    reply_markup: { inline_keyboard: [buttons] }
  };
  fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).catch(e => console.error('[TELEGRAM] send error:', e.message));
}

function computeH1Bias(candlesH1) {
  if (!candlesH1 || candlesH1.length < 50) return null;
  const ema50 = candlesH1.slice(-50).reduce((sum, c, i, arr) => {
    const k = 2 / 51;
    return i === 0 ? c.close : c.close * k + sum * (1 - k);
  }, candlesH1[candlesH1.length - 50].close);
  const lastClose = candlesH1[candlesH1.length - 1].close;
  const emaBullish = lastClose > ema50;
  const recent = candlesH1.slice(-10);
  let hh = true, hl = true;
  for (let i = 1; i < recent.length; i++) {
    if (recent[i].high <= recent[i - 1].high) hh = false;
    if (recent[i].low <= recent[i - 1].low) hl = false;
  }
  const structureBullish = hh || hl;
  return { bullish: emaBullish && structureBullish, ema50, lastClose };
}

function getPriorDayLevels(c) {
  if (!c || !c.length) return null;
  const now = new Date();
  const ts = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 1000;
  const ys = ts - 86400;
  let H = -Infinity, L = Infinity, C = null, f = false;
  for (let i = c.length - 1; i >= 0; i--) {
    const t = c[i].time;
    if (t < ts && t >= ys) { if (c[i].high > H) H = c[i].high; if (c[i].low < L) L = c[i].low; C = c[i].close; f = true; }
    else if (t < ys) break;
  }
  if (!f || H === -Infinity) return null;
  return { H, L, C };
}

function pivots(H, L, C) { const P = (H + L + C) / 3; return { P, S1: 2 * P - H, S2: P - (H - L) }; }

function detectM15Trigger(candlesM15) {
  if (!candlesM15 || candlesM15.length < 20) return null;
  let sweepLevel = null;
  const prior = getPriorDayLevels(candlesM15);
  if (prior) { sweepLevel = pivots(prior.H, prior.L, prior.C).S1; }
  if (sweepLevel == null || !isFinite(sweepLevel)) {
    const win = candlesM15.slice(-30, -1);
    let lo = Infinity; for (const c of win) if (c.low < lo) lo = c.low;
    sweepLevel = lo;
  }
  if (!sweepLevel || !isFinite(sweepLevel)) return null;
  const last = candlesM15[candlesM15.length - 1];
  const recent = candlesM15.slice(-3);
  const swept = recent.some(c => c.low < sweepLevel);
  const reclaimed = last.close > sweepLevel;
  const bullish = last.close > last.open;
  if (swept && reclaimed && bullish) return { triggered: true, level: sweepLevel };
  return null;
}

function checkGates(accountId, symbol, bias, trigger) {
  if (!bias || !bias.bullish) return { pass: false, reason: 'H1 bias not bullish' };
  if (!trigger || !trigger.triggered) return { pass: false, reason: 'M15 trigger not fired' };
  const rs = riskScores[symbol] ? riskScores[symbol].score : 50;
  if (rs >= 70) return { pass: false, reason: 'Risk score ' + rs + ' >= 70' };
  const subdir = getInstanceForAccount(accountId);
  if (!subdir) return { pass: false, reason: 'Account not connected' };
  const st = readJsonIn(subdir, 'state_' + accountId + '.json');
  if (!st) return { pass: false, reason: 'No state file' };
  const equity = st.equity || 0;
  const multiplier = 2500;
  const cappedLot = Math.floor(equity / multiplier) * 0.01;
  const positions = mergeFiles('positions_', accountId);
  const maxPositions = Math.max(1, Math.floor(cappedLot / 0.01));
  if (positions.length >= maxPositions) return { pass: false, reason: 'Max positions ' + maxPositions + ' reached' };
  return { pass: true, maxPositions: maxPositions, currentPositions: positions.length };
}

function generateSuggestion(accountId, symbol, bias, trigger, gates) {
  const id = Date.now().toString() + Math.random().toString(36).slice(2, 6);
  const bl = trigger.level;
  const tp = bias.lastClose + (bias.lastClose - bl) * 2;
  const suggestion = {
    id: id, accountId: accountId, symbol: symbol, type: 'BUY', lots: 0.01,
    bl: bl, tp: tp, sl: 0,
    reason: 'H1 bullish (EMA50=' + bias.ema50.toFixed(2) + ', close=' + bias.lastClose.toFixed(2) + ') + M15 sweep@' + trigger.level.toFixed(2),
    ts: Date.now(), status: 'PENDING'
  };
  SUGGESTIONS.unshift(suggestion);
  if (SUGGESTIONS.length > 20) SUGGESTIONS.pop();
  if (process.env.TELEGRAM_BOT_TOKEN && newsConfig.telegramAlert) {
    const msg = '🎯 Suggestion: ' + symbol + ' [' + accountId + ']\nBL: ' + bl.toFixed(2) + ' | TP: ' + tp.toFixed(2) + '\n' + suggestion.reason;
    sendTelegramWithButtons(msg, [
      { text: '✅ Execute', callback_data: 'exec_' + id },
      { text: '✋ Dismiss', callback_data: 'dismiss_' + id }
    ]);
  }
  return suggestion;
}

async function suggestionTick() { return; // ARCHIVED
  const accounts = discoverAccounts();
  for (const [acct, info] of accounts) {
    if (!info.connected) continue;
    const cfg = accountConfig.accounts[acct] || {};
    if (cfg.tradeable === false) continue;
    const subdir = getInstanceForAccount(acct);
    if (!subdir) continue;
    const syms = symbolsFor(acct);
    for (const sym of syms) {
      const h1File = 'candles_' + acct + '_' + sym + '_H1.json';
      const m15File = 'candles_' + acct + '_' + sym + '_M15.json';
      const h1Data = readJsonIn(subdir, h1File);
      const m15Data = readJsonIn(subdir, m15File);
      if (!h1Data || !m15Data) { console.log('[SUGGESTION] Skip', acct, sym, '- missing candle data'); continue; }
      const bias = computeH1Bias(h1Data);
      if (!bias) { console.log('[SUGGESTION] Skip', acct, sym, '- no H1 bias'); continue; }
      const recent = m15Data.slice(-50);
      let min = Infinity, max = -Infinity;
      for (const c of recent) { if (c.low < min) min = c.low; if (c.high > max) max = c.high; }
      const srLevels = [{ label: 'S1', price: min }, { label: 'S2', price: min - (max - min) * 0.2 }];
      const trigger = detectM15Trigger(m15Data, srLevels);
      if (!trigger) { console.log('[SUGGESTION] Skip', acct, sym, '- M15 trigger not fired'); continue; }
      const gates = checkGates(acct, sym, bias, trigger);
      if (!gates.pass) { console.log('[SUGGESTION] Skip', acct, sym, '- gates failed:', gates.reason); continue; }
      const ledger = readSuggestionLedger();
      const key = acct + '|' + sym + '|' + trigger.level.toFixed(2);
      if (ledger.sent.includes(key)) { console.log('[SUGGESTION] Skip', acct, sym, '- already in ledger'); continue; }
      console.log('[SUGGESTION] SUCCESS for', acct, sym);
      const sugg = generateSuggestion(acct, sym, bias, trigger, gates);
      ledger.sent.push(key);
      writeSuggestionLedger(ledger);
    }
  }
}
setInterval(suggestionTick, 60000);
suggestionTick();

app.get('/api/suggestions', (req, res) => {
  res.json(SUGGESTIONS.filter(s => s.status === 'PENDING'));
});
app.post('/api/suggestions/trigger', async (req, res) => {
  const force = (req.query && req.query.force === '1') || (req.body && req.body.force);
  console.log('[MANUAL TRIGGER] tick force=', !!force);
  await suggestionTick();
  let pending = SUGGESTIONS.filter(s => s.status === 'PENDING');
  if (force && pending.length === 0) {
    const accounts = discoverAccounts();
    let made = null;
    for (const [acct, info] of accounts) {
      if (!info.connected) continue;
      const cfg = accountConfig.accounts[acct] || {};
      if (cfg.tradeable === false) continue;
      const syms = symbolsFor(acct);
      if (!syms.length) continue;
      const sym = syms[0];
      const subdir = getInstanceForAccount(acct);
      const m15 = readJsonIn(subdir, 'candles_' + acct + '_' + sym + '_M15.json');
      const price = (m15 && m15.length) ? m15[m15.length - 1].close : 0;
      const bl = price ? price * 0.99 : 0;
      const tp = price ? price * 1.02 : 0;
      const id = Date.now().toString() + 't' + Math.random().toString(36).slice(2, 5);
      const s = { id, accountId: acct, symbol: sym, type: 'BUY', lots: 0.01, bl, tp, sl: 0,
        reason: 'DRY-RUN TEST - verify banner + Telegram pipeline', ts: Date.now(), status: 'PENDING' };
      SUGGESTIONS.unshift(s);
      if (process.env.TELEGRAM_BOT_TOKEN && newsConfig.telegramAlert) {
        const msg = '🎯 Suggestion: ' + sym + ' [' + acct + ']\nBL: ' + bl.toFixed(2) + ' | TP: ' + tp.toFixed(2) + '\nNearest Pos: n/a (dry-run)\n' + s.reason;
        sendTelegramWithButtons(msg, [
          { text: '✅ Execute', callback_data: 'exec_' + id },
          { text: '✋ Dismiss', callback_data: 'dismiss_' + id }
        ]);
      }
      made = s; break;
    }
    pending = SUGGESTIONS.filter(x => x.status === 'PENDING');
    console.log('[SUGGESTION] DRY-RUN sample', made ? made.symbol + ' ' + made.accountId : 'none');
  }
  res.json({ triggered: true, force: !!force, pending: pending.length, suggestions: pending });
});
app.post('/api/suggestions/clear', (req, res) => {
  SUGGESTIONS.forEach(s => s.status = 'DISMISSED');
  res.json({ cleared: true });
});
app.post('/api/suggestions/:id/execute',async(req,res)=>{const s=SUGGESTIONS.find(x=>x.id===req.params.id);if(!s)return res.status(404).json({error:'not found'});const out=await queueSuggestionOrder(s,'API',null,null);res.json(out);});
app.post('/api/suggestions/:id/dismiss', (req, res) => {
  const s = SUGGESTIONS.find(x => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'not found' });
  s.status = 'DISMISSED';
  res.json({ status: 'dismissed' });
});

// ===== Telegram Button Handler (polling) =====
let telegramUpdateOffset = 0;
async function pollTelegramUpdates(){
 if(!process.env.TELEGRAM_BOT_TOKEN) return;
 try{
  const url='https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/getUpdates?offset='+telegramUpdateOffset+'&allowed_updates=["callback_query"]';
  const r=await fetch(url); const data=await r.json();
  if(data.ok&&data.result&&data.result.length>0){
   for(const update of data.result){
    telegramUpdateOffset=update.update_id+1;
    const cb=update.callback_query; if(!cb) continue;
    if(!seenCallbacks) seenCallbacks=new Set();
    if(seenCallbacks.has(cb.id)) continue;
    seenCallbacks.add(cb.id);
    const cd=cb.data||'';
    const chatId=cb.message&&cb.message.chat&&cb.message.chat.id;
    const msgId=cb.message&&cb.message.message_id;
    if(cd.startsWith('exec_')){ try{ const s=SUGGESTIONS.find(x=>x.id===cd.slice(5)); if(s){ await queueSuggestionOrder(s,'Telegram',chatId,msgId); } }catch(e){console.error('[TELEGRAM] exec error:',e.message);} }
    else if(cd.startsWith('dismiss_')){ try{
      const suggId=cd.slice(8);
      const found=findSuggestionAnywhere(suggId);
      const ts=Date.now();
      const t=new Date(ts).toLocaleTimeString('en-GB',{hour12:false,timeZone:'Asia/Singapore'});
      let sym='?', acct='';
      if(found){
        const o=found.obj;
        o.status='DISMISSED'; o.dismissedAt=ts; o.dismissedBy='Telegram';
        sym=o.symbol||'?'; acct=o.accountId||'';
        updateSuggestionStatus(suggId,'DISMISSED','✋ Dismissed from Telegram · '+t);
        for(const key in gateState){ const g=gateState[key]; if(g&&g.suggestion&&g.suggestion.id===suggId){ g.suggestion.status='DISMISSED'; g.suggestion.dismissedAt=ts; g.suggestion.dismissedBy='Telegram'; } }
      }
      const msg='✋ Dismissed from Telegram: '+sym+' ['+acct+'] · '+t;
      try{ sendTelegram(msg); }catch(e){console.error('[TELEGRAM] dismiss send error:',e.message);}
      if(chatId){ try{ await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/editMessageReplyMarkup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chatId,message_id:msgId,reply_markup:{inline_keyboard:[[{text:'✋ Dismissed · '+t,callback_data:'noop'}]]}})}); }catch(e){} }
    }catch(e){console.error('[TELEGRAM] dismiss error:',e.message);} }
    try{ await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/answerCallbackQuery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({callback_query_id:cb.id})}); }catch(e){}
   }
  }
 }catch(e){console.error('[TELEGRAM] poll error:',e.message);}
}
setInterval(pollTelegramUpdates, 3000);

// Check for command results from EA

app.get('/api/test-file', (req, res) => {
  const dir = '/app/bridge/ea_files/fct';
  fs.mkdirSync(dir, { recursive: true });
  const testFile = path.join(dir, 'test_sync.txt');
  fs.writeFileSync(testFile, 'Bridge-to-MT4 volume test at ' + new Date().toISOString(), { mode: 0o666 });
  console.log('[TEST] Wrote', testFile);
  res.json({ wrote: testFile });
});

app.get('/api/test-result-check', (req, res) => {
  console.log('[TEST] Manually triggering checkCommandResults...');
  checkCommandResults();
  res.json({ triggered: true });
});

app.get('/api/diag-result', (req, res) => {
  const dir='/app/bridge/ea_files/fct';
  const f=path.join(dir,'command_result_502575282.json');
  const payload={id:'DIAG',ticket:55555,error:0};
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(f,JSON.stringify(payload));
  const seen=fs.existsSync(f);
  const raw=seen?fs.readFileSync(f,'utf8'):null;
  res.json({path:f, seenByBridgeFs:seen, raw});
});
app.use(express.static(path.join(__dirname,'..','web')));
const server=http.createServer(app);
const wss=new WebSocket.Server({server});
wss.on('connection',()=>console.log('WS client connected'));
server.listen(PORT,()=>console.log(`Aegis MT4 Bridge v${VERSION} on :${PORT}`));


// === NEW SUGGESTION ENGINE v0.18.72 ===
let lastSuggestionPrice = {};
let lastSuggestionTime = {};
let gateState={};

function runSuggestionEngineSafe(){
 try{
  const fmt=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
  const accounts=discoverAccounts();
  for(const [acct,info] of accounts){
   if(!info.connected) continue;
   const subdir=getInstanceForAccount(acct); if(!subdir) continue;
   const stt=readJsonIn(subdir,'state_'+acct+'.json')||{};
   const equity=stt.equity||0; const marginLevel=stt.marginLevel||0;
   let syms=['XAUUSD'];
   const symPath=path.join(EA_DIR,subdir,'symbols_'+acct+'.txt');
   if(fs.existsSync(symPath)) syms=fs.readFileSync(symPath,'utf8').split('\n').map(s=>s.trim()).filter(Boolean);
   for(const sym of syms){
    if(!['XAUUSD','.ND-'].includes(sym)) continue;
    const gc=readJsonIn(subdir,'grid_config_'+acct+'_'+sym+'.json')||{};
    const lr=readJsonIn(subdir,'lr_'+acct+'_'+sym+'.json')||{};
    const setup=readJsonIn(subdir,'setup_'+acct+'.json')||{};
    const rawRisk=riskScores[sym]; let risk=Number((rawRisk&&rawRisk.score!=null)?rawRisk.score:(rawRisk&&rawRisk.value!=null?rawRisk.value:(typeof rawRisk==='number'?rawRisk:50))); const riskThr=riskThresholds[sym]!=null?riskThresholds[sym]:65;
    const bl=parseFloat(setup.bl)||0, tp=parseFloat(setup.tp)||0, lot=parseFloat(setup.lot)||0.01, cushion=parseFloat(setup.cushion)||0;
    const gridMin=gc.gridMin||60, gridMax=gc.gridMax||160, mult=gc.equityMultiplier||750;
    const allPos=mergeFiles('positions_',acct), allOrd=mergeFiles('orders_',acct);
    let usedCost=0; [...allPos,...allOrd].forEach(x=>{usedCost+=((x.lots||0.01)/0.01)*mult;});
    const newCost=(lot/0.01)*mult;
    const maxEntry=(lr.atl!=null&&lr.lr!=null)?(lr.atl+0.80*lr.lr):0;
    const sameSym=[...allPos,...allOrd].filter(x=>x.symbol===sym);
    let nearestGap=999999; sameSym.forEach(x=>{const pr=parseFloat(x.openPrice!=null?x.openPrice:x.price); if(pr>0){const g=Math.abs(pr-bl); if(g<nearestGap)nearestGap=g;}});
    const nextLevel=sameSym.length+1; const tableGrid=(gc.grids||[]).find(g=>g.level===nextLevel); const dR=tableGrid?tableGrid.final:(gridMin+(gridMax-gridMin)*(risk/100));
    const cd=readJsonIn(subdir,'candles_'+acct+'_'+sym+'_M15.json'); const arr=Array.isArray(cd)?cd:((cd&&cd.candles)||[]);
    let slope=0; if(arr.length>=6){const seg=arr.slice(-6); const hi=Math.max(...seg.map(c=>c.high)), lo=Math.min(...seg.map(c=>c.low)); const range=hi-lo; slope= range>0? Math.max(-1,Math.min(1,(seg[seg.length-1].close-seg[0].close)/range)):0;}
    const gR=risk<riskThr, gA=bl>0&&(usedCost+newCost<=equity), gG=bl>0&&(sameSym.length===0||nearestGap>dR), gM=bl>0&&maxEntry>0&&bl<=maxEntry, gL=marginLevel>1000, gD=bl>0&&tp>0&&arr.length>=6;
    const leftover=equity-(usedCost+newCost); const leftoverLots=mult>0?(leftover/mult)*0.01:0;
    const cR=!gR?'❌':(risk>=60?'⚠️':'✅');
    const cA=!gA?'❌':(leftoverLots>=0.02?'✅':'⚠️');
    const cG=!gG?'❌':(nearestGap<dR*1.1?'⚠️':'✅');
    const cM=!gM?'❌':((maxEntry-bl)<=maxEntry*0.02?'⚠️':'✅');
    const cL=!gL?'❌':(marginLevel<1100?'⚠️':'✅');
    const cD=gD?'✅':'❌';
    const cB2=slope>0.1?'✅':(slope<-0.1?'❌':'⚠️');
    const belowAtl=(bl>0&&lr.atl!=null&&bl<lr.atl);
    const cB3=belowAtl?'⚠️':'✅';
    const gates={
     R:{color:cR,val:risk+'%'},
     A:{color:cA,val:fmt(usedCost+newCost)+' / '+fmt(equity)},
     G:{color:cG,val:(sameSym.length?fmt(nearestGap):'∞')+' / '+fmt(dR)},
     M:{color:cM,val:'<= '+fmt(maxEntry)},
     L:{color:cL,val:marginLevel>=99999?'∞':fmt(marginLevel)+'%'},
     D:{color:cD,val:gD?'ok':'missing'},
     B2:{color:cB2,val:(slope>=0?'+':'')+slope.toFixed(2)},
     B3:{color:cB3,val:fmt(lr.atl||0)}
    };
    const allPass=gR&&gA&&gG&&gM&&gL&&gD;
    const key=acct+'_'+sym;
    const prev=gateState[key]&&gateState[key].suggestion; const prevId=prev?prev.id:null; const prevStatus=prev?prev.status:null; const keepStatus=prevStatus==='DISMISSED'?prevStatus:(prevStatus||'PENDING'); const keepDismissedAt=prevStatus==='DISMISSED'?(prev.dismissedAt||null):null; const keepDismissedBy=prevStatus==='DISMISSED'?(prev.dismissedBy||null):null; gateState[key]={symbol:sym,gates,suggestion:{bl,tp,lot,cushion,allPass,id:prevId||null,status:keepStatus,dismissedAt:keepDismissedAt,dismissedBy:keepDismissedBy}};
    if(allPass){
      const last=lastSuggestionPrice[key];
      const lastSend=lastSuggestionTime[key]||0; if((!last||Math.abs(bl-last)/last>=0.0015)&&(Date.now()-lastSend>60000)){ if(gateState[key].suggestion.status==='DISMISSED'){ gateState[key].suggestion.status='PENDING'; gateState[key].suggestion.dismissedAt=null; gateState[key].suggestion.dismissedBy=null; }
        lastSuggestionPrice[key]=bl; lastSuggestionTime[key]=Date.now();
        const sid=Date.now().toString()+Math.random().toString(36).slice(2,6);
        const sug={id:sid,accountId:acct,symbol:sym,type:'BUY_LIMIT',lots:lot,bl:bl,tp:tp,sl:0,reason:'Grid '+nextLevel+' risk'+risk,ts:Date.now(),status:'PENDING'};
        SUGGESTIONS.unshift(sug); if(SUGGESTIONS.length>20)SUGGESTIONS.pop();
        gateState[key].suggestion.id=sid;
        const lines=['🎯 SUGGESTION '+sym+' ['+acct+']','Buy-Limit: '+bl+' | TP: '+tp+' | Lot: '+lot,'Risk: '+risk+'/100 | Cushion: '+cushion+'%','Data: '+gates.D.color+' '+gates.D.val,'Ceiling: '+gates.M.color+' '+gates.M.val,'Budget: '+gates.A.color+' '+gates.A.val,'Margin: '+gates.L.color+' '+gates.L.val,'Grid: '+gates.G.color+' '+gates.G.val,'Floor: '+gates.B3.color+' '+gates.B3.val,'Risk: '+gates.R.color+' '+gates.R.val+' (≤'+riskThr+')','M15 Trend: '+gates.B2.color+' '+gates.B2.val].join('\n');
        try{ if(process.env.TELEGRAM_BOT_TOKEN&&newsConfig.telegramAlert){ sendTelegramWithButtons(lines,[{text:'✅ Execute',callback_data:'exec_'+sid},{text:'✋ Dismiss',callback_data:'dismiss_'+sid}]); } }catch(e){}
        console.log('[ENGINE] SUGGEST',acct,sym,bl,tp,lot);
      }
    }
   }
  }
 }catch(e){console.error('[ENGINE] Error:',e.message);}
}

setInterval(runSuggestionEngineSafe, 10000);


// === v0.18.73: trailing status endpoint ===
app.get('/api/trailing',(req,res)=>{
  const accountId=req.query.accountId;
  const subdir=getInstanceForAccount(accountId);
  if(!subdir){res.json({tickets:[]});return;}
  const tickets=[]; const seen={};
  const files=['trailing_'+accountId+'.csv','trailing_pending_'+accountId+'.csv'];
  for(const fn of files){
    let raw='';
    try{raw=fs.readFileSync(path.join(EA_DIR,subdir,fn),'utf8');}catch(e){continue;}
    for(const line of raw.split('\n')){
      const c=line.split(',');
      const tk=parseInt(c[0]);
      if(!isNaN(tk)&&tk>0&&!seen[tk]){seen[tk]=1;tickets.push({ticket:tk,start:+c[1]||0,stop:+c[2]||0,step:+c[3]||0,dist:+c[4]||0});}
    }
  }
  res.json({tickets});
});

app.get('/api/suggestion-gates',(req,res)=>{
  const {accountId}=req.query; const out=[];
  for(const k in gateState){ if(k.startsWith(accountId+'_')) out.push(gateState[k]); }
  res.json({entries:out});
});

app.post('/api/setup',(req,res)=>{
  const {accountId}=req.body; const subdir=getInstanceForAccount(accountId);
  if(!subdir) return res.json({ok:false});
  const {bl,tp,lot,cushion}=req.body;
  atomicWriteIn(subdir,'setup_'+accountId+'.json',{bl,tp,lot,cushion});
  res.json({ok:true});
});

app.post('/api/suggestions/:id/execute-web',async(req,res)=>{
  const s=SUGGESTIONS.find(x=>x.id===req.params.id);
  if(!s) return res.status(404).json({ok:false,msg:'not found'});
  const out=await queueSuggestionOrder(s,'Dashboard',null,null);
  res.json(out);
});
app.get('/api/suggestions/:id',(req,res)=>{const s=SUGGESTIONS.find(x=>x.id===req.params.id);if(!s)return res.status(404).json({error:'not found'});res.json({id:s.id,status:s.status,resultMsg:s.resultMsg||''});});



function findSuggestionAnywhere(id){
  const s=SUGGESTIONS.find(x=>x.id===id);
  if(s) return {obj:s,store:'SUGGESTIONS'};
  for(const key in gateState){ const g=gateState[key]; if(g&&g.suggestion&&g.suggestion.id===id) return {obj:g.suggestion,store:'gateState',key}; }
  return null;
}

function updateSuggestionStatus(id, status, resultMsg){
  const s=SUGGESTIONS.find(x=>x.id===id);
  if(s){ s.status=status; if(resultMsg) s.resultMsg=resultMsg; }
  for(const key in gateState){
    if(gateState[key].suggestion&&gateState[key].suggestion.id===id){
      gateState[key].suggestion.status=status;
      if(resultMsg) gateState[key].suggestion.resultMsg=resultMsg;
    }
  }
}

function queueSuggestionOrder(s,sourceLabel,chatId,msgId){return new Promise(async(res)=>{
  try{
    const subdir=getInstanceForAccount(s.accountId); const cfg=accountConfig.accounts[s.accountId]||{};
    if(!subdir||cfg.tradeable===false){
      const msg='❌ Account '+s.accountId+' is monitoring-only.';
      sendTelegram(msg);
      updateSuggestionStatus(s.id,'FAILED',msg);
      if(chatId){try{await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/editMessageReplyMarkup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chatId,message_id:msgId,reply_markup:{inline_keyboard:[[{text:'❌ Monitoring-only',callback_data:'noop'}]]}})});}catch(e){}}
      res({ok:false,msg}); return;
    }
    const cmdId=(Date.now()+1).toString();
    const setup=readJsonIn(subdir,'setup_'+s.accountId+'.json')||{};const td=trailingDefaults[s.symbol]||{};const tStart=td.start!=null?td.start:(parseFloat(setup.trailingStart)||15);const tStop=td.stop!=null?td.stop:(parseFloat(setup.trailingStop)||10);const tStep=td.step!=null?td.step:(parseFloat(setup.trailingStep)||1);const cmd={id:cmdId,accountId:s.accountId,action:'OPEN',symbol:s.symbol,type:'BUY_LIMIT',lots:s.lots,price:s.bl,sl:s.sl,tp:s.tp,trailingStart:tStart,trailingStop:tStop,trailingStep:tStep,status:'PENDING',createdAt:Date.now()};
    const q=commandQueues.get(s.accountId)||[]; q.push(cmd); commandQueues.set(s.accountId,q); pumpCommands();
    console.log('[EXECUTE] Queued command',cmdId,'for suggestion',s.id,'account',s.accountId);
    const t0=Date.now();
    const iv=setInterval(async()=>{
      try{
        // Check if order was placed by looking at orders file
        const ordersFile='orders_'+s.accountId+'_XAUUSD.json';
        const ordersRaw=readJsonIn(getInstanceForAccount(s.accountId),ordersFile);
        const orders=Array.isArray(ordersRaw)?ordersRaw:(ordersRaw&&ordersRaw.orders?ordersRaw.orders:[]);
        const matchingOrder=orders.find(o=>o.symbol===s.symbol&&Math.abs(parseFloat(o.price)-s.bl)<0.01&&parseFloat(o.lots)===s.lots);
        if(matchingOrder){
          clearInterval(iv);
          const ok=true;
          const outcome='✅ Order placed (from '+sourceLabel+'): '+s.symbol+' BL '+s.bl+' TP '+s.tp+' ticket '+matchingOrder.ticket;
          updateSuggestionStatus(s.id,'EXECUTED',outcome);
          try{ sendTelegram(outcome); }catch(e){console.error('[TELEGRAM] send error:',e.message);}
          if(chatId){ try{ await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/editMessageReplyMarkup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chatId,message_id:msgId,reply_markup:{inline_keyboard:[[{text:'✅ Executed (ticket '+matchingOrder.ticket+')',callback_data:'noop'}]]}})});}catch(e){console.error('[TELEGRAM] edit error:',e.message);} }
          res({ok,msg:outcome});
        } else if(Date.now()-t0>30000){
          clearInterval(iv);
          const outcome='⚠️ No EA response in 30s (from '+sourceLabel+'): '+s.symbol+' BL '+s.bl;
          updateSuggestionStatus(s.id,'TIMEOUT',outcome);
          try{ sendTelegram(outcome); }catch(e){}
          if(chatId){ try{ await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/editMessageReplyMarkup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chatId,message_id:msgId,reply_markup:{inline_keyboard:[[{text:'⚠️ Timeout',callback_data:'noop'}]]}})});}catch(e){} }
          res({ok:false,msg:outcome});
        }
      }catch(e){console.error('[EXECUTE] poll error:',e.message);}
    },1000);
  }catch(e){
    console.error('[EXECUTE] queueSuggestionOrder error:',e.message);
    res({ok:false,msg:'Error: '+e.message});
  }
});}

app.post('/api/trailing/update',(req,res)=>{
  console.log('[TRAILING-UPDATE] hit', JSON.stringify(req.body));
  const {accountId,mode,key,start,stop,step,symbol}=req.body; const subdir=getInstanceForAccount(accountId);
  if(!subdir) return res.json({ok:false,msg:'no instance'});
  const file = mode==='pending' ? 'trailing_pending_'+accountId+'.csv' : 'trailing_'+accountId+'.csv';
  const fp=path.join(EA_DIR,subdir,file);
  let raw=''; try{ raw=fs.readFileSync(fp,'utf8'); }catch(e){ return res.json({ok:false,msg:'no file'}); }
  const lines=raw.split(/\r?\n/).filter(l=>l.trim());
  let found=false;
  const out=lines.map(line=>{ const c=line.split(',');
    if(mode==='pending'){ if(String(parseInt(c[0]))===String(key)){ c[1]=start;c[2]=stop;c[3]=step;found=true; } }
    else { if(String(parseInt(c[0]))===String(key)){ c[1]=start;c[2]=stop;c[3]=step;found=true; } }
    return c.join(','); });
  if(!found){ if(mode==='pending'){ out.push(key+','+start+','+stop+','+step); } else { out.push(key+','+start+','+stop+','+step+',0.0'); } }
  try{ fs.writeFileSync(fp,out.join('\n')+'\n'); return res.json({ok:true}); }catch(e){ return res.json({ok:false,msg:e.message}); }
});
app.post('/api/risk-threshold',(req,res)=>{const {symbol,value}=req.body;if(value==null||value===''){delete riskThresholds[symbol];}else{riskThresholds[symbol]=Math.max(0,Math.min(100,Number(value)));}saveJson('risk-thresholds.json',riskThresholds);res.json({ok:true,thresholds:riskThresholds});});
app.get('/api/risk-thresholds',(req,res)=>{res.json({thresholds:riskThresholds});});
app.get('/api/trailing-defaults',(req,res)=>{res.json({defaults:trailingDefaults});});
app.post('/api/trailing-defaults',(req,res)=>{const {symbol,start,stop,step}=req.body;if(symbol){trailingDefaults[symbol]={start:parseFloat(start)||15,stop:parseFloat(stop)||10,step:parseFloat(step)||1};saveJson('trailing-defaults.json',trailingDefaults);}res.json({ok:true,defaults:trailingDefaults});});
app.get('/api/setup',(req,res)=>{const {accountId}=req.query;const subdir=getInstanceForAccount(accountId);if(!subdir)return res.json({});res.json(readJsonIn(subdir,'setup_'+accountId+'.json')||{});});

// Delete any registered webhook so getUpdates can receive callback_query (Dismiss/Execute)
(async function(){ try{ if(process.env.TELEGRAM_BOT_TOKEN){ const r=await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/deleteWebhook'); const j=await r.json(); console.log('[TG] deleteWebhook ->', j.ok, j.description||''); } }catch(e){ console.error('[TG] deleteWebhook error:', e.message); } })();

app.get('/api/trailing/full',(req,res)=>{
  const accountId=req.query.accountId; const subdir=getInstanceForAccount(accountId);
  if(!subdir) return res.json({active:[],pending:[]});
  const active=[], pending=[];
  try{ fs.readFileSync(path.join(EA_DIR,subdir,'trailing_'+accountId+'.csv'),'utf8').split(/\r?\n/).forEach(line=>{ const c=line.split(','); if(c[0]&&/^\d+$/.test(c[0].trim())) active.push({ticket:parseInt(c[0]),start:+c[1]||0,stop:+c[2]||0,step:+c[3]||0,dist:+c[4]||0}); }); }catch(e){}
  try{ fs.readFileSync(path.join(EA_DIR,subdir,'trailing_pending_'+accountId+'.csv'),'utf8').split(/\r?\n/).forEach(line=>{ const c=line.split(','); if(c[0]&&c[0].trim()){const t=parseInt(c[0]);pending.push({ticket:isNaN(t)?null:t,symbol:c[0].trim(),start:+c[1]||0,stop:+c[2]||0,step:+c[3]||0});} }); }catch(e){}
  res.json({active,pending});
});
