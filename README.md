# DRE Fiscal BR — Dashboard de Financas Publicas Municipais

Dashboard interativo que apresenta a **Demonstracao de Resultado Orcamentario** das capitais brasileiras, com dados extraidos automaticamente das APIs do IBGE e Tesouro Nacional.

**[Acesse o dashboard](https://fexndev.github.io/pipeline-etl-ibge/)**

## Sobre o projeto

Pipeline ETL que extrai, transforma e carrega dados de financas publicas de 26 capitais brasileiras, cobrindo 14 anos (2013-2026). Os dados alimentam um dashboard interativo com filtros, graficos e a estrutura completa de DRE.

### Fontes de dados

| Fonte | Periodo | Frequencia | Dados |
|---|---|---|---|
| IBGE/FINBRA | 2013-2024 | Anual | Receitas e despesas orcamentarias brutas |
| SICONFI/Tesouro Nacional | 2025-2026 | Bimestral (RREO) | Execucao orcamentaria atualizada |

### O que o dashboard mostra

- **Visao Geral** — Evolucao temporal de receitas, despesas, resultado e indicadores por capital (grafico + tabela)
- **DRE** — Demonstracao de Resultado Orcamentario completa com hierarquia contabil (Contas > Subcontas > Itens) e tooltips explicativos
- **Comparativo** — Scatter, barras empilhadas e rankings entre capitais
- **Dataset** — Explorador de dados brutos com ordenacao, busca e soma de colunas

### Indicadores calculados

| Indicador | Formula | O que mede |
|---|---|---|
| Dep. Transferencias | Transferencias / Receita Total | Quanto o municipio depende de repasses (Uniao, Estado) |
| Receita Propria | (Receita Total - Transferencias) / Receita Total | Capacidade de arrecadacao propria |
| Rigidez Orcamentaria | Desp. Correntes / Despesa Total | Quanto e gasto fixo (pessoal, custeio) |
| Cap. Investimento | Desp. Capital / Despesa Total | Quanto sobra para obras e melhorias |

## Arquitetura

```
pipeline-etl-ibge/
├── index.html          # Dashboard interativo
├── styles.css          # Design system (dark/light theme)
├── app.js              # Logica do dashboard (Chart.js)
├── src/
│   ├── extract.py      # Extracao IBGE + SICONFI
│   ├── transform.py    # Transformacao e calculo de indicadores
│   ├── load.py         # Carga em SQLite, CSV e JSON
│   └── pipeline.py     # Orquestrador ETL
├── data/
│   └── processed/
│       └── dre_fiscal.json   # Dados para o dashboard
├── tests/
│   └── test_pipeline.py
└── .github/
    └── workflows/
        └── etl.yml     # Automacao bimestral
```

## Como executar

### Pipeline ETL

```bash
pip install -r requirements.txt
python src/pipeline.py
```

O pipeline extrai dados das 26 capitais (IBGE 2013-2024 + SICONFI 2025-2026), calcula a DRE e gera `data/processed/dre_fiscal.json`.

### Dashboard local

```bash
python -m http.server 8080
# Abrir http://localhost:8080
```

### Testes

```bash
pytest tests/ -v
```

## Stack

- **Backend:** Python (requests, pandas, sqlite3, pytest)
- **Frontend:** HTML/CSS/JS puro, Chart.js, ChartDataLabels
- **Design:** Dark/light theme, Inter + JetBrains Mono, CSS variables
- **Automacao:** GitHub Actions (bimestral) + GitHub Pages
- **APIs:** IBGE (Pesquisa 21/FINBRA) + SICONFI/Tesouro Nacional (RREO)

## Metodologia

- **Receitas:** Orcamentarias brutas realizadas (podem incluir intraorcamentarias)
- **Despesas:** Empenhadas (compromisso firmado pelo gestor — mais conservador que liquidadas)
- **Resultado:** Receita Bruta - Despesa Empenhada (difere do resultado primario que exclui juros)
- **SICONFI 2026:** Dados parciais (1o bimestre jan-fev)
