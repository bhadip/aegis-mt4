const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const VERSION = fs.readFileSync(path.join(__dirname, '..', 'VERSION'), 'utf8').trim();
const PORT = process.env.PORT || 8765;
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const app = express();
app.use(express.json({ limit: '2mb' }));

const stateCache = new Map();
const commandQueues = new Map();
const candleCache = new Map();
const suggestions = [];
let modeState = { mode: 'semi', strategy: { name: 'default', riskPct: 1, maxLots: 0.10, dailyLossLimit: 2, engineRunning: false } };
let newsConfig = { enabled: true, scheduleMin: 15, telegramAlert: false, impactThreshold: 'high', keywords: ['CPI','FOMC','NFP','rate','inflation'], feeds: { '.ND-': ['https://www.investing.com/rss/news_285.rss'], 'XAUUSD': ['https://www.investing.com/rss/news_301.rss'] } };
let eaConfig = { baseLot: 0.01, gridDistance: 100, equityMultiplier: 1000, gridMin: 50, gridMax: 300, gridStepPct: 25, athThrPct: 0.15, tpMin: 10, tpMax: 120, tier1Mult: 0.1, tierStep: 0.2 };

try { modeState = Object.assign(modeState, JSON.parse(fs.readFileSync(path.join(DATA_DIR,'mode.json'),'utf8'))); } catch(_){}
try { newsConfig = Object.assign(newsConfig, JSON.parse(fs.readFileSync(path.join(DATA_DIR,'news.json'),'utf8'))); } catch(_){}
try { eaConfig = Object.assign(eaConfig, JSON.parse(fs.readFileSync(path.join(DATA_DIR,'ea-config.json'),'utf8'))); } catch(_){}
function saveJson(name, obj){ try { fs.writeFileSync(path.join(DATA_DIR,name), JSON.stringify(obj)); } catch(e){} }

app.get('/api/health', (req, res) => res.json({ status: 'ok', version: VERSION }));
app.get('/api/mode', (req, res) => res.json(modeState));
app.post('/api/mode', (req, res) => { modeState.mode = (req.body.mode === 'auto') ? 'auto' : 'semi'; saveJson('mode.json', modeState); res.json(modeState); });
app.post('/api/strategy', (req, res) => { modeState.strategy = Object.assign({}, modeState.strategy, req.body.strategy || {}); saveJson('mode.json', modeState); res.json(modeState); });

app.get('/api/news/config', (req, res) => res.json(newsConfig));
app.post('/api/news/config', (req, res) => { newsConfig = Object.assign({}, newsConfig, req.body); saveJson('news.json', newsConfig); res.json(newsConfig); });

app.get('/api/ea-config', (req, res) => res.json(eaConfig));
app.post('/api/ea-config', (req, res) => { eaConfig = Object.assign({}, eaConfig, req.body); saveJson('ea-config.json', eaConfig); res.json(eaConfig); });

async function scanInstrument(instrument) {
  const feeds = (newsConfig.feeds && newsConfig.feeds[instrument]) || [];
  const items = [];
  for (const url of feeds) {
    try {
      const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 3000);
      const r = await fetch(url, { signal: ctrl.signal }); clearTimeout(to);
      const txt = await r.text();
      const re = /<item>([\s\S]*?)<\/item>/g; let m;
      while ((m = re.exec(txt)) && items.length < 10) {
        const block = m[1];
        const title = (block.match(/<title>([\s\S]*?)<\/title>/) || [,''])[1].replace(/<!\[CDATA\[|\]\]>/g,'').trim();
        const matched = newsConfig.keywords.filter(k => title.toLowerCase().includes(k.toLowerCase()));
        if (matched.length) items.push({ title, source: url, time: (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [,''])[1].trim(), impact: 'high', keywordsMatched: matched });
      }
    } catch (e) {}
  }
  return { instrument, status: items.length ? 'ok' : (feeds.length ? 'offline' : 'no_feeds'), items };
}
app.get('/api/news/scan', async (req, res) => {
  if (!newsConfig.enabled) return res.json({ enabled: false, scans: [] });
  const [a, b] = await Promise.all([scanInstrument('.ND-'), scanInstrument('XAUUSD')]);
  res.json({ enabled: true, scans: [a, b] });
});

function makeSuggestion(text, instrument) {
  const s = { id: Date.now().toString(), text, instrument, ts: Date.now(), status: 'PENDING' };
  suggestions.unshift(s); if (suggestions.length > 20) suggestions.pop();
  if (process.env.TELEGRAM_BOT_TOKEN && newsConfig.telegramAlert) {
    const kb = { inline_keyboard: [[ { text: '✅ Execute', callback_data: 'EXEC:' + s.id }, { text: '✋ Leave It', callback_data: 'LEAVE:' +s.id } ]] };
    fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: '🚨 Aegis suggestion [' + instrument + ']\n' + text, reply_markup: kb }) }).catch(()=>{});
  }
  return s;
}
app.get('/api/suggestion/latest', (req, res) => res.json(suggestions.find(s => s.status === 'PENDING') || null));
app.post('/api/suggestion/:id/execute', (req, res) => {
  const s = suggestions.find(x => x.id === req.params.id); if (!s) return res.status(404).json({ error: 'not found' });
  const cmd = { id: (Date.now()+1).toString(), accountId: req.body.accountId || '502563413', action: 'OPEN', symbol: s.instrument, type: 'BUY', lots: 0.01, sl: 0, tp: 0, status: 'PENDING', createdAt: Date.now() };
  if (!commandQueues.has(cmd.accountId)) commandQueues.set(cmd.accountId, []);
  commandQueues.get(cmd.accountId).push(cmd);
  s.status = 'EXECUTED';
  if (process.env.TELEGRAM_BOT_TOKEN) fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: '✅ Executed suggestion ' + s.id }) }).catch(()=>{});
  res.json({ status: 'queued', command: cmd, suggestion: s });
});
app.post('/api/suggestion/:id/dismiss', (req, res) => {
  const s = suggestions.find(x => x.id === req.params.id); if (!s) return res.status(404).json({ error: 'not found' });
  s.status = 'DISMISSED'; res.json({ status: 'dismissed', suggestion: s });
});

app.post('/api/state', (req, res) => { 
  const { accountId } = req.query; console.log('[IN] /api/state accountId=', accountId, 'orders=', req.body.openOrders, 'eq=', req.body.equity); 
  if (!accountId) return res.status(400).json({ error: 'accountId required' }); 
  stateCache.set(accountId, { ...req.body, timestamp: Date.now() }); 
  wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(JSON.stringify({ type: 'STATE_UPDATE', accountId, data: req.body })); }); 
  res.json({ status: 'received' }); 
});

app.get('/api/commands', (req, res) => { const { accountId, lastId } = req.query; if (!accountId) return res.status(400).json({ error: 'accountId required' }); const q = commandQueues.get(accountId) || []; const next = q.find(c => c.id > (lastId || '0')); res.json(next || {}); });
app.post('/api/commands', (req, res) => { const { accountId, action } = req.body; if (!accountId || !action) return res.status(400).json({ error: 'accountId and action required' }); const command = { id: Date.now().toString(), ...req.body, status: 'PENDING', createdAt: Date.now() }; if (!commandQueues.has(accountId)) commandQueues.set(accountId, []); commandQueues.get(accountId).push(command); res.json({ status: 'queued', command }); });

app.post('/api/candles/push', (req, res) => { const { symbol, tf } = req.query; console.log('[IN] /api/candles/push', symbol, tf, 'count=', (req.body.candles||[]).length); const { candles } = req.body; if (!symbol || !tf || !Array.isArray(candles)) return res.status(400).json({ error: 'symbol,tf,candles required' }); candleCache.set(symbol+'|'+tf, { candles, ts: Date.now() }); res.json({ status: 'cached', count: candles.length }); });
app.get('/api/candles', (req, res) => {
  const { symbol = '.ND-', tf = 'H1', accountId } = req.query;
  const key = symbol + '|' + tf;
  const hit = candleCache.get(key);
  if (hit && (Date.now() - hit.ts) < 60000) return res.json({ symbol, tf, source: 'mt4', candles: hit.candles });
  if (accountId) { const cmd = { id: Date.now().toString(), accountId, action: 'CANDLE_REQUEST', symbol, tf, count: 300, status: 'PENDING', createdAt: Date.now() }; if (!commandQueues.has(accountId)) commandQueues.set(accountId, []); commandQueues.get(accountId).push(cmd); }
  // NO MOCK: return empty array when no real data
  res.json({ symbol, tf, source: 'none', candles: [] });
});

// REAL positions from EA state
app.get('/api/positions', (req, res) => {
  const { accountId } = req.query;
  const state = accountId ? stateCache.get(accountId) : null;
  if (state && state.openOrders > 0) {
    res.json([{ ticket: 9999, symbol: 'CONNECTED', type: 'INFO', lots: 0, openPrice: 0, sl: 0, tp: 0, current: 0, profit: 0, note: `EA connected. ${state.openOrders} orders active. Balance: ${state.balance}` }]);
  } else {
    res.json([]);
  }
});
app.get('/api/orders', (req, res) => res.json([]));

// GATES endpoint: computes all boolean gates for Fully-Autonomous mode
app.get('/api/gates', (req, res) => {
  const { accountId } = req.query;
  const state = accountId ? stateCache.get(accountId) : null;
  if (!state) return res.json({ connected: false, gates: {} });
  
  const equity = state.equity || 0;
  const balance = state.balance || 0;
  const marginLevel = state.marginLevel || 0;
  const openOrders = state.openOrders || 0;
  
  // Exposure cap: floor(equity / $500) * 0.01 for ND100, / $750 for XAUUSD
  const maxLotsND = Math.floor(equity / 500) * 0.01;
  const maxLotsGold = Math.floor(equity / 750) * 0.01;
  
  // Margin safety
  let marginStatus = 'safe';
  if (marginLevel < 500) marginStatus = 'danger';
  else if (marginLevel < 1000) marginStatus = 'warning';
  else if (marginLevel >= 2000) marginStatus = 'very-safe';
  
  // Gates (all must be true to open a trade)
  const gates = {
    systemActive: modeState.strategy.engineRunning !== false,
    algoOn: modeState.strategy.engineRunning !== false,
    marginSafe: marginLevel >= 1000,
    exposureOK: openOrders * 0.01 < maxLotsND, // simplified
    h1TrendOK: true, // placeholder, EA will compute RSI
    athZoneOK: true, // placeholder, EA will compute ATH
    gridDistanceOK: true // placeholder, EA will compute grid
  };
  
  res.json({ connected: true, equity, balance, marginLevel, openOrders, maxLotsND, maxLotsGold, marginStatus, gates });
});

app.post('/api/suggestion/demo', (req, res) => res.json(makeSuggestion(req.body.text || 'Demo suggestion', req.body.instrument || '.ND-')));
app.use(express.static(path.join(__dirname, '..', 'web')));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
wss.on('connection', () => console.log('WS client connected'));

if (process.env.TELEGRAM_BOT_TOKEN) {
  let offset = 0;
  (async function poll() {
    while (true) {
      try {
        const r = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getUpdates?offset=${offset}&timeout=30`);
        const j = await r.json();
        for (const u of (j.result || [])) { 
          offset = u.update_id + 1; const cb = u.callback_query; if (!cb) continue;
          const [act, id] = (cb.data || '').split(':');
          if (act === 'EXEC') { const cmd = { id: (Date.now()+1).toString(), accountId: '502563413', action: 'OPEN', symbol: '.ND-', type: 'BUY', lots: 0.01, sl:0, tp:0, status:'PENDING', createdAt: Date.now() }; if (!commandQueues.has(cmd.accountId)) commandQueues.set(cmd.accountId, []); commandQueues.get(cmd.accountId).push(cmd); }
          await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/answerCallbackQuery`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ callback_query_id: cb.id, text: act === 'EXEC' ? 'Queued to MT4' : 'Dismissed' }) }).catch(()=>{});
        }
      } catch (e) { await new Promise(r => setTimeout(r, 5000)); }
    }
  })();
}
server.listen(PORT, () => console.log(`Aegis MT4 Bridge v${VERSION} on :${PORT}`));
