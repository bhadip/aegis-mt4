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
    wss.clients.forEach(c => {
        if (c.readyState === WebSocket.OPEN)
            c.send(JSON.stringify({ type: 'STATE_UPDATE', accountId, data: req.body }));
    });
    res.json({ status: 'received' });
});

app.get('/api/commands', (req, res) => {
    const { accountId, lastId } = req.query;
    if (!accountId) return res.status(400).json({ error: 'accountId required' });
    const queue = commandQueues.get(accountId) || [];
    const newCommands = queue.filter(cmd => cmd.id > (lastId || '0'));
    res.json(newCommands);
});

app.post('/api/commands', (req, res) => {
    const { accountId, action } = req.body;
    if (!accountId || !action) return res.status(400).json({ error: 'accountId and action required' });
    const command = { id: Date.now().toString(), ...req.body, status: 'PENDING', createdAt: Date.now() };
    if (!commandQueues.has(accountId)) commandQueues.set(accountId, []);
    commandQueues.get(accountId).push(command);
    res.json({ status: 'queued', command });
});

app.use(express.static(path.join(__dirname, '..', 'web')));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
wss.on('connection', (ws) => {
    console.log('WS client connected');
    ws.on('close', () => console.log('WS client disconnected'));
});

server.listen(PORT, () => {
    console.log(`Aegis MT4 Bridge v${VERSION} listening on :${PORT}`);
    console.log(`Network: http://192.168.50.2:${PORT}`);
});
