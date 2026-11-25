
let chart, candleSeries, blLine = null, tpLine = null, supportLine = null, resistanceLine = null;
let highTrendSeries = null, lowTrendSeries = null;
let colors = { buyLimit: '#06b6d4', tp: '#eab308', support: '#8b5cf6', resistance: '#ef4444', highTrend: '#ef4444', lowTrend: '#a855f7' };
let chartMode = 'overview';

// Drawing state
let isDrawing = false;
let drawMode = null; // 'high' or 'low'
let userHighPoints = [];
let userLowPoints = [];

function setStatus(msg, isErr) {
    const s = document.getElementById('account-status');
    if (s) { s.textContent = msg; s.style.color = isErr ? '#ef4444' : ''; }
}

function setDrawStatus(msg) {
    document.getElementById('draw-status').textContent = 'Mode: ' + msg;
}

// Catmull-Rom Spline for smoothing user points
function getSplinePoints(points, segments = 5) {
    if (points.length < 2) return points;
    const result = [];
    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[Math.max(0, i - 1)];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[Math.min(points.length - 1, i + 2)];
        if (i === 0) result.push({ time: p1.time, value: p1.value });
        for (let t = 1; t <= segments; t++) {
            const frac = t / segments;
            const frac2 = frac * frac;
            const frac3 = frac2 * frac;
            const q0 = -frac3 + 2 * frac2 - frac;
            const q1 = 3 * frac3 - 5 * frac2 + 2;
            const q2 = -3 * frac3 + 4 * frac2 + frac;
            const q3 = frac3 - frac2;
            const value = 0.5 * (q0 * p0.value + q1 * p1.value + q2 * p2.value + q3 * p3.value);
            const time = p1.time + (p2.time - p1.time) * frac;
            result.push({ time: Math.round(time), value: value });
        }
    }
    return result;
}

async function init() {
    try {
        const health = await fetch('/api/health').then(r => r.json());
        document.getElementById('version').textContent = 'v' + health.version;
        setStatus('Connected to Bridge (v' + health.version + ')');
    } catch (e) { setStatus('Bridge unreachable: ' + e.message, true); }

    try {
        chart = LightweightCharts.createChart(document.getElementById('chart'), {
            layout: { background: { color: '#0a0e1a' }, textColor: '#e5e7eb' },
            grid: { vertLines: { color: '#1f2a3a' }, horzLines: { color: '#1f2a3a' } },
            crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
            timeScale: { timeVisible: true, secondsVisible: false }
        });
        candleSeries = chart.addCandlestickSeries({
            upColor: '#10b981', downColor: '#ef4444', borderVisible: false,
            wickUpColor: '#10b981', wickDownColor: '#ef4444'
        });
        highTrendSeries = chart.addLineSeries({ color: colors.highTrend, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, crosshairMarkerVisible: false, title: 'High Trend' });
        lowTrendSeries = chart.addLineSeries({ color: colors.lowTrend, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, crosshairMarkerVisible: false, title: 'Low Trend' });
    } catch (e) { setStatus('Chart init failed: ' + e.message, true); console.error(e); }

    wireUI();
    setupDrawing();
    await loadCandles();
    await loadPositions();
    await loadOrders();
    await loadPatterns();

    try {
        const ws = new WebSocket('ws://' + window.location.host);
        ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.type === 'STATE_UPDATE') setStatus('Account ' + m.data.accountId + ' | Equity $' + m.data.equity); };
        ws.onclose = () => setStatus('WebSocket closed', true);
    } catch (e) { console.error('ws', e); }
}

function setupDrawing() {
    chart.subscribeClick((param) => {
        if (!isDrawing || !param.time || !param.point) return;
        const price = candleSeries.coordinateToPrice(param.point.y);
        if (price === null) return;
        const point = { time: param.time, value: price };

        if (drawMode === 'high') {
            userHighPoints.push(point);
            userHighPoints.sort((a, b) => a.time - b.time);
            updateTrendSeries('high');
        } else if (drawMode === 'low') {
            userLowPoints.push(point);
            userLowPoints.sort((a, b) => a.time - b.time);
            updateTrendSeries('low');
        }
    });

    document.getElementById('btn-draw-high').addEventListener('click', () => {
        isDrawing = true; drawMode = 'high';
        document.getElementById('btn-draw-high').classList.add('active');
        document.getElementById('btn-draw-low').classList.remove('active');
        setDrawStatus('Drawing HIGH Trend (Click chart)');
    });
    document.getElementById('btn-draw-low').addEventListener('click', () => {
        isDrawing = true; drawMode = 'low';
        document.getElementById('btn-draw-low').classList.add('active');
        document.getElementById('btn-draw-high').classList.remove('active');
        setDrawStatus('Drawing LOW Trend (Click chart)');
    });
    document.getElementById('btn-stop-draw').addEventListener('click', () => {
        isDrawing = false; drawMode = null;
        document.getElementById('btn-draw-high').classList.remove('active');
        document.getElementById('btn-draw-low').classList.remove('active');
        setDrawStatus('Inactive');
    });
    document.getElementById('btn-clear-high').addEventListener('click', () => {
        userHighPoints = []; highTrendSeries.setData([]);
    });
    document.getElementById('btn-clear-low').addEventListener('click', () => {
        userLowPoints = []; lowTrendSeries.setData([]);
    });
}

function updateTrendSeries(type) {
    const points = type === 'high' ? userHighPoints : userLowPoints;
    const series = type === 'high' ? highTrendSeries : lowTrendSeries;
    const color = type === 'high' ? colors.highTrend : colors.lowTrend;
    
    if (points.length === 0) { series.setData([]); return; }
    
    // Smooth the user's clicked points
    const smoothed = getSplinePoints(points, 5);
    
    // Project forward based on the slope of the last segment of the smoothed curve
    const last = smoothed[smoothed.length - 1];
    const prev = smoothed.length > 1 ? smoothed[smoothed.length - 2] : last;
    const timeDiff = last.time - prev.time;
    const valueDiff = last.value - prev.value;
    const slope = timeDiff !== 0 ? valueDiff / timeDiff : 0;
    
    const projection = [];
    const interval = 3600; // 1 hour
    for (let i = 1; i <= 5; i++) {
        projection.push({
            time: last.time + (i * interval),
            value: last.value + (slope * i * interval)
        });
    }
    
    series.applyOptions({ color: color });
    series.setData([...smoothed, ...projection]);
}

function wireUI() {
    const bl = document.getElementById('buy-limit');
    const tp = document.getElementById('take-profit');
    const res = document.getElementById('resistance');
    if (bl) bl.addEventListener('input', e => { if (blLine) blLine.applyOptions({ price: parseFloat(e.target.value) }); });
    if (tp) tp.addEventListener('input', e => { if (tpLine) tpLine.applyOptions({ price: parseFloat(e.target.value) }); });
    if (res) res.addEventListener('input', e => { if (resistanceLine) resistanceLine.applyOptions({ price: parseFloat(e.target.value) }); });
    
    document.getElementById('color-buy-limit').addEventListener('input', e => { colors.buyLimit = e.target.value; if (blLine) blLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-tp').addEventListener('input', e => { colors.tp = e.target.value; if (tpLine) tpLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-support').addEventListener('input', e => { colors.support = e.target.value; if (supportLine) supportLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-resistance').addEventListener('input', e => { colors.resistance = e.target.value; if (resistanceLine) resistanceLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-high-trend').addEventListener('input', e => { colors.highTrend = e.target.value; if (userHighPoints.length > 0) updateTrendSeries('high'); });
    document.getElementById('color-low-trend').addEventListener('input', e => { colors.lowTrend = e.target.value; if (userLowPoints.length > 0) updateTrendSeries('low'); });
    
    document.getElementById('symbol-select').addEventListener('change', loadCandles);
    document.getElementById('mode-overview').addEventListener('click', () => setMode('overview'));
    document.getElementById('mode-focus').addEventListener('click', () => setMode('focus'));
    document.getElementById('place-order').addEventListener('click', placeOrder);
}

async function loadCandles() {
    const symbol = document.getElementById('symbol-select').value;
    try {
        const res = await fetch('/api/candles?symbol=' + encodeURIComponent(symbol) + '&tf=H1');
        const data = await res.json();
        if (blLine) { candleSeries.removePriceLine(blLine); blLine = null; }
        if (tpLine) { candleSeries.removePriceLine(tpLine); tpLine = null; }
        if (supportLine) { candleSeries.removePriceLine(supportLine); supportLine = null; }
        if (resistanceLine) { candleSeries.removePriceLine(resistanceLine); resistanceLine = null; }

        candleSeries.setData(data.candles);
        chart.timeScale().fitContent();

        const blPrice = parseFloat(document.getElementById('buy-limit').value) || 15280;
        const tpPrice = parseFloat(document.getElementById('take-profit').value) || 15440;
        const resPrice = parseFloat(document.getElementById('resistance').value) || 15480;
        const supPrice = blPrice - 100;

        blLine = candleSeries.createPriceLine({ price: blPrice, color: colors.buyLimit, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, axisLabelVisible: true, title: 'Buy-Limit' });
        tpLine = candleSeries.createPriceLine({ price: tpPrice, color: colors.tp, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Take Profit' });
        resistanceLine = candleSeries.createPriceLine({ price: resPrice, color: colors.resistance, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Resistance' });
        supportLine = candleSeries.createPriceLine({ price: supPrice, color: colors.support, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Support' });
    } catch (e) { setStatus('Candle load failed: ' + e.message, true); console.error(e); }
}

async function loadPositions() {
    try {
        const res = await fetch('/api/positions');
        const positions = await res.json();
        const list = document.getElementById('positions-list');
        list.innerHTML = positions.map(p => `
            <div class="data-item">
                <div class="data-item-header">
                    <span class="data-item-symbol">${p.symbol}</span>
                    <span class="data-item-type ${p.type.toLowerCase()}">${p.type}</span>
                </div>
                <div class="data-item-details">${p.lots} lots @ ${p.openPrice} | TP: ${p.tp} | SL: ${p.sl}</div>
                <div class="data-item-header">
                    <span class="data-item-details">Current: ${p.current}</span>
                    <span class="data-item-profit ${p.profit >= 0 ? 'positive' : 'negative'}">${p.profit >= 0 ? '+' : ''}${p.profit.toFixed(2)}</span>
                </div>
                <button class="btn-focus" onclick="focusTrade(${p.ticket})">Focus</button>
            </div>
        `).join('');
    } catch (e) { console.error('Positions load failed', e); }
}

async function loadOrders() {
    try {
        const res = await fetch('/api/orders');
        const orders = await res.json();
        const list = document.getElementById('orders-list');
        list.innerHTML = orders.map(o => `
            <div class="data-item">
                <div class="data-item-header">
                    <span class="data-item-symbol">${o.symbol}</span>
                    <span class="data-item-type ${o.type.toLowerCase().includes('buy') ? 'buy' : 'sell'}">${o.type}</span>
                </div>
                <div class="data-item-details">${o.lots} lots @ ${o.price} | TP: ${o.tp} | SL: ${o.sl}</div>
                <button class="btn-focus" onclick="focusTrade(${o.ticket})">Focus</button>
            </div>
        `).join('');
    } catch (e) { console.error('Orders load failed', e); }
}

async function loadPatterns() {
    try {
        const res = await fetch('/api/patterns');
        const patterns = await res.json();
        const list = document.getElementById('patterns-list');
        list.innerHTML = patterns.map(p => `
            <div class="pattern-item">
                <span class="pattern-name">${p.name}</span>
                <span class="pattern-type ${p.type}">${p.type.toUpperCase()}</span>
            </div>
        `).join('');
    } catch (e) { console.error('Patterns load failed', e); }
}

window.focusTrade = function(ticket) {
    setMode('focus');
    setStatus(`Focus Mode: Trade #${ticket}`, false);
};

function setMode(mode) {
    chartMode = mode;
    document.getElementById('mode-overview').classList.toggle('active', mode === 'overview');
    document.getElementById('mode-focus').classList.toggle('active', mode === 'focus');
}

async function placeOrder() {
    const symbol = document.getElementById('symbol-select').value;
    const bl = parseFloat(document.getElementById('buy-limit').value);
    const tp = parseFloat(document.getElementById('take-profit').value);
    let lots = parseFloat(document.getElementById('lot-size').value);
    if (confirm('Place BUY LIMIT on ' + symbol + ' at ' + bl + ' with TP ' + tp + ' and ' + lots + ' lots?')) {
        const payload = { accountId: '502563413', action: 'OPEN', symbol, type: 'BUY', lots, sl: 0, tp };
        await fetch('/api/commands', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        document.getElementById('lot-size').value = 0.01;
        alert('Order queued for MT4. Lot size reset to 0.01.');
    }
}

window.addEventListener('resize', () => chart && chart.applyOptions({ width: document.getElementById('chart').clientWidth, height: document.getElementById('chart').clientHeight }));
init();
