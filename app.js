/**
 * Fiscal Statements BR | app.js
 * Interactive dashboard of Brazilian municipal public finances (FINBRA/IBGE).
 */

Chart.register(ChartDataLabels);

/* ═══════════════════════════════════════
   BUDGET STATEMENT LINE ITEMS
   ═══════════════════════════════════════ */

const RECEITAS_CORRENTES = {
    165603: 'Taxes, Fees and Improvement Levies',
    165607: 'Contributions',
    165608: 'Property Income',
    165609: 'Agricultural Revenue',
    165610: 'Industrial Revenue',
    165611: 'Service Revenue',
    165612: 'Current Transfers',
    165613: 'Other Current Revenue',
};

const RECEITAS_CAPITAL = {
    165614: 'Credit Operations',
    165615: 'Asset Sales',
    165616: 'Loan Repayments Received',
    165617: 'Capital Transfers',
    165618: 'Other Capital Revenue',
};

/* ═══════════════════════════════════════
   STATE
   ═══════════════════════════════════════ */

const TODOS_INDICADORES = { ...RECEITAS_CORRENTES, ...RECEITAS_CAPITAL };

const appState = {
    raw: null,
    municipio: null,   // null = all
    ano: 2024,
    aba: 'visao-geral',
    charts: [],
    datasetView: 'resultado',
    datasetSort: { col: null, dir: 'asc' },
    datasetSearch: '',
};

/* ═══════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════ */

function fmtBRL(n) {
    if (n == null) return '—';
    return n.toLocaleString('en-GB', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function fmtCompact(n) {
    if (n == null) return '—';
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 1e9) return sign + 'R$ ' + (abs / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return sign + 'R$ ' + (abs / 1e6).toFixed(0) + 'M';
    return fmtBRL(n);
}

function fmtPct(n) {
    if (n == null) return '—';
    return n.toFixed(1) + '%';
}

function fmtVar(n) {
    if (n == null) return '—';
    const sign = n > 0 ? '+' : '';
    return sign + n.toFixed(1) + '%';
}

function varClass(n) {
    if (n == null || n === 0) return 'variation-neutral';
    return n > 0 ? 'variation-up' : 'variation-down';
}

function getCSS(prop) {
    return getComputedStyle(document.documentElement).getPropertyValue(prop).trim();
}

function getResultado(cod, ano) {
    return appState.raw.resultado.find(r => r.cod === cod && r.ano === ano);
}

function getResultados(ano) {
    return appState.raw.resultado.filter(r => r.ano === ano);
}

function getDetalhado(cod, ano) {
    return appState.raw.detalhado.filter(d => d.cod === cod && d.ano === ano);
}

function destroyCharts() {
    appState.charts.forEach(c => c.destroy());
    appState.charts = [];
}

/* ═══════════════════════════════════════
   RENDER: HEADER
   ═══════════════════════════════════════ */

function renderHeader() {
    return `
        <header class="header">
            <div class="header-left">
                <div class="header-logo">dre_fiscal<span>_br</span></div>
                <span class="header-badge">FINBRA / IBGE</span>
            </div>
            <div class="header-right">
                <button class="theme-toggle" id="themeToggle" title="Toggle theme">🌙</button>
            </div>
        </header>
    `;
}

/* ═══════════════════════════════════════
   RENDER: FILTERS
   ═══════════════════════════════════════ */

function renderFilters() {
    const { municipios, anos } = appState.raw;

    // Sort municipalities by name
    const sorted = Object.entries(municipios).sort((a, b) => a[1].localeCompare(b[1]));

    const munOpts = [`<option value="">All state capitals</option>`]
        .concat(sorted.map(([cod, nome]) =>
            `<option value="${cod}" ${appState.municipio === cod ? 'selected' : ''}>${nome}</option>`
        )).join('');

    const anoOpts = anos.slice().reverse().map(a =>
        `<option value="${a}" ${appState.ano === a ? 'selected' : ''}>${a}</option>`
    ).join('');

    return `
        <div class="filter-bar">
            <div class="filter-group">
                <span class="filter-label">Municipality</span>
                <select class="filter-select" id="filterMunicipio">${munOpts}</select>
            </div>
            <div class="filter-group">
                <span class="filter-label">Year</span>
                <select class="filter-select" id="filterAno">${anoOpts}</select>
            </div>
        </div>
    `;
}

/* ═══════════════════════════════════════
   RENDER: KPIs
   ═══════════════════════════════════════ */

function renderKPIs() {
    const ano = appState.ano;
    const cod = appState.municipio;

    if (cod) {
        // KPIs for a single municipality
        const r = getResultado(cod, ano);
        const rAnt = getResultado(cod, ano - 1);
        if (!r) return '<div class="kpi-grid"><div class="kpi-card"><div class="kpi-label">No data</div><div class="kpi-value">—</div></div></div>';

        const varRec = rAnt ? ((r.rec_total - rAnt.rec_total) / rAnt.rec_total * 100) : null;
        const varDesp = rAnt ? ((r.desp_total - rAnt.desp_total) / rAnt.desp_total * 100) : null;
        const sinal = r.resultado >= 0;

        return `
            <div class="kpi-grid">
                <div class="kpi-card">
                    <div class="kpi-label">Total Revenue</div>
                    <div class="kpi-value">${fmtCompact(r.rec_total)}</div>
                    <div class="kpi-detail ${varClass(varRec)}">${varRec != null ? fmtVar(varRec) + ' vs ' + (ano - 1) : '—'}</div>
                    <div class="kpi-desc">Everything the municipality collected: taxes, fees, transfers and other sources</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Committed Expenditure</div>
                    <div class="kpi-value">${fmtCompact(r.desp_total)}</div>
                    <div class="kpi-detail ${varClass(varDesp ? -varDesp : null)}">${varDesp != null ? fmtVar(varDesp) + ' vs ' + (ano - 1) : '—'}</div>
                    <div class="kpi-desc">Everything the municipality committed to spend: running costs + investment</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Budget Result</div>
                    <div class="kpi-value" style="color: var(--accent-${sinal ? 'green' : 'red'})">${fmtCompact(r.resultado)}</div>
                    <div class="kpi-detail"><span class="kpi-badge ${sinal ? 'superavit' : 'deficit'}">${sinal ? 'Surplus' : 'Deficit'}</span></div>
                    <div class="kpi-desc">Revenue - Expenditure. Positive = surplus. Negative = spent more than it collected</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Transfer Dependence</div>
                    <div class="kpi-value">${fmtPct(r.pct_transf)}</div>
                    <div class="kpi-detail">${r.pct_transf > 60 ? 'High dependence' : r.pct_transf > 40 ? 'Moderate dependence' : 'Low dependence'}</div>
                    <div class="kpi-desc">How much revenue came from transfers (federal and state) vs own collection</div>
                </div>
            </div>
        `;
    } else {
        // Aggregate KPIs
        const all = getResultados(ano);
        if (!all.length) return '';

        const recTotal = all.reduce((s, r) => s + r.rec_total, 0);
        const despTotal = all.reduce((s, r) => s + r.desp_total, 0);
        const superavit = all.filter(r => r.resultado >= 0).length;
        const mediaTransf = all.reduce((s, r) => s + r.pct_transf, 0) / all.length;

        return `
            <div class="kpi-grid">
                <div class="kpi-card">
                    <div class="kpi-label">Total Revenue (${all.length} capitals)</div>
                    <div class="kpi-value">${fmtCompact(recTotal)}</div>
                    <div class="kpi-desc">Sum of everything the ${all.length} capitals collected in the fiscal year</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Committed Expenditure (${all.length} capitals)</div>
                    <div class="kpi-value">${fmtCompact(despTotal)}</div>
                    <div class="kpi-desc">Sum of everything the ${all.length} capitals committed to spend</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Capitals in Surplus</div>
                    <div class="kpi-value" style="color: var(--accent-green)">${superavit} <span style="font-size:.9rem;color:var(--text-secondary)">/ ${all.length}</span></div>
                    <div class="kpi-desc">${all.length - superavit} spent more than they collected</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Average Transfer Dependence</div>
                    <div class="kpi-value">${fmtPct(mediaTransf)}</div>
                    <div class="kpi-desc">On average, ${fmtPct(mediaTransf)} of the capitals' revenue comes from transfers</div>
                </div>
            </div>
        `;
    }
}

/* ═══════════════════════════════════════
   RENDER: TABS
   ═══════════════════════════════════════ */

function renderTabs() {
    const tabs = [
        { id: 'visao-geral', label: 'Overview' },
        { id: 'dre', label: 'DRE' },
        { id: 'comparativo', label: 'Comparison' },
        { id: 'dataset', label: 'Dataset' },
    ];

    return `<div class="tab-nav">${tabs.map(t =>
        `<button class="tab-btn ${appState.aba === t.id ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`
    ).join('')}</div>`;
}

/* ═══════════════════════════════════════
   TAB: OVERVIEW
   ═══════════════════════════════════════ */

const PAGE_SIZE = 5;

function pagedTable(tableId, headHtml, allRows, page) {
    const totalPages = Math.ceil(allRows.length / PAGE_SIZE);
    const p = Math.min(Math.max(page || 1, 1), totalPages);
    const start = (p - 1) * PAGE_SIZE;
    const visibleRows = allRows.slice(start, start + PAGE_SIZE);

    let pagerHtml = '';
    if (totalPages > 1) {
        const btns = [];
        for (let i = 1; i <= totalPages; i++) {
            btns.push(`<button class="table-pager-btn ${i === p ? 'active' : ''}" data-table="${tableId}" data-page="${i}">${i}</button>`);
        }
        pagerHtml = `<div class="table-pager">${btns.join('')}</div>`;
    }

    return `<table class="data-table"><thead><tr>${headHtml}</tr></thead><tbody>${visibleRows.join('')}</tbody></table>${pagerHtml}`;
}

function renderVisaoGeral() {
    const cod = appState.municipio || '3550308';
    const nome = appState.raw.municipios[cod];
    const anos = appState.raw.anos;
    const dados = anos.map(a => getResultado(cod, a)).filter(Boolean).reverse(); // newest first

    // Rows for each table
    const rows1 = dados.map(r => `<tr>
        <td class="num">${r.ano}</td>
        <td class="num">${fmtCompact(r.rec_total)}</td>
        <td class="num">${fmtCompact(r.desp_total)}</td>
        <td class="num" style="color:var(--accent-${r.resultado >= 0 ? 'green' : 'red'})">${fmtCompact(r.resultado)}</td>
    </tr>`);

    const rows2 = dados.map(r => `<tr>
        <td class="num">${r.ano}</td>
        <td class="num" style="color:var(--accent-${r.resultado >= 0 ? 'green' : 'red'})">${fmtCompact(r.resultado)}</td>
        <td class="num">${fmtCompact(r.rec_total)}</td>
        <td class="num">${fmtCompact(r.desp_total)}</td>
    </tr>`);

    const rows3 = dados.map(r => {
        const cor = r.pct_transf > 55 ? 'red' : r.pct_transf > 40 ? 'yellow' : 'green';
        return `<tr>
            <td class="num">${r.ano}</td>
            <td class="num" style="color:var(--accent-${cor})">${fmtPct(r.pct_transf)}</td>
            <td class="num">${fmtPct(r.pct_propria)}</td>
            <td class="num">${fmtPct(r.rigidez)}</td>
            <td class="num">${fmtPct(r.cap_invest)}</td>
        </tr>`;
    });

    // Keep rows in state for pagination
    appState._visaoRows = { t1: rows1, t2: rows2, t3: rows3 };
    appState._visaoPages = { t1: 1, t2: 1, t3: 1 };

    const aviso = !appState.municipio ? '<p style="font-size:0.75rem;color:var(--text-muted);margin-bottom:16px">Select a capital in the filter above to view another city</p>' : '';

    return `
        <div class="content">
            ${aviso}
            <div class="chart-card">
                <div class="chart-title">Revenue vs Expenditure | ${nome}</div>
                <div class="visao-split">
                    <div class="chart-side"><div class="chart-container" style="height:300px"><canvas id="chartEvolucao"></canvas></div></div>
                    <div class="table-side" id="paged-t1">
                        ${pagedTable('t1', '<th class="num">Year</th><th class="num">Revenue</th><th class="num">Expenditure</th><th class="num">Result</th>', rows1, 1)}
                    </div>
                </div>
            </div>
            <div class="chart-card">
                <div class="chart-title">Budget Result | ${nome}</div>
                <div class="visao-split">
                    <div class="chart-side"><div class="chart-container" style="height:280px"><canvas id="chartResultado"></canvas></div></div>
                    <div class="table-side" id="paged-t2">
                        ${pagedTable('t2', '<th class="num">Year</th><th class="num">Result</th><th class="num">Revenue</th><th class="num">Expenditure</th>', rows2, 1)}
                    </div>
                </div>
            </div>
            <div class="chart-card">
                <div class="chart-title">Fiscal Indicators | ${nome}</div>
                <div class="visao-split">
                    <div class="chart-side"><div class="chart-container" style="height:280px"><canvas id="chartIndicadores"></canvas></div></div>
                    <div class="table-side" id="paged-t3">
                        ${pagedTable('t3', '<th class="num">Year</th><th class="num">%Transf.</th><th class="num">%Own</th><th class="num">Rigidity</th><th class="num">Inv.Cap.</th>', rows3, 1)}
                    </div>
                </div>
            </div>
        </div>
    `;
}

function mountVisaoGeral() {
    const cod = appState.municipio || '3550308';
    const green = getCSS('--accent-green');
    const red = getCSS('--accent-red');
    const blue = getCSS('--accent-blue');
    const yellow = getCSS('--accent-yellow');
    const purple = getCSS('--accent-purple');
    const textSec = getCSS('--text-secondary');
    const border = getCSS('--border');

    const tooltip = {
        backgroundColor: 'rgba(0,0,0,.85)',
        titleFont: { family: "'Inter'", size: 12 },
        bodyFont: { family: "'JetBrains Mono'", size: 12 },
        padding: 12, cornerRadius: 8,
    };

    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    const dlBg = isDark ? 'rgba(22,27,34,.92)' : 'rgba(255,255,255,.92)';

    function dlBox(color, fmt) {
        return {
            display: true, color: color,
            font: { family: "'JetBrains Mono'", size: 9, weight: 600 },
            backgroundColor: dlBg, borderColor: border, borderWidth: 1, borderRadius: 4,
            padding: { top: 2, bottom: 2, left: 5, right: 5 },
            anchor: 'end', align: 'top', offset: 4,
            formatter: fmt,
        };
    }

    const anos = appState.raw.anos;
    const dados = anos.map(a => getResultado(cod, a)).filter(Boolean);
    const labels = dados.map(d => String(d.ano));
    const pad = { left: 30, right: 30, top: 32, bottom: 6 };
    const xAxis = { offset: true, ticks: { color: textSec, font: { size: 10 }, autoSkip: false, maxRotation: 0 }, grid: { display: false } };

    // 1) Revenue vs Expenditure: area lines
    appState.charts.push(new Chart(document.getElementById('chartEvolucao'), {
        type: 'line',
        data: {
            labels,
            datasets: [
                { label: 'Revenue', data: dados.map(d => d.rec_total),
                  borderColor: green, backgroundColor: green + '12', fill: true,
                  borderWidth: 2.5, tension: 0.3, pointRadius: 3, pointBackgroundColor: green,
                  datalabels: dlBox(green, v => fmtCompact(v)) },
                { label: 'Expenditure', data: dados.map(d => d.desp_total),
                  borderColor: red, backgroundColor: red + '12', fill: true,
                  borderWidth: 2.5, tension: 0.3, pointRadius: 3, pointBackgroundColor: red,
                  datalabels: { ...dlBox(red, v => fmtCompact(v)), align: 'bottom' } },
            ],
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            layout: { padding: pad },
            plugins: {
                legend: { display: true, position: 'top', labels: { color: textSec, font: { size: 10 }, usePointStyle: true, padding: 14 } },
                tooltip: { ...tooltip, mode: 'index', intersect: false,
                    callbacks: { label: ctx => ' ' + ctx.dataset.label + ': ' + fmtCompact(ctx.parsed.y) } },
            },
            scales: { x: xAxis, y: { display: false } },
        },
    }));

    // 2) Budget result: diverging vertical bars
    appState.charts.push(new Chart(document.getElementById('chartResultado'), {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Result', data: dados.map(d => d.resultado),
                backgroundColor: dados.map(d => d.resultado >= 0 ? green + '70' : red + '70'),
                borderColor: dados.map(d => d.resultado >= 0 ? green : red),
                borderWidth: 1, borderRadius: 4,
                datalabels: dlBox(textSec, v => fmtCompact(v)),
            }],
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            layout: { padding: pad },
            plugins: {
                legend: { display: false },
                tooltip: { ...tooltip, callbacks: { label: ctx => ' Resultado: ' + fmtCompact(ctx.parsed.y) } },
            },
            scales: { x: xAxis, y: { display: false } },
        },
    }));

    // 3) Fiscal indicators: multiple lines
    appState.charts.push(new Chart(document.getElementById('chartIndicadores'), {
        type: 'line',
        data: {
            labels,
            datasets: [
                { label: '% Transfers', data: dados.map(d => d.pct_transf),
                  borderColor: yellow, fill: false,
                  borderWidth: 2, tension: 0.3, pointRadius: 3, pointBackgroundColor: yellow,
                  datalabels: { display: false } },
                { label: '% Own Revenue', data: dados.map(d => d.pct_propria),
                  borderColor: blue, fill: false,
                  borderWidth: 2, tension: 0.3, pointRadius: 3, pointBackgroundColor: blue,
                  datalabels: { display: false } },
                { label: 'Rigidity', data: dados.map(d => d.rigidez),
                  borderColor: red, fill: false,
                  borderWidth: 2, borderDash: [5, 3], tension: 0.3, pointRadius: 3, pointBackgroundColor: red,
                  datalabels: { display: false } },
                { label: 'Investment Capacity', data: dados.map(d => d.cap_invest),
                  borderColor: green, fill: false,
                  borderWidth: 2, borderDash: [5, 3], tension: 0.3, pointRadius: 3, pointBackgroundColor: green,
                  datalabels: { display: false } },
            ],
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            layout: { padding: { ...pad, top: 12 } },
            plugins: {
                legend: { display: true, position: 'top', labels: { color: textSec, font: { size: 9 }, usePointStyle: true, padding: 10 } },
                tooltip: { ...tooltip, mode: 'index', intersect: false,
                    callbacks: { label: ctx => ' ' + ctx.dataset.label + ': ' + fmtPct(ctx.parsed.y) } },
            },
            scales: { x: xAxis, y: { display: false, min: 0, max: 100 } },
        },
    }));
}

/* ═══════════════════════════════════════
   TAB: BUDGET STATEMENT
   ═══════════════════════════════════════ */

function fmtDreVal(n) {
    if (n === 0) return '<span class="val-zero">—</span>';
    return fmtBRL(n);
}

const TIPS = {
    165603: 'ISS, IPTU, ITBI and municipal fees: the municipality\'s own tax collection',
    165607: 'COSIP (street lighting) and civil servant pension contributions',
    165608: 'Income from financial investments, rents and concessions',
    165609: 'Revenue from agricultural activities: rare in capitals',
    165610: 'Revenue from industrial activities: rare in capitals',
    165611: 'Revenue from services provided by the municipality (administrative fees)',
    165612: 'FPM, ICMS share, FUNDEB and other federal and state transfers',
    165613: 'Fines, interest, compensation and revenue not classified above',
    165614: 'Loans and financing taken out by the municipality',
    165615: 'Sale of property and public assets',
    165616: 'Repayment of loans granted to third parties',
    165617: 'Federal/state agreements and transfers for public works and investment',
    165618: 'Other capital revenue not classified above',
    'desp_corrente': 'Staff, charges, running costs, services: spending to keep the administration running',
    'desp_capital': 'Public works, equipment, investment: spending that builds assets',
};

function tip(id) {
    const t = TIPS[id];
    return t ? ` class="info-tip" data-tip="${t}"` : '';
}

function buildDreRows(r, det) {
    const val = (id) => { const d = det.find(x => x.id === id); return d ? d.valor : 0; };
    const sinal = r.resultado >= 0;
    const rows = [];

    // L0: REVENUE
    rows.push(`<tr class="dre-l0"><td>Revenue</td><td></td></tr>`);

    // L1: Current revenue
    rows.push(`<tr class="dre-l1"><td>Current Revenue</td><td>${fmtBRL(r.rec_corrente)}</td></tr>`);
    for (const [id, nome] of Object.entries(RECEITAS_CORRENTES)) {
        rows.push(`<tr class="dre-l2"><td><span${tip(+id)}>${nome}</span></td><td>${fmtDreVal(val(+id))}</td></tr>`);
    }

    // L1: Capital revenue
    rows.push(`<tr class="dre-l1"><td>Capital Revenue</td><td>${fmtBRL(r.rec_capital)}</td></tr>`);
    for (const [id, nome] of Object.entries(RECEITAS_CAPITAL)) {
        rows.push(`<tr class="dre-l2"><td><span${tip(+id)}>${nome}</span></td><td>${fmtDreVal(val(+id))}</td></tr>`);
    }

    // TOTAL REVENUE
    rows.push(`<tr class="dre-total"><td>Total Revenue</td><td>${fmtBRL(r.rec_total)}</td></tr>`);

    // L0: EXPENDITURE
    rows.push(`<tr class="dre-l0"><td>Expenditure</td><td></td></tr>`);

    // L1: Committed expenditure
    rows.push(`<tr class="dre-l1"><td>Committed Expenditure</td><td>${fmtBRL(r.desp_total)}</td></tr>`);
    rows.push(`<tr class="dre-l2"><td><span${tip('desp_corrente')}>Current Expenditure</span></td><td>${fmtBRL(r.desp_corrente)}</td></tr>`);
    rows.push(`<tr class="dre-l2"><td><span${tip('desp_capital')}>Capital Expenditure</span></td><td>${fmtBRL(r.desp_capital)}</td></tr>`);

    // TOTAL EXPENDITURE
    rows.push(`<tr class="dre-total"><td>Total Committed Expenditure</td><td>${fmtBRL(r.desp_total)}</td></tr>`);

    // RESULT
    rows.push(`<tr class="dre-resultado ${sinal ? 'superavit' : 'deficit'}"><td>Budget Result | ${sinal ? 'Surplus' : 'Deficit'}</td><td>${fmtBRL(r.resultado)}</td></tr>`);

    return rows.join('');
}

function renderDRE() {
    const ano = appState.ano;
    const cod = appState.municipio || '3550308'; // Default: São Paulo

    const r = getResultado(cod, ano);
    if (!r) return `<div class="content"><div class="dre-card"><p>No data for ${ano}</p></div></div>`;

    const det = getDetalhado(cod, ano);
    const nomeMun = appState.raw.municipios[cod];

    return `
        <div class="content">
            <div class="dre-card">
                <div class="dre-header">
                    <h2>Budget Result Statement</h2>
                    <p>${nomeMun} | Fiscal year ${ano}</p>
                </div>
                <table class="dre-table">
                    <tbody>${buildDreRows(r, det)}</tbody>
                </table>
                <div class="dre-indicadores">
                    <div class="dre-indicador">
                        <span class="dre-indicador-label">Transfer Dependence</span>
                        <span class="dre-indicador-value">${fmtPct(r.pct_transf)}</span>
                        <span class="dre-indicador-desc">Transfers / Total Revenue: above 50% = high dependence</span>
                    </div>
                    <div class="dre-indicador">
                        <span class="dre-indicador-label">Own Revenue</span>
                        <span class="dre-indicador-value">${fmtPct(r.pct_propria)}</span>
                        <span class="dre-indicador-desc">The municipality's ability to raise revenue without relying on transfers</span>
                    </div>
                    <div class="dre-indicador">
                        <span class="dre-indicador-label">Budget Rigidity</span>
                        <span class="dre-indicador-value">${fmtPct(r.rigidez)}</span>
                        <span class="dre-indicador-desc">Current Exp. / Total Exp.: how much is fixed spending (staff, running costs)</span>
                    </div>
                    <div class="dre-indicador">
                        <span class="dre-indicador-label">Investment Capacity</span>
                        <span class="dre-indicador-value">${fmtPct(r.cap_invest)}</span>
                        <span class="dre-indicador-desc">Capital Exp. / Total Exp.: how much is left for public works and improvements</span>
                    </div>
                </div>
            </div>
        </div>
    `;
}

/* ═══════════════════════════════════════
   TAB: COMPARISON
   ═══════════════════════════════════════ */

function renderComparativo() {
    return `
        <div class="content">
            <div class="charts-grid">
                <div class="chart-card" style="margin:0">
                    <div class="chart-title">Own Revenue vs Transfers (${appState.ano})</div>
                    <div class="chart-container" style="height:550px"><canvas id="chartPropria"></canvas></div>
                </div>
                <div class="chart-card" style="margin:0">
                    <div class="chart-title">Budget Rigidity vs Investment Capacity (${appState.ano})</div>
                    <div class="chart-container" style="height:550px"><canvas id="chartScatter"></canvas></div>
                </div>
            </div>
        </div>
    `;
}

function mountComparativo() {
    const all = getResultados(appState.ano);
    if (!all.length) return;

    const green = getCSS('--accent-green');
    const red = getCSS('--accent-red');
    const blue = getCSS('--accent-blue');
    const yellow = getCSS('--accent-yellow');
    const textSec = getCSS('--text-secondary');
    const border = getCSS('--border');

    const baseOpts = {
        responsive: true, maintainAspectRatio: false,
        plugins: {
            datalabels: { display: false },
            tooltip: {
                backgroundColor: 'rgba(0,0,0,.85)',
                titleFont: { family: "'Inter'", size: 12 },
                bodyFont: { family: "'JetBrains Mono'", size: 12 },
                padding: 12, cornerRadius: 8,
            },
        },
    };

    // Own revenue vs transfers
    const sorted = all.slice().sort((a, b) => a.pct_propria - b.pct_propria);
    appState.charts.push(new Chart(document.getElementById('chartPropria'), {
        type: 'bar',
        data: {
            labels: sorted.map(r => appState.raw.municipios[r.cod]),
            datasets: [
                { label: 'Own Rev.', data: sorted.map(r => r.pct_propria), backgroundColor: blue + '90', borderWidth: 0,
                  datalabels: { display: true, anchor: 'center', align: 'center', color: '#fff', font: { family: "'JetBrains Mono'", size: 9, weight: 700 }, formatter: v => v >= 10 ? fmtPct(v) : '' } },
                { label: 'Transfers', data: sorted.map(r => r.pct_transf), backgroundColor: yellow + '90', borderWidth: 0,
                  datalabels: { display: true, anchor: 'center', align: 'center', color: '#fff', font: { family: "'JetBrains Mono'", size: 9, weight: 700 }, formatter: v => v >= 10 ? fmtPct(v) : '' } },
            ],
        },
        options: {
            ...baseOpts, indexAxis: 'y',
            scales: {
                x: { stacked: true, ticks: { color: textSec, callback: v => v + '%' }, grid: { color: border + '40' }, max: 105 },
                y: { stacked: true, ticks: { color: textSec, font: { size: 9 } }, grid: { display: false } },
            },
            plugins: { ...baseOpts.plugins, legend: { display: true, position: 'top', labels: { color: textSec, font: { size: 11 }, usePointStyle: true, padding: 16 } } },
        },
    }));

    // Scatter: rigidity vs investment
    const maxRec = Math.max(...all.map(r => r.rec_total));
    appState.charts.push(new Chart(document.getElementById('chartScatter'), {
        type: 'scatter',
        data: {
            datasets: [{
                label: 'Capitais',
                data: all.map(r => ({
                    x: r.rigidez,
                    y: r.cap_invest,
                    nome: appState.raw.municipios[r.cod],
                    resultado: r.resultado,
                    receita: r.rec_total,
                })),
                backgroundColor: all.map(r => r.resultado >= 0 ? green + '99' : red + '99'),
                borderColor: all.map(r => r.resultado >= 0 ? green : red),
                borderWidth: 1.5,
                pointRadius: all.map(r => Math.max(6, (r.rec_total / maxRec) * 28)),
                pointHoverRadius: all.map(r => Math.max(8, (r.rec_total / maxRec) * 30)),
            }],
        },
        options: {
            ...baseOpts,
            plugins: {
                ...baseOpts.plugins,
                legend: { display: false },
                tooltip: {
                    ...baseOpts.plugins.tooltip,
                    callbacks: {
                        title: ctx => ctx[0].raw.nome,
                        label: ctx => [
                            'Rigidez: ' + fmtPct(ctx.raw.x),
                            'Investimento: ' + fmtPct(ctx.raw.y),
                            'Resultado: ' + fmtCompact(ctx.raw.resultado),
                        ],
                    },
                },
            },
            scales: {
                x: { title: { display: true, text: 'Budget Rigidity (%)', color: textSec }, ticks: { color: textSec, callback: v => v + '%' }, grid: { color: border + '30' } },
                y: { title: { display: true, text: 'Investment Capacity (%)', color: textSec }, ticks: { color: textSec, callback: v => v + '%' }, grid: { color: border + '30' } },
            },
        },
    }));
}

/* ═══════════════════════════════════════
   TAB: DATASET EXPLORER
   ═══════════════════════════════════════ */

function getDatasetRows() {
    const cod = appState.municipio;
    const ano = appState.ano;
    const search = appState.datasetSearch.toLowerCase();

    if (appState.datasetView === 'resultado') {
        let rows = appState.raw.resultado;
        if (cod) rows = rows.filter(r => r.cod === cod);
        if (ano) rows = rows.filter(r => r.ano === ano);
        if (search) rows = rows.filter(r => (appState.raw.municipios[r.cod] || '').toLowerCase().includes(search));
        return rows;
    } else {
        let rows = appState.raw.detalhado;
        if (cod) rows = rows.filter(r => r.cod === cod);
        if (ano) rows = rows.filter(r => r.ano === ano);
        if (search) rows = rows.filter(r => {
            const nome = appState.raw.municipios[r.cod] || '';
            const ind = TODOS_INDICADORES[r.id] || '';
            return nome.toLowerCase().includes(search) || ind.toLowerCase().includes(search);
        });
        return rows;
    }
}

function sortDatasetRows(rows) {
    const { col, dir } = appState.datasetSort;
    if (!col) return rows;

    const sorted = rows.slice().sort((a, b) => {
        let va, vb;
        if (col === 'nome') {
            va = appState.raw.municipios[a.cod] || '';
            vb = appState.raw.municipios[b.cod] || '';
            return va.localeCompare(vb);
        } else if (col === 'indicador') {
            va = TODOS_INDICADORES[a.id] || '';
            vb = TODOS_INDICADORES[b.id] || '';
            return va.localeCompare(vb);
        } else {
            va = a[col] ?? 0;
            vb = b[col] ?? 0;
            return va - vb;
        }
    });

    return dir === 'desc' ? sorted.reverse() : sorted;
}

function renderDataset() {
    const isRes = appState.datasetView === 'resultado';
    const rows = sortDatasetRows(getDatasetRows());

    const arrow = (col) => {
        if (appState.datasetSort.col !== col) return '';
        return `<span class="sort-arrow">${appState.datasetSort.dir === 'asc' ? '▲' : '▼'}</span>`;
    };
    const sc = (col) => appState.datasetSort.col === col ? ' sorted' : '';

    let headerHtml, bodyHtml, footerHtml;

    if (isRes) {
        const cols = [
            { key: 'nome', label: 'Municipality' },
            { key: 'ano', label: 'Year', num: true },
            { key: 'rec_corrente', label: 'Current Rev.', num: true },
            { key: 'rec_capital', label: 'Capital Rev.', num: true },
            { key: 'rec_total', label: 'Total Rev.', num: true },
            { key: 'desp_corrente', label: 'Current Exp.', num: true },
            { key: 'desp_capital', label: 'Capital Exp.', num: true },
            { key: 'desp_total', label: 'Total Exp.', num: true },
            { key: 'resultado', label: 'Result', num: true },
            { key: 'pct_transf', label: '% Transf.', num: true },
            { key: 'pct_propria', label: '% Own', num: true },
            { key: 'rigidez', label: 'Rigidity', num: true },
            { key: 'cap_invest', label: 'Inv. Cap.', num: true },
        ];

        headerHtml = cols.map(c =>
            `<th class="${c.num ? 'num' : ''}${sc(c.key)}" data-sort="${c.key}">${c.label}${arrow(c.key)}</th>`
        ).join('');

        bodyHtml = rows.map(r => `<tr>
            <td>${appState.raw.municipios[r.cod]}</td>
            <td class="num">${r.ano}</td>
            <td class="num">${fmtCompact(r.rec_corrente)}</td>
            <td class="num">${fmtCompact(r.rec_capital)}</td>
            <td class="num">${fmtCompact(r.rec_total)}</td>
            <td class="num">${fmtCompact(r.desp_corrente)}</td>
            <td class="num">${fmtCompact(r.desp_capital)}</td>
            <td class="num">${fmtCompact(r.desp_total)}</td>
            <td class="num" style="color:var(--accent-${r.resultado >= 0 ? 'green' : 'red'})">${fmtCompact(r.resultado)}</td>
            <td class="num">${fmtPct(r.pct_transf)}</td>
            <td class="num">${fmtPct(r.pct_propria)}</td>
            <td class="num">${fmtPct(r.rigidez)}</td>
            <td class="num">${fmtPct(r.cap_invest)}</td>
        </tr>`).join('');

        // Footer: totals
        const distinctMun = new Set(rows.map(r => r.cod)).size;
        const sumFields = ['rec_corrente', 'rec_capital', 'rec_total', 'desp_corrente', 'desp_capital', 'desp_total', 'resultado'];
        const avgFields = ['pct_transf', 'pct_propria', 'rigidez', 'cap_invest'];

        footerHtml = `<td>${rows.length} rec. / ${distinctMun} mun.</td><td class="num"></td>`;
        for (const f of sumFields) {
            footerHtml += `<td class="num">${fmtCompact(rows.reduce((s, r) => s + r[f], 0))}</td>`;
        }
        for (const f of avgFields) {
            const avg = rows.length ? rows.reduce((s, r) => s + r[f], 0) / rows.length : 0;
            footerHtml += `<td class="num">${fmtPct(avg)} avg</td>`;
        }
    } else {
        // Detailed
        headerHtml = `
            <th${sc('nome')} data-sort="nome">Municipality${arrow('nome')}</th>
            <th class="num${sc('ano')}" data-sort="ano">Year${arrow('ano')}</th>
            <th class="num${sc('id')}" data-sort="id">ID${arrow('id')}</th>
            <th${sc('indicador')} data-sort="indicador">Line item${arrow('indicador')}</th>
            <th class="num${sc('valor')}" data-sort="valor">Amount${arrow('valor')}</th>
        `;

        bodyHtml = rows.map(r => `<tr>
            <td>${appState.raw.municipios[r.cod]}</td>
            <td class="num">${r.ano}</td>
            <td class="num">${r.id}</td>
            <td>${TODOS_INDICADORES[r.id] || 'ID ' + r.id}</td>
            <td class="num">${fmtCompact(r.valor)}</td>
        </tr>`).join('');

        const distinctMun = new Set(rows.map(r => r.cod)).size;
        const distinctInd = new Set(rows.map(r => r.id)).size;
        const soma = rows.reduce((s, r) => s + r.valor, 0);
        footerHtml = `<td>${rows.length} rec. / ${distinctMun} mun.</td><td class="num"></td><td class="num">${distinctInd} ind.</td><td></td><td class="num">${fmtCompact(soma)}</td>`;
    }

    return `
        <div class="content">
            <div class="chart-card">
                <div class="data-toolbar">
                    <div class="data-toggle">
                        <button class="data-toggle-btn ${isRes ? 'active' : ''}" data-view="resultado">Result</button>
                        <button class="data-toggle-btn ${!isRes ? 'active' : ''}" data-view="detalhado">Detailed</button>
                    </div>
                    <input type="text" class="data-search" id="datasetSearch" placeholder="Search municipality or line item..." value="${appState.datasetSearch}">
                    <span class="data-count">${rows.length} records</span>
                </div>
                <div class="data-table-wrap">
                    <table class="data-table">
                        <thead><tr>${headerHtml}</tr></thead>
                        <tbody>${bodyHtml}</tbody>
                        <tfoot><tr>${footerHtml}</tr></tfoot>
                    </table>
                </div>
            </div>
        </div>
    `;
}

/* ═══════════════════════════════════════
   MAIN RENDER
   ═══════════════════════════════════════ */

function render() {
    destroyCharts();

    const app = document.getElementById('app');
    let html = renderHeader();
    html += renderFilters();
    html += renderKPIs();
    html += renderTabs();

    if (appState.aba === 'visao-geral') html += renderVisaoGeral();
    else if (appState.aba === 'dre') html += renderDRE();
    else if (appState.aba === 'comparativo') html += renderComparativo();
    else if (appState.aba === 'dataset') html += renderDataset();

    html += `
        <footer class="footer">
            Sources: <a href="https://servicodados.ibge.gov.br/api/docs" target="_blank">IBGE/FINBRA</a> (2013–2024) |
            <a href="https://siconfi.tesouro.gov.br/" target="_blank">SICONFI/Tesouro Nacional</a> (2025+) |
            <a href="https://github.com/Fexndev" target="_blank">GitHub</a>
        </footer>
    `;

    app.innerHTML = html;

    // Mount charts after DOM is ready
    try {
        if (appState.aba === 'visao-geral') mountVisaoGeral();
        else if (appState.aba === 'comparativo') mountComparativo();
    } catch (e) { console.error('Error mounting charts:', e); }

    bindEvents();
}

/* ═══════════════════════════════════════
   EVENTS
   ═══════════════════════════════════════ */

function bindEvents() {
    document.getElementById('themeToggle')?.addEventListener('click', () => {
        const html = document.documentElement;
        const isDark = html.getAttribute('data-theme') === 'dark';
        html.setAttribute('data-theme', isDark ? 'light' : 'dark');
        localStorage.setItem('theme', isDark ? 'light' : 'dark');
        render();
    });

    document.getElementById('filterMunicipio')?.addEventListener('change', e => {
        appState.municipio = e.target.value || null;
        render();
    });

    document.getElementById('filterAno')?.addEventListener('change', e => {
        appState.ano = parseInt(e.target.value);
        render();
    });

    document.querySelectorAll('[data-tab]').forEach(el => {
        el.addEventListener('click', () => {
            appState.aba = el.dataset.tab;
            render();
        });
    });

    // Dataset: toggle view
    document.querySelectorAll('[data-view]').forEach(el => {
        el.addEventListener('click', () => {
            appState.datasetView = el.dataset.view;
            appState.datasetSort = { col: null, dir: 'asc' };
            render();
        });
    });

    // Dataset: sort
    document.querySelectorAll('.data-table th[data-sort]').forEach(el => {
        el.addEventListener('click', () => {
            const col = el.dataset.sort;
            if (appState.datasetSort.col === col) {
                appState.datasetSort.dir = appState.datasetSort.dir === 'asc' ? 'desc' : 'asc';
            } else {
                appState.datasetSort = { col, dir: 'asc' };
            }
            render();
        });
    });

    // Dataset: search
    document.getElementById('datasetSearch')?.addEventListener('input', e => {
        appState.datasetSearch = e.target.value;
        render();
        const input = document.getElementById('datasetSearch');
        if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    });

    // Pagination for the Overview tables
    document.querySelectorAll('.table-pager-btn').forEach(el => {
        el.addEventListener('click', () => {
            const tid = el.dataset.table;
            const page = parseInt(el.dataset.page);
            if (!appState._visaoRows || !appState._visaoRows[tid]) return;

            const headMap = {
                t1: '<th class="num">Year</th><th class="num">Revenue</th><th class="num">Expenditure</th><th class="num">Result</th>',
                t2: '<th class="num">Year</th><th class="num">Result</th><th class="num">Revenue</th><th class="num">Expenditure</th>',
                t3: '<th class="num">Year</th><th class="num">%Transf.</th><th class="num">%Own</th><th class="num">Rigidity</th><th class="num">Inv.Cap.</th>',
            };

            const container = document.getElementById('paged-' + tid);
            if (container) {
                container.innerHTML = pagedTable(tid, headMap[tid], appState._visaoRows[tid], page);
                // Re-bind pagination for the new buttons
                container.querySelectorAll('.table-pager-btn').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const p2 = parseInt(btn.dataset.page);
                        container.innerHTML = pagedTable(tid, headMap[tid], appState._visaoRows[tid], p2);
                        // Recursive re-bind
                        bindPager(container, tid, headMap[tid]);
                    });
                });
            }
        });
    });
}

function bindPager(container, tid, headHtml) {
    container.querySelectorAll('.table-pager-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const page = parseInt(btn.dataset.page);
            container.innerHTML = pagedTable(tid, headHtml, appState._visaoRows[tid], page);
            bindPager(container, tid, headHtml);
        });
    });
}

/* ═══════════════════════════════════════
   INIT
   ═══════════════════════════════════════ */

async function init() {
    const saved = localStorage.getItem('theme');
    if (saved) document.documentElement.setAttribute('data-theme', saved);

    try {
        const res = await fetch('data/processed/dre_fiscal.json');
        if (!res.ok) throw new Error('Failed to load data');
        appState.raw = await res.json();

        // Set the most recent year
        appState.ano = Math.max(...appState.raw.anos);

        render();
    } catch (err) {
        console.error('Error:', err);
        document.getElementById('app').innerHTML = `<div class="loading"><p>Error loading data: ${err.message}</p></div>`;
    }
}

init();
