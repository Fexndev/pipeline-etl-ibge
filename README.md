# Fiscal Statements BR | Brazilian Municipal Public Finance Dashboard

Interactive dashboard presenting the **budget result statement** of Brazilian state capitals, with data extracted automatically from the IBGE and National Treasury APIs.

**[Open the dashboard](https://fexndev.github.io/pipeline-etl-ibge/)**

## About the project

ETL pipeline that extracts, transforms and loads public finance data for 26 Brazilian state capitals, covering 14 years (2013-2026). The data feeds an interactive dashboard with filters, charts and the full statement structure.

### Data sources

| Source | Period | Frequency | Data |
|---|---|---|---|
| IBGE/FINBRA | 2013-2024 | Annual | Gross budget revenue and expenditure |
| SICONFI/National Treasury | 2025-2026 | Bimonthly (RREO) | Up-to-date budget execution |

### What the dashboard shows

- **Overview**: revenue, expenditure, result and indicators over time for each capital (chart + table)
- **Budget statement**: full budget result statement with an accounting hierarchy (accounts > sub-accounts > items) and explanatory tooltips
- **Comparison**: scatter plot, stacked bars and rankings across capitals
- **Dataset**: raw data explorer with sorting, search and column totals

### Calculated indicators

| Indicator | Formula | What it measures |
|---|---|---|
| Transfer dependence | Transfers / Total revenue | How much the municipality relies on federal and state transfers |
| Own revenue | (Total revenue - Transfers) / Total revenue | Ability to raise its own revenue |
| Budget rigidity | Current expenditure / Total expenditure | How much is fixed spending (staff, running costs) |
| Investment capacity | Capital expenditure / Total expenditure | How much is left for public works and improvements |

## Architecture

```
pipeline-etl-ibge/
├── index.html          # Interactive dashboard
├── styles.css          # Design system (dark/light theme)
├── app.js              # Dashboard logic (Chart.js)
├── src/
│   ├── extract.py      # IBGE + SICONFI extraction
│   ├── transform.py    # Transformation and indicator calculation
│   ├── load.py         # Load into SQLite, CSV and JSON
│   └── pipeline.py     # ETL orchestrator
├── data/
│   └── processed/
│       └── dre_fiscal.json   # Data for the dashboard
├── tests/
│   └── test_pipeline.py
└── .github/
    └── workflows/
        └── etl.yml     # Bimonthly automation
```

## How to run

### ETL pipeline

```bash
pip install -r requirements.txt
python src/pipeline.py
```

The pipeline extracts data for the 26 capitals (IBGE 2013-2024 + SICONFI 2025-2026), builds the statements and generates `data/processed/dre_fiscal.json`.

### Local dashboard

```bash
python -m http.server 8080
# Open http://localhost:8080
```

### Tests

```bash
pytest tests/ -v
```

## Stack

- **Backend:** Python (requests, pandas, sqlite3, pytest)
- **Frontend:** plain HTML/CSS/JS, Chart.js, ChartDataLabels
- **Design:** dark/light theme, Inter + JetBrains Mono, CSS variables
- **Automation:** GitHub Actions (bimonthly) + GitHub Pages
- **APIs:** IBGE (Survey 21/FINBRA) + SICONFI/National Treasury (RREO)

## Methodology

- **Revenue:** gross realised budget revenue (may include intra-budgetary items)
- **Expenditure:** committed (a firm commitment by the public manager, more conservative than settled expenditure)
- **Result:** gross revenue - committed expenditure (differs from the primary result, which excludes interest)
- **SICONFI 2026:** partial data (1st bimester, Jan-Feb)

## Glossary

- **DRE**: Demonstração de Resultado, the budget result statement
- **FINBRA**: Brazil's municipal public finance database
- **SICONFI / RREO**: the National Treasury's reporting system and its bimonthly budget execution report
