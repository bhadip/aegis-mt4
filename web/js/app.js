
let chart, candleSeries, blLine = null, tpLine = null, supportLine = null, resistanceLine = null;
let highTrendSeries = null, lowTrendSeries = null;
let colors = { buyLimit: '#06b6d4', tp: '#eab308', support: '#8b5cf6', resistance: '#ec4899', highTrend: '#f97316', lowTrend: '#14b8a6' };
let chartMode = 'overview', tradingMode = 'semi';
let currentAccountId = localStorage.getItem('lastAccountId') || '502563413';
let currentAccountTradeable = true;
let currentAccountEngine = false;
let isDrawing = false, drawMode = null;
let userHighPoints = [], userLowPoints = [];
let candleData = [], barInterval = 3600;
let suggestedBL = 15280, suggestedTP = 15440, blPrice = 15280, tpPrice = 15440;
let dragTarget = null; const GRAB_PX = 10;
let srLines = [];  // S/R 1-2-3 price lines
let currentSuggestion = null;
let currentSymbol = '', currentTF = 'M15';
let initialLoad = true, loadSeq = 0, serverOffset = 0;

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

function formatCurrency(val) {
    if (val === null || val === undefined) return '-';
    return '$' + Number(val).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function formatPercent(val) {
    if (val === null || val === undefined) return '-';
    return Math.round(val).toLocaleString('en-US') + '%';
}
function formatSymbol(sym) {
    if (!sym) return '\u2014';
    if (sym === '.ND-') return 'ND100';
    if (sym === 'XAUUSD' || sym === 'XAUUSD-') return 'Gold';
    return sym.replace(/^\./, '');
}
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
        out.push({ time: base + i * barInterval, value: 0.5 * (q0 * p0.value + q1 * p1.value + q2 * p2.value + q3 * p3.value) });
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

// Classic Daily Pivot calculation from prior day's H/L/C
function calculateDailyPivots(dailyCandles) {
    if (!dailyCandles || dailyCandles.length < 2) return null;
    // Use the last COMPLETED daily candle (second-to-last if last is still forming)
    const priorDay = dailyCandles[dailyCandles.length - 2];
    const H = priorDay.high;
    const L = priorDay.low;
    const C = priorDay.close;
    const P = (H + L + C) / 3;
    return {
        P: P,
        R1: (2 * P) - L,
        S1: (2 * P) - H,
        R2: P + (H - L),
        S2: P - (H - L)
    };
}

// Williams Fractal: swing high/low detection (5-bar window)
function findSwingPoints(candles, window = 5) {
    const swings = { highs: [], lows: [] };
    if (candles.length < window * 2 + 1) return swings;
    for (let i = window; i < candles.length - window; i++) {
        let isHigh = true, isLow = true;
        for (let j = 1; j <= window; j++) {
            if (candles[i].high <= candles[i - j].high || candles[i].high <= candles[i + j].high) isHigh = false;
            if (candles[i].low >= candles[i - j].low || candles[i].low >= candles[i + j].low) isLow = false;
            if (!isHigh && !isLow) break;
        }
        if (isHigh) swings.highs.push({ price: candles[i].high, time: candles[i].time, index: i });
        if (isLow) swings.lows.push({ price: candles[i].low, time: candles[i].time, index: i });
    }
    swings.highs.sort((a, b) => b.index - a.index);
    swings.lows.sort((a, b) => b.index - a.index);
    return swings;
}

// Hybrid S/R: Daily Pivots (S/R 1 & 3) + Fractal Swing (S/R 2)
function drawSupportResistance() {
    for (const line of srLines) {
        try { candleSeries.removePriceLine(line); } catch (e) {}
    }
    srLines = [];

    if (!candleData || candleData.length < 20) return;

    const lastClose = candleData[candleData.length - 1].close;
    const dailyCandles = candleData.filter(c => {
        const d = new Date(c.time * 1000);
        return d.getHours() === 0 && d.getMinutes() === 0;
    });

    let pivots = null;
    if (dailyCandles.length >= 2) {
        pivots = calculateDailyPivots(dailyCandles);
    }

    const swings = findSwingPoints(candleData, 5);

    // Filter swing points: only keep those above/below current price
    const validHighs = swings.highs.filter(s => s.price > lastClose).sort((a, b) => a.price - b.price);
    const validLows = swings.lows.filter(s => s.price < lastClose).sort((a, b) => b.price - a.price);

    // S/R 1: Daily Pivot S1/R1 (most significant, solid line)
    // S/R 2: Nearest Fractal Swing (dashed line)
    // S/R 3: Daily Pivot S2/R2 (dotted line)

    const levels = [];

    if (pivots) {
        // Resistance levels (above price)
        if (pivots.R1 > lastClose) levels.push({ price: pivots.R1, label: 'R1', type: 'resistance', style: 0 });
        if (pivots.R2 > lastClose) levels.push({ price: pivots.R2, label: 'R3', type: 'resistance', style: 2 });

        // Support levels (below price)
        if (pivots.S1 < lastClose) levels.push({ price: pivots.S1, label: 'S1', type: 'support', style: 0 });
        if (pivots.S2 < lastClose) levels.push({ price: pivots.S2, label: 'S3', type: 'support', style: 2 });
    }

    // Insert Fractal Swing as S/R 2 (between S1/R1 and S2/R2)
    if (validHighs.length > 0) {
        const nearestHigh = validHighs[0];
        levels.push({ price: nearestHigh.price, label: 'R2', type: 'resistance', style: 1 });
    }
    if (validLows.length > 0) {
        const nearestLow = validLows[0];
        levels.push({ price: nearestLow.price, label: 'S2', type: 'support', style: 1 });
    }

    // Sort: resistances ascending, supports descending
    const resistances = levels.filter(l => l.type === 'resistance').sort((a, b) => a.price - b.price);
    const supports = levels.filter(l => l.type === 'support').sort((a, b) => b.price - a.price);

    // Re-label to ensure S1/S2/S3 and R1/R2/R3 are in order
    supports.forEach((s, i) => s.label = `S${i + 1}`);
    resistances.forEach((r, i) => r.label = `R${i + 1}`);

    const styles = [
        LightweightCharts.LineStyle.Solid,
        LightweightCharts.LineStyle.Dashed,
        LightweightCharts.LineStyle.Dotted
    ];

    // Draw supports
    for (const s of supports) {
        const line = candleSeries.createPriceLine({
            price: s.price,
            color: colors.support,
            lineWidth: 2,
            lineStyle: styles[s.style],
            axisLabelVisible: true,
            title: s.label
        });
        srLines.push(line);
    }

    // Draw resistances
    for (const r of resistances) {
        const line = candleSeries.createPriceLine({
            price: r.price,
            color: colors.resistance,
            lineWidth: 2,
            lineStyle: styles[r.style],
            axisLabelVisible: true,
            title: r.label
        });
        srLines.push(line);
    }

    // BL/TP guidance from S1/R1
    const s1 = supports.find(s => s.label === 'S1');
    const r1 = resistances.find(r => r.label === 'R1');
    if (s1) {
        suggestedBL = s1.price;
        blPrice = s1.price;
        const blInput = document.getElementById('buy-limit');
        if (blInput) blInput.value = s1.price.toFixed(2);
    }
    if (r1) {
        suggestedTP = r1.price;
        tpPrice = r1.price;
        const tpInput = document.getElementById('take-profit');
        if (tpInput) tpInput.value = r1.price.toFixed(2);
    }
}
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
    chart.subscribeCrosshairMove(param => {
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
    });
    wireUI(); setupDrawing(); setupSidebar(); setupModeSwitch(); setupNews(); setupAccountConfig(); setupStrategy(); initTooltip(); initDrag();
    await loadAccounts(); await loadMode(); await loadCandles(); await loadPositions(); await loadOrders(); await loadDistances(); await loadGates();
    pollSuggestion(); setInterval(pollSuggestion, 5000); setInterval(loadCandles, 5000); setInterval(loadGates, 5000); setInterval(loadAccounts, 15000); setInterval(loadDistances, 5000);
    try { const ws = new WebSocket('ws://' + window.location.host); ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.type === 'STATE_UPDATE' && m.accountId === currentAccountId) setStatus('Account ' + m.data.accountId + ' | Equity $' + m.data.equity); }; ws.onclose = () => setStatus('WebSocket closed', true); } catch (e) { console.error('ws', e); }
}

async function saveAccountTradeable(tradeable) {
    const payload = { accounts: {} };
    payload.accounts[currentAccountId] = { tradeable: tradeable };
    try {
        await fetch('/api/account-config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        currentAccountTradeable = tradeable;
        updateTradeableUI();
    } catch (e) { console.error('saveAccountTradeable', e); }
}
async function saveAccountEngine(running) {
    const payload = { accounts: {} };
    payload.accounts[currentAccountId] = { engineRunning: running };
    try {
        await fetch('/api/account-config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        currentAccountEngine = running;
    } catch (e) { console.error('saveAccountEngine', e); }
}
function setupAccountConfig() {
    const toggle = document.getElementById('account-mode-toggle');
    const e = document.getElementById('account-engine');
    if (toggle) {
        toggle.addEventListener('click', async () => {
            const newState = !currentAccountTradeable;
            await saveAccountTradeable(newState);
            updateToggleButton();
        });
    }
    if (e) e.addEventListener('change', () => { saveAccountEngine(e.checked); });
}
function updateToggleButton() {
    const toggle = document.getElementById('account-mode-toggle');
    if (!toggle) return;
    if (currentAccountTradeable) {
        toggle.textContent = '✅ Allow Trading';
        toggle.style.background = '#10b981';
        toggle.style.color = '#fff';
    } else {
        toggle.textContent = '🔒 Monitoring-only';
        toggle.style.background = '#ef4444';
        toggle.style.color = '#fff';
    }
}

async function loadAccounts() {
    try {
        const accounts = await (await fetch('/api/accounts')).json();
        const select = document.getElementById('account-id-select');
        if (!select || !accounts.length) return;
        const prev = select.value || currentAccountId;
        select.innerHTML = accounts.map(a => { const label = (a.name && a.name !== a.id) ? `${a.name} (${a.id})` : a.id; return `<option value="${a.id}">${label}${a.tradeable ? '' : ' \ud83d\udd12'}${a.connected ? '' : ' (offline)'}</option>`; }).join('');
        const last = localStorage.getItem('lastAccountId');
        const chosen = accounts.find(a => a.id === prev) ? prev : (accounts.find(a => a.id === last) ? last : (accounts.find(a => a.connected) || accounts[0]).id);
        select.value = chosen;
        const acct = accounts.find(a => a.id === chosen);
        currentAccountTradeable = acct ? acct.tradeable !== false : true;
        currentAccountEngine = acct ? acct.engineRunning || false : false;
        syncRadio();
        updateTradeableUI();
        updateToggleButton();
        if (chosen !== currentAccountId) { currentAccountId = chosen; await loadSymbols(); initialLoad = true; await loadCandles(); await loadPositions(); await loadOrders(); await loadDistances(); await loadGates(); }
    } catch (e) { console.error(e); }
}
function syncRadio() {
    const e = document.getElementById('account-engine');
    if (e) e.checked = currentAccountEngine;
    updateToggleButton();
}
function updateTradeableUI() {
    const orderBtn = document.getElementById('place-order');
    if (orderBtn) { orderBtn.disabled = !currentAccountTradeable; orderBtn.textContent = currentAccountTradeable ? 'Place Order & Monitor' : '\ud83d\udd12 Monitoring Only'; orderBtn.style.opacity = currentAccountTradeable ? '1' : '0.5'; }
}
async function loadSymbols() {
    try {
        const syms = await (await fetch('/api/symbols?accountId=' + currentAccountId)).json();
        const select = document.getElementById('symbol-select');
        if (!select) return;
        const prev = select.value || currentSymbol;
        select.innerHTML = (syms.length ? syms : ['.ND-']).map(s => `<option value="${s}" title="${s}">${formatSymbol(s)}</option>`).join('');
        currentSymbol = syms.includes(prev) ? prev : (syms[0] || '.ND-');
        select.value = currentSymbol;
    } catch (e) { console.error(e); }
}

function setupSidebar() { const sb = document.getElementById('sidebar'), bd = document.getElementById('sidebar-backdrop'); const open = () => { sb.classList.add('open'); bd.classList.add('active'); }; const close = () => { sb.classList.remove('open'); bd.classList.remove('active'); }; document.getElementById('sidebar-toggle').addEventListener('click', () => sb.classList.contains('open') ? close() : open()); document.getElementById('sidebar-close').addEventListener('click', close); bd.addEventListener('click', close); }
function setupModeSwitch() {
    document.getElementById('mode-semi').addEventListener('click', () => setTradingMode('semi'));
    document.getElementById('mode-auto').addEventListener('click', () => setTradingMode('auto'));
}
async function loadMode() { try { const m = await (await fetch('/api/mode')).json(); setTradingMode(m.mode, false); } catch (e) { console.error(e); } }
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
async function saveNewsConfig() { const body = { enabled: document.getElementById('news-enable').classList.contains('active'), scheduleMin: parseInt(document.getElementById('news-schedule').value), keywords: document.getElementById('news-keywords').value.split(',').map(s => s.trim()).filter(Boolean), telegramAlert: document.getElementById('news-tg').checked, feeds: { '.ND-': [document.getElementById('news-rss-nd').value], 'XAUUSD': [document.getElementById('news-rss-gold').value] } }; await fetch('/api/news/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); runNewsScan(); }
async function runNewsScan() { const el = document.getElementById('news-results'); el.innerHTML = '<p class="hint">Scanning ND100 + XAUUSD\u2026</p>'; try { const r = await (await fetch('/api/news/scan')).json(); el.innerHTML = (r.scans || []).map(s => `<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">${s.instrument}</span><span class="data-item-type ${s.status === 'ok' ? 'buy' : 'sell'}">${s.status.toUpperCase()}</span></div><div class="data-item-details">${(s.items || []).length ? s.items.map(i => '\u2022 ' + i.title).join('<br>') : 'no matched items'}</div></div>`).join(''); } catch (e) { el.innerHTML = '<p class="hint">Scan failed.</p>'; } }

function setupStrategy() {
    document.getElementById('strat-save').addEventListener('click', async () => {
        const strat = {
            baseLot: parseFloat(document.getElementById('strat-base-lot').value),
            equityMultiplier: parseFloat(document.getElementById('strat-equity-mult').value),
            athThreshold: parseFloat(document.getElementById('strat-ath-thr').value),
            h1RSIFilter: document.getElementById('strat-h1rsi').checked,
            minH1RSI: parseFloat(document.getElementById('strat-min-h1rsi').value),
            basketClose: document.getElementById('strat-basket').checked,
            dynamicGrid: document.getElementById('strat-dynamic-grid').checked,
            gridMin: parseFloat(document.getElementById('strat-grid-min').value),
            gridMax: parseFloat(document.getElementById('strat-grid-max').value),
            gridStepPct: parseFloat(document.getElementById('strat-grid-step').value),
            tpMin: parseFloat(document.getElementById('strat-tp-min').value),
            tpMax: parseFloat(document.getElementById('strat-tp-max').value),
            tier1Mult: parseFloat(document.getElementById('strat-tier1-mult').value),
            tpStep: parseFloat(document.getElementById('strat-tp-step').value),
            tpMaxMult: parseFloat(document.getElementById('strat-tp-max-mult').value)
        };
        await fetch('/api/strategy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ strategy: strat }) });
        alert('Strategy saved.');
    });
}
async function loadStrategy() {
    try {
        const m = await (await fetch('/api/mode')).json();
        if (m.strategy) {
            document.getElementById('strat-base-lot').value = m.strategy.baseLot || 0.01;
            document.getElementById('strat-equity-mult').value = m.strategy.equityMultiplier || 2500;
            document.getElementById('strat-ath-thr').value = m.strategy.athThreshold || 0.15;
            document.getElementById('strat-h1rsi').checked = m.strategy.h1RSIFilter !== false;
            document.getElementById('strat-min-h1rsi').value = m.strategy.minH1RSI || 30;
            document.getElementById('strat-basket').checked = m.strategy.basketClose || false;
            document.getElementById('strat-dynamic-grid').checked = m.strategy.dynamicGrid !== false;
            document.getElementById('strat-grid-min').value = m.strategy.gridMin || 50;
            document.getElementById('strat-grid-max').value = m.strategy.gridMax || 300;
            document.getElementById('strat-grid-step').value = m.strategy.gridStepPct || 25;
            document.getElementById('strat-tp-min').value = m.strategy.tpMin || 10;
            document.getElementById('strat-tp-max').value = m.strategy.tpMax || 100;
            document.getElementById('strat-tier1-mult').value = m.strategy.tier1Mult || 0.60;
            document.getElementById('strat-tp-step').value = m.strategy.tpStep || 0.20;
            document.getElementById('strat-tp-max-mult').value = m.strategy.tpMaxMult || 1.40;
        }
    } catch (e) { console.error(e); }
}

async function loadGates() {
    try {
        const r = await (await fetch('/api/gates?accountId=' + currentAccountId)).json();
        const el = document.getElementById('gates-display');
        if (!r.connected) { el.innerHTML = '<p class="hint">EA not connected for ' + currentAccountId + '</p>'; return; }
        // Update account detail panel
        document.getElementById('detail-balance').textContent = formatCurrency(r.balance);
        document.getElementById('detail-equity').textContent = formatCurrency(r.equity);
        document.getElementById('detail-free-margin').textContent = formatCurrency((r.equity || 0) - (r.margin || 0));
        document.getElementById('detail-margin').textContent = formatCurrency(r.margin);
        document.getElementById('detail-margin-level').textContent = formatPercent(r.marginLevel);
        document.getElementById('detail-trades').textContent = r.openOrders || 0;
        // Display EA version
        fetch('/api/ea-versions').then(r => r.json()).then(versions => {
            const ver = versions[currentAccountId] || 'unknown';
            const el = document.getElementById('ea-version-display');
            if(el) el.textContent = '[EA v' + ver + ']';
        }).catch(() => {});
        
        const badges = Object.entries(r.gates).map(([k, v]) => `<span class="gate-badge ${v ? 'gate-ok' : 'gate-bad'}">${k}: ${v ? 'OK' : 'BAD'}</span>`).join('');
        if(el) el.innerHTML = `<div style="margin-bottom:0.5rem;"><strong>Margin:</strong> ${r.marginLevel.toFixed(1)}% (${r.marginStatus})</div><div style="margin-bottom:0.5rem;"><strong>Max Lots:</strong> ${r.maxLots.toFixed(2)}</div><div>${badges}</div>`;
    } catch (e) { console.error(e); }
}
function pollSuggestion() { fetch('/api/suggestion/latest').then(r => r.json()).then(s => { const banner = document.getElementById('suggestion-banner'); if (s) { currentSuggestion = s; document.getElementById('suggestion-text').textContent = s.text; banner.hidden = false; } else { banner.hidden = true; currentSuggestion = null; } }).catch(() => {}); }
window.executeSuggestion = function() {
    if (!currentSuggestion) return;
    if (!currentAccountTradeable) { alert('Account is monitoring-only. Cannot execute.'); return; }
    const body = { accountId: currentAccountId };
    fetch('/api/suggestion/' + currentSuggestion.id + '/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).then(() => { alert('Executed: action queued to MT4.'); document.getElementById('suggestion-banner').hidden = true; currentSuggestion = null; });
};
window.dismissSuggestion = function() { if (!currentSuggestion) return; fetch('/api/suggestion/' + currentSuggestion.id + '/dismiss', { method: 'POST' }).then(() => { document.getElementById('suggestion-banner').hidden = true; currentSuggestion = null; }); };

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
    document.getElementById('reset-lines').addEventListener('click', () => { blPrice = suggestedBL; tpPrice = suggestedTP; if (blLine) blLine.applyOptions({ price: suggestedBL }); if (tpLine) tpLine.applyOptions({ price: suggestedTP }); document.getElementById('buy-limit').value = suggestedBL.toFixed(2); document.getElementById('take-profit').value = suggestedTP.toFixed(2); });
    document.getElementById('color-buy-limit').addEventListener('input', e => { colors.buyLimit = e.target.value; if (blLine) blLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-tp').addEventListener('input', e => { colors.tp = e.target.value; if (tpLine) tpLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-support').addEventListener('input', e => { colors.support = e.target.value; if (supportLine) supportLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-resistance').addEventListener('input', e => { colors.resistance = e.target.value; if (resistanceLine) resistanceLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-high-trend').addEventListener('input', e => { colors.highTrend = e.target.value; if (userHighPoints.length > 0) updateTrendSeries('high'); });
    document.getElementById('color-low-trend').addEventListener('input', e => { colors.lowTrend = e.target.value; if (userLowPoints.length > 0) updateTrendSeries('low'); });
    document.getElementById('account-id-select').addEventListener('change', async () => { currentAccountId = document.getElementById('account-id-select').value; localStorage.setItem('lastAccountId', currentAccountId); const sel = document.getElementById('account-id-select'); const opt = sel.options[sel.selectedIndex]; currentAccountTradeable = opt && !opt.textContent.includes('\ud83d\udd12'); syncRadio(); updateTradeableUI(); await loadSymbols(); initialLoad = true; await loadCandles(); await loadPositions(); await loadOrders(); await loadDistances(); await loadGates(); });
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
    try {
        const url = '/api/candles?symbol=' + encodeURIComponent(symbol) + '&tf=' + tf + '&accountId=' + currentAccountId;
        const data = await (await fetch(url)).json();
        if (mySeq !== loadSeq) return;
        serverOffset = data.serverOffset || 0;
        const hasData = data && Array.isArray(data.candles) && data.candles.length > 0;
        if (!hasData) {
            candleSeries.setData([]);
            if (blLine) { candleSeries.removePriceLine(blLine); blLine = null; }
            if (tpLine) { candleSeries.removePriceLine(tpLine); tpLine = null; }
            if (supportLine) { candleSeries.removePriceLine(supportLine); supportLine = null; }
            if (resistanceLine) { candleSeries.removePriceLine(resistanceLine); resistanceLine = null; }
            for (const line of srLines) { try { candleSeries.removePriceLine(line); } catch (e) {} }
            srLines = [];
            setStatus('No data for ' + tf + ' timeframe', true);
            return;
        }
        candleData = data.candles.map(c => ({ time: c.time - serverOffset, open: c.open, high: c.high, low: c.low, close: c.close }));
        if (candleData.length >= 2) barInterval = candleData[1].time - candleData[0].time;
        if (blLine) { candleSeries.removePriceLine(blLine); blLine = null; }
        if (tpLine) { candleSeries.removePriceLine(tpLine); tpLine = null; }
        if (supportLine) { candleSeries.removePriceLine(supportLine); supportLine = null; }
        if (resistanceLine) { candleSeries.removePriceLine(resistanceLine); resistanceLine = null; }
        candleSeries.setData(candleData);
        if (initialLoad) { chart.timeScale().fitContent(); initialLoad = false; }
        suggestedBL = parseFloat(document.getElementById('buy-limit').value) || 15280;
        suggestedTP = parseFloat(document.getElementById('take-profit').value) || 15440;
        blPrice = suggestedBL; tpPrice = suggestedTP;
        blLine = candleSeries.createPriceLine({ price: suggestedBL, color: colors.buyLimit, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, axisLabelVisible: true, title: 'Buy-Limit' });
        tpLine = candleSeries.createPriceLine({ price: suggestedTP, color: colors.tp, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Take Profit' });
        drawSupportResistance();
        renderPatterns(detectPatterns(candleData));
        setStatus('\u2705 Live MT4 candles [' + tf + ']');
        document.getElementById('current-symbol').textContent = 'Account ' + currentAccountId + ' | [' + (symbol || currentSymbol) + ' ' + tf + ']';
    } catch (e) { if (mySeq === loadSeq) { setStatus('Candle load failed: ' + e.message, true); console.error(e); } }
}
async function loadPositions() { try { const positions = await (await fetch('/api/positions?accountId=' + currentAccountId)).json(); document.getElementById('positions-list').innerHTML = positions.length ? positions.map((p, i) => `<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">#${i+1} ${p.symbol}</span><span class="data-item-type ${p.type.toLowerCase()}">${p.type}</span></div><div class="data-item-details">${p.lots} lots @ ${p.openPrice} | TP: ${p.tp} | SL: ${p.sl}</div><div class="data-item-header"><span class="data-item-details">Current: ${p.current}</span><span class="data-item-profit ${p.profit >= 0 ? 'positive' : 'negative'}">${p.profit >= 0 ? '+' : ''}${p.profit.toFixed(2)}</span></div><button class="btn-focus" onclick="focusTrade(${p.ticket})">Focus</button></div>`).join('') : '<p class="hint">No positions or EA not connected yet.</p>'; } catch (e) { console.error(e); } }
async function loadOrders() { try { const orders = await (await fetch('/api/orders?accountId=' + currentAccountId)).json(); document.getElementById('orders-list').innerHTML = orders.length ? orders.map((o, i) => `<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">#${i+1} ${o.symbol}</span><span class="data-item-type ${o.type.toLowerCase().includes('buy') ? 'buy' : 'sell'}">${o.type}</span></div><div class="data-item-details">${o.lots} lots @ ${o.price} | TP: ${o.tp} | SL: ${o.sl}</div><button class="btn-focus" onclick="focusTrade(${o.ticket})">Focus</button></div>`).join('') : '<p class="hint">No pending orders.</p>'; } catch (e) { console.error(e); } }
async function loadDistances() { try { const distances = await (await fetch('/api/distances?accountId=' + currentAccountId)).json(); document.getElementById('distances-list').innerHTML = distances.length ? distances.map((d, i) => `<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">#${i+1} Ticket ${d.ticket}</span></div><div class="data-item-details">Distance: ${d.distance} pts</div></div>`).join('') : '<p class="hint">No positions or distance data.</p>'; } catch (e) { console.error(e); } }

window.focusTrade = function(ticket) { setMode('focus'); setStatus('Focus Mode: Trade #' + ticket, false); };
function setMode(mode) { chartMode = mode; document.getElementById('mode-overview').classList.toggle('active', mode === 'overview'); document.getElementById('mode-focus').classList.toggle('active', mode === 'focus'); }
async function placeOrder() {
    if (!currentAccountTradeable) { alert('Account is monitoring-only. Cannot place orders.'); return; }
    const symbol = document.getElementById('symbol-select').value; const bl = parseFloat(document.getElementById('buy-limit').value); const tp = parseFloat(document.getElementById('take-profit').value); let lots = parseFloat(document.getElementById('lot-size').value);
    if (confirm('Place BUY LIMIT on ' + symbol + ' at ' + bl + ' with TP ' + tp + ' and ' + lots + ' lots?')) { const body = { accountId: currentAccountId, action: 'OPEN', symbol, type: 'BUY', lots, sl: 0, tp }; await fetch('/api/commands', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); document.getElementById('lot-size').value = 0.01; alert('Order queued for MT4. Lot size reset to 0.01.'); }
}
window.addEventListener('resize', () => chart && chart.applyOptions({ width: document.getElementById('chart').clientWidth, height: document.getElementById('chart').clientHeight }));
init();
