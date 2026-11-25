
let chart, candleSeries, blLine = null, tpLine = null;
let colors = { buyLimit: '#06b6d4', tp: '#eab308', support: '#8b5cf6' };
let chartMode = 'overview';

function setStatus(msg, isErr) {
    const s = document.getElementById('account-status');
    if (s) { s.textContent = msg; s.style.color = isErr ? '#ef4444' : ''; }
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
    } catch (e) { setStatus('Chart init failed: ' + e.message, true); console.error(e); }

    wireUI();

    try {
        const ws = new WebSocket('ws://' + window.location.host);
        ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.type === 'STATE_UPDATE') setStatus('Account ' + m.data.accountId + ' | Equity $' + m.data.equity); };
        ws.onclose = () => setStatus('WebSocket closed', true);
        ws.onerror = () => setStatus('WebSocket error', true);
    } catch (e) { console.error('ws', e); }

    await loadCandles();
}

function wireUI() {
    const bl = document.getElementById('buy-limit');
    const tp = document.getElementById('take-profit');
    if (bl) bl.addEventListener('input', e => { if (blLine) blLine.applyOptions({ price: parseFloat(e.target.value) }); });
    if (tp) tp.addEventListener('input', e => { if (tpLine) tpLine.applyOptions({ price: parseFloat(e.target.value) }); });
    document.getElementById('color-buy-limit').addEventListener('input', e => { colors.buyLimit = e.target.value; if (blLine) blLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-tp').addEventListener('input', e => { colors.tp = e.target.value; if (tpLine) tpLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-support').addEventListener('input', e => { colors.support = e.target.value; });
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
        
        // Remove old price lines before setting new data
        if (blLine) { candleSeries.removePriceLine(blLine); blLine = null; }
        if (tpLine) { candleSeries.removePriceLine(tpLine); tpLine = null; }

        candleSeries.setData(data.candles);
        chart.timeScale().fitContent();

        // Create price lines AFTER data is set so they render correctly
        const blPrice = parseFloat(document.getElementById('buy-limit').value) || 15280;
        const tpPrice = parseFloat(document.getElementById('take-profit').value) || 15440;
        
        blLine = candleSeries.createPriceLine({ price: blPrice, color: colors.buyLimit, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, axisLabelVisible: true, title: 'Buy-Limit' });
        tpLine = candleSeries.createPriceLine({ price: tpPrice, color: colors.tp, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Take Profit' });
        
    } catch (e) { setStatus('Candle load failed: ' + e.message, true); console.error(e); }
}

function setMode(mode) {
    chartMode = mode;
    document.getElementById('mode-overview').classList.toggle('active', mode === 'overview');
    document.getElementById('mode-focus').classList.toggle('active', mode === 'focus');
    console.log('Chart mode:', mode);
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
