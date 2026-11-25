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

// Mock candle data (widened range so Buy-Limit & TP are both visible)
app.get('/api/candles', (req, res) => {
    const { symbol = '.ND-', tf = 'H1' } = req.query;
    const basePrice = symbol === 'XAUUSD' ? 2640 : 15280;
    const candles = [];
    let time = Math.floor(Date.now() / 1000) - (500 * 3600);
    for (let i = 0; i < 500; i++) {
        const open = basePrice + (Math.random() - 0.5) * 200; // wider range
        const close = open + (Math.random() - 0.5) * 150;
        const high = Math.max(open, close) + Math.random() * 50;
        const low = Math.min(open, close) - Math.random() * 50;
        candles.push({ time: time + (i * 3600), open, high, low, close });
    }
    res.json({ symbol, tf, candles });
});

app.use(express.static(path.join(__dirname, '..', 'web')));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
wss.on('connection', (ws) => {
    console.log('WS client connected');
    ws.on('close', () => console.log('WS client disconnected'));
});

server.listen(PORT, () => console.log(`Aegis MT4 Bridge v${VERSION} on :${PORT}`));
