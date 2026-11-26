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
const candleCache = new Map();          // key symbol|tf -> {candles, ts}
const suggestions = [];                 // {id, text, instrument, ts, status}
let modeState = { mode: 'semi', strategy: { name: 'default', riskPct: 1, maxLots: 0.10, dailyLossLimit: 2, engineRunning: false } };
let newsConfig = {
  enabled: true, scheduleMin: 15, telegramAlert: false, impactThreshold: 'high',
  keywords: ['CPI','FOMC','NFP','rate','inflation'],
  feeds: { '.ND-': ['https://www.investing.com/rss/news_285.rss'], 'XAUUSD': ['https://www.investing.com/rss/news_301.rss'] }
};
// load persisted
try { modeState = Object.assign(modeState, JSON.parse(fs.readFileSync(path.join(DATA_DIR,'mode.json'),'utf8'))); } catch(_){}
try { newsConfig = Object.assign(newsConfig, JSON.parse(fs.readFileSync(path.join(DATA_DIR,'news.json'),'utf8'))); } catch(_){}

function saveJson(name, obj){ try { fs.writeFileSync(path.join(DATA_DIR,name), JSON.stringify(obj)); } catch(e){ console.error('save', e.message); } }

app.get('/api/health', (req, res) => res.json({ status: 'ok', version: VERSION }));

// ---- mode + strategy ----
app.get('/api/mode', (req, res) => res.json(modeState));
app.post('/api/mode', (req, res) => { modeState.mode = (req.body.mode === 'auto') ? 'auto' : 'semi'; saveJson('mode.json', modeState); res.json(modeState); });
app.post('/api/strategy', (req, res) => { modeState.strategy = Object.assign({}, modeState.strategy, req.body.strategy || {}); saveJson('mode.json', modeState); res.json(modeState); });

// ---- news config + scan (2 concurrent instruments) ----
app.get('/api/news/config', (req, res) => res.json(newsConfig));
app.post('/api/news/config', (req, res) => { newsConfig = Object.assign({}, newsConfig, req.body); saveJson('news.json', newsConfig); res.json(newsConfig); });

async function scanInstrument(instrument) {
  const feeds = (newsConfig.feeds && newsConfig.feeds[instrument]) || [];
  const items = [];
  for (const url of feeds) {
    try {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 3000);
      const r = await fetch(url, { signal: ctrl.signal });
      clearTimeout(to);
      const txt = await r.text();
      const re = /<item>([\s\S]*?)<\/item>/g; let m;
      while ((m = re.exec(txt)) && items.length < 10) {
        const block = m[1];
        const title = (block.match(/<title>([\s\S]*?)<\/title>/) || [,''])[1].replace(/<!\[CDATA\[|\]\]>/g,'').trim();
        const pub = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [,''])[1].trim();
        const matched = newsConfig.keywords.filter(k => title.toLowerCase().includes(k.toLowerCase()));
        if (matched.length) items.push({ title, source: url, time: pub, impact: 'high', keywordsMatched: matched });
      }
    } catch (e) { /* offline/timeout -> skip this feed */ }
  }
  return { instrument, status: items.length ? 'ok' : (feeds.length ? 'offline' : 'no_feeds'), items };
}
app.get('/api/news/scan', async (req, res) => {
  if (!newsConfig.enabled) return res.json({ enabled: false, scans: [] });
  const [a, b] = await Promise.all([scanInstrument('.ND-'), scanInstrument('XAUUSD')]);
  res.json({ enabled: true, scans: [a, b] });
});

// ---- suggestions (web-native Execute/Leave It; Telegram mirror if token set) ----
function makeSuggestion(text, instrument) {
  const s = { id: Date.now().toString(), text, instrument, ts: Date.now(), status: 'PENDING' };
  suggestions.unshift(s); if (suggestions.length > 20) suggestions.pop();
  if (process.env.TELEGRAM_BOT_TOKEN && newsConfig.telegramAlert) {
    const kb = { inline_keyboard: [[ { text: '✅ Execute', callback_data: 'EXEC:' + s.id }, { text: '✋ Leave It', callback_data: 'LEAVE:' + s.id } ]] };
    fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: '🚨 Aegis suggestion [' + instrument + ']\n' + text, reply_markup: kb })
    }).catch(e => console.error('tg send', e.message));
  }
  return s;
}
app.get('/api/suggestion/latest', (req, res) => res.json(suggestions.find(s => s.status === 'PENDING') || null));
app.post('/api/suggestion/:id/execute', (req, res) => {
  const s = suggestions.find(x => x.id === req.params.id); if (!s) return res.status(404).json({ error: 'not found' });
  // enqueue an OPEN command derived from the suggestion (demo payload)
  const cmd = { id: (Date.now()+1).toString(), accountId: req.body.accountId || '502563413', action: 'OPEN', symbol: s.instrument, type: 'BUY', lots: 0.01, sl: 0, tp: 0, status: 'PENDING', createdAt: Date.now() };
  if (!commandQueues.has(cmd.accountId)) commandQueues.set(cmd.accountId, []);
  commandQueues.get(cmd.accountId).push(cmd);
  s.status = 'EXECUTED';
  if (process.env.TELEGRAM_BOT_TOKEN) fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: '✅ Executed suggestion ' + s.id + ' (queued to MT4).' }) }).catch(()=>{});
  res.json({ status: 'queued', command: cmd, suggestion: s });
});
app.post('/api/suggestion/:id/dismiss', (req, res) => {
  const s = suggestions.find(x => x.id === req.params.id); if (!s) return res.status(404).json({ error: 'not found' });
  s.status = 'DISMISSED'; res.json({ status: 'dismissed', suggestion: s });
});

// ---- state from MT4 ----
app.post('/api/state', (req, res) => { const { accountId } = req.query; if (!accountId) return res.status(400).json({ error: 'accountId required' }); stateCache.set(accountId, { ...req.body, timestamp: Date.now() }); wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(JSON.stringify({ type: 'STATE_UPDATE', accountId, data: req.body })); }); res.json({ status: 'received' }); });

// ---- commands: return SINGLE next command object for the EA ----
app.get('/api/commands', (req, res) => { const { accountId, lastId } = req.query; if (!accountId) return res.status(400).json({ error: 'accountId required' }); const q = commandQueues.get(accountId) || []; const next = q.find(c => c.id > (lastId || '0')); res.json(next || {}); });
app.post('/api/commands', (req, res) => { const { accountId, action } = req.body; if (!accountId || !action) return res.status(400).json({ error: 'accountId and action required' }); const command = { id: Date.now().toString(), ...req.body, status: 'PENDING', createdAt: Date.now() }; if (!commandQueues.has(accountId)) commandQueues.set(accountId, []); commandQueues.get(accountId).push(command); res.json({ status: 'queued', command }); });

// ---- candles: serve cache if fresh else mock + lazily enqueue a CANDLE_REQUEST for the EA ----
function mockCandles(symbol) { const base = symbol === 'XAUUSD' ? 2640 : 15280; const out = []; let t = Math.floor(Date.now()/1000) - 500*3600; for (let i=0;i<500;i++){ const o=base+(Math.random()-0.5)*200; const c=o+(Math.random()-0.5)*150; const h=Math.max(o,c)+Math.random()*50; const l=Math.min(o,c)-Math.random()*50; out.push({time:t+i*3600,open:o,high:h,low:l,close:c}); } return out; }
app.post('/api/candles/push', (req, res) => { const { symbol, tf } = req.query; const { candles } = req.body; if (!symbol || !tf || !Array.isArray(candles)) return res.status(400).json({ error: 'symbol,tf,candles required' }); candleCache.set(symbol+'|'+tf, { candles, ts: Date.now() }); res.json({ status: 'cached', count: candles.length }); });
app.get('/api/candles', (req, res) => {
  const { symbol = '.ND-', tf = 'H1', accountId } = req.query;
  const key = symbol + '|' + tf;
  const hit = candleCache.get(key);
  if (hit && (Date.now() - hit.ts) < 60000) return res.json({ symbol, tf, source: 'mt4', candles: hit.candles });
  if (accountId) { const cmd = { id: Date.now().toString(), accountId, action: 'CANDLE_REQUEST', symbol, tf, count: 300, status: 'PENDING', createdAt: Date.now() }; if (!commandQueues.has(accountId)) commandQueues.set(accountId, []); commandQueues.get(accountId).push(cmd); }
  const data = hit ? hit.candles : mockCandles(symbol);
  res.json({ symbol, tf, source: hit ? 'mt4-stale' : 'mock', candles: data });
});

app.get('/api/positions', (req, res) => res.json([ { ticket: 1001, symbol: '.ND-', type: 'BUY', lots: 0.10, openPrice: 15280, sl: 15200, tp: 15440, current: 15320, profit: 40.00 }, { ticket: 1002, symbol: 'XAUUSD', type: 'SELL', lots: 0.05, openPrice: 2645, sl: 2660, tp: 2620, current: 2638.5, profit: 3.25 } ]));
app.get('/api/orders', (req, res) => res.json([ { ticket: 2001, symbol: '.ND-', type: 'BUY LIMIT', lots: 0.01, price: 15180, sl: 15100, tp: 15340 }, { ticket: 2002, symbol: 'XAUUSD', type: 'SELL LIMIT', lots: 0.01, price: 2680, sl: 2700, tp: 2640 } ]));

// demo suggestion generator (so web flow is testable without Telegram/real news)
app.post('/api/suggestion/demo', (req, res) => res.json(makeSuggestion(req.body.text || 'Bullish Engulfing at support — consider raising Buy-Limit to 15285.', req.body.instrument || '.ND-')));

app.use(express.static(path.join(__dirname, '..', 'web')));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
wss.on('connection', () => console.log('WS client connected'));

// Telegram long-poll callback handler (only if token present)
if (process.env.TELEGRAM_BOT_TOKEN) {
  let offset = 0;
  (async function poll() {
    while (true) {
      try {
        const r = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getUpdates?offset=${offset}&timeout=30`);
        const j = await r.json();
        for (const u of (j.result || [])) { offset = u.update_id + 1; const cb = u.callback_query; if (!cb) continue;
          const [act, id] = (cb.data || '').split(':');
          if (act === 'EXEC') { const cmd = { id: (Date.now()+1).toString(), accountId: '502563413', action: 'OPEN', symbol: '.ND-', type: 'BUY', lots: 0.01, sl:0, tp:0, status:'PENDING', createdAt: Date.now() }; if (!commandQueues.has(cmd.accountId)) commandQueues.set(cmd.accountId, []); commandQueues.get(cmd.accountId).push(cmd); }
          await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/answerCallbackQuery`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ callback_query_id: cb.id, text: act === 'EXEC' ? 'Queued to MT4' : 'Dismissed' }) }).catch(()=>{});
        }
      } catch (e) { await new Promise(r => setTimeout(r, 5000)); }
    }
  })();
}

server.listen(PORT, () => console.log(`Aegis MT4 Bridge v${VERSION} on :${PORT}`));
