
let chart, candleSeries, blLine = null, tpLine = null, supportLine = null, resistanceLine = null;
let highTrendSeries = null, lowTrendSeries = null, currentPriceLine = null;
let colors = { buyLimit: '#06b6d4', tp: '#eab308', support: '#8b5cf6', resistance: '#ec4899', highTrend: '#f97316', lowTrend: '#14b8a6', currentPrice: '#10b981' };
let chartMode = 'overview';
let tradingMode = 'semi';
let currentAccountId = '502563413';

let isDrawing = false, drawMode = null;
let userHighPoints = [], userLowPoints = [];
let candleData = [], barInterval = 3600;
let suggestedBL = 15280, suggestedTP = 15440;
let blPrice = 15280, tpPrice = 15440;
let dragTarget = null;
const GRAB_PX = 10;
let currentSuggestion = null;
let currentSymbol = '.ND-';
let currentTF = 'H1';
let initialLoad = true;
let loadSeq = 0;

const PATTERN_INFO = {
    'Doji':'Open and close nearly equal - market indecision.','Hammer':'Long lower wick, small body after a downtrend - bullish reversal.',
    'Inverted Hammer':'Long upper wick, small body at a low - potential bullish reversal.','Shooting Star':'Long upper wick, small body after an uptrend - bearish reversal.',
    'Hanging Man':'Hammer shape at a top - warns of bearish reversal.','Marubozu':'Full body, no wicks - strong one-sided momentum.',
    'Bullish Engulfing':'Green body fully engulfs prior red body - bullish reversal.','Bearish Engulfing':'Red body fully engulfs prior green body - bearish reversal.',
    'Piercing Line':'Green closes above midpoint of prior red body - bullish reversal.','Dark Cloud Cover':'Red closes below midpoint of prior green body - bearish reversal.',
    'Tweezer Bottom':'Two matching lows - support rejection, bullish.','Tweezer Top':'Two matching highs - resistance rejection, bearish.',
    'Morning Star':'Red, small body, then green - three-candle bullish reversal.','Evening Star':'Green, small body, then red - three-candle bearish reversal.',
    'Three White Soldiers':'Three rising green candles - strong bullish trend.','Three Black Crows':'Three falling red candles - strong bearish trend.'
};

function setStatus(msg, isErr) { const s = document.getElementById('account-status'); if (s) { s.textContent = msg; s.style.color = isErr ? '#ef4444' : ''; } }
function setDrawStatus(msg) { document.getElementById('draw-status').textContent = 'Mode: ' + msg; }

function getSplinePoints(points) {
    if (points.length < 2) return points.slice();
    const base = candleData.length ? candleData[0].time : points[0].time;
    const idxs = points.map(p => (p.time - base) / barInterval);
    const n = points.length, out = [];
    const i0 = Math.floor(idxs[0]), i1 = Math.ceil(idxs[n - 1]);
    for (let i = i0; i <= i1; i++) {
        let k;
        if (i <= idxs[0]) k = 0; else if (i >= idxs[n - 1]) k = n - 2;
        else { k = 0; for (let j = 0; j < n - 1; j++) { if (i >= idxs[j] && i < idxs[j + 1]) { k = j; break; } } }
        const p0 = points[Math.max(0, k - 1)], p1 = points[k], p2 = points[k + 1], p3 = points[Math.min(n - 1, k + 2)];
        const span = (idxs[k + 1] - idxs[k]) || 1;
        const t = (i - idxs[k]) / span, t2 = t * t, t3 = t2 * t;
        const q0 = -t3 + 2 * t2 - t, q1 = 3 * t3 - 5 * t2 + 2, q2 = -3 * t3 + 4 * t2 + t, q3 = t3 - t2;
        const value = 0.5 * (q0 * p0.value + q1 * p1.value + q2 * p2.value + q3 * p3.value);
        out.push({ time: base + i * barInterval, value });
    }
    return out;
}
function snapPrice(c, clickPrice, mode) {
    const isBull = c.close > c.open; let primary, secondary;
    if (mode === 'high') { primary = c.high; secondary = isBull ? c.close : c.open; }
    else { primary = c.low; secondary = isBull ? c.open : c.close; }
    return Math.abs(clickPrice - primary) < Math.abs(clickPrice - secondary) ? primary : secondary;
}
function detectPatterns(candles) {
    const out = []; const tol = (a, b, r) => Math.abs(a - b) <= r * 0.05;
    for (let i = 2; i < candles.length; i++) {
        const c = candles[i], p = candles[i - 1], p2 = candles[i - 2];
        const body = Math.abs(c.close - c.open), range = (c.high - c.low) || 1e-9;
        const upper = c.high - Math.max(c.open, c.close), lower = Math.min(c.open, c.close) - c.low;
        const pBody = Math.abs(p.close - p.open); const pBull = p.close > p.open, cBull = c.close > c.open;
        const priorUp = candles[i - 1].close > candles[Math.max(0, i - 6)].close;
        if (body / range < 0.1) out.push({ name: 'Doji', type: 'neutral', time: c.time });
        if (lower >= 2 * body && upper <= body * 0.5 && body / range < 0.35) out.push({ name: priorUp ? 'Hanging Man' : 'Hammer', type: priorUp ? 'bearish' : 'bullish', time: c.time });
        if (upper >= 2 * body && lower <= body * 0.5 && body / range < 0.35) out.push({ name: priorUp ? 'Shooting Star' : 'Inverted Hammer', type: priorUp ? 'bearish' : 'bullish', time: c.time });
        if (upper / range < 0.05 && lower / range < 0.05 && body / range > 0.9) out.push({ name: 'Marubozu', type: cBull ? 'bullish' : 'bearish', time: c.time });
        if (cBull && !pBull && c.open <= p.close && c.close >= p.open && body > pBody) out.push({ name: 'Bullish Engulfing', type: 'bullish', time: c.time });
        if (!cBull && pBull && c.open >= p.close && c.close <= p.open && body > pBody) out.push({ name: 'Bearish Engulfing', type: 'bearish', time: c.time });
        if (cBull && !pBull && c.open < p.close && c.close > (p.open + p.close) / 2 && c.close < p.open) out.push({ name: 'Piercing Line', type: 'bullish', time: c.time });
        if (!cBull && pBull && c.open > p.close && c.close < (p.open + p.close) / 2 && c.close > p.open) out.push({ name: 'Dark Cloud Cover', type: 'bearish', time: c.time });
        if (tol(c.low, p.low, range)) out.push({ name: 'Tweezer Bottom', type: 'bullish', time: c.time });
        if (tol(c.high, p.high, range)) out.push({ name: 'Tweezer Top', type: 'bearish', time: c.time });
        if (!pBull && Math.abs(p2.close - p2.open) / ((p2.high - p2.low) || 1) > 0.6 && cBull && Math.abs(c.close - c.open) / range > 0.5 && c.close > (p2.open + p2.close) / 2) out.push({ name: 'Morning Star', type: 'bullish', time: c.time });
        if (pBull && Math.abs(p2.close - p2.open) / ((p2.high - p2.low) || 1) > 0.6 && !cBull && Math.abs(c.close - c.open) / range > 0.5 && c.close < (p2.open + p2.close) / 2) out.push({ name: 'Evening Star', type: 'bearish', time: c.time });
        if (i >= 2 && cBull && pBull && p2Bull(candles, i) && c.close > p.close && p.close > p2.close) out.push({ name: 'Three White Soldiers', type: 'bullish', time: c.time });
        if (i >= 2 && !cBull && !pBull && !p2Bull(candles, i) && c.close < p.close && p.close < p2.close) out.push({ name: 'Three Black Crows', type: 'bearish', time: c.time });
    }
    return out;
}
function p2Bull(candles, i) { return candles[i - 2].close > candles[i - 2].open; }
function renderPatterns(patterns) {
    const recent = patterns.slice(-12).reverse();
    const fmt = t => { const d = new Date(t * 1000); return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0'); };
    document.getElementById('patterns-list').innerHTML = recent.length ? recent.map(p => {
        const tip = (PATTERN_INFO[p.name] || '').replace(/"/g, '&quot;');
        return `<div class="pattern-item" data-tip="${tip}"><span class="pattern-name">${p.name}<span class="pattern-time">${fmt(p.time)}</span></span><span class="pattern-type ${p.type}">${p.type.toUpperCase()}</span></div>`;
    }).join('') : '<p class="hint">No patterns detected in visible range.</p>';
    candleSeries.setMarkers(patterns.map(p => ({ time: p.time, position: p.type === 'bullish' ? 'belowBar' : 'aboveBar', color: p.type === 'bullish' ? '#10b981' : p.type === 'bearish' ? '#ef4444' : '#eab308', shape: p.type === 'bullish' ? 'arrowUp' : p.type === 'bearish' ? 'arrowDown' : 'circle', text: '' })).sort((a, b) => a.time - b.time));
}
function initTooltip() {
    const tip = document.getElementById('tooltip');
    const show = (text, x, y) => { tip.textContent = text; tip.hidden = false; const r = tip.getBoundingClientRect(); tip.style.left = Math.min(x + 12, window.innerWidth - r.width - 8) + 'px'; tip.style.top = Math.max(8, Math.min(y - r.height - 10, window.innerHeight - r.height - 8)) + 'px'; };
    document.addEventListener('pointerover', e => { const it = e.target.closest('.pattern-item'); if (it && it.dataset.tip) show(it.dataset.tip, e.clientX, e.clientY); });
    document.addEventListener('pointermove', e => { const it = e.target.closest('.pattern-item'); if (it && it.dataset.tip) show(it.dataset.tip, e.clientX, e.clientY); else tip.hidden = true; });
    document.addEventListener('pointerout', e => { if (e.target.closest('.pattern-item')) tip.hidden = true; });
}
function chartY(e) { const rect = document.getElementById('chart').getBoundingClientRect(); return e.clientY - rect.top; }
function nearLineY(e, price) { const coord = candleSeries.priceToCoordinate(price); if (coord === null || coord === undefined) return false; return Math.abs(chartY(e) - coord) <= GRAB_PX; }
function initDrag() {
    const el = document.getElementById('chart');
    el.addEventListener('pointerdown', e => { if (isDrawing) return; if (nearLineY(e, blPrice)) { dragTarget = 'bl'; el.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); } else if (nearLineY(e, tpPrice)) { dragTarget = 'tp'; el.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); } }, { capture: true });
    el.addEventListener('pointermove', e => { if (dragTarget) { const price = candleSeries.coordinateToPrice(chartY(e)); if (price !== null && price !== undefined) { if (dragTarget === 'bl') { blPrice = price; blLine.applyOptions({ price }); document.getElementById('buy-limit').value = price.toFixed(2); } else { tpPrice = price; tpLine.applyOptions({ price }); document.getElementById('take-profit').value = price.toFixed(2); } } e.preventDefault(); e.stopPropagation(); } else if (!isDrawing) { el.style.cursor = (nearLineY(e, blPrice) || nearLineY(e, tpPrice)) ? 'ns-resize' : ''; } }, { capture: true });
    const end = e => { if (dragTarget) { dragTarget = null; try { el.releasePointerCapture(e.pointerId); } catch (_) {} } };
    el.addEventListener('pointerup', end, { capture: true }); el.addEventListener('pointercancel', end, { capture: true });
}

async function init() {
    try { const h = await (await fetch('/api/health')).json(); document.getElementById('version').textContent = 'v' + h.version; setStatus('Connected to Bridge (v' + h.version + ')'); } catch (e) { setStatus('Bridge unreachable: ' + e.message, true); }
    try {
        chart = LightweightCharts.createChart(document.getElementById('chart'), { layout: { background: { color: '#0a0e1a' }, textColor: '#e5e7eb' }, grid: { vertLines: { color: '#1f2a3a' }, horzLines: { color: '#1f2a3a' } }, crosshair: { mode: LightweightCharts.CrosshairMode.Normal }, timeScale: { timeVisible: true, secondsVisible: false, rightOffset: 12 } });
        candleSeries = chart.addCandlestickSeries({ upColor: '#10b981', downColor: '#ef4444', borderVisible: false, wickUpColor: '#10b981', wickDownColor: '#ef4444' });
        highTrendSeries = chart.addLineSeries({ color: colors.highTrend, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, crosshairMarkerVisible: false, title: 'High Trend' });
        lowTrendSeries = chart.addLineSeries({ color: colors.lowTrend, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, crosshairMarkerVisible: false, title: 'Low Trend' });
        
    } catch (e) { setStatus('Chart init failed: ' + e.message, true); console.error(e); }
    
    const accInput = document.getElementById('account-id-input');
    if (accInput) {
        currentAccountId = accInput.value;
        accInput.addEventListener('change', () => { currentAccountId = accInput.value; loadCandles(); loadPositions(); loadOrders(); });
    }

    wireUI(); setupDrawing(); setupSidebar(); setupModeSwitch(); setupNews(); setupEAConfig(); initTooltip(); initDrag();
    await loadMode(); await loadCandles(); await loadPositions(); await loadOrders(); await loadGates();
    pollSuggestion(); setInterval(pollSuggestion, 5000);
    setInterval(loadCandles, 5000);
    setInterval(loadGates, 5000);
    try { const ws = new WebSocket('ws://' + window.location.host); ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.type === 'STATE_UPDATE' && m.accountId === currentAccountId) setStatus('Account ' + m.data.accountId + ' | Equity $' + m.data.equity); }; ws.onclose = () => setStatus('WebSocket closed', true); } catch (e) { console.error('ws', e); }
}

function setupSidebar() { const sb = document.getElementById('sidebar'), bd = document.getElementById('sidebar-backdrop'); const open = () => { sb.classList.add('open'); bd.classList.add('active'); }; const close = () => { sb.classList.remove('open'); bd.classList.remove('active'); }; document.getElementById('sidebar-toggle').addEventListener('click', () => sb.classList.contains('open') ? close() : open()); document.getElementById('sidebar-close').addEventListener('click', close); bd.addEventListener('click', close); }

function setupModeSwitch() {
    document.getElementById('mode-semi').addEventListener('click', () => setTradingMode('semi'));
    document.getElementById('mode-auto').addEventListener('click', () => setTradingMode('auto'));
    document.getElementById('engine-toggle').addEventListener('click', async () => { const running = document.getElementById('engine-toggle').textContent.includes('Start'); await fetch('/api/strategy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ strategy: { engineRunning: running, name: document.getElementById('strat-name').value, riskPct: parseFloat(document.getElementById('strat-risk').value), maxLots: parseFloat(document.getElementById('strat-lots').value), dailyLossLimit: parseFloat(document.getElementById('strat-loss').value) } }) }); document.getElementById('engine-toggle').textContent = running ? '⏸ Stop Engine' : '▶ Start Engine'; });
}
async function loadMode() { try { const m = await (await fetch('/api/mode')).json(); setTradingMode(m.mode, false); if (m.strategy) { document.getElementById('strat-name').value = m.strategy.name; document.getElementById('strat-risk').value = m.strategy.riskPct; document.getElementById('strat-lots').value = m.strategy.maxLots; document.getElementById('strat-loss').value = m.strategy.dailyLossLimit; document.getElementById('engine-toggle').textContent = m.strategy.engineRunning ? '⏸ Stop Engine' : '▶ Start Engine'; } } catch (e) { console.error(e); } }
function setTradingMode(mode, persist = true) {
    tradingMode = mode;
    document.getElementById('mode-semi').classList.toggle('active', mode === 'semi');
    document.getElementById('mode-auto').classList.toggle('active', mode === 'auto');
    const semi = mode === 'semi';
    document.getElementById('semi-panels').hidden = !semi;
    document.getElementById('auto-panels').hidden = semi;
    document.getElementById('semi-drawing').hidden = !semi;
    document.getElementById('semi-patterns').hidden = !semi;
    if (persist) fetch('/api/mode', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode }) });
}

function setupNews() {
    document.getElementById('news-enable').addEventListener('click', () => { document.getElementById('news-enable').classList.add('active'); document.getElementById('news-disable').classList.remove('active'); });
    document.getElementById('news-disable').addEventListener('click', () => { document.getElementById('news-disable').classList.add('active'); document.getElementById('news-enable').classList.remove('active'); });
    document.getElementById('news-save').addEventListener('click', saveNewsConfig);
    document.getElementById('news-scan-now').addEventListener('click', runNewsScan);
}
async function loadNewsConfig() { try { const c = await (await fetch('/api/news/config')).json(); document.getElementById('news-schedule').value = c.scheduleMin; document.getElementById('news-keywords').value = (c.keywords || []).join(','); document.getElementById('news-rss-nd').value = (c.feeds['.ND-'] || [''])[0]; document.getElementById('news-rss-gold').value = (c.feeds['XAUUSD'] || [''])[0]; document.getElementById('news-tg').checked = !!c.telegramAlert; document.getElementById('news-enable').classList.toggle('active', c.enabled); document.getElementById('news-disable').classList.toggle('active', !c.enabled); } catch (e) { console.error(e); } }
async function saveNewsConfig() { const body = { enabled: document.getElementById('news-enable').classList.contains('active'), scheduleMin: parseInt(document.getElementById('news-schedule').value), keywords: document.getElementById('news-keywords').value.split(',').map(s => s.trim()).filter(Boolean), telegramAlert: document.getElementById('news-tg').checked, feeds: { '.ND-': [document.getElementById('news-rss-nd').value], 'XAUUSD': [document.getElementById('news-rss-gold').value] } }; await fetch('/api/news/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); runNewsScan(); }
async function runNewsScan() { const el = document.getElementById('news-results'); el.innerHTML = '<p class="hint">Scanning ND100 + XAUUSD…</p>'; try { const r = await (await fetch('/api/news/scan')).json(); el.innerHTML = (r.scans || []).map(s => `<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">${s.instrument}</span><span class="data-item-type ${s.status === 'ok' ? 'buy' : 'sell'}">${s.status.toUpperCase()}</span></div><div class="data-item-details">${(s.items || []).length ? s.items.map(i => '• ' + i.title).join('<br>') : 'no matched items'}</div></div>`).join(''); } catch (e) { el.innerHTML = '<p class="hint">Scan failed.</p>'; } }

function setupEAConfig() {
    document.getElementById('ea-apply').addEventListener('click', async () => {
        const config = {
            baseLot: parseFloat(document.getElementById('ea-base-lot').value),
            gridDistance: parseInt(document.getElementById('ea-grid-dist').value),
            equityMultiplier: parseInt(document.getElementById('ea-equity-mult').value),
            gridMin: parseInt(document.getElementById('ea-grid-min').value),
            gridMax: parseInt(document.getElementById('ea-grid-max').value),
            gridStepPct: parseInt(document.getElementById('ea-grid-step').value),
            athThrPct: parseFloat(document.getElementById('ea-ath-thr').value),
            tpMin: parseInt(document.getElementById('ea-tp-min').value),
            tpMax: parseInt(document.getElementById('ea-tp-max').value),
            tier1Mult: parseFloat(document.getElementById('ea-tier1-mult').value),
            tierStep: parseFloat(document.getElementById('ea-tier-step').value)
        };
        await fetch('/api/ea-config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config) });
        alert('EA config applied. EA will pick up on next poll.');
    });
    document.getElementById('ea-save-default').addEventListener('click', async () => {
        const config = {
            baseLot: parseFloat(document.getElementById('ea-base-lot').value),
            gridDistance: parseInt(document.getElementById('ea-grid-dist').value),
            equityMultiplier: parseInt(document.getElementById('ea-equity-mult').value),
            gridMin: parseInt(document.getElementById('ea-grid-min').value),
            gridMax: parseInt(document.getElementById('ea-grid-max').value),
            gridStepPct: parseInt(document.getElementById('ea-grid-step').value),
            athThrPct: parseFloat(document.getElementById('ea-ath-thr').value),
            tpMin: parseInt(document.getElementById('ea-tp-min').value),
            tpMax: parseInt(document.getElementById('ea-tp-max').value),
            tier1Mult: parseFloat(document.getElementById('ea-tier1-mult').value),
            tierStep: parseFloat(document.getElementById('ea-tier-step').value)
        };
        await fetch('/api/ea-config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config) });
        alert('Saved as default.');
    });
}
async function loadEAConfig() { try { const c = await (await fetch('/api/ea-config')).json(); document.getElementById('ea-base-lot').value = c.baseLot; document.getElementById('ea-grid-dist').value = c.gridDistance; document.getElementById('ea-equity-mult').value = c.equityMultiplier; document.getElementById('ea-grid-min').value = c.gridMin; document.getElementById('ea-grid-max').value = c.gridMax; document.getElementById('ea-grid-step').value = c.gridStepPct; document.getElementById('ea-ath-thr').value = c.athThrPct; document.getElementById('ea-tp-min').value = c.tpMin; document.getElementById('ea-tp-max').value = c.tpMax; document.getElementById('ea-tier1-mult').value = c.tier1Mult; document.getElementById('ea-tier-step').value = c.tierStep; } catch (e) { console.error(e); } }

async function loadGates() {
    try {
        const r = await (await fetch('/api/gates?accountId=' + currentAccountId)).json();
        const el = document.getElementById('gates-display');
        if (!r.connected) { el.innerHTML = '<p class="hint">EA not connected</p>'; return; }
        const badges = Object.entries(r.gates).map(([k, v]) => `<span class="gate-badge ${v ? 'gate-ok' : 'gate-bad'}">${k}: ${v ? 'OK' : 'BAD'}</span>`).join('');
        el.innerHTML = `<div style="margin-bottom:0.5rem;"><strong>Margin:</strong> ${r.marginLevel}% (${r.marginStatus})</div><div style="margin-bottom:0.5rem;"><strong>Max Lots:</strong> ND100=${r.maxLotsND}, Gold=${r.maxLotsGold}</div><div>${badges}</div>`;
    } catch (e) { console.error(e); }
}

function pollSuggestion() { fetch('/api/suggestion/latest').then(r => r.json()).then(s => { const banner = document.getElementById('suggestion-banner'); if (s) { currentSuggestion = s; document.getElementById('suggestion-text').textContent = s.text; banner.hidden = false; } else { banner.hidden = true; currentSuggestion = null; } }).catch(() => {}); }


window.executeSuggestion = function() {
    if (!currentSuggestion) return;
    fetch('/api/suggestion/' + currentSuggestion.id + '/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId: currentAccountId }) })
    .then(r => r.json()).then(() => { alert('Executed: action queued to MT4.'); document.getElementById('suggestion-banner').hidden = true; currentSuggestion = null; });
};
window.dismissSuggestion = function() {
    if (!currentSuggestion) return;
    fetch('/api/suggestion/' + currentSuggestion.id + '/dismiss', { method: 'POST' })
    .then(() => { document.getElementById('suggestion-banner').hidden = true; currentSuggestion = null; });
};
document.addEventListener('click', e => { 
    const execBtn = e.target.closest('#sugg-execute');
    const leaveBtn = e.target.closest('#sugg-leave');
    if (execBtn && currentSuggestion) { 
        fetch('/api/suggestion/' + currentSuggestion.id + '/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId: currentAccountId }) })
        .then(() => { alert('Executed: action queued to MT4.'); document.getElementById('suggestion-banner').hidden = true; currentSuggestion = null; }); 
    } 
    if (leaveBtn && currentSuggestion) { 
        fetch('/api/suggestion/' + currentSuggestion.id + '/dismiss', { method: 'POST' })
        .then(() => { document.getElementById('suggestion-banner').hidden = true; currentSuggestion = null; }); 
    } 
});

function setupDrawing() {
    chart.subscribeClick((param) => { if (!isDrawing && window.innerWidth <= 768) { document.getElementById('sidebar').classList.remove('open'); document.getElementById('sidebar-backdrop').classList.remove('active'); return; } if (!isDrawing || !param.point) return; const logical = chart.timeScale().coordinateToLogical(param.point.x); if (logical === null || logical === undefined) return; const idx = Math.round(logical); if (idx < 0 || candleData.length === 0) return; const price = candleSeries.coordinateToPrice(param.point.y); if (price === null) return; let time, value; if (idx < candleData.length) { const c = candleData[idx]; time = c.time; value = snapPrice(c, price, drawMode); } else { time = candleData[0].time + idx * barInterval; value = price; } const pt = { time, value }; if (drawMode === 'high') { userHighPoints.push(pt); userHighPoints.sort((a, b) => a.time - b.time); updateTrendSeries('high'); } else if (drawMode === 'low') { userLowPoints.push(pt); userLowPoints.sort((a, b) => a.time - b.time); updateTrendSeries('low'); } });
    document.getElementById('btn-draw-high').addEventListener('click', () => { isDrawing = true; drawMode = 'high'; document.getElementById('btn-draw-high').classList.add('active'); document.getElementById('btn-draw-low').classList.remove('active'); document.getElementById('btn-stop-draw').classList.remove('inactive'); setDrawStatus('Drawing HIGH Trend'); });
    document.getElementById('btn-draw-low').addEventListener('click', () => { isDrawing = true; drawMode = 'low'; document.getElementById('btn-draw-low').classList.add('active'); document.getElementById('btn-draw-high').classList.remove('active'); document.getElementById('btn-stop-draw').classList.remove('inactive'); setDrawStatus('Drawing LOW Trend'); });
    document.getElementById('btn-stop-draw').addEventListener('click', () => { isDrawing = false; drawMode = null; document.getElementById('btn-draw-high').classList.remove('active'); document.getElementById('btn-draw-low').classList.remove('active'); document.getElementById('btn-stop-draw').classList.add('inactive'); setDrawStatus('Inactive'); });
    document.getElementById('btn-clear-high').addEventListener('click', () => { userHighPoints = []; highTrendSeries.setData([]); });
    document.getElementById('btn-clear-low').addEventListener('click', () => { userLowPoints = []; lowTrendSeries.setData([]); });
}
function updateTrendSeries(type) { const points = type === 'high' ? userHighPoints : userLowPoints; const series = type === 'high' ? highTrendSeries : lowTrendSeries; const color = type === 'high' ? colors.highTrend : colors.lowTrend; if (points.length === 0) { series.setData([]); return; } series.applyOptions({ color }); series.setData(getSplinePoints(points)); }

function wireUI() {
    const bl = document.getElementById('buy-limit'), tp = document.getElementById('take-profit'), res = document.getElementById('resistance');
    if (bl) bl.addEventListener('input', e => { const v = parseFloat(e.target.value); if (!isNaN(v)) { blPrice = v; if (blLine) blLine.applyOptions({ price: v }); } });
    if (tp) tp.addEventListener('input', e => { const v = parseFloat(e.target.value); if (!isNaN(v)) { tpPrice = v; if (tpLine) tpLine.applyOptions({ price: v }); } });
    if (res) res.addEventListener('input', e => { if (resistanceLine) resistanceLine.applyOptions({ price: parseFloat(e.target.value) }); });
    document.getElementById('reset-lines').addEventListener('click', () => { blPrice = suggestedBL; tpPrice = suggestedTP; if (blLine) blLine.applyOptions({ price: suggestedBL }); if (tpLine) tpLine.applyOptions({ price: suggestedTP }); document.getElementById('buy-limit').value = suggestedBL.toFixed(2); document.getElementById('take-profit').value = suggestedTP.toFixed(2); });
    document.getElementById('color-buy-limit').addEventListener('input', e => { colors.buyLimit = e.target.value; if (blLine) blLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-tp').addEventListener('input', e => { colors.tp = e.target.value; if (tpLine) tpLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-support').addEventListener('input', e => { colors.support = e.target.value; if (supportLine) supportLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-resistance').addEventListener('input', e => { colors.resistance = e.target.value; if (resistanceLine) resistanceLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-high-trend').addEventListener('input', e => { colors.highTrend = e.target.value; if (userHighPoints.length > 0) updateTrendSeries('high'); });
    document.getElementById('color-low-trend').addEventListener('input', e => { colors.lowTrend = e.target.value; if (userLowPoints.length > 0) updateTrendSeries('low'); });
    document.getElementById('symbol-select').addEventListener('change', () => { currentSymbol = document.getElementById('symbol-select').value; initialLoad = true; loadCandles(); });
    document.getElementById('tf-select').addEventListener('change', () => { currentTF = document.getElementById('tf-select').value; initialLoad = true; loadCandles(); });
    document.getElementById('mode-overview').addEventListener('click', () => setMode('overview'));
    document.getElementById('mode-focus').addEventListener('click', () => setMode('focus'));
    document.getElementById('place-order').addEventListener('click', placeOrder);
}

async function loadCandles() {
    const symbol = document.getElementById('symbol-select').value;
    const tf = document.getElementById('tf-select').value;
    currentSymbol = symbol; currentTF = tf;
    const mySeq = ++loadSeq;
    const noDataBanner = document.getElementById('no-data-banner');
    try {
        const data = await (await fetch('/api/candles?symbol=' + encodeURIComponent(symbol) + '&tf=' + tf + '&accountId=' + currentAccountId)).json();
        if (mySeq !== loadSeq) return; // stale response, ignore
        const hasData = data && Array.isArray(data.candles) && data.candles.length > 0;
        if (!hasData) {
            candleSeries.setData([]);
            if (blLine) { candleSeries.removePriceLine(blLine); blLine = null; }
            if (tpLine) { candleSeries.removePriceLine(tpLine); tpLine = null; }
            if (supportLine) { candleSeries.removePriceLine(supportLine); supportLine = null; }
            if (resistanceLine) { candleSeries.removePriceLine(resistanceLine); resistanceLine = null; }
            noDataBanner.hidden = false;
            setStatus('\u26a0 EA NOT CONNECTED \u2014 no live data for ' + symbol + ' ' + tf, true);
            return;
        }
        noDataBanner.hidden = true;
        candleData = data.candles;
        if (candleData.length >= 2) barInterval = candleData[1].time - candleData[0].time;
        if (blLine) { candleSeries.removePriceLine(blLine); blLine = null; }
        if (tpLine) { candleSeries.removePriceLine(tpLine); tpLine = null; }
        if (supportLine) { candleSeries.removePriceLine(supportLine); supportLine = null; }
        if (resistanceLine) { candleSeries.removePriceLine(resistanceLine); resistanceLine = null; }
        candleSeries.setData(data.candles);
        if (initialLoad) { chart.timeScale().fitContent(); initialLoad = false; }
        suggestedBL = parseFloat(document.getElementById('buy-limit').value) || 15280;
        suggestedTP = parseFloat(document.getElementById('take-profit').value) || 15440;
        blPrice = suggestedBL; tpPrice = suggestedTP;
        const resPrice = parseFloat(document.getElementById('resistance').value) || 15480;
        const supPrice = suggestedBL - 100;
        blLine = candleSeries.createPriceLine({ price: suggestedBL, color: colors.buyLimit, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, axisLabelVisible: true, title: 'Buy-Limit' });
        tpLine = candleSeries.createPriceLine({ price: suggestedTP, color: colors.tp, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Take Profit' });
        resistanceLine = candleSeries.createPriceLine({ price: resPrice, color: colors.resistance, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Resistance' });
        supportLine = candleSeries.createPriceLine({ price: supPrice, color: colors.support, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Support' });
        renderPatterns(detectPatterns(candleData));
        setStatus('\u2705 Live MT4 candles [' + symbol + ' ' + tf + ']');
        document.getElementById('current-symbol').textContent = '[' + symbol + ' ' + tf + ']';
    } catch (e) { if (mySeq === loadSeq) { setStatus('Candle load failed: ' + e.message, true); console.error(e); } }
}

async function loadPositions() { 
    try { 
        const positions = await (await fetch('/api/positions?accountId=' + currentAccountId)).json(); 
        document.getElementById('positions-list').innerHTML = positions.length ? positions.map(p => `<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">${p.symbol}</span><span class="data-item-type ${p.type.toLowerCase()}">${p.type}</span></div><div class="data-item-details">${p.lots} lots @ ${p.openPrice} | TP: ${p.tp} | SL: ${p.sl}</div><div class="data-item-header"><span class="data-item-details">Current: ${p.current}</span><span class="data-item-profit ${p.profit >= 0 ? 'positive' : 'negative'}">${p.profit >= 0 ? '+' : ''}${p.profit.toFixed(2)}</span></div><button class="btn-focus" onclick="focusTrade(${p.ticket})">Focus</button></div>`).join('') : '<p class="hint">No positions or EA not connected yet.</p>'; 
    } catch (e) { console.error(e); } 
}
async function loadOrders() { 
    try { 
        const orders = await (await fetch('/api/orders?accountId=' + currentAccountId)).json(); 
        document.getElementById('orders-list').innerHTML = orders.length ? orders.map(o => `<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">${o.symbol}</span><span class="data-item-type ${o.type.toLowerCase().includes('buy') ? 'buy' : 'sell'}">${o.type}</span></div><div class="data-item-details">${o.lots} lots @ ${o.price} | TP: ${o.tp} | SL: ${o.sl}</div><button class="btn-focus" onclick="focusTrade(${o.ticket})">Focus</button></div>`).join('') : '<p class="hint">No pending orders.</p>'; 
    } catch (e) { console.error(e); } 
}

window.focusTrade = function(ticket) { setMode('focus'); setStatus('Focus Mode: Trade #' + ticket, false); };
function setMode(mode) { chartMode = mode; document.getElementById('mode-overview').classList.toggle('active', mode === 'overview'); document.getElementById('mode-focus').classList.toggle('active', mode === 'focus'); }

async function placeOrder() { const symbol = document.getElementById('symbol-select').value; const bl = parseFloat(document.getElementById('buy-limit').value); const tp = parseFloat(document.getElementById('take-profit').value); let lots = parseFloat(document.getElementById('lot-size').value); if (confirm('Place BUY LIMIT on ' + symbol + ' at ' + bl + ' with TP ' + tp + ' and ' + lots + ' lots?')) { await fetch('/api/commands', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId: currentAccountId, action: 'OPEN', symbol, type: 'BUY', lots, sl: 0, tp }) }); document.getElementById('lot-size').value = 0.01; alert('Order queued for MT4. Lot size reset to 0.01.'); } }

window.addEventListener('resize', () => chart && chart.applyOptions({ width: document.getElementById('chart').clientWidth, height: document.getElementById('chart').clientHeight }));
init();chart.subscribeCrosshairMove(param => {
        const legend = document.getElementById('crosshair-legend');
        if (!legend) return;
        if (!param.point) { legend.style.display = 'none'; return; }
        const price = candleSeries.coordinateToPrice(param.point.y);
        if (price === null || price === undefined) { legend.style.display = 'none'; return; }
        legend.textContent = price.toFixed(2);
        legend.style.display = 'block';
        const rect = document.getElementById('chart').getBoundingClientRect();
        legend.style.left = Math.min(param.point.x + 24, rect.width - 130) + 'px';
        legend.style.top = Math.max(param.point.y - 36, 10) + 'px';
    });et chart, candleSeries, blLine = null, tpLine = null, supportLine = null, resistanceLine = null;
let highTrendSeries = null, lowTrendSeries = null, currentPriceLine = null;
let colors = { buyLimit: '#06b6d4', tp: '#eab308', support: '#8b5cf6', resistance: '#ec4899', highTrend: '#f97316', lowTrend: '#14b8a6', currentPrice: '#10b981' };
let chartMode = 'overview';
let tradingMode = 'semi';
let currentAccountId = '502563413';

let isDrawing = false, drawMode = null;
let userHighPoints = [], userLowPoints = [];
let candleData = [], barInterval = 3600;
let suggestedBL = 15280, suggestedTP = 15440;
let blPrice = 15280, tpPrice = 15440;
let dragTarget = null;
const GRAB_PX = 10;
let currentSuggestion = null;
let currentSymbol = '.ND-';
let currentTF = 'H1';
let initialLoad = true;
let loadSeq = 0;

const PATTERN_INFO = {
    'Doji':'Open and close nearly equal - market indecision.','Hammer':'Long lower wick, small body after a downtrend - bullish reversal.',
    'Inverted Hammer':'Long upper wick, small body at a low - potential bullish reversal.','Shooting Star':'Long upper wick, small body after an uptrend - bearish reversal.',
    'Hanging Man':'Hammer shape at a top - warns of bearish reversal.','Marubozu':'Full body, no wicks - strong one-sided momentum.',
    'Bullish Engulfing':'Green body fully engulfs prior red body - bullish reversal.','Bearish Engulfing':'Red body fully engulfs prior green body - bearish reversal.',
    'Piercing Line':'Green closes above midpoint of prior red body - bullish reversal.','Dark Cloud Cover':'Red closes below midpoint of prior green body - bearish reversal.',
    'Tweezer Bottom':'Two matching lows - support rejection, bullish.','Tweezer Top':'Two matching highs - resistance rejection, bearish.',
    'Morning Star':'Red, small body, then green - three-candle bullish reversal.','Evening Star':'Green, small body, then red - three-candle bearish reversal.',
    'Three White Soldiers':'Three rising green candles - strong bullish trend.','Three Black Crows':'Three falling red candles - strong bearish trend.'
};

function setStatus(msg, isErr) { const s = document.getElementById('account-status'); if (s) { s.textContent = msg; s.style.color = isErr ? '#ef4444' : ''; } }
function setDrawStatus(msg) { document.getElementById('draw-status').textContent = 'Mode: ' + msg; }

function getSplinePoints(points) {
    if (points.length < 2) return points.slice();
    const base = candleData.length ? candleData[0].time : points[0].time;
    const idxs = points.map(p => (p.time - base) / barInterval);
    const n = points.length, out = [];
    const i0 = Math.floor(idxs[0]), i1 = Math.ceil(idxs[n - 1]);
    for (let i = i0; i <= i1; i++) {
        let k;
        if (i <= idxs[0]) k = 0; else if (i >= idxs[n - 1]) k = n - 2;
        else { k = 0; for (let j = 0; j < n - 1; j++) { if (i >= idxs[j] && i < idxs[j + 1]) { k = j; break; } } }
        const p0 = points[Math.max(0, k - 1)], p1 = points[k], p2 = points[k + 1], p3 = points[Math.min(n - 1, k + 2)];
        const span = (idxs[k + 1] - idxs[k]) || 1;
        const t = (i - idxs[k]) / span, t2 = t * t, t3 = t2 * t;
        const q0 = -t3 + 2 * t2 - t, q1 = 3 * t3 - 5 * t2 + 2, q2 = -3 * t3 + 4 * t2 + t, q3 = t3 - t2;
        const value = 0.5 * (q0 * p0.value + q1 * p1.value + q2 * p2.value + q3 * p3.value);
        out.push({ time: base + i * barInterval, value });
    }
    return out;
}
function snapPrice(c, clickPrice, mode) {
    const isBull = c.close > c.open; let primary, secondary;
    if (mode === 'high') { primary = c.high; secondary = isBull ? c.close : c.open; }
    else { primary = c.low; secondary = isBull ? c.open : c.close; }
    return Math.abs(clickPrice - primary) < Math.abs(clickPrice - secondary) ? primary : secondary;
}
function detectPatterns(candles) {
    const out = []; const tol = (a, b, r) => Math.abs(a - b) <= r * 0.05;
    for (let i = 2; i < candles.length; i++) {
        const c = candles[i], p = candles[i - 1], p2 = candles[i - 2];
        const body = Math.abs(c.close - c.open), range = (c.high - c.low) || 1e-9;
        const upper = c.high - Math.max(c.open, c.close), lower = Math.min(c.open, c.close) - c.low;
        const pBody = Math.abs(p.close - p.open); const pBull = p.close > p.open, cBull = c.close > c.open;
        const priorUp = candles[i - 1].close > candles[Math.max(0, i - 6)].close;
        if (body / range < 0.1) out.push({ name: 'Doji', type: 'neutral', time: c.time });
        if (lower >= 2 * body && upper <= body * 0.5 && body / range < 0.35) out.push({ name: priorUp ? 'Hanging Man' : 'Hammer', type: priorUp ? 'bearish' : 'bullish', time: c.time });
        if (upper >= 2 * body && lower <= body * 0.5 && body / range < 0.35) out.push({ name: priorUp ? 'Shooting Star' : 'Inverted Hammer', type: priorUp ? 'bearish' : 'bullish', time: c.time });
        if (upper / range < 0.05 && lower / range < 0.05 && body / range > 0.9) out.push({ name: 'Marubozu', type: cBull ? 'bullish' : 'bearish', time: c.time });
        if (cBull && !pBull && c.open <= p.close && c.close >= p.open && body > pBody) out.push({ name: 'Bullish Engulfing', type: 'bullish', time: c.time });
        if (!cBull && pBull && c.open >= p.close && c.close <= p.open && body > pBody) out.push({ name: 'Bearish Engulfing', type: 'bearish', time: c.time });
        if (cBull && !pBull && c.open < p.close && c.close > (p.open + p.close) / 2 && c.close < p.open) out.push({ name: 'Piercing Line', type: 'bullish', time: c.time });
        if (!cBull && pBull && c.open > p.close && c.close < (p.open + p.close) / 2 && c.close > p.open) out.push({ name: 'Dark Cloud Cover', type: 'bearish', time: c.time });
        if (tol(c.low, p.low, range)) out.push({ name: 'Tweezer Bottom', type: 'bullish', time: c.time });
        if (tol(c.high, p.high, range)) out.push({ name: 'Tweezer Top', type: 'bearish', time: c.time });
        if (!pBull && Math.abs(p2.close - p2.open) / ((p2.high - p2.low) || 1) > 0.6 && cBull && Math.abs(c.close - c.open) / range > 0.5 && c.close > (p2.open + p2.close) / 2) out.push({ name: 'Morning Star', type: 'bullish', time: c.time });
        if (pBull && Math.abs(p2.close - p2.open) / ((p2.high - p2.low) || 1) > 0.6 && !cBull && Math.abs(c.close - c.open) / range > 0.5 && c.close < (p2.open + p2.close) / 2) out.push({ name: 'Evening Star', type: 'bearish', time: c.time });
        if (i >= 2 && cBull && pBull && p2Bull(candles, i) && c.close > p.close && p.close > p2.close) out.push({ name: 'Three White Soldiers', type: 'bullish', time: c.time });
        if (i >= 2 && !cBull && !pBull && !p2Bull(candles, i) && c.close < p.close && p.close < p2.close) out.push({ name: 'Three Black Crows', type: 'bearish', time: c.time });
    }
    return out;
}
function p2Bull(candles, i) { return candles[i - 2].close > candles[i - 2].open; }
function renderPatterns(patterns) {
    const recent = patterns.slice(-12).reverse();
    const fmt = t => { const d = new Date(t * 1000); return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0'); };
    document.getElementById('patterns-list').innerHTML = recent.length ? recent.map(p => {
        const tip = (PATTERN_INFO[p.name] || '').replace(/"/g, '&quot;');
        return `<div class="pattern-item" data-tip="${tip}"><span class="pattern-name">${p.name}<span class="pattern-time">${fmt(p.time)}</span></span><span class="pattern-type ${p.type}">${p.type.toUpperCase()}</span></div>`;
    }).join('') : '<p class="hint">No patterns detected in visible range.</p>';
    candleSeries.setMarkers(patterns.map(p => ({ time: p.time, position: p.type === 'bullish' ? 'belowBar' : 'aboveBar', color: p.type === 'bullish' ? '#10b981' : p.type === 'bearish' ? '#ef4444' : '#eab308', shape: p.type === 'bullish' ? 'arrowUp' : p.type === 'bearish' ? 'arrowDown' : 'circle', text: '' })).sort((a, b) => a.time - b.time));
}
function initTooltip() {
    const tip = document.getElementById('tooltip');
    const show = (text, x, y) => { tip.textContent = text; tip.hidden = false; const r = tip.getBoundingClientRect(); tip.style.left = Math.min(x + 12, window.innerWidth - r.width - 8) + 'px'; tip.style.top = Math.max(8, Math.min(y - r.height - 10, window.innerHeight - r.height - 8)) + 'px'; };
    document.addEventListener('pointerover', e => { const it = e.target.closest('.pattern-item'); if (it && it.dataset.tip) show(it.dataset.tip, e.clientX, e.clientY); });
    document.addEventListener('pointermove', e => { const it = e.target.closest('.pattern-item'); if (it && it.dataset.tip) show(it.dataset.tip, e.clientX, e.clientY); else tip.hidden = true; });
    document.addEventListener('pointerout', e => { if (e.target.closest('.pattern-item')) tip.hidden = true; });
}
function chartY(e) { const rect = document.getElementById('chart').getBoundingClientRect(); return e.clientY - rect.top; }
function nearLineY(e, price) { const coord = candleSeries.priceToCoordinate(price); if (coord === null || coord === undefined) return false; return Math.abs(chartY(e) - coord) <= GRAB_PX; }
function initDrag() {
    const el = document.getElementById('chart');
    el.addEventListener('pointerdown', e => { if (isDrawing) return; if (nearLineY(e, blPrice)) { dragTarget = 'bl'; el.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); } else if (nearLineY(e, tpPrice)) { dragTarget = 'tp'; el.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); } }, { capture: true });
    el.addEventListener('pointermove', e => { if (dragTarget) { const price = candleSeries.coordinateToPrice(chartY(e)); if (price !== null && price !== undefined) { if (dragTarget === 'bl') { blPrice = price; blLine.applyOptions({ price }); document.getElementById('buy-limit').value = price.toFixed(2); } else { tpPrice = price; tpLine.applyOptions({ price }); document.getElementById('take-profit').value = price.toFixed(2); } } e.preventDefault(); e.stopPropagation(); } else if (!isDrawing) { el.style.cursor = (nearLineY(e, blPrice) || nearLineY(e, tpPrice)) ? 'ns-resize' : ''; } }, { capture: true });
    const end = e => { if (dragTarget) { dragTarget = null; try { el.releasePointerCapture(e.pointerId); } catch (_) {} } };
    el.addEventListener('pointerup', end, { capture: true }); el.addEventListener('pointercancel', end, { capture: true });
}

async function init() {
    try { const h = await (await fetch('/api/health')).json(); document.getElementById('version').textContent = 'v' + h.version; setStatus('Connected to Bridge (v' + h.version + ')'); } catch (e) { setStatus('Bridge unreachable: ' + e.message, true); }
    try {
        chart = LightweightCharts.createChart(document.getElementById('chart'), { layout: { background: { color: '#0a0e1a' }, textColor: '#e5e7eb' }, grid: { vertLines: { color: '#1f2a3a' }, horzLines: { color: '#1f2a3a' } }, crosshair: { mode: LightweightCharts.CrosshairMode.Normal }, timeScale: { timeVisible: true, secondsVisible: false, rightOffset: 12 } });
        candleSeries = chart.addCandlestickSeries({ upColor: '#10b981', downColor: '#ef4444', borderVisible: false, wickUpColor: '#10b981', wickDownColor: '#ef4444' });
        highTrendSeries = chart.addLineSeries({ color: colors.highTrend, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, crosshairMarkerVisible: false, title: 'High Trend' });
        lowTrendSeries = chart.addLineSeries({ color: colors.lowTrend, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, crosshairMarkerVisible: false, title: 'Low Trend' });
        
    } catch (e) { setStatus('Chart init failed: ' + e.message, true); console.error(e); }
    
    const accInput = document.getElementById('account-id-input');
    if (accInput) {
        currentAccountId = accInput.value;
        accInput.addEventListener('change', () => { currentAccountId = accInput.value; loadCandles(); loadPositions(); loadOrders(); });
    }

    wireUI(); setupDrawing(); setupSidebar(); setupModeSwitch(); setupNews(); setupEAConfig(); initTooltip(); initDrag();
    await loadMode(); await loadCandles(); await loadPositions(); await loadOrders(); await loadGates();
    pollSuggestion(); setInterval(pollSuggestion, 5000);
    setInterval(loadCandles, 5000);
    setInterval(loadGates, 5000);
    try { const ws = new WebSocket('ws://' + window.location.host); ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.type === 'STATE_UPDATE' && m.accountId === currentAccountId) setStatus('Account ' + m.data.accountId + ' | Equity $' + m.data.equity); }; ws.onclose = () => setStatus('WebSocket closed', true); } catch (e) { console.error('ws', e); }
}

function setupSidebar() { const sb = document.getElementById('sidebar'), bd = document.getElementById('sidebar-backdrop'); const open = () => { sb.classList.add('open'); bd.classList.add('active'); }; const close = () => { sb.classList.remove('open'); bd.classList.remove('active'); }; document.getElementById('sidebar-toggle').addEventListener('click', () => sb.classList.contains('open') ? close() : open()); document.getElementById('sidebar-close').addEventListener('click', close); bd.addEventListener('click', close); }

function setupModeSwitch() {
    document.getElementById('mode-semi').addEventListener('click', () => setTradingMode('semi'));
    document.getElementById('mode-auto').addEventListener('click', () => setTradingMode('auto'));
    document.getElementById('engine-toggle').addEventListener('click', async () => { const running = document.getElementById('engine-toggle').textContent.includes('Start'); await fetch('/api/strategy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ strategy: { engineRunning: running, name: document.getElementById('strat-name').value, riskPct: parseFloat(document.getElementById('strat-risk').value), maxLots: parseFloat(document.getElementById('strat-lots').value), dailyLossLimit: parseFloat(document.getElementById('strat-loss').value) } }) }); document.getElementById('engine-toggle').textContent = running ? '⏸ Stop Engine' : '▶ Start Engine'; });
}
async function loadMode() { try { const m = await (await fetch('/api/mode')).json(); setTradingMode(m.mode, false); if (m.strategy) { document.getElementById('strat-name').value = m.strategy.name; document.getElementById('strat-risk').value = m.strategy.riskPct; document.getElementById('strat-lots').value = m.strategy.maxLots; document.getElementById('strat-loss').value = m.strategy.dailyLossLimit; document.getElementById('engine-toggle').textContent = m.strategy.engineRunning ? '⏸ Stop Engine' : '▶ Start Engine'; } } catch (e) { console.error(e); } }
function setTradingMode(mode, persist = true) {
    tradingMode = mode;
    document.getElementById('mode-semi').classList.toggle('active', mode === 'semi');
    document.getElementById('mode-auto').classList.toggle('active', mode === 'auto');
    const semi = mode === 'semi';
    document.getElementById('semi-panels').hidden = !semi;
    document.getElementById('auto-panels').hidden = semi;
    document.getElementById('semi-drawing').hidden = !semi;
    document.getElementById('semi-patterns').hidden = !semi;
    if (persist) fetch('/api/mode', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode }) });
}

function setupNews() {
    document.getElementById('news-enable').addEventListener('click', () => { document.getElementById('news-enable').classList.add('active'); document.getElementById('news-disable').classList.remove('active'); });
    document.getElementById('news-disable').addEventListener('click', () => { document.getElementById('news-disable').classList.add('active'); document.getElementById('news-enable').classList.remove('active'); });
    document.getElementById('news-save').addEventListener('click', saveNewsConfig);
    document.getElementById('news-scan-now').addEventListener('click', runNewsScan);
}
async function loadNewsConfig() { try { const c = await (await fetch('/api/news/config')).json(); document.getElementById('news-schedule').value = c.scheduleMin; document.getElementById('news-keywords').value = (c.keywords || []).join(','); document.getElementById('news-rss-nd').value = (c.feeds['.ND-'] || [''])[0]; document.getElementById('news-rss-gold').value = (c.feeds['XAUUSD'] || [''])[0]; document.getElementById('news-tg').checked = !!c.telegramAlert; document.getElementById('news-enable').classList.toggle('active', c.enabled); document.getElementById('news-disable').classList.toggle('active', !c.enabled); } catch (e) { console.error(e); } }
async function saveNewsConfig() { const body = { enabled: document.getElementById('news-enable').classList.contains('active'), scheduleMin: parseInt(document.getElementById('news-schedule').value), keywords: document.getElementById('news-keywords').value.split(',').map(s => s.trim()).filter(Boolean), telegramAlert: document.getElementById('news-tg').checked, feeds: { '.ND-': [document.getElementById('news-rss-nd').value], 'XAUUSD': [document.getElementById('news-rss-gold').value] } }; await fetch('/api/news/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); runNewsScan(); }
async function runNewsScan() { const el = document.getElementById('news-results'); el.innerHTML = '<p class="hint">Scanning ND100 + XAUUSD…</p>'; try { const r = await (await fetch('/api/news/scan')).json(); el.innerHTML = (r.scans || []).map(s => `<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">${s.instrument}</span><span class="data-item-type ${s.status === 'ok' ? 'buy' : 'sell'}">${s.status.toUpperCase()}</span></div><div class="data-item-details">${(s.items || []).length ? s.items.map(i => '• ' + i.title).join('<br>') : 'no matched items'}</div></div>`).join(''); } catch (e) { el.innerHTML = '<p class="hint">Scan failed.</p>'; } }

function setupEAConfig() {
    document.getElementById('ea-apply').addEventListener('click', async () => {
        const config = {
            baseLot: parseFloat(document.getElementById('ea-base-lot').value),
            gridDistance: parseInt(document.getElementById('ea-grid-dist').value),
            equityMultiplier: parseInt(document.getElementById('ea-equity-mult').value),
            gridMin: parseInt(document.getElementById('ea-grid-min').value),
            gridMax: parseInt(document.getElementById('ea-grid-max').value),
            gridStepPct: parseInt(document.getElementById('ea-grid-step').value),
            athThrPct: parseFloat(document.getElementById('ea-ath-thr').value),
            tpMin: parseInt(document.getElementById('ea-tp-min').value),
            tpMax: parseInt(document.getElementById('ea-tp-max').value),
            tier1Mult: parseFloat(document.getElementById('ea-tier1-mult').value),
            tierStep: parseFloat(document.getElementById('ea-tier-step').value)
        };
        await fetch('/api/ea-config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config) });
        alert('EA config applied. EA will pick up on next poll.');
    });
    document.getElementById('ea-save-default').addEventListener('click', async () => {
        const config = {
            baseLot: parseFloat(document.getElementById('ea-base-lot').value),
            gridDistance: parseInt(document.getElementById('ea-grid-dist').value),
            equityMultiplier: parseInt(document.getElementById('ea-equity-mult').value),
            gridMin: parseInt(document.getElementById('ea-grid-min').value),
            gridMax: parseInt(document.getElementById('ea-grid-max').value),
            gridStepPct: parseInt(document.getElementById('ea-grid-step').value),
            athThrPct: parseFloat(document.getElementById('ea-ath-thr').value),
            tpMin: parseInt(document.getElementById('ea-tp-min').value),
            tpMax: parseInt(document.getElementById('ea-tp-max').value),
            tier1Mult: parseFloat(document.getElementById('ea-tier1-mult').value),
            tierStep: parseFloat(document.getElementById('ea-tier-step').value)
        };
        await fetch('/api/ea-config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config) });
        alert('Saved as default.');
    });
}
async function loadEAConfig() { try { const c = await (await fetch('/api/ea-config')).json(); document.getElementById('ea-base-lot').value = c.baseLot; document.getElementById('ea-grid-dist').value = c.gridDistance; document.getElementById('ea-equity-mult').value = c.equityMultiplier; document.getElementById('ea-grid-min').value = c.gridMin; document.getElementById('ea-grid-max').value = c.gridMax; document.getElementById('ea-grid-step').value = c.gridStepPct; document.getElementById('ea-ath-thr').value = c.athThrPct; document.getElementById('ea-tp-min').value = c.tpMin; document.getElementById('ea-tp-max').value = c.tpMax; document.getElementById('ea-tier1-mult').value = c.tier1Mult; document.getElementById('ea-tier-step').value = c.tierStep; } catch (e) { console.error(e); } }

async function loadGates() {
    try {
        const r = await (await fetch('/api/gates?accountId=' + currentAccountId)).json();
        const el = document.getElementById('gates-display');
        if (!r.connected) { el.innerHTML = '<p class="hint">EA not connected</p>'; return; }
        const badges = Object.entries(r.gates).map(([k, v]) => `<span class="gate-badge ${v ? 'gate-ok' : 'gate-bad'}">${k}: ${v ? 'OK' : 'BAD'}</span>`).join('');
        el.innerHTML = `<div style="margin-bottom:0.5rem;"><strong>Margin:</strong> ${r.marginLevel}% (${r.marginStatus})</div><div style="margin-bottom:0.5rem;"><strong>Max Lots:</strong> ND100=${r.maxLotsND}, Gold=${r.maxLotsGold}</div><div>${badges}</div>`;
    } catch (e) { console.error(e); }
}

function pollSuggestion() { fetch('/api/suggestion/latest').then(r => r.json()).then(s => { const banner = document.getElementById('suggestion-banner'); if (s) { currentSuggestion = s; document.getElementById('suggestion-text').textContent = s.text; banner.hidden = false; } else { banner.hidden = true; currentSuggestion = null; } }).catch(() => {}); }


window.executeSuggestion = function() {
    if (!currentSuggestion) return;
    fetch('/api/suggestion/' + currentSuggestion.id + '/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId: currentAccountId }) })
    .then(r => r.json()).then(() => { alert('Executed: action queued to MT4.'); document.getElementById('suggestion-banner').hidden = true; currentSuggestion = null; });
};
window.dismissSuggestion = function() {
    if (!currentSuggestion) return;
    fetch('/api/suggestion/' + currentSuggestion.id + '/dismiss', { method: 'POST' })
    .then(() => { document.getElementById('suggestion-banner').hidden = true; currentSuggestion = null; });
};
document.addEventListener('click', e => { 
    const execBtn = e.target.closest('#sugg-execute');
    const leaveBtn = e.target.closest('#sugg-leave');
    if (execBtn && currentSuggestion) { 
        fetch('/api/suggestion/' + currentSuggestion.id + '/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId: currentAccountId }) })
        .then(() => { alert('Executed: action queued to MT4.'); document.getElementById('suggestion-banner').hidden = true; currentSuggestion = null; }); 
    } 
    if (leaveBtn && currentSuggestion) { 
        fetch('/api/suggestion/' + currentSuggestion.id + '/dismiss', { method: 'POST' })
        .then(() => { document.getElementById('suggestion-banner').hidden = true; currentSuggestion = null; }); 
    } 
});

function setupDrawing() {
    chart.subscribeClick((param) => { if (!isDrawing && window.innerWidth <= 768) { document.getElementById('sidebar').classList.remove('open'); document.getElementById('sidebar-backdrop').classList.remove('active'); return; } if (!isDrawing || !param.point) return; const logical = chart.timeScale().coordinateToLogical(param.point.x); if (logical === null || logical === undefined) return; const idx = Math.round(logical); if (idx < 0 || candleData.length === 0) return; const price = candleSeries.coordinateToPrice(param.point.y); if (price === null) return; let time, value; if (idx < candleData.length) { const c = candleData[idx]; time = c.time; value = snapPrice(c, price, drawMode); } else { time = candleData[0].time + idx * barInterval; value = price; } const pt = { time, value }; if (drawMode === 'high') { userHighPoints.push(pt); userHighPoints.sort((a, b) => a.time - b.time); updateTrendSeries('high'); } else if (drawMode === 'low') { userLowPoints.push(pt); userLowPoints.sort((a, b) => a.time - b.time); updateTrendSeries('low'); } });
    document.getElementById('btn-draw-high').addEventListener('click', () => { isDrawing = true; drawMode = 'high'; document.getElementById('btn-draw-high').classList.add('active'); document.getElementById('btn-draw-low').classList.remove('active'); document.getElementById('btn-stop-draw').classList.remove('inactive'); setDrawStatus('Drawing HIGH Trend'); });
    document.getElementById('btn-draw-low').addEventListener('click', () => { isDrawing = true; drawMode = 'low'; document.getElementById('btn-draw-low').classList.add('active'); document.getElementById('btn-draw-high').classList.remove('active'); document.getElementById('btn-stop-draw').classList.remove('inactive'); setDrawStatus('Drawing LOW Trend'); });
    document.getElementById('btn-stop-draw').addEventListener('click', () => { isDrawing = false; drawMode = null; document.getElementById('btn-draw-high').classList.remove('active'); document.getElementById('btn-draw-low').classList.remove('active'); document.getElementById('btn-stop-draw').classList.add('inactive'); setDrawStatus('Inactive'); });
    document.getElementById('btn-clear-high').addEventListener('click', () => { userHighPoints = []; highTrendSeries.setData([]); });
    document.getElementById('btn-clear-low').addEventListener('click', () => { userLowPoints = []; lowTrendSeries.setData([]); });
}
function updateTrendSeries(type) { const points = type === 'high' ? userHighPoints : userLowPoints; const series = type === 'high' ? highTrendSeries : lowTrendSeries; const color = type === 'high' ? colors.highTrend : colors.lowTrend; if (points.length === 0) { series.setData([]); return; } series.applyOptions({ color }); series.setData(getSplinePoints(points)); }

function wireUI() {
    const bl = document.getElementById('buy-limit'), tp = document.getElementById('take-profit'), res = document.getElementById('resistance');
    if (bl) bl.addEventListener('input', e => { const v = parseFloat(e.target.value); if (!isNaN(v)) { blPrice = v; if (blLine) blLine.applyOptions({ price: v }); } });
    if (tp) tp.addEventListener('input', e => { const v = parseFloat(e.target.value); if (!isNaN(v)) { tpPrice = v; if (tpLine) tpLine.applyOptions({ price: v }); } });
    if (res) res.addEventListener('input', e => { if (resistanceLine) resistanceLine.applyOptions({ price: parseFloat(e.target.value) }); });
    document.getElementById('reset-lines').addEventListener('click', () => { blPrice = suggestedBL; tpPrice = suggestedTP; if (blLine) blLine.applyOptions({ price: suggestedBL }); if (tpLine) tpLine.applyOptions({ price: suggestedTP }); document.getElementById('buy-limit').value = suggestedBL.toFixed(2); document.getElementById('take-profit').value = suggestedTP.toFixed(2); });
    document.getElementById('color-buy-limit').addEventListener('input', e => { colors.buyLimit = e.target.value; if (blLine) blLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-tp').addEventListener('input', e => { colors.tp = e.target.value; if (tpLine) tpLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-support').addEventListener('input', e => { colors.support = e.target.value; if (supportLine) supportLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-resistance').addEventListener('input', e => { colors.resistance = e.target.value; if (resistanceLine) resistanceLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-high-trend').addEventListener('input', e => { colors.highTrend = e.target.value; if (userHighPoints.length > 0) updateTrendSeries('high'); });
    document.getElementById('color-low-trend').addEventListener('input', e => { colors.lowTrend = e.target.value; if (userLowPoints.length > 0) updateTrendSeries('low'); });
    document.getElementById('symbol-select').addEventListener('change', () => { currentSymbol = document.getElementById('symbol-select').value; initialLoad = true; loadCandles(); });
    document.getElementById('tf-select').addEventListener('change', () => { currentTF = document.getElementById('tf-select').value; initialLoad = true; loadCandles(); });
    document.getElementById('mode-overview').addEventListener('click', () => setMode('overview'));
    document.getElementById('mode-focus').addEventListener('click', () => setMode('focus'));
    document.getElementById('place-order').addEventListener('click', placeOrder);
}

async function loadCandles() {
    const symbol = document.getElementById('symbol-select').value;
    const tf = document.getElementById('tf-select').value;
    currentSymbol = symbol; currentTF = tf;
    const mySeq = ++loadSeq;
    const noDataBanner = document.getElementById('no-data-banner');
    try {
        const data = await (await fetch('/api/candles?symbol=' + encodeURIComponent(symbol) + '&tf=' + tf + '&accountId=' + currentAccountId)).json();
        if (mySeq !== loadSeq) return; // stale response, ignore
        const hasData = data && Array.isArray(data.candles) && data.candles.length > 0;
        if (!hasData) {
            candleSeries.setData([]);
            if (blLine) { candleSeries.removePriceLine(blLine); blLine = null; }
            if (tpLine) { candleSeries.removePriceLine(tpLine); tpLine = null; }
            if (supportLine) { candleSeries.removePriceLine(supportLine); supportLine = null; }
            if (resistanceLine) { candleSeries.removePriceLine(resistanceLine); resistanceLine = null; }
            noDataBanner.hidden = false;
            setStatus('\u26a0 EA NOT CONNECTED \u2014 no live data for ' + symbol + ' ' + tf, true);
            return;
        }
        noDataBanner.hidden = true;
        candleData = data.candles;
        if (candleData.length >= 2) barInterval = candleData[1].time - candleData[0].time;
        if (blLine) { candleSeries.removePriceLine(blLine); blLine = null; }
        if (tpLine) { candleSeries.removePriceLine(tpLine); tpLine = null; }
        if (supportLine) { candleSeries.removePriceLine(supportLine); supportLine = null; }
        if (resistanceLine) { candleSeries.removePriceLine(resistanceLine); resistanceLine = null; }
        candleSeries.setData(data.candles);
        if (initialLoad) { chart.timeScale().fitContent(); initialLoad = false; }
        suggestedBL = parseFloat(document.getElementById('buy-limit').value) || 15280;
        suggestedTP = parseFloat(document.getElementById('take-profit').value) || 15440;
        blPrice = suggestedBL; tpPrice = suggestedTP;
        const resPrice = parseFloat(document.getElementById('resistance').value) || 15480;
        const supPrice = suggestedBL - 100;
        blLine = candleSeries.createPriceLine({ price: suggestedBL, color: colors.buyLimit, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, axisLabelVisible: true, title: 'Buy-Limit' });
        tpLine = candleSeries.createPriceLine({ price: suggestedTP, color: colors.tp, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Take Profit' });
        resistanceLine = candleSeries.createPriceLine({ price: resPrice, color: colors.resistance, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Resistance' });
        supportLine = candleSeries.createPriceLine({ price: supPrice, color: colors.support, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Support' });
        renderPatterns(detectPatterns(candleData));
        setStatus('\u2705 Live MT4 candles [' + symbol + ' ' + tf + ']');
        document.getElementById('current-symbol').textContent = '[' + symbol + ' ' + tf + ']';
    } catch (e) { if (mySeq === loadSeq) { setStatus('Candle load failed: ' + e.message, true); console.error(e); } }
}

async function loadPositions() { 
    try { 
        const positions = await (await fetch('/api/positions?accountId=' + currentAccountId)).json(); 
        document.getElementById('positions-list').innerHTML = positions.length ? positions.map(p => `<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">${p.symbol}</span><span class="data-item-type ${p.type.toLowerCase()}">${p.type}</span></div><div class="data-item-details">${p.lots} lots @ ${p.openPrice} | TP: ${p.tp} | SL: ${p.sl}</div><div class="data-item-header"><span class="data-item-details">Current: ${p.current}</span><span class="data-item-profit ${p.profit >= 0 ? 'positive' : 'negative'}">${p.profit >= 0 ? '+' : ''}${p.profit.toFixed(2)}</span></div><button class="btn-focus" onclick="focusTrade(${p.ticket})">Focus</button></div>`).join('') : '<p class="hint">No positions or EA not connected yet.</p>'; 
    } catch (e) { console.error(e); } 
}
async function loadOrders() { 
    try { 
        const orders = await (await fetch('/api/orders?accountId=' + currentAccountId)).json(); 
        document.getElementById('orders-list').innerHTML = orders.length ? orders.map(o => `<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">${o.symbol}</span><span class="data-item-type ${o.type.toLowerCase().includes('buy') ? 'buy' : 'sell'}">${o.type}</span></div><div class="data-item-details">${o.lots} lots @ ${o.price} | TP: ${o.tp} | SL: ${o.sl}</div><button class="btn-focus" onclick="focusTrade(${o.ticket})">Focus</button></div>`).join('') : '<p class="hint">No pending orders.</p>'; 
    } catch (e) { console.error(e); } 
}

window.focusTrade = function(ticket) { setMode('focus'); setStatus('Focus Mode: Trade #' + ticket, false); };
function setMode(mode) { chartMode = mode; document.getElementById('mode-overview').classList.toggle('active', mode === 'overview'); document.getElementById('mode-focus').classList.toggle('active', mode === 'focus'); }

async function placeOrder() { const symbol = document.getElementById('symbol-select').value; const bl = parseFloat(document.getElementById('buy-limit').value); const tp = parseFloat(document.getElementById('take-profit').value); let lots = parseFloat(document.getElementById('lot-size').value); if (confirm('Place BUY LIMIT on ' + symbol + ' at ' + bl + ' with TP ' + tp + ' and ' + lots + ' lots?')) { await fetch('/api/commands', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId: currentAccountId, action: 'OPEN', symbol, type: 'BUY', lots, sl: 0, tp }) }); document.getElementById('lot-size').value = 0.01; alert('Order queued for MT4. Lot size reset to 0.01.'); } }

window.addEventListener('resize', () => chart && chart.applyOptions({ width: document.getElementById('chart').clientWidth, height: document.getElementById('chart').clientHeight }));
init();
