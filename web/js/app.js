
let chart, candleSeries, blLine, tpLine;
let colors = { buyLimit: '#06b6d4', tp: '#eab308', support: '#8b5cf6' };
let chartMode = 'overview'; // 'overview' or 'focus'

async function init() {
    // Fetch version
    const health = await fetch('/api/health').then(r => r.json());
    document.getElementById('version').textContent = 'v' + health.version;
    document.getElementById('account-status').textContent = 'Connected to Bridge (v' + health.version + ')';

    // Init Chart
    chart = LightweightCharts.createChart(document.getElementById('chart'), {
        layout: { background: { color: '#0a0e1a' }, textColor: '#e5e7eb' },
        grid: { vertLines: { color: '#1f2a3a' }, horzLines: { color: '#1f2a3a' } },
        crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
        timeScale: { timeVisible: true, secondsVisible: false }
    });
    candleSeries = chart.addCandlestickSeries({ upColor: '#10b981', downColor: '#ef4444', borderVisible: false, wickUpColor: '#10b981', wickDownColor: '#ef4444' });

    // Fetch initial candles
    const symbol = document.getElementById('symbol-select').value;
    const res = await fetch(`/api/candles?symbol=${symbol}&tf=H1`);
    const data = await res.json();
    candleSeries.setData(data.candles);

    // Setup Lines
    blLine = candleSeries.createPriceLine({ price: 15280, color: colors.buyLimit, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, axisLabelVisible: true, title: 'Buy-Limit' });
    tpLine = candleSeries.createPriceLine({ price: 15440, color: colors.tp, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Take Profit' });

    // Event Listeners
    document.getElementById('buy-limit').addEventListener('input', (e) => blLine.applyOptions({ price: parseFloat(e.target.value) }));
    document.getElementById('take-profit').addEventListener('input', (e) => tpLine.applyOptions({ price: parseFloat(e.target.value) }));
    
    document.getElementById('color-buy-limit').addEventListener('input', (e) => { colors.buyLimit = e.target.value; blLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-tp').addEventListener('input', (e) => { colors.tp = e.target.value; tpLine.applyOptions({ color: e.target.value }); });

    document.getElementById('mode-overview').addEventListener('click', () => setMode('overview'));
    document.getElementById('mode-focus').addEventListener('click', () => setMode('focus'));

    document.getElementById('place-order').addEventListener('click', placeOrder);
    
    // WebSocket for live updates
    const ws = new WebSocket(`ws://${window.location.host}`);
    ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'STATE_UPDATE') {
            document.getElementById('account-status').textContent = `Account: ${msg.data.accountId} | Equity: $${msg.data.equity}`;
        }
    };
}

function setMode(mode) {
    chartMode = mode;
    document.getElementById('mode-overview').classList.toggle('active', mode === 'overview');
    document.getElementById('mode-focus').classList.toggle('active', mode === 'focus');
    // v0.2.0 scaffolding: In v0.3.0, this will filter which order lines are visible on the chart
    console.log(`Chart mode switched to: ${mode}`);
}

async function placeOrder() {
    const symbol = document.getElementById('symbol-select').value;
    const bl = parseFloat(document.getElementById('buy-limit').value);
    const tp = parseFloat(document.getElementById('take-profit').value);
    let lots = parseFloat(document.getElementById('lot-size').value);

    if (confirm(`Place BUY LIMIT on ${symbol} at ${bl} with TP ${tp} and ${lots} lots?`)) {
        const payload = { accountId: "502563413", action: "OPEN", symbol, type: "BUY", lots, sl: 0, tp };
        await fetch('/api/commands', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        
        // Auto-reset lot size to 0.01 as per requirement
        document.getElementById('lot-size').value = 0.01;
        alert("Order queued for MT4 execution. Lot size reset to 0.01.");
    }
}

window.addEventListener('resize', () => chart.applyOptions({ width: document.getElementById('chart').clientWidth, height: document.getElementById('chart').clientHeight }));
init();
