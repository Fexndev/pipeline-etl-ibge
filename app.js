/**
 * DRE Fiscal BR — app.js
 * Dashboard interativo de Finanças Públicas Municipais (FINBRA/IBGE).
 */

Chart.register(ChartDataLabels);

/* ═══════════════════════════════════════
   INDICADORES DA DRE
   ═══════════════════════════════════════ */

const RECEITAS_CORRENTES = {
    165603: 'Impostos, Taxas e Contrib. de Melhoria',
    165607: 'Contribuicoes',
    165608: 'Receita Patrimonial',
    165609: 'Receita Agropecuaria',
    165610: 'Receita Industrial',
    165611: 'Receita de Servicos',
    165612: 'Transferencias Correntes',
    165613: 'Outras Receitas Correntes',
};

const RECEITAS_CAPITAL = {
    165614: 'Operacoes de Credito',
    165615: 'Alienacao de Bens',
    165616: 'Amortizacao de Emprestimos',
    165617: 'Transferencias de Capital',
    165618: 'Outras Receitas de Capital',
};

/* ═══════════════════════════════════════
   STATE
   ═══════════════════════════════════════ */

const TODOS_INDICADORES = { ...RECEITAS_CORRENTES, ...RECEITAS_CAPITAL };

const appState = {
    raw: null,
    municipio: null,   // null = todas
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
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function fmtCompact(n) {
    if (n == null) return '—';
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 1e9) return sign + 'R$ ' + (abs / 1e9).toFixed(2).replace('.', ',') + ' bi';
    if (abs >= 1e6) return sign + 'R$ ' + (abs / 1e6).toFixed(0) + ' mi';
    return fmtBRL(n);
}

function fmtPct(n) {
    if (n == null) return '—';
    return n.toFixed(1).replace('.', ',') + '%';
}

function fmtVar(n) {
    if (n == null) return '—';
    const sign = n > 0 ? '+' : '';
    return sign + n.toFixed(1).replace('.', ',') + '%';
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
                <button class="theme-toggle" id="themeToggle" title="Alternar tema">🌙</button>
            </div>
        </header>
    `;
}

/* ═══════════════════════════════════════
   RENDER: FILTROS
   ═══════════════════════════════════════ */

function renderFilters() {
    const { municipios, anos } = appState.raw;

    // Ordena municípios por nome
    const sorted = Object.entries(municipios).sort((a, b) => a[1].localeCompare(b[1]));

    const munOpts = [`<option value="">Todas as Capitais</option>`]
        .concat(sorted.map(([cod, nome]) =>
            `<option value="${cod}" ${appState.municipio === cod ? 'selected' : ''}>${nome}</option>`
        )).join('');

    const anoOpts = anos.slice().reverse().map(a =>
        `<option value="${a}" ${appState.ano === a ? 'selected' : ''}>${a}</option>`
    ).join('');

    return `
        <div class="filter-bar">
            <div class="filter-group">
                <span class="filter-label">Municipio</span>
                <select class="filter-select" id="filterMunicipio">${munOpts}</select>
            </div>
            <div class="filter-group">
                <span class="filter-label">Periodo</span>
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
        // KPIs de 1 município
        const r = getResultado(cod, ano);
        const rAnt = getResultado(cod, ano - 1);
        if (!r) return '<div class="kpi-grid"><div class="kpi-card"><div class="kpi-label">Sem dados</div><div class="kpi-value">—</div></div></div>';

        const varRec = rAnt ? ((r.rec_total - rAnt.rec_total) / rAnt.rec_total * 100) : null;
        const varDesp = rAnt ? ((r.desp_total - rAnt.desp_total) / rAnt.desp_total * 100) : null;
        const sinal = r.resultado >= 0;

        return `
            <div class="kpi-grid">
                <div class="kpi-card">
                    <div class="kpi-label">Receita Total</div>
                    <div class="kpi-value">${fmtCompact(r.rec_total)}</div>
                    <div class="kpi-detail ${varClass(varRec)}">${varRec != null ? fmtVar(varRec) + ' vs ' + (ano - 1) : '—'}</div>
                    <div class="kpi-desc">Tudo que o municipio arrecadou: impostos, taxas, transferencias e outras fontes</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Despesa Empenhada</div>
                    <div class="kpi-value">${fmtCompact(r.desp_total)}</div>
                    <div class="kpi-detail ${varClass(varDesp ? -varDesp : null)}">${varDesp != null ? fmtVar(varDesp) + ' vs ' + (ano - 1) : '—'}</div>
                    <div class="kpi-desc">Tudo que o municipio comprometeu gastar: custeio da maquina + investimentos</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Resultado Orcamentario</div>
                    <div class="kpi-value" style="color: var(--accent-${sinal ? 'green' : 'red'})">${fmtCompact(r.resultado)}</div>
                    <div class="kpi-detail"><span class="kpi-badge ${sinal ? 'superavit' : 'deficit'}">${sinal ? 'Superavit' : 'Deficit'}</span></div>
                    <div class="kpi-desc">Receita - Despesa. Positivo = sobrou. Negativo = gastou mais do que arrecadou</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Dep. Transferencias</div>
                    <div class="kpi-value">${fmtPct(r.pct_transf)}</div>
                    <div class="kpi-detail">${r.pct_transf > 60 ? 'Alta dependencia' : r.pct_transf > 40 ? 'Dependencia moderada' : 'Baixa dependencia'}</div>
                    <div class="kpi-desc">Quanto da receita veio de repasses (Uniao, Estado) vs arrecadacao propria</div>
                </div>
            </div>
        `;
    } else {
        // KPIs agregados
        const all = getResultados(ano);
        if (!all.length) return '';

        const recTotal = all.reduce((s, r) => s + r.rec_total, 0);
        const despTotal = all.reduce((s, r) => s + r.desp_total, 0);
        const superavit = all.filter(r => r.resultado >= 0).length;
        const mediaTransf = all.reduce((s, r) => s + r.pct_transf, 0) / all.length;

        return `
            <div class="kpi-grid">
                <div class="kpi-card">
                    <div class="kpi-label">Receita Total (${all.length} capitais)</div>
                    <div class="kpi-value">${fmtCompact(recTotal)}</div>
                    <div class="kpi-desc">Soma de tudo que as ${all.length} capitais arrecadaram no exercicio</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Despesa Empenhada (${all.length} capitais)</div>
                    <div class="kpi-value">${fmtCompact(despTotal)}</div>
                    <div class="kpi-desc">Soma de tudo que as ${all.length} capitais comprometeram gastar</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Capitais Superavitarias</div>
                    <div class="kpi-value" style="color: var(--accent-green)">${superavit} <span style="font-size:.9rem;color:var(--text-secondary)">/ ${all.length}</span></div>
                    <div class="kpi-desc">${all.length - superavit} gastaram mais do que arrecadaram</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Media Dep. Transferencias</div>
                    <div class="kpi-value">${fmtPct(mediaTransf)}</div>
                    <div class="kpi-desc">Em media, ${fmtPct(mediaTransf)} da receita das capitais vem de repasses</div>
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
        { id: 'visao-geral', label: 'Visao Geral' },
        { id: 'dre', label: 'DRE' },
        { id: 'comparativo', label: 'Comparativo' },
        { id: 'dataset', label: 'Dataset' },
    ];

    return `<div class="tab-nav">${tabs.map(t =>
        `<button class="tab-btn ${appState.aba === t.id ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`
    ).join('')}</div>`;
}

/* ═══════════════════════════════════════
   ABA: VISAO GERAL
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
    const dados = anos.map(a => getResultado(cod, a)).filter(Boolean).reverse(); // mais recente primeiro

    // Rows para cada tabela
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

    // Guardar rows no state para paginação
    appState._visaoRows = { t1: rows1, t2: rows2, t3: rows3 };
    appState._visaoPages = { t1: 1, t2: 1, t3: 1 };

    const aviso = !appState.municipio ? '<p style="font-size:0.75rem;color:var(--text-muted);margin-bottom:16px">Selecione uma capital no filtro acima para visualizar outra cidade</p>' : '';

    return `
        <div class="content">
            ${aviso}
            <div class="chart-card">
                <div class="chart-title">Receita vs Despesa — ${nome}</div>
                <div class="visao-split">
                    <div class="chart-side"><div class="chart-container" style="height:300px"><canvas id="chartEvolucao"></canvas></div></div>
                    <div class="table-side" id="paged-t1">
                        ${pagedTable('t1', '<th class="num">Ano</th><th class="num">Receita</th><th class="num">Despesa</th><th class="num">Resultado</th>', rows1, 1)}
                    </div>
                </div>
            </div>
            <div class="chart-card">
                <div class="chart-title">Resultado Orcamentario — ${nome}</div>
                <div class="visao-split">
                    <div class="chart-side"><div class="chart-container" style="height:280px"><canvas id="chartResultado"></canvas></div></div>
                    <div class="table-side" id="paged-t2">
                        ${pagedTable('t2', '<th class="num">Ano</th><th class="num">Resultado</th><th class="num">Receita</th><th class="num">Despesa</th>', rows2, 1)}
                    </div>
                </div>
            </div>
            <div class="chart-card">
                <div class="chart-title">Indicadores Fiscais — ${nome}</div>
                <div class="visao-split">
                    <div class="chart-side"><div class="chart-container" style="height:280px"><canvas id="chartIndicadores"></canvas></div></div>
                    <div class="table-side" id="paged-t3">
                        ${pagedTable('t3', '<th class="num">Ano</th><th class="num">%Transf.</th><th class="num">%Propria</th><th class="num">Rigidez</th><th class="num">Cap.Inv.</th>', rows3, 1)}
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

    // 1) Receita vs Despesa — linhas com área
    appState.charts.push(new Chart(document.getElementById('chartEvolucao'), {
        type: 'line',
        data: {
            labels,
            datasets: [
                { label: 'Receita', data: dados.map(d => d.rec_total),
                  borderColor: green, backgroundColor: green + '12', fill: true,
                  borderWidth: 2.5, tension: 0.3, pointRadius: 3, pointBackgroundColor: green,
                  datalabels: dlBox(green, v => fmtCompact(v)) },
                { label: 'Despesa', data: dados.map(d => d.desp_total),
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

    // 2) Resultado Orçamentário — barras verticais divergentes
    appState.charts.push(new Chart(document.getElementById('chartResultado'), {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Resultado', data: dados.map(d => d.resultado),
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

    // 3) Indicadores fiscais — linhas múltiplas
    appState.charts.push(new Chart(document.getElementById('chartIndicadores'), {
        type: 'line',
        data: {
            labels,
            datasets: [
                { label: '% Transferencias', data: dados.map(d => d.pct_transf),
                  borderColor: yellow, fill: false,
                  borderWidth: 2, tension: 0.3, pointRadius: 3, pointBackgroundColor: yellow,
                  datalabels: { display: false } },
                { label: '% Receita Propria', data: dados.map(d => d.pct_propria),
                  borderColor: blue, fill: false,
                  borderWidth: 2, tension: 0.3, pointRadius: 3, pointBackgroundColor: blue,
                  datalabels: { display: false } },
                { label: 'Rigidez', data: dados.map(d => d.rigidez),
                  borderColor: red, fill: false,
                  borderWidth: 2, borderDash: [5, 3], tension: 0.3, pointRadius: 3, pointBackgroundColor: red,
                  datalabels: { display: false } },
                { label: 'Cap. Investimento', data: dados.map(d => d.cap_invest),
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
   ABA: DRE
   ═══════════════════════════════════════ */

function fmtDreVal(n) {
    if (n === 0) return '<span class="val-zero">—</span>';
    return fmtBRL(n);
}

const TIPS = {
    165603: 'ISS, IPTU, ITBI e taxas municipais — arrecadacao propria do municipio',
    165607: 'COSIP (iluminacao publica) e contribuicoes previdenciarias do servidor',
    165608: 'Rendimentos de aplicacoes financeiras, alugueis e concessoes',
    165609: 'Receita de atividades agropecuarias — rara em capitais',
    165610: 'Receita de atividades industriais — rara em capitais',
    165611: 'Receita por servicos prestados pelo municipio (taxas administrativas)',
    165612: 'FPM, cota ICMS, FUNDEB e outros repasses da Uniao e Estado',
    165613: 'Multas, juros, indenizacoes e receitas nao classificadas acima',
    165614: 'Emprestimos e financiamentos contratados pelo municipio',
    165615: 'Venda de imoveis e bens do patrimonio publico',
    165616: 'Recebimento de emprestimos concedidos a terceiros',
    165617: 'Convenios e repasses da Uniao/Estado para obras e investimentos',
    165618: 'Outras receitas de capital nao classificadas acima',
    'desp_corrente': 'Pessoal, encargos, custeio, servicos — gastos de manutencao da maquina',
    'desp_capital': 'Obras, equipamentos, investimentos — gastos que geram patrimonio',
};

function tip(id) {
    const t = TIPS[id];
    return t ? ` class="info-tip" data-tip="${t}"` : '';
}

function buildDreRows(r, det) {
    const val = (id) => { const d = det.find(x => x.id === id); return d ? d.valor : 0; };
    const sinal = r.resultado >= 0;
    const rows = [];

    // L0: RECEITAS
    rows.push(`<tr class="dre-l0"><td>Receitas</td><td></td></tr>`);

    // L1: Receitas Correntes
    rows.push(`<tr class="dre-l1"><td>Receitas Correntes</td><td>${fmtBRL(r.rec_corrente)}</td></tr>`);
    for (const [id, nome] of Object.entries(RECEITAS_CORRENTES)) {
        rows.push(`<tr class="dre-l2"><td><span${tip(+id)}>${nome}</span></td><td>${fmtDreVal(val(+id))}</td></tr>`);
    }

    // L1: Receitas de Capital
    rows.push(`<tr class="dre-l1"><td>Receitas de Capital</td><td>${fmtBRL(r.rec_capital)}</td></tr>`);
    for (const [id, nome] of Object.entries(RECEITAS_CAPITAL)) {
        rows.push(`<tr class="dre-l2"><td><span${tip(+id)}>${nome}</span></td><td>${fmtDreVal(val(+id))}</td></tr>`);
    }

    // TOTAL RECEITA
    rows.push(`<tr class="dre-total"><td>Receita Total</td><td>${fmtBRL(r.rec_total)}</td></tr>`);

    // L0: DESPESAS
    rows.push(`<tr class="dre-l0"><td>Despesas</td><td></td></tr>`);

    // L1: Despesas Empenhadas
    rows.push(`<tr class="dre-l1"><td>Despesas Empenhadas</td><td>${fmtBRL(r.desp_total)}</td></tr>`);
    rows.push(`<tr class="dre-l2"><td><span${tip('desp_corrente')}>Despesas Correntes</span></td><td>${fmtBRL(r.desp_corrente)}</td></tr>`);
    rows.push(`<tr class="dre-l2"><td><span${tip('desp_capital')}>Despesas de Capital</span></td><td>${fmtBRL(r.desp_capital)}</td></tr>`);

    // TOTAL DESPESA
    rows.push(`<tr class="dre-total"><td>Despesa Total Empenhada</td><td>${fmtBRL(r.desp_total)}</td></tr>`);

    // RESULTADO
    rows.push(`<tr class="dre-resultado ${sinal ? 'superavit' : 'deficit'}"><td>Resultado Orcamentario — ${sinal ? 'Superavit' : 'Deficit'}</td><td>${fmtBRL(r.resultado)}</td></tr>`);

    return rows.join('');
}

function renderDRE() {
    const ano = appState.ano;
    const cod = appState.municipio || '3550308'; // Default: São Paulo

    const r = getResultado(cod, ano);
    if (!r) return `<div class="content"><div class="dre-card"><p>Sem dados para ${ano}</p></div></div>`;

    const det = getDetalhado(cod, ano);
    const nomeMun = appState.raw.municipios[cod];

    return `
        <div class="content">
            <div class="dre-card">
                <div class="dre-header">
                    <h2>Demonstracao de Resultado Orcamentario</h2>
                    <p>${nomeMun} — Exercicio ${ano}</p>
                </div>
                <table class="dre-table">
                    <tbody>${buildDreRows(r, det)}</tbody>
                </table>
                <div class="dre-indicadores">
                    <div class="dre-indicador">
                        <span class="dre-indicador-label">Dep. Transferencias</span>
                        <span class="dre-indicador-value">${fmtPct(r.pct_transf)}</span>
                        <span class="dre-indicador-desc">Transferencias / Receita Total — acima de 50% = alta dependencia</span>
                    </div>
                    <div class="dre-indicador">
                        <span class="dre-indicador-label">Receita Propria</span>
                        <span class="dre-indicador-value">${fmtPct(r.pct_propria)}</span>
                        <span class="dre-indicador-desc">Capacidade de arrecadacao do municipio sem depender de repasses</span>
                    </div>
                    <div class="dre-indicador">
                        <span class="dre-indicador-label">Rigidez Orcamentaria</span>
                        <span class="dre-indicador-value">${fmtPct(r.rigidez)}</span>
                        <span class="dre-indicador-desc">Desp. Correntes / Desp. Total — quanto e gasto fixo (pessoal, custeio)</span>
                    </div>
                    <div class="dre-indicador">
                        <span class="dre-indicador-label">Cap. Investimento</span>
                        <span class="dre-indicador-value">${fmtPct(r.cap_invest)}</span>
                        <span class="dre-indicador-desc">Desp. Capital / Desp. Total — quanto sobra para obras e melhorias</span>
                    </div>
                </div>
            </div>
        </div>
    `;
}

/* ═══════════════════════════════════════
   ABA: COMPARATIVO
   ═══════════════════════════════════════ */

function renderComparativo() {
    return `
        <div class="content">
            <div class="charts-grid">
                <div class="chart-card" style="margin:0">
                    <div class="chart-title">Receita Propria vs Transferencias (${appState.ano})</div>
                    <div class="chart-container" style="height:550px"><canvas id="chartPropria"></canvas></div>
                </div>
                <div class="chart-card" style="margin:0">
                    <div class="chart-title">Rigidez Orcamentaria vs Capacidade de Investimento (${appState.ano})</div>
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

    // Receita Própria vs Transferências
    const sorted = all.slice().sort((a, b) => a.pct_propria - b.pct_propria);
    appState.charts.push(new Chart(document.getElementById('chartPropria'), {
        type: 'bar',
        data: {
            labels: sorted.map(r => appState.raw.municipios[r.cod]),
            datasets: [
                { label: 'Rec. Propria', data: sorted.map(r => r.pct_propria), backgroundColor: blue + '90', borderWidth: 0,
                  datalabels: { display: true, anchor: 'center', align: 'center', color: '#fff', font: { family: "'JetBrains Mono'", size: 9, weight: 700 }, formatter: v => v >= 10 ? fmtPct(v) : '' } },
                { label: 'Transferencias', data: sorted.map(r => r.pct_transf), backgroundColor: yellow + '90', borderWidth: 0,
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

    // Scatter: Rigidez vs Investimento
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
                x: { title: { display: true, text: 'Rigidez Orcamentaria (%)', color: textSec }, ticks: { color: textSec, callback: v => v + '%' }, grid: { color: border + '30' } },
                y: { title: { display: true, text: 'Cap. Investimento (%)', color: textSec }, ticks: { color: textSec, callback: v => v + '%' }, grid: { color: border + '30' } },
            },
        },
    }));
}

/* ═══════════════════════════════════════
   ABA: DATASET EXPLORER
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
            { key: 'nome', label: 'Municipio' },
            { key: 'ano', label: 'Ano', num: true },
            { key: 'rec_corrente', label: 'Rec. Corrente', num: true },
            { key: 'rec_capital', label: 'Rec. Capital', num: true },
            { key: 'rec_total', label: 'Rec. Total', num: true },
            { key: 'desp_corrente', label: 'Desp. Corrente', num: true },
            { key: 'desp_capital', label: 'Desp. Capital', num: true },
            { key: 'desp_total', label: 'Desp. Total', num: true },
            { key: 'resultado', label: 'Resultado', num: true },
            { key: 'pct_transf', label: '% Transf.', num: true },
            { key: 'pct_propria', label: '% Propria', num: true },
            { key: 'rigidez', label: 'Rigidez', num: true },
            { key: 'cap_invest', label: 'Cap. Invest.', num: true },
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

        // Footer: somas
        const distinctMun = new Set(rows.map(r => r.cod)).size;
        const sumFields = ['rec_corrente', 'rec_capital', 'rec_total', 'desp_corrente', 'desp_capital', 'desp_total', 'resultado'];
        const avgFields = ['pct_transf', 'pct_propria', 'rigidez', 'cap_invest'];

        footerHtml = `<td>${rows.length} reg. / ${distinctMun} mun.</td><td class="num"></td>`;
        for (const f of sumFields) {
            footerHtml += `<td class="num">${fmtCompact(rows.reduce((s, r) => s + r[f], 0))}</td>`;
        }
        for (const f of avgFields) {
            const avg = rows.length ? rows.reduce((s, r) => s + r[f], 0) / rows.length : 0;
            footerHtml += `<td class="num">${fmtPct(avg)} avg</td>`;
        }
    } else {
        // Detalhado
        headerHtml = `
            <th${sc('nome')} data-sort="nome">Municipio${arrow('nome')}</th>
            <th class="num${sc('ano')}" data-sort="ano">Ano${arrow('ano')}</th>
            <th class="num${sc('id')}" data-sort="id">ID${arrow('id')}</th>
            <th${sc('indicador')} data-sort="indicador">Indicador${arrow('indicador')}</th>
            <th class="num${sc('valor')}" data-sort="valor">Valor${arrow('valor')}</th>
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
        footerHtml = `<td>${rows.length} reg. / ${distinctMun} mun.</td><td class="num"></td><td class="num">${distinctInd} ind.</td><td></td><td class="num">${fmtCompact(soma)}</td>`;
    }

    return `
        <div class="content">
            <div class="chart-card">
                <div class="data-toolbar">
                    <div class="data-toggle">
                        <button class="data-toggle-btn ${isRes ? 'active' : ''}" data-view="resultado">Resultado</button>
                        <button class="data-toggle-btn ${!isRes ? 'active' : ''}" data-view="detalhado">Detalhado</button>
                    </div>
                    <input type="text" class="data-search" id="datasetSearch" placeholder="Buscar municipio ou indicador..." value="${appState.datasetSearch}">
                    <span class="data-count">${rows.length} registros</span>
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
   RENDER PRINCIPAL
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
            Fontes: <a href="https://servicodados.ibge.gov.br/api/docs" target="_blank">IBGE/FINBRA</a> (2013–2024) |
            <a href="https://siconfi.tesouro.gov.br/" target="_blank">SICONFI/Tesouro Nacional</a> (2025+) |
            <a href="https://github.com/Fexndev" target="_blank">GitHub</a>
        </footer>
    `;

    app.innerHTML = html;

    // Mount charts after DOM is ready
    try {
        if (appState.aba === 'visao-geral') mountVisaoGeral();
        else if (appState.aba === 'comparativo') mountComparativo();
    } catch (e) { console.error('Erro ao montar graficos:', e); }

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

    // Paginação das tabelas da Visão Geral
    document.querySelectorAll('.table-pager-btn').forEach(el => {
        el.addEventListener('click', () => {
            const tid = el.dataset.table;
            const page = parseInt(el.dataset.page);
            if (!appState._visaoRows || !appState._visaoRows[tid]) return;

            const headMap = {
                t1: '<th class="num">Ano</th><th class="num">Receita</th><th class="num">Despesa</th><th class="num">Resultado</th>',
                t2: '<th class="num">Ano</th><th class="num">Resultado</th><th class="num">Receita</th><th class="num">Despesa</th>',
                t3: '<th class="num">Ano</th><th class="num">%Transf.</th><th class="num">%Propria</th><th class="num">Rigidez</th><th class="num">Cap.Inv.</th>',
            };

            const container = document.getElementById('paged-' + tid);
            if (container) {
                container.innerHTML = pagedTable(tid, headMap[tid], appState._visaoRows[tid], page);
                // Re-bind paginação para os novos botões
                container.querySelectorAll('.table-pager-btn').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const p2 = parseInt(btn.dataset.page);
                        container.innerHTML = pagedTable(tid, headMap[tid], appState._visaoRows[tid], p2);
                        // Recursivo - re-bind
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
        if (!res.ok) throw new Error('Falha ao carregar dados');
        appState.raw = await res.json();

        // Seta ano mais recente
        appState.ano = Math.max(...appState.raw.anos);

        render();
    } catch (err) {
        console.error('Erro:', err);
        document.getElementById('app').innerHTML = `<div class="loading"><p>Erro ao carregar dados: ${err.message}</p></div>`;
    }
}

init();
