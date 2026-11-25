const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const VERSION = fs.readFileSync(path.join(__dirname, '..', 'VERSION'), 'utf8').trim();
const PORT = process.env.PORT || 8765;

const app = express();
app.use(express.json({ limit: '1mb' }));

// In-memory state cache (keyed by accountId)
const stateCache = new Map();
// Command queue (keyed by accountId, value is array of commands)
const commandQueues = new Map();

// Health endpoint
app.get('/api/health', (req, res) => res.json({ status: 'ok', version: VERSION }));

// MT4 pushes state here
app.post('/api/state', (req, res) => {
    const { accountId } = req.body;
    if (!accountId) return res.status(400).json({ error: 'accountId required' });
    
    stateCache.set(accountId, { ...req.body, timestamp: Date.now() });
    
    // Broadcast to connected WebSocket clients
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({ type: 'STATE_UPDATE', accountId, data: req.body }));
        }
    });
    
    res.json({ status: 'received' });
});

// MT4 polls this for commands
app.get('/api/commands', (req, res) => {
    const { accountId, lastId } = req.query;
    if (!accountId) return res.status(400).json({ error: 'accountId required' });
    
    const queue = commandQueues.get(accountId) || [];
    // Filter commands newer than lastId
    const newCommands = queue.filter(cmd => cmd.id > (lastId || '0'));
    
    res.json(newCommands);
});

// Web app or external system adds a command here
app.post('/api/commands', (req, res) => {
    const { accountId, action, symbol, type, lots, sl, tp } = req.body;
    if (!accountId || !action) return res.status(400).json({ error: 'accountId and action required' });
    
    const command = {
        id: Date.now().toString(),
        accountId,
        action, symbol, type, lots, sl, tp,
        status: 'PENDING',
        createdAt: Date.now()
    };
    
    if (!commandQueues.has(accountId)) commandQueues.set(accountId, []);
    commandQueues.get(accountId).push(command);
    
    res.json({ status: 'queued', command });
});

// Static web app
app.use(express.static(path.join(__dirname, '..', 'web')));

// WebSocket Server
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

wss.on('connection', (ws) => {
    console.log('WebSocket client connected');
    ws.on('message', (message) => {
        // Handle frontend messages (e.g., color config updates)
        console.log('Received:', message.toString());
    });
    ws.on('close', () => console.log('WebSocket client disconnected'));
});

server.listen(PORT, () => {
    console.log(`Aegis MT4 Bridge v${VERSION} listening on :${PORT}`);
    console.log(`Network: http://192.168.50.2:${PORT}`);
});
