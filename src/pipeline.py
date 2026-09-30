"""
ETL pipeline orchestrator | Brazilian municipal public finances
Runs: Extraction → Transformation → Load
"""

import argparse
import logging
import sys
import time
from pathlib import Path
from typing import List, Optional

import pandas as pd

# Add the project root to the path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from src.extract import CAPITAIS, extrair_indicadores, extrair_siconfi, salvar_dados_brutos
from src.transform import calcular_resultado, gerar_dre_formatada, montar_dre, transformar_siconfi
from src.load import exportar_csv, exportar_json, salvar_sqlite

DATA_RAW = ROOT / "data" / "raw"
DATA_PROCESSED = ROOT / "data" / "processed"
LOG_DIR = ROOT / "logs"


def configurar_logging():
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = time.strftime("%Y%m%d_%H%M%S")

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s — %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
        handlers=[
            logging.StreamHandler(sys.stdout),
            logging.FileHandler(LOG_DIR / f"pipeline_{timestamp}.log", encoding="utf-8"),
        ],
    )


def executar(municipios: Optional[List[str]] = None, anos: Optional[List[str]] = None):
    """Runs the full pipeline: Extract → Transform → Load."""
    logger = logging.getLogger("pipeline")
    inicio = time.time()

    # ── EXTRACT ──────────────────────────────────────────────
    logger.info("=" * 50)
    logger.info("STEP 1/3: EXTRACTION")
    logger.info("=" * 50)

    dados_brutos = extrair_indicadores(localidades=municipios)

    if not dados_brutos:
        logger.error("No data extracted. Aborting pipeline.")
        return

    caminho_raw = salvar_dados_brutos(dados_brutos, DATA_RAW)

    # ── SICONFI (2025+) ──────────────────────────────────────
    logger.info("=" * 50)
    logger.info("STEP 1b/3: SICONFI EXTRACTION (2025+)")
    logger.info("=" * 50)

    dados_siconfi = extrair_siconfi(localidades=municipios, exercicios=[2025, 2026])

    # ── TRANSFORM ────────────────────────────────────────────
    logger.info("=" * 50)
    logger.info("STEP 2/3: TRANSFORMATION")
    logger.info("=" * 50)

    df_detalhado = montar_dre(dados_brutos)

    # Concatenate SICONFI data
    if dados_siconfi:
        df_siconfi = transformar_siconfi(dados_siconfi)
        if not df_siconfi.empty:
            df_detalhado = pd.concat([df_detalhado, df_siconfi], ignore_index=True)
            logger.info(f"SICONFI data merged: {len(df_siconfi)} additional records")

    # Filter years if specified
    if anos:
        anos_int = [int(a) for a in anos]
        df_detalhado = df_detalhado[df_detalhado["ano"].isin(anos_int)]
        logger.info(f"Filtered to years: {anos_int}")

    df_resultado = calcular_resultado(df_detalhado)

    # Show the statement for the first municipality/latest year as a preview
    if not df_resultado.empty:
        ultimo_ano = df_resultado["ano"].max()
        primeiro_cod = df_resultado["municipio_cod"].iloc[0]
        dre = gerar_dre_formatada(df_resultado, df_detalhado, primeiro_cod, ultimo_ano)
        logger.info(f"\n\n{dre}\n")

    # ── LOAD ─────────────────────────────────────────────────
    logger.info("=" * 50)
    logger.info("STEP 3/3: LOAD")
    logger.info("=" * 50)

    caminho_db = salvar_sqlite(df_detalhado, df_resultado, DATA_PROCESSED / "financas.db")
    caminho_det, caminho_res = exportar_csv(df_detalhado, df_resultado, DATA_PROCESSED)
    caminho_json = exportar_json(df_detalhado, df_resultado, DATA_PROCESSED / "dre_fiscal.json")

    # ── SUMMARY ───────────────────────────────────────────────
    duracao = time.time() - inicio
    logger.info("=" * 50)
    logger.info("PIPELINE COMPLETE")
    logger.info(f"  Municipalities: {df_resultado['municipio_cod'].nunique()}")
    logger.info(f"  Years: {sorted(df_resultado['ano'].unique().tolist())}")
    logger.info(f"  Detailed records: {len(df_detalhado)}")
    logger.info(f"  Fiscal results: {len(df_resultado)}")
    logger.info(f"  Files generated:")
    logger.info(f"    - {caminho_raw}")
    logger.info(f"    - {caminho_db}")
    logger.info(f"    - {caminho_det}")
    logger.info(f"    - {caminho_res}")
    logger.info(f"    - {caminho_json}")
    logger.info(f"  Duration: {duracao:.1f}s")
    logger.info("=" * 50)


def main():
    parser = argparse.ArgumentParser(
        description="ETL pipeline | Municipal fiscal statements (IBGE API)"
    )
    parser.add_argument(
        "--municipios",
        nargs="+",
        default=None,
        help="IBGE municipality codes (default: 27 capitals)",
    )
    parser.add_argument(
        "--anos",
        nargs="+",
        default=None,
        help="Years to filter (default: all available 2013-2024)",
    )
    args = parser.parse_args()

    configurar_logging()
    executar(municipios=args.municipios, anos=args.anos)


if __name__ == "__main__":
    main()
