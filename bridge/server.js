const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const VERSION = fs.readFileSync(path.join(__dirname, '..', 'VERSION'), 'utf8').trim();
const PORT = process.env.PORT || 8765;

const app = express();
app.use(express.json({ limit: '1mb' }));

const stateCache = new Map();
const commandQueues = new Map();

app.get('/api/health', (req, res) => res.json({ status: 'ok', version: VERSION }));

app.post('/api/state', (req, res) => {
    const { accountId } = req.query;
    if (!accountId) return res.status(400).json({ error: 'accountId required' });
    stateCache.set(accountId, { ...req.body, timestamp: Date.now() });
    wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(JSON.stringify({ type: 'STATE_UPDATE', accountId, data: req.body })); });
    res.json({ status: 'received' });
});

app.get('/api/commands', (req, res) => {
    const { accountId, lastId } = req.query;
    if (!accountId) return res.status(400).json({ error: 'accountId required' });
    const queue = commandQueues.get(accountId) || [];
    res.json(queue.filter(cmd => cmd.id > (lastId || '0')));
});

app.post('/api/commands', (req, res) => {
    const { accountId, action } = req.body;
    if (!accountId || !action) return res.status(400).json({ error: 'accountId and action required' });
    const command = { id: Date.now().toString(), ...req.body, status: 'PENDING', createdAt: Date.now() };
    if (!commandQueues.has(accountId)) commandQueues.set(accountId, []);
    commandQueues.get(accountId).push(command);
    res.json({ status: 'queued', command });
});

// Mock candle data
app.get('/api/candles', (req, res) => {
    const { symbol = '.ND-', tf = 'H1' } = req.query;
    const basePrice = symbol === 'XAUUSD' ? 2640 : 15280;
    const candles = [];
    let time = Math.floor(Date.now() / 1000) - (500 * 3600);
    for (let i = 0; i < 500; i++) {
        const open = basePrice + (Math.random() - 0.5) * 200;
        const close = open + (Math.random() - 0.5) * 150;
        const high = Math.max(open, close) + Math.random() * 50;
        const low = Math.min(open, close) - Math.random() * 50;
        candles.push({ time: time + (i * 3600), open, high, low, close });
    }
    res.json({ symbol, tf, candles });
});

// NEW: Trend data endpoint (last 10 candles' highs and lows)
app.get('/api/trend-data', (req, res) => {
    const { symbol = '.ND-', tf = 'H1', lookback = 10 } = req.query;
    const basePrice = symbol === 'XAUUSD' ? 2640 : 15280;
    const baseTime = Math.floor(Date.now() / 1000) - (500 * 3600);
    
    // Generate mock candles for the last 'lookback' period
    const recentCandles = [];
    let t = baseTime + (500 - parseInt(lookback)) * 3600;
    for (let i = 0; i < parseInt(lookback); i++) {
        const open = basePrice + (Math.random() - 0.5) * 200;
        const close = open + (Math.random() - 0.5) * 150;
        const high = Math.max(open, close) + Math.random() * 50;
        const low = Math.min(open, close) - Math.random() * 50;
        recentCandles.push({ time: t + (i * 3600), high, low });
    }
    
    res.json({
        highs: recentCandles.map(c => ({ time: c.time, value: c.high })),
        lows: recentCandles.map(c => ({ time: c.time, value: c.low }))
    });
});

// Mock positions
app.get('/api/positions', (req, res) => {
    res.json([
        { ticket: 1001, symbol: '.ND-', type: 'BUY', lots: 0.10, openPrice: 15280, sl: 15200, tp: 15440, current: 15320, profit: 40.00 },
        { ticket: 1002, symbol: 'XAUUSD', type: 'SELL', lots: 0.05, openPrice: 2645, sl: 2660, tp: 2620, current: 2638.5, profit: 3.25 }
    ]);
});

// Mock pending orders
app.get('/api/orders', (req, res) => {
    res.json([
        { ticket: 2001, symbol: '.ND-', type: 'BUY LIMIT', lots: 0.01, price: 15180, sl: 15100, tp: 15340 },
        { ticket: 2002, symbol: 'XAUUSD', type: 'SELL LIMIT', lots: 0.01, price: 2680, sl: 2700, tp: 2640 }
    ]);
});

// Mock patterns
app.get('/api/patterns', (req, res) => {
    res.json([
        { name: 'Bullish Engulfing', time: Math.floor(Date.now() / 1000) - 7200, location: 15280, type: 'bullish' },
        { name: 'Doji Star', time: Math.floor(Date.now() / 1000) - 14400, location: 15350, type: 'neutral' }
    ]);
});

app.use(express.static(path.join(__dirname, '..', 'web')));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
wss.on('connection', (ws) => console.log('WS client connected'));

server.listen(PORT, () => console.log(`Aegis MT4 Bridge v${VERSION} on :${PORT}`));
