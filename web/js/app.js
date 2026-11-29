
let chart, candleSeries, blLine = null, tpLine = null;
let highTrendSeries = null, lowTrendSeries = null;
let focusEntrySeries = null, focusTpSeries = null;
let colors = { buyLimit: '#06b6d4', tp: '#eab308', support: '#8b5cf6', resistance: '#ec4899', highTrend: '#f97316', lowTrend: '#14b8a6', focusEntry: '#22d3ee', focusTp: '#a3e635' };
let chartMode = 'overview', tradingMode = 'ai_assist';
let currentAccountId = localStorage.getItem('lastAccountId') || '502563413';
let currentAccountTradeable = true;
let isDrawing = false, drawMode = null;
let userHighPoints = [], userLowPoints = [];
let candleData = [], barInterval = 3600;
let suggestedBL = 0, suggestedTP = 0, blPrice = 0, tpPrice = 0;
let dragTarget = null; const GRAB_PX = 10;
let currentSuggestion = null, currentAlert = null;
let currentSymbol = localStorage.getItem('lastSymbol') || '', currentTF = localStorage.getItem('lastTF') || 'M15';
let initialLoad = true, loadSeq = 0, serverOffset = 0;
let srLines = [];
let focusPosition = null;
let currentNewsInst = '.ND-';
let sortState = { positions: {col: null, dir: 'asc'}, orders: {col: null, dir: 'asc'} };
let detailsView = 'positions';
let userZoomed = false;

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

function formatCurrency(val) { if (val === null || val === undefined) return '-'; return '$' + Number(val).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function formatPercent(val) { if (val === null || val === undefined) return '-'; return Math.round(val).toLocaleString('en-US') + '%'; }
function formatSymbol(sym) { if (!sym) return '\u2014'; if (sym === '.ND-') return 'ND100'; if (sym === 'XAUUSD' || sym === 'XAUUSD-') return 'Gold'; return sym.replace(/^\./, ''); }
function setStatus(msg, isErr) { const s = document.getElementById('account-status'); if (s) { s.textContent = msg; s.style.color = isErr ? '#ef4444' : ''; } }
function setDrawStatus(msg) { document.getElementById('draw-status').textContent = 'Mode: ' + msg; }
function formatTime(ts) { if (!ts) return '-'; const d = new Date(ts * 1000); return d.toLocaleString('en-US', { month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit' }); }
function getMarginLevelClass(ml) { if (ml > 2000) return 'margin-very-safe'; if (ml > 1000) return 'margin-safe'; if (ml > 500) return 'margin-warning'; if (ml > 300) return 'margin-danger'; return 'margin-critical'; }
function getSymbolInstrument(sym) { if (sym === 'XAUUSD' || sym === 'XAUUSD-') return 'XAUUSD'; return '.ND-'; }

function getPriorDayLevels(candles) {
    if (!candles || candles.length === 0) return null;
    const now = new Date();
    const todayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 1000;
    const yesterdayStart = todayStart - 86400;
    let H = -Infinity, L = Infinity, C = null, found = false;
    for (let i = candles.length - 1; i >= 0; i--) {
        const t = candles[i].time;
        if (t < todayStart && t >= yesterdayStart) { if (candles[i].high > H) H = candles[i].high; if (candles[i].low < L) L = candles[i].low; C = candles[i].close; found = true; }
        else if (t < yesterdayStart) break;
    }
    if (!found || H === -Infinity) return null;
    return { H, L, C };
}
function calculatePivots(H, L, C) { const P = (H + L + C) / 3; return { P, R1: 2*P - L, S1: 2*P - H, R2: P + (H - L), S2: P - (H - L) }; }
function drawSupportResistance() {
    for (const line of srLines) { try { candleSeries.removePriceLine(line); } catch (e) {} }
    srLines = [];
    if (!candleData || candleData.length < 20) return;
    const lastClose = candleData[candleData.length - 1].close;
    const priorDay = getPriorDayLevels(candleData);
    let levels = [];
    if (priorDay) {
        const pivots = calculatePivots(priorDay.H, priorDay.L, priorDay.C);
        if (priorDay.H > lastClose) levels.push({ price: priorDay.H, label: 'R1', type: 'resistance', style: 0 });
        if (pivots.R1 > lastClose && pivots.R1 !== priorDay.H) levels.push({ price: pivots.R1, label: 'R2', type: 'resistance', style: 1 });
        if (pivots.R2 > lastClose && pivots.R2 !== priorDay.H && pivots.R2 !== pivots.R1) levels.push({ price: pivots.R2, label: 'R3', type: 'resistance', style: 2 });
        if (priorDay.L < lastClose) levels.push({ price: priorDay.L, label: 'S1', type: 'support', style: 0 });
        if (pivots.S1 < lastClose && pivots.S1 !== priorDay.L) levels.push({ price: pivots.S1, label: 'S2', type: 'support', style: 1 });
        if (pivots.S2 < lastClose && pivots.S2 !== priorDay.L && pivots.S2 !== pivots.S1) levels.push({ price: pivots.S2, label: 'S3', type: 'support', style: 2 });
    } else {
        const recent = candleData.slice(-50); let min = Infinity, max = -Infinity;
        for (const c of recent) { if (c.low < min) min = c.low; if (c.high > max) max = c.high; }
        const range = max - min;
        if (min < lastClose) levels.push({ price: min, label: 'S1', type: 'support', style: 0 });
        if (min - range*0.2 < lastClose) levels.push({ price: min - range*0.2, label: 'S2', type: 'support', style: 1 });
        if (min - range*0.4 < lastClose) levels.push({ price: min - range*0.4, label: 'S3', type: 'support', style: 2 });
        if (max > lastClose) levels.push({ price: max, label: 'R1', type: 'resistance', style: 0 });
        if (max + range*0.2 > lastClose) levels.push({ price: max + range*0.2, label: 'R2', type: 'resistance', style: 1 });
        if (max + range*0.4 > lastClose) levels.push({ price: max + range*0.4, label: 'R3', type: 'resistance', style: 2 });
    }
    const resistances = levels.filter(l => l.type === 'resistance').sort((a, b) => a.price - b.price);
    const supports = levels.filter(l => l.type === 'support').sort((a, b) => b.price - a.price);
    resistances.forEach((r, i) => { if (i < 3) r.label = `R${i + 1}`; });
    supports.forEach((s, i) => { if (i < 3) s.label = `S${i + 1}`; });
    const styles = [LightweightCharts.LineStyle.Solid, LightweightCharts.LineStyle.Dashed, LightweightCharts.LineStyle.Dotted];
    for (const s of supports) { if (!s.label) continue; const line = candleSeries.createPriceLine({ price: s.price, color: colors.support, lineWidth: 2, lineStyle: styles[parseInt(s.label.charAt(1)) - 1], axisLabelVisible: true, title: s.label }); srLines.push(line); }
    for (const r of resistances) { if (!r.label) continue; const line = candleSeries.createPriceLine({ price: r.price, color: colors.resistance, lineWidth: 2, lineStyle: styles[parseInt(r.label.charAt(1)) - 1], axisLabelVisible: true, title: r.label }); srLines.push(line); }
    const s1 = supports.find(s => s.label === 'S1'); const r1 = resistances.find(r => r.label === 'R1');
    if (s1) { suggestedBL = s1.price; blPrice = s1.price; const el = document.getElementById('buy-limit'); if (el) el.value = s1.price.toFixed(2); }
    if (r1) { suggestedTP = r1.price; tpPrice = r1.price; const el = document.getElementById('take-profit'); if (el) el.value = r1.price.toFixed(2); }
}

function getSplinePoints(points) {
    if (points.length < 2) return points.slice();
    const base = candleData.length ? candleData[0].time : points[0].time;
    const idxs = points.map(p => (p.time - base) / barInterval);
    const n = points.length, out = [];
    const i0 = Math.floor(idxs[0]), i1 = Math.ceil(idxs[n - 1]);
    for (let i = i0; i <= i1; i++) {
        let k; if (i <= idxs[0]) k = 0; else if (i >= idxs[n - 1]) k = n - 2;
        else { k = 0; for (let j = 0; j < n - 1; j++) { if (i >= idxs[j] && i < idxs[j + 1]) { k = j; break; } } }
        const p0 = points[Math.max(0, k - 1)], p1 = points[k], p2 = points[k + 1], p3 = points[Math.min(n - 1, k + 2)];
        const span = (idxs[k + 1] - idxs[k]) || 1; const t = (i - idxs[k]) / span, t2 = t * t, t3 = t2 * t;
        const q0 = -t3 + 2 * t2 - t, q1 = 3 * t3 - 5 * t2 + 2, q2 = -3 * t3 + 4 * t2 + t, q3 = t3 - t2;
        out.push({ time: base + i * barInterval, value: 0.5 * (q0 * p0.value + q1 * p1.value + q2 * p2.value + q3 * p3.value) });
    }
    return out;
}
function snapPrice(c, clickPrice, mode) { const isBull = c.close > c.open; let primary, secondary; if (mode === 'high') { primary = c.high; secondary = isBull ? c.close : c.open; } else { primary = c.low; secondary = isBull ? c.open : c.close; } return Math.abs(clickPrice - primary) < Math.abs(clickPrice - secondary) ? primary : secondary; }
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
    document.getElementById('patterns-list').innerHTML = recent.length ? recent.map(p => { const tip = (PATTERN_INFO[p.name] || '').replace(/"/g, '&quot;'); return `<div class="pattern-item" data-tip="${tip}"><span class="pattern-name">${p.name}<span class="pattern-time">${fmt(p.time)}</span></span><span class="pattern-type ${p.type}">${p.type.toUpperCase()}</span></div>`; }).join('') : '<p class="hint">No patterns detected in visible range.</p>';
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

// 3-Frame Splitter with fixed minimum
function initSplitter() {
    const splitter = document.getElementById('splitter');
    const chartFrame = document.getElementById('chart-frame');
    const detailsFrame = document.getElementById('details-frame');
    const main = document.querySelector('.main-area');
    if (!splitter || !chartFrame || !detailsFrame) return;
    let dragging = false;
    const MIN_DETAILS_PCT = 25; // Fixed minimum 25% for details
    const onMove = (clientY) => {
        const rect = main.getBoundingClientRect();
        let pct = ((clientY - rect.top) / rect.height) * 100;
        pct = Math.max(30, Math.min(100 - MIN_DETAILS_PCT, pct));
        chartFrame.style.flex = `0 0 ${pct}%`;
        detailsFrame.style.flex = `0 0 ${100 - pct}%`;
        if (chart) chart.applyOptions({ height: chartFrame.clientHeight });
    };
    splitter.addEventListener('mousedown', e => { dragging = true; e.preventDefault(); });
    document.addEventListener('mousemove', e => { if (dragging) onMove(e.clientY); });
    document.addEventListener('mouseup', () => { dragging = false; });
    splitter.addEventListener('touchstart', e => { dragging = true; }, { passive: true });
    document.addEventListener('touchmove', e => { if (dragging && e.touches[0]) onMove(e.touches[0].clientY); }, { passive: true });
    document.addEventListener('touchend', () => { dragging = false; });
}

async function init() {
    try { const h = await (await fetch('/api/health')).json(); document.getElementById('version').textContent = 'v' + h.version; setStatus('Connected to Bridge (v' + h.version + ')'); } catch (e) { setStatus('Bridge unreachable: ' + e.message, true); }
    try {
        chart = LightweightCharts.createChart(document.getElementById('chart'), { layout: { background: { color: '#0a0e1a' }, textColor: '#e5e7eb' }, grid: { vertLines: { color: '#1f2a3a' }, horzLines: { color: '#1f2a3a' } }, crosshair: { mode: LightweightCharts.CrosshairMode.Normal }, timeScale: { timeVisible: true, secondsVisible: false, rightOffset: 12 } });
        candleSeries = chart.addCandlestickSeries({ upColor: '#10b981', downColor: '#ef4444', borderVisible: false, wickUpColor: '#10b981', wickDownColor: '#ef4444' });
        highTrendSeries = chart.addLineSeries({ color: colors.highTrend, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, crosshairMarkerVisible: false, title: 'High Trend' });
        lowTrendSeries = chart.addLineSeries({ color: colors.lowTrend, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, crosshairMarkerVisible: false, title: 'Low Trend' });
        // Track user zoom
        chart.timeScale().subscribeVisibleLogicalRangeChange(() => { userZoomed = true; });
    } catch (e) { setStatus('Chart init failed: ' + e.message, true); console.error(e); }
    chart.subscribeCrosshairMove(param => {
        const legend = document.getElementById('crosshair-legend'); if (!legend) return;
        if (!param.point) { legend.style.display = 'none'; return; }
        const price = candleSeries.coordinateToPrice(param.point.y);
        if (price === null || price === undefined) { legend.style.display = 'none'; return; }
        legend.textContent = price.toFixed(2); legend.style.display = 'block';
        const rect = document.getElementById('chart').getBoundingClientRect();
        legend.style.left = Math.min(param.point.x + 24, rect.width - 130) + 'px'; legend.style.top = Math.max(param.point.y - 36, 10) + 'px';
    });
    wireUI(); setupDrawing(); setupSidebar(); setupModeSwitch(); setupNews(); setupAccountConfig(); setupStrategy(); initTooltip(); initDrag(); initSplitter();
    await loadAccounts();
    await loadSymbols();
    await loadMode();
    await loadCandles();
    await loadPositions();
    await loadOrders();
    await loadGates();
    await loadGridTable();
    await loadLR();
    await loadNewsConfig();
    await loadNewsDetail();
    pollSuggestion();
    setInterval(pollSuggestion, 5000);
    setInterval(loadCandles, 5000);
    setInterval(loadGates, 5000);
    setInterval(loadAccounts, 15000);
    setInterval(loadGridTable, 10000);
    setInterval(loadLR, 10000);
    setInterval(pollAlerts, 4000);
    setInterval(loadNewsDetail, 30000);
    try { const ws = new WebSocket('ws://' + window.location.host); ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.type === 'STATE_UPDATE' && m.accountId === currentAccountId) setStatus('Account ' + m.data.accountId + ' | Equity $' + m.data.equity); }; ws.onclose = () => setStatus('WebSocket closed', true); } catch (e) { console.error('ws', e); }
}

async function saveAccountTradeable(tradeable) { const payload = { accounts: {} }; payload.accounts[currentAccountId] = { tradeable }; try { await fetch('/api/account-config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); currentAccountTradeable = tradeable; updateTradeableUI(); updateToggleButton(); } catch (e) { console.error(e); } }
function setupAccountConfig() { const toggle = document.getElementById('account-mode-toggle'); if (toggle) toggle.addEventListener('click', async () => { await saveAccountTradeable(!currentAccountTradeable); }); }
function updateToggleButton() { const toggle = document.getElementById('account-mode-toggle'); if (!toggle) return; if (currentAccountTradeable) { toggle.textContent = '✅ Allow Trading'; toggle.style.background = '#10b981'; toggle.style.color = '#fff'; } else { toggle.textContent = '🔒 Monitoring-only'; toggle.style.background = '#ef4444'; toggle.style.color = '#fff'; } }

async function loadAccounts() {
    try {
        const accounts = await (await fetch('/api/accounts')).json(); const select = document.getElementById('account-id-select'); if (!select || !accounts.length) return;
        const prev = select.value || currentAccountId;
        select.innerHTML = accounts.map(a => { const label = (a.name && a.name !== a.id) ? `${a.name} (${a.id})` : a.id; return `<option value="${a.id}">${label}${a.tradeable ? '' : ' 🔒'}${a.connected ? '' : ' (offline)'}</option>`; }).join('');
        const last = localStorage.getItem('lastAccountId');
        const chosen = accounts.find(a => a.id === prev) ? prev : (accounts.find(a => a.id === last) ? last : (accounts.find(a => a.connected) || accounts[0]).id);
        select.value = chosen; const acct = accounts.find(a => a.id === chosen);
        currentAccountTradeable = acct ? acct.tradeable !== false : true;
        syncRadio(); updateTradeableUI(); updateToggleButton();
        if (chosen !== currentAccountId) { currentAccountId = chosen; }
    } catch (e) { console.error(e); }
}
function syncRadio() {}
function updateTradeableUI() { const orderBtn = document.getElementById('place-order'); if (orderBtn) { orderBtn.disabled = !currentAccountTradeable; orderBtn.textContent = currentAccountTradeable ? 'Place Order & Monitor' : '🔒 Monitoring Only'; orderBtn.style.opacity = currentAccountTradeable ? '1' : '0.5'; } }
async function loadSymbols() {
    try {
        const syms = await (await fetch('/api/symbols?accountId=' + currentAccountId)).json(); const select = document.getElementById('symbol-select'); if (!select) return;
        const prev = select.value || currentSymbol;
        select.innerHTML = (syms.length ? syms : ['.ND-']).map(s => `<option value="${s}" title="${s}">${formatSymbol(s)}</option>`).join('');
        currentSymbol = syms.includes(prev) ? prev : (syms[0] || '.ND-'); select.value = currentSymbol;
        currentNewsInst = getSymbolInstrument(currentSymbol);
        document.getElementById('news-current-symbol').textContent = `(${formatSymbol(currentSymbol)})`;
        updateNewsDetailTitle();
    } catch (e) { console.error(e); }
}

function setupSidebar() { const sb = document.getElementById('sidebar'), bd = document.getElementById('sidebar-backdrop'); const open = () => { sb.classList.add('open'); bd.classList.add('active'); }; const close = () => { sb.classList.remove('open'); bd.classList.remove('active'); }; document.getElementById('sidebar-toggle').addEventListener('click', () => sb.classList.contains('open') ? close() : open()); document.getElementById('sidebar-close').addEventListener('click', close); bd.addEventListener('click', close); }
function setupModeSwitch() {
    const modeToggle = document.getElementById('mode-toggle');
    const chartModeToggle = document.getElementById('chart-mode-toggle');
    if (modeToggle) modeToggle.addEventListener('click', () => setTradingMode(tradingMode === 'ai_assist' ? 'auto' : 'ai_assist'));
    if (chartModeToggle) chartModeToggle.addEventListener('click', () => setMode(chartMode === 'overview' ? 'focus' : 'overview'));
}
async function loadMode() { try { const m = await (await fetch('/api/mode')).json(); setTradingMode(m.mode || 'ai_assist', false); if (m.strategy) loadStrategyFields(m.strategy); } catch (e) { console.error(e); } }
function setTradingMode(mode, persist = true) {
    tradingMode = mode;
    const modeToggle = document.getElementById('mode-toggle');
    if (modeToggle) {
        if (mode === 'ai_assist') { modeToggle.textContent = '🤖 AI Assist'; modeToggle.style.background = '#3b82f6'; }
        else { modeToggle.textContent = '⚡ Autonomous'; modeToggle.style.background = '#8b5cf6'; }
        modeToggle.style.color = '#fff';
    }
    const ai = mode === 'ai_assist';
    document.getElementById('semi-panels').hidden = !ai;
    document.getElementById('auto-panels').hidden = ai;
    document.getElementById('semi-drawing').hidden = !ai;
    document.getElementById('semi-patterns').hidden = !ai;
    if (persist) fetch('/api/mode', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: mode === 'auto' ? 'auto' : 'ai_assist' }) });
}
function setMode(mode) {
    chartMode = mode;
    const chartModeToggle = document.getElementById('chart-mode-toggle');
    if (chartModeToggle) {
        if (mode === 'overview') { chartModeToggle.textContent = '👁️ Overview (All)'; chartModeToggle.style.background = '#3b82f6'; }
        else { chartModeToggle.textContent = '🎯 Focus (Single)'; chartModeToggle.style.background = '#8b5cf6'; }
        chartModeToggle.style.color = '#fff';
    }
    if (mode === 'overview') { clearFocusLines(); focusPosition = null; if (!userZoomed) chart.timeScale().fitContent(); }
}

function setupNews() {
    const newsToggle = document.getElementById('news-toggle');
    if (newsToggle) newsToggle.addEventListener('click', () => {
        const enabled = document.getElementById('news-enable').classList.contains('active');
        if (enabled) {
            document.getElementById('news-enable').classList.remove('active');
            document.getElementById('news-disable').classList.add('active');
            newsToggle.textContent = '❌ News Disabled';
            newsToggle.style.background = '#ef4444';
            switchDetailsView('positions');
        } else {
            document.getElementById('news-disable').classList.remove('active');
            document.getElementById('news-enable').classList.add('active');
            newsToggle.textContent = '✅ News Enabled';
            newsToggle.style.background = '#10b981';
            switchDetailsView('news');
        }
    });
    document.getElementById('news-save').addEventListener('click', saveNewsConfig);
    document.getElementById('news-scan-now').addEventListener('click', runNewsScan);
    document.getElementById('details-toggle').addEventListener('click', () => switchDetailsView(detailsView === 'positions' ? 'news' : 'positions'));
    document.getElementById('reset-zoom').addEventListener('click', () => {
    userZoomed = false;
    chart.timeScale().fitContent();
    setTimeout(() => {
        const visibleBars = Math.min(100, candleData.length);
        const fromIdx = Math.max(0, candleData.length - visibleBars - 2);
        const toIdx = candleData.length + 2;
        chart.timeScale().setVisibleLogicalRange({ from: fromIdx, to: toIdx });
    }, 50);
});
}
function switchDetailsView(view) {
    detailsView = view;
    const toggle = document.getElementById('details-toggle');
    if (view === 'positions') {
        toggle.textContent = '📊 Open Positions';
        toggle.style.background = '#3b82f6';
        document.getElementById('positions-view').style.display = 'block';
        document.getElementById('news-view').style.display = 'none';
    } else {
        toggle.textContent = '📰 ' + formatSymbol(currentSymbol) + ' News';
        toggle.style.background = '#f59e0b';
        document.getElementById('positions-view').style.display = 'none';
        document.getElementById('news-view').style.display = 'block';
    }
    toggle.style.color = '#fff';
    // Adjust splitter after view switch
    setTimeout(() => {
        const detailsFrame = document.getElementById('details-frame');
        const detailsInner = detailsFrame.querySelector('.details-inner');
        if (detailsInner) {
            const contentHeight = detailsInner.scrollHeight;
            const mainHeight = document.querySelector('.main-area').clientHeight;
            const detailsPct = Math.min(50, Math.max(25, (contentHeight / mainHeight) * 100));
            const chartPct = 100 - detailsPct;
            document.getElementById('chart-frame').style.flex = `0 0 ${chartPct}%`;
            detailsFrame.style.flex = `0 0 ${detailsPct}%`;
            if (chart) chart.applyOptions({ height: document.getElementById('chart-frame').clientHeight });
        }
    }, 100);
}
function updateNewsDetailTitle() {
    const title = document.getElementById('news-detail-title');
    if (title) title.textContent = formatSymbol(currentSymbol) + ' News Detail';
}
async function loadNewsConfig() {
    try {
        const c = await (await fetch('/api/news/config')).json();
        const enabled = c.enabled;
        const newsToggle = document.getElementById('news-toggle');
        if (newsToggle) {
            if (enabled) { newsToggle.textContent = '✅ News Enabled'; newsToggle.style.background = '#10b981'; }
            else { newsToggle.textContent = '❌ News Disabled'; newsToggle.style.background = '#ef4444'; }
            newsToggle.style.color = '#fff';
        }
        document.getElementById('news-tg').checked = !!c.telegramAlert;
        const p = (c.presets && c.presets[currentNewsInst]) || {};
        document.getElementById('news-busy').value = p.busyMin || 60;
        document.getElementById('news-quiet').value = p.quietMin || 120;
        document.getElementById('news-active-kw').value = (p.activeKeywords || []).join(', ');
        document.getElementById('news-inactive-kw').value = (p.inactiveKeywords || []).join(', ');
        document.getElementById('news-active-feeds').value = (p.activeFeeds || []).join('\n');
    } catch (e) { console.error(e); }
}
async function saveNewsConfig() {
    const activeKw = document.getElementById('news-active-kw').value.split(',').map(s => s.trim()).filter(Boolean);
    const inactiveKw = document.getElementById('news-inactive-kw').value.split(',').map(s => s.trim()).filter(Boolean);
    const activeFeeds = document.getElementById('news-active-feeds').value.split('\n').map(s => s.trim()).filter(Boolean);
    const customKw = document.getElementById('news-custom-kw').value.trim();
    const customFeed = document.getElementById('news-custom-feed').value.trim();
    const preset = { activeKeywords: activeKw, inactiveKeywords: inactiveKw, activeFeeds, busyMin: parseInt(document.getElementById('news-busy').value), quietMin: parseInt(document.getElementById('news-quiet').value) };
    if (customKw) preset.customKeywords = [customKw];
    if (customFeed) { try { new URL(customFeed); preset.customFeeds = [customFeed]; } catch { alert('Invalid RSS URL'); return; } }
    const body = { enabled: document.getElementById('news-enable').classList.contains('active'), telegramAlert: document.getElementById('news-tg').checked, presets: { [currentNewsInst]: preset } };
    await fetch('/api/news/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    document.getElementById('news-custom-kw').value = ''; document.getElementById('news-custom-feed').value = '';
    runNewsScan();
}
async function runNewsScan() {
    const el = document.getElementById('news-results'); if(el) el.innerHTML = '<p class="hint">Scanning...</p>';
    try {
        const r = await (await fetch('/api/news/scan')).json();
        const rs = r.riskScores || {};
        if(el) el.innerHTML = Object.entries(rs).map(([inst, d]) => {
            const bias = d.score > 60 ? '🔴 Bearish' : d.score < 40 ? '🟢 Bullish' : '🟡 Neutral';
            const stale = d.stale ? ' <span class="stale">STALE</span>' : '';
            const heads = (d.headlines || []).slice(0, 5).map(h => `<div class="news-head"><a href="${h.link}" target="_blank">${h.title}</a></div>`).join('');
            return `<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">${formatSymbol(inst)}</span><span class="risk-badge">Risk ${d.score}/100 ${bias}</span></div><div class="data-item-details">${heads || 'no matched articles'}${stale}</div></div>`;
        }).join('');
    } catch (e) { if(el) el.innerHTML = '<p class="hint">Scan failed.</p>'; }
}
async function loadNewsDetail() {
    const el = document.getElementById('news-detail-content'); if (!el) return;
    try {
        const r = await (await fetch('/api/news/scan')).json();
        const rs = r.riskScores || {};
        const inst = currentNewsInst;
        const d = rs[inst];
        if (!d) { el.innerHTML = '<p class="hint">No news data</p>'; return; }
        const bias = d.score > 60 ? '🔴 Bearish' : d.score < 40 ? '🟢 Bullish' : '🟡 Neutral';
        const stale = d.stale ? ' <span class="stale">STALE</span>' : '';
        const lastScan = new Date(d.lastScan).toLocaleString();
        const heads = (d.headlines || []).map(h => `<div class="news-head"><a href="${h.link}" target="_blank">${h.title}</a><br><small>${h.pub}</small></div>`).join('');
        el.innerHTML = `<div class="data-item"><div class="data-item-header"><span class="data-item-symbol">${formatSymbol(inst)}</span><span class="risk-badge">Risk ${d.score}/100 ${bias}</span></div><div class="data-item-details"><small>Last scan: ${lastScan}${stale}</small>${heads || '<br>no matched articles'}</div></div>`;
    } catch (e) { console.error(e); }
}

function setupStrategy() {
    const saveStrategy = async () => {
        const strat = { baseLot: parseFloat(document.getElementById('strat-base-lot').value), equityMultiplier: parseFloat(document.getElementById('strat-equity-mult').value), h1RSIFilter: document.getElementById('strat-h1rsi').checked, dynamicGrid: document.getElementById('strat-dynamic-grid').checked };
        await fetch('/api/strategy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ strategy: strat }) });
        alert('Strategy saved.');
    };
    const saveGridSettings = async () => {
        const symbol = document.getElementById('symbol-select').value || '.ND-';
        const settings = {
            symbol,
            gridMin: parseFloat(document.getElementById('strat-grid-min').value),
            gridMax: parseFloat(document.getElementById('strat-grid-max').value)
        };
        // Save global settings (Equity Multiplier, LR Weeks, ATR%)
        const globalSettings = {
            equityMultiplier: parseFloat(document.getElementById('strat-equity-mult').value),
            lrWeeks: parseInt(document.getElementById('strat-lr-weeks').value),
            atrPct: parseFloat(document.getElementById('strat-atr-pct').value)
        };
        await Promise.all([
            fetch('/api/grid-settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) }),
            fetch('/api/strategy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ strategy: globalSettings }) })
        ]);
        alert('Settings saved for ' + symbol);
        loadGridTable();
    };
    document.getElementById('strat-save').addEventListener('click', saveStrategy);
    document.getElementById('strat-save-grid').addEventListener('click', saveGridSettings);
    // Live update grid table only for Grid Min/Max (per-symbol)
    // LR Weeks and ATR% are global, don't trigger live update
    ['strat-grid-min', 'strat-grid-max'].forEach(id => {
        document.getElementById(id).addEventListener('input', () => {
            clearTimeout(window._gridUpdateTimeout);
            window._gridUpdateTimeout = setTimeout(() => loadGridTable(), 500);
        });
    });
}
function loadStrategyFields(s) {
    if (!s) return;
    document.getElementById('strat-base-lot').value = s.baseLot || 0.01;
        document.getElementById('strat-base-lot-grid').value = s.baseLot || 0.01;
    document.getElementById('strat-equity-mult').value = s.equityMultiplier || 2500;
    document.getElementById('strat-h1rsi').checked = s.h1RSIFilter !== false;
    document.getElementById('strat-dynamic-grid').checked = s.dynamicGrid !== false;
    document.getElementById('strat-grid-min').value = s.gridMin || 60;
    document.getElementById('strat-grid-max').value = s.gridMax || 170;
    document.getElementById('strat-grid-step').value = s.gridStepPct || 25;
    document.getElementById('strat-lr-weeks').value = s.lrWeeks || 4;
    document.getElementById('strat-atr-pct').value = s.atrPct || 85;
}
async function loadLR() {
    try {
        const d = await (await fetch('/api/lr?accountId=' + currentAccountId)).json();
        const el = document.getElementById('lr-display'); if (!el) return;
        if (!d || Object.keys(d).length === 0) { el.textContent = 'LR: no data'; return; }
        el.innerHTML = Object.entries(d).map(([s, v]) => `<div>${formatSymbol(s)}: LR=${v.lr} (ATH ${v.ath} / ATL ${v.atl}, ${v.weeks}w)</div>`).join('');
    } catch (e) { console.error(e); }
}
async function loadGridTable() {
    try {
        const symbol = document.getElementById('symbol-select').value || '.ND-';
        const d = await (await fetch('/api/grid-config?accountId=' + currentAccountId + '&symbol=' + symbol + '&t=' + Date.now())).json();
        // Update grid settings inputs with per-symbol values (only Grid Min/Max)
        if (d.gridMin !== undefined) document.getElementById('strat-grid-min').value = d.gridMin;
        if (d.gridMax !== undefined) document.getElementById('strat-grid-max').value = d.gridMax;
        const el = document.getElementById('grid-table'); if (!el) return;
        if (!d || !d.grids || d.grids.length === 0) { el.innerHTML = '<p class="hint">No grid config (EA not connected or no strategy saved)</p>'; return; }
        const symbolLabel = document.getElementById('grid-symbol-label');
        if(symbolLabel) symbolLabel.textContent = `(${d.symbol})`;
        el.innerHTML = `<div style="font-size:0.85rem;color:var(--accent);margin-bottom:0.5rem;">Risk Score: ${d.riskScore||50}/100 · Grids: ${d.numGrids||d.grids.length} · Max Positions: ${d.maxPositions||'N/A'}</div><table class="grid-tbl"><tr><th>Grid</th><th>Min (0% risk)</th><th>Max (100% risk)</th><th>Current</th></tr>${d.grids.map(g => `<tr><td>${g.level}</td><td>${g.min||0}</td><td>${g.max||0}</td><td><strong>${g.final||0}</strong></td></tr>`).join('')}</table>`;
    } catch (e) { console.error(e); }
}

async function loadGates() {
    try {
        const r = await (await fetch('/api/gates?accountId=' + currentAccountId)).json();
        const el = document.getElementById('gates-display');
        if (!r.connected) { if(el) el.innerHTML = '<p class="hint">EA not connected for ' + currentAccountId + '</p>'; return; }
        document.getElementById('detail-balance').textContent = formatCurrency(r.balance);
        document.getElementById('detail-equity').textContent = formatCurrency(r.equity);
        document.getElementById('detail-free-margin').textContent = formatCurrency((r.equity || 0) - (r.margin || 0));
        document.getElementById('detail-margin').textContent = formatCurrency(r.margin);
        const mlEl = document.getElementById('detail-margin-level');
        mlEl.textContent = formatPercent(r.marginLevel);
        mlEl.className = 'num ' + getMarginLevelClass(r.marginLevel);
        document.getElementById('detail-trades').textContent = (r.positionCount||0) + '+' + (r.orderCount||0);
        document.getElementById('detail-risk').textContent = (r.riskScore || 50) + '/100';
        fetch('/api/ea-versions').then(r => r.json()).then(versions => { const ver = versions[currentAccountId] || 'unknown'; const e = document.getElementById('ea-version-display'); if(e) e.textContent = '[EA v' + ver + ']'; }).catch(() => {});
        const rs = riskScores || {};
        const inst = getSymbolInstrument(currentSymbol);
        const newsSum = rs[inst];
        const newsEl = document.getElementById('news-summary');
        if (newsEl && !newsEl.closest('.alert-banner')) {
            if (newsSum) {
                const bias = newsSum.score > 60 ? '🔴' : newsSum.score < 40 ? '🟢' : '🟡';
                const biasText = newsSum.score > 60 ? 'Bearish' : newsSum.score < 40 ? 'Bullish' : 'Neutral';
                const staleText = newsSum.stale ? ` · ⏳STALE${((Date.now()-newsSum.lastScan)/3600000).toFixed(1)}h` : '';
                const lastScan = new Date(newsSum.lastScan).toLocaleTimeString();
                newsEl.innerHTML = `<div style="font-size:0.85rem;">${bias} <strong>${formatSymbol(currentSymbol)}</strong> Risk ${newsSum.score}/100 ${biasText}${staleText}</div><div style="font-size:0.75rem; color:#94a3b8;">Last scan: ${lastScan}</div>`;
            } else {
                newsEl.innerHTML = `<div style="font-size:0.85rem;">No news for ${formatSymbol(currentSymbol)}</div>`;
            }
        }
        const badges = Object.entries(r.gates).map(([k, v]) => `<span class="gate-badge ${v ? 'gate-ok' : 'gate-bad'}">${k}: ${v ? 'OK' : 'BAD'}</span>`).join('');
        if(el) el.innerHTML = `<div style="margin-bottom:0.5rem;"><strong>Margin:</strong> ${r.marginLevel.toFixed(1)}% (${r.marginStatus})</div><div style="margin-bottom:0.5rem;"><strong>Max Lots:</strong> ${r.maxLots.toFixed(2)}</div><div>${badges}</div>`;
    } catch (e) { console.error(e); }
}
function pollSuggestion() { fetch('/api/suggestion/latest').then(r => r.json()).then(s => { const banner = document.getElementById('suggestion-banner'); if (s) { currentSuggestion = s; document.getElementById('suggestion-text').textContent = s.text; banner.hidden = false; } else { banner.hidden = true; currentSuggestion = null; } }).catch(() => {}); }
async function pollAlerts() {
    try {
        const list = await (await fetch('/api/alerts')).json();
        const banner = document.getElementById('alert-banner');
        const pending = list.filter(a => a.status === 'PENDING');
        if (pending.length) {
            currentAlert = pending[0];
            document.getElementById('alert-type-badge').textContent = '⚡ ' + (currentAlert.type || 'AI').toUpperCase();
            document.getElementById('alert-instrument').textContent = currentAlert.instrument ? formatSymbol(currentAlert.instrument) : '';
            document.getElementById('alert-risk').textContent = currentAlert.riskScore !== undefined ? 'Risk ' + currentAlert.riskScore : '';
            document.getElementById('alert-text').textContent = currentAlert.message || '';
            banner.hidden = false;
            const actions = document.getElementById('alert-actions');
            if (actions) {
                const executeBtn = actions.querySelector('.btn-exec');
                if (currentAlert.type === 'news' || currentAlert.stale) {
                    actions.style.display = 'none';
                } else {
                    actions.style.display = 'flex';
                    if (executeBtn) executeBtn.style.display = 'inline-block';
                }
            }
        } else { banner.hidden = true; currentAlert = null; }
    } catch (e) { console.error(e); }
}
window.executeAlert = function() { if (!currentAlert) return; fetch('/api/alert/' + currentAlert.id + '/execute', { method: 'POST' }).then(() => { alert('Alert executed.'); document.getElementById('alert-banner').hidden = true; currentAlert = null; }); };
window.dismissAlert = function() { if (!currentAlert) return; fetch('/api/alert/' + currentAlert.id + '/dismiss', { method: 'POST' }).then(() => { document.getElementById('alert-banner').hidden = true; currentAlert = null; }); };
window.executeSuggestion = function() { if (!currentSuggestion) return; if (!currentAccountTradeable) { alert('Account is monitoring-only.'); return; } fetch('/api/suggestion/' + currentSuggestion.id + '/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId: currentAccountId }) }).then(r => r.json()).then(() => { alert('Executed: queued to MT4.'); document.getElementById('suggestion-banner').hidden = true; currentSuggestion = null; }); };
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

function calculateTargetProfit() {
    const bl = parseFloat(document.getElementById('buy-limit').value) || 0;
    const tp = parseFloat(document.getElementById('take-profit').value) || 0;
    const lots = parseFloat(document.getElementById('lot-size').value) || 0.01;
    // Contract size per 0.01 lot: ND100=$0.1/pt, XAUUSD=$1/pt
    // So per 1 lot: ND100=$10/pt, XAUUSD=$100/pt
    const isGold = currentSymbol.includes('XAU');
    const profitPerPointPerLot = isGold ? 100 : 10;
    const profit = (tp - bl) * lots * profitPerPointPerLot;
    document.getElementById('target-profit').value = profit.toFixed(2);
}

function wireUI() {
    const bl = document.getElementById('buy-limit'), tp = document.getElementById('take-profit');
    if (bl) bl.addEventListener('input', e => { const v = parseFloat(e.target.value); if (!isNaN(v)) { blPrice = v; if (blLine) blLine.applyOptions({ price: v }); } calculateTargetProfit(); });
    if (tp) tp.addEventListener('input', e => { const v = parseFloat(e.target.value); if (!isNaN(v)) { tpPrice = v; if (tpLine) tpLine.applyOptions({ price: v }); } calculateTargetProfit(); });
    document.getElementById('reset-lines').addEventListener('click', () => {
    // Recalculate S1/R1 from current chart
    drawSupportResistance();
    blPrice = suggestedBL; tpPrice = suggestedTP;
    if (blLine) blLine.applyOptions({ price: suggestedBL });
    if (tpLine) tpLine.applyOptions({ price: suggestedTP });
    document.getElementById('buy-limit').value = suggestedBL.toFixed(2);
    document.getElementById('take-profit').value = suggestedTP.toFixed(2);
    calculateTargetProfit();
});
    document.getElementById('color-buy-limit').addEventListener('input', e => { colors.buyLimit = e.target.value; if (blLine) blLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-tp').addEventListener('input', e => { colors.tp = e.target.value; if (tpLine) tpLine.applyOptions({ color: e.target.value }); });
    document.getElementById('color-support').addEventListener('input', e => { colors.support = e.target.value; for(const l of srLines) { try{ if(l._options && l._options.title && l._options.title.startsWith('S')) l.applyOptions({color:e.target.value}); }catch(e){} } });
    document.getElementById('color-resistance').addEventListener('input', e => { colors.resistance = e.target.value; for(const l of srLines) { try{ if(l._options && l._options.title && l._options.title.startsWith('R')) l.applyOptions({color:e.target.value}); }catch(e){} } });
    document.getElementById('color-focus-entry').addEventListener('input', e => { colors.focusEntry = e.target.value; if (focusEntrySeries) focusEntrySeries.applyOptions({ color: e.target.value }); });
    document.getElementById('color-focus-tp').addEventListener('input', e => { colors.focusTp = e.target.value; if (focusTpSeries) focusTpSeries.applyOptions({ color: e.target.value }); });
    document.getElementById('color-high-trend').addEventListener('input', e => { colors.highTrend = e.target.value; if (userHighPoints.length > 0) updateTrendSeries('high'); });
    document.getElementById('color-low-trend').addEventListener('input', e => { colors.lowTrend = e.target.value; if (userLowPoints.length > 0) updateTrendSeries('low'); });
    document.getElementById('account-id-select').addEventListener('change', async () => { currentAccountId = document.getElementById('account-id-select').value; localStorage.setItem('lastAccountId', currentAccountId); const sel = document.getElementById('account-id-select'); const opt = sel.options[sel.selectedIndex]; currentAccountTradeable = opt && !opt.textContent.includes('🔒'); syncRadio(); updateTradeableUI(); updateToggleButton(); await loadSymbols(); initialLoad = true; userZoomed = false; await loadCandles(); await loadPositions(); await loadOrders(); await loadGates(); await loadGridTable(); await loadLR(); await loadNewsConfig(); });
    document.getElementById('symbol-select').addEventListener('change', () => { currentSymbol = document.getElementById('symbol-select').value; localStorage.setItem('lastSymbol', currentSymbol); currentNewsInst = getSymbolInstrument(currentSymbol); document.getElementById('news-current-symbol').textContent = `(${formatSymbol(currentSymbol)})`; updateNewsDetailTitle(); initialLoad = true; userZoomed = false; suggestedBL = 0; suggestedTP = 0; loadCandles(); loadNewsConfig(); loadNewsDetail(); loadGridTable(); });
    document.getElementById('tf-select').addEventListener('change', () => { currentTF = document.getElementById('tf-select').value; localStorage.setItem('lastTF', currentTF); initialLoad = true; userZoomed = false; loadCandles(); });
    document.getElementById('lot-size').addEventListener('input', calculateTargetProfit);
    // Also calculate on initial load
    setTimeout(calculateTargetProfit, 500);
    document.getElementById('place-order').addEventListener('click', placeOrder);
}

async function loadCandles() {
    const symbol = document.getElementById('symbol-select').value; const tf = document.getElementById('tf-select').value;
    currentSymbol = symbol; currentTF = tf; const mySeq = ++loadSeq;
    try {
        const url = '/api/candles?symbol=' + encodeURIComponent(symbol) + '&tf=' + tf + '&accountId=' + currentAccountId;
        const data = await (await fetch(url)).json(); if (mySeq !== loadSeq) return;
        serverOffset = data.serverOffset || 0;
        const hasData = data && Array.isArray(data.candles) && data.candles.length > 0;
        if (!hasData) {
            candleSeries.setData([]);
            if (blLine) { candleSeries.removePriceLine(blLine); blLine = null; }
            if (tpLine) { candleSeries.removePriceLine(tpLine); tpLine = null; }
            for (const line of srLines) { try { candleSeries.removePriceLine(line); } catch (e) {} } srLines = [];
            clearFocusLines();
            setStatus('No data for ' + tf + ' timeframe', true); return;
        }
        candleData = data.candles.map(c => ({ time: c.time - serverOffset, open: c.open, high: c.high, low: c.low, close: c.close }));
        if (candleData.length >= 2) barInterval = candleData[1].time - candleData[0].time;
        if (blLine) { candleSeries.removePriceLine(blLine); blLine = null; }
        if (tpLine) { candleSeries.removePriceLine(tpLine); tpLine = null; }
        for (const line of srLines) { try { candleSeries.removePriceLine(line); } catch (e) {} } srLines = [];
        candleSeries.setData(candleData);
        // Only fit content on initial load or when user hasn't zoomed
        if (initialLoad || !userZoomed) {
            setTimeout(() => {
                const visibleBars = Math.min(100, candleData.length);
                const fromIdx = Math.max(0, candleData.length - visibleBars - 2);
                const toIdx = candleData.length + 2;  // 2 future candles
                chart.timeScale().setVisibleLogicalRange({ from: fromIdx, to: toIdx });
            }, 100);
        }
        initialLoad = false;
        blLine = candleSeries.createPriceLine({ price: suggestedBL || candleData[candleData.length-1].close, color: colors.buyLimit, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, axisLabelVisible: true, title: 'Buy-Limit' });
        tpLine = candleSeries.createPriceLine({ price: suggestedTP || candleData[candleData.length-1].close, color: colors.tp, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: 'Take Profit' });
        drawSupportResistance();
        renderPatterns(detectPatterns(candleData));
        if (chartMode === 'focus' && focusPosition) {
    // In focus mode, only apply lines once (handled by applyFocusLines guard)
    setTimeout(() => applyFocusLines(), 200);
} else if (!userZoomed && initialLoad) {
    // Only reset view on initial load or symbol/TF change
    const visibleBars = Math.min(100, candleData.length);
    const fromIdx = Math.max(0, candleData.length - visibleBars - 2);
    const toIdx = candleData.length + 2;
    chart.timeScale().setVisibleLogicalRange({ from: fromIdx, to: toIdx });
}
        setStatus('✅ Live MT4 candles [' + tf + ']');
        calculateTargetProfit();
        document.getElementById('current-symbol').textContent = 'Account ' + currentAccountId + ' | [' + (symbol || currentSymbol) + ' ' + tf + ']';
    } catch (e) { if (mySeq === loadSeq) { setStatus('Candle load failed: ' + e.message, true); console.error(e); } }
}
function clearFocusLines() { if (focusEntrySeries) { try { chart.removeSeries(focusEntrySeries); } catch(e){} focusEntrySeries = null; } if (focusTpSeries) { try { chart.removeSeries(focusTpSeries); } catch(e){} focusTpSeries = null; } }
let lastFocusTicket = null;
let focusApplyCount = 0;
function applyFocusLines() {
    if (!focusPosition) return;
    focusApplyCount++;
    // Only apply once per ticket change
    if (String(focusPosition.ticket) === String(lastFocusTicket) && focusEntrySeries && focusApplyCount > 1) return;
    lastFocusTicket = focusPosition.ticket;
    clearFocusLines();
    if (!candleData.length) { console.log('[FOCUS] candleData empty'); return; }
    const openT = focusPosition.openTime - serverOffset;
    console.log('[FOCUS] openT=', openT, 'firstCandle=', candleData[0].time, 'lastCandle=', candleData[candleData.length-1].time, 'serverOffset=', serverOffset);
    const entryData = [];
    const tpData = [];
    // If openT is before first candle, use first candle time
    const effectiveOpenT = openT < candleData[0].time ? candleData[0].time : openT;
    // If openT is after last candle, use last candle time (position just opened)
    const clampedOpenT = effectiveOpenT > candleData[candleData.length-1].time ? candleData[candleData.length-1].time : effectiveOpenT;
    
    console.log('[FOCUS] openT=', openT, 'effectiveOpenT=', effectiveOpenT, 'clampedOpenT=', clampedOpenT, 'firstCandle=', candleData[0].time, 'lastCandle=', candleData[candleData.length-1].time);
    
    for (const c of candleData) {
        if (c.time >= clampedOpenT) {
            entryData.push({ time: c.time, value: focusPosition.openPrice });
            tpData.push({ time: c.time, value: focusPosition.tp });
        }
    }
    focusEntrySeries = chart.addLineSeries({ color: colors.focusEntry, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, crosshairMarkerVisible: false, title: 'Entry', lastValueVisible: false });
    focusTpSeries = chart.addLineSeries({ color: colors.focusTp, lineWidth: 2, lineStyle: LightweightCharts.LineStyle.Solid, crosshairMarkerVisible: false, title: 'TP', lastValueVisible: false });
    focusEntrySeries.setData(entryData);
    focusTpSeries.setData(tpData);
    // Scroll to show the entry point
    const idx = candleData.findIndex(c => c.time >= openT);
    if (idx >= 0 && !userZoomed) {
        chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, idx - 20), to: Math.min(candleData.length, idx + 80) });
    }
}
async function loadPositions() { try { const positions = await (await fetch('/api/positions?accountId=' + currentAccountId)).json(); renderPositionsTable(positions); window._positions = positions; } catch (e) { console.error(e); } }
async function loadOrders() { try { const orders = await (await fetch('/api/orders?accountId=' + currentAccountId)).json(); renderOrdersTable(orders); window._orders = orders; } catch (e) { console.error(e); } }

function sortData(data, col, dir) {
    if (!col) return data;
    return [...data].sort((a, b) => {
        let va = a[col], vb = b[col];
        if (typeof va === 'number' && typeof vb === 'number') return dir === 'asc' ? va - vb : vb - va;
        va = String(va || ''); vb = String(vb || '');
        return dir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
    });
}
function renderPositionsTable(positions) {
    const el = document.getElementById('positions-table'); if (!el) return;
    if (!positions.length) { el.innerHTML = '<p class="hint">No positions</p>'; return; }
    const sorted = sortData(positions, sortState.positions.col, sortState.positions.dir);
    const sortIndicator = (col) => sortState.positions.col === col ? (sortState.positions.dir === 'asc' ? ' ▲' : ' ▼') : '';
    el.innerHTML = `<table class="pos-tbl"><thead><tr><th>#</th><th onclick="sortPositions('ticket')">Ticket${sortIndicator('ticket')}</th><th onclick="sortPositions('symbol')">Symbol${sortIndicator('symbol')}</th><th onclick="sortPositions('openTime')">Open Time${sortIndicator('openTime')}</th><th onclick="sortPositions('openPrice')">Entry${sortIndicator('openPrice')}</th><th onclick="sortPositions('tp')">TP${sortIndicator('tp')}</th><th onclick="sortPositions('sl')">SL${sortIndicator('sl')}</th><th onclick="sortPositions('current')">Current${sortIndicator('current')}</th><th onclick="sortPositions('profit')">Floating $${sortIndicator('profit')}</th><th>Action</th></tr></thead><tbody>${sorted.map((p, i) => `<tr><td>${i+1}</td><td>${p.ticket}</td><td>${p.symbol}</td><td>${formatTime(p.openTime)}</td><td>${p.openPrice}</td><td>${p.tp}</td><td>${p.sl}</td><td>${p.current}</td><td class="${p.profit >= 0 ? 'positive' : 'negative'}">${p.profit >= 0 ? '+' : ''}${p.profit.toFixed(2)}</td><td><button class="btn-focus" onclick="focusTrade(${p.ticket})">Focus</button></td></tr>`).join('')}</tbody></table>`;
}
function renderOrdersTable(orders) {
    const el = document.getElementById('orders-table'); if (!el) return;
    if (!orders.length) { el.innerHTML = '<p class="hint">No pending orders</p>'; return; }
    const sorted = sortData(orders, sortState.orders.col, sortState.orders.dir);
    const sortIndicator = (col) => sortState.orders.col === col ? (sortState.orders.dir === 'asc' ? ' ▲' : ' ▼') : '';
    el.innerHTML = `<table class="pos-tbl"><thead><tr><th>#</th><th onclick="sortOrders('ticket')">Ticket${sortIndicator('ticket')}</th><th onclick="sortOrders('symbol')">Symbol${sortIndicator('symbol')}</th><th onclick="sortOrders('type')">Type${sortIndicator('type')}</th><th onclick="sortOrders('openTime')">Open Time${sortIndicator('openTime')}</th><th onclick="sortOrders('price')">Price${sortIndicator('price')}</th><th onclick="sortOrders('tp')">TP${sortIndicator('tp')}</th><th onclick="sortOrders('sl')">SL${sortIndicator('sl')}</th><th>Action</th></tr></thead><tbody>${sorted.map((o, i) => `<tr><td>${i+1}</td><td>${o.ticket}</td><td>${o.symbol}</td><td>${o.type}</td><td>${formatTime(o.openTime)}</td><td>${o.price}</td><td>${o.tp}</td><td>${o.sl}</td><td><button class="btn-focus" onclick="focusTrade(${o.ticket})">Focus</button></td></tr>`).join('')}</tbody></table>`;
}
window.sortPositions = function(col) { sortState.positions.dir = sortState.positions.col === col && sortState.positions.dir === 'asc' ? 'desc' : 'asc'; sortState.positions.col = col; renderPositionsTable(window._positions || []); };
window.sortOrders = function(col) { sortState.orders.dir = sortState.orders.col === col && sortState.orders.dir === 'asc' ? 'desc' : 'asc'; sortState.orders.col = col; renderOrdersTable(window._orders || []); };

window.focusTrade = function(ticket) {
    setMode('focus');
    const all = [...(window._positions||[]), ...(window._orders||[])];
    const p = all.find(x => String(x.ticket) === String(ticket));
    if (p) {
        focusPosition = p;
        if (p.symbol !== currentSymbol) {
            currentSymbol = p.symbol;
            document.getElementById('symbol-select').value = p.symbol;
            localStorage.setItem('lastSymbol', p.symbol);
            currentNewsInst = getSymbolInstrument(p.symbol);
            updateNewsDetailTitle();
        }
        loadCandles().then(() => { if (chartMode === 'focus') applyFocusLines(); });
        setStatus('Focus Mode: Trade #' + ticket, false);
    }
};
async function placeOrder() {
    if (!currentAccountTradeable) { alert('Account is monitoring-only.'); return; }
    const symbol = document.getElementById('symbol-select').value; const bl = parseFloat(document.getElementById('buy-limit').value); const tp = parseFloat(document.getElementById('take-profit').value); let lots = parseFloat(document.getElementById('lot-size').value);
    if (confirm('Place BUY LIMIT on ' + symbol + ' at ' + bl + ' with TP ' + tp + ' and ' + lots + ' lots?')) { const body = { accountId: currentAccountId, action: 'OPEN', symbol, type: 'BUY', lots, sl: 0, tp }; await fetch('/api/commands', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); document.getElementById('lot-size').value = 0.01; alert('Order queued for MT4.'); }
}
window.addEventListener('resize', () => chart && chart.applyOptions({ width: document.getElementById('chart').clientWidth, height: document.getElementById('chart').clientHeight }));
init();
