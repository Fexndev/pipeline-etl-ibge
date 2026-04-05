"""
Orquestrador do Pipeline ETL — Finanças Públicas Municipais
Executa: Extração → Transformação → Carga
"""

import argparse
import logging
import sys
import time
from pathlib import Path
from typing import List, Optional

import pandas as pd

# Adiciona raiz do projeto ao path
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
    """Executa o pipeline completo: Extract → Transform → Load."""
    logger = logging.getLogger("pipeline")
    inicio = time.time()

    # ── EXTRACT ──────────────────────────────────────────────
    logger.info("=" * 50)
    logger.info("ETAPA 1/3: EXTRAÇÃO")
    logger.info("=" * 50)

    dados_brutos = extrair_indicadores(localidades=municipios)

    if not dados_brutos:
        logger.error("Nenhum dado extraído. Abortando pipeline.")
        return

    caminho_raw = salvar_dados_brutos(dados_brutos, DATA_RAW)

    # ── SICONFI (2025+) ──────────────────────────────────────
    logger.info("=" * 50)
    logger.info("ETAPA 1b/3: EXTRAÇÃO SICONFI (2025+)")
    logger.info("=" * 50)

    dados_siconfi = extrair_siconfi(localidades=municipios, exercicios=[2025, 2026])

    # ── TRANSFORM ────────────────────────────────────────────
    logger.info("=" * 50)
    logger.info("ETAPA 2/3: TRANSFORMAÇÃO")
    logger.info("=" * 50)

    df_detalhado = montar_dre(dados_brutos)

    # Concatena dados SICONFI
    if dados_siconfi:
        df_siconfi = transformar_siconfi(dados_siconfi)
        if not df_siconfi.empty:
            df_detalhado = pd.concat([df_detalhado, df_siconfi], ignore_index=True)
            logger.info(f"Dados SICONFI integrados: {len(df_siconfi)} registros adicionais")

    # Filtra anos se especificado
    if anos:
        anos_int = [int(a) for a in anos]
        df_detalhado = df_detalhado[df_detalhado["ano"].isin(anos_int)]
        logger.info(f"Filtrado para anos: {anos_int}")

    df_resultado = calcular_resultado(df_detalhado)

    # Exibe DRE do primeiro município/ano mais recente como preview
    if not df_resultado.empty:
        ultimo_ano = df_resultado["ano"].max()
        primeiro_cod = df_resultado["municipio_cod"].iloc[0]
        dre = gerar_dre_formatada(df_resultado, df_detalhado, primeiro_cod, ultimo_ano)
        logger.info(f"\n\n{dre}\n")

    # ── LOAD ─────────────────────────────────────────────────
    logger.info("=" * 50)
    logger.info("ETAPA 3/3: CARGA")
    logger.info("=" * 50)

    caminho_db = salvar_sqlite(df_detalhado, df_resultado, DATA_PROCESSED / "financas.db")
    caminho_det, caminho_res = exportar_csv(df_detalhado, df_resultado, DATA_PROCESSED)
    caminho_json = exportar_json(df_detalhado, df_resultado, DATA_PROCESSED / "dre_fiscal.json")

    # ── RESUMO ───────────────────────────────────────────────
    duracao = time.time() - inicio
    logger.info("=" * 50)
    logger.info("PIPELINE CONCLUÍDO")
    logger.info(f"  Municípios: {df_resultado['municipio_cod'].nunique()}")
    logger.info(f"  Anos: {sorted(df_resultado['ano'].unique().tolist())}")
    logger.info(f"  Registros detalhados: {len(df_detalhado)}")
    logger.info(f"  Resultados fiscais: {len(df_resultado)}")
    logger.info(f"  Arquivos gerados:")
    logger.info(f"    - {caminho_raw}")
    logger.info(f"    - {caminho_db}")
    logger.info(f"    - {caminho_det}")
    logger.info(f"    - {caminho_res}")
    logger.info(f"    - {caminho_json}")
    logger.info(f"  Duração: {duracao:.1f}s")
    logger.info("=" * 50)


def main():
    parser = argparse.ArgumentParser(
        description="Pipeline ETL — DRE Fiscal Municipal (API IBGE)"
    )
    parser.add_argument(
        "--municipios",
        nargs="+",
        default=None,
        help="Códigos IBGE dos municípios (default: 27 capitais)",
    )
    parser.add_argument(
        "--anos",
        nargs="+",
        default=None,
        help="Anos para filtrar (default: todos disponíveis 2013-2024)",
    )
    args = parser.parse_args()

    configurar_logging()
    executar(municipios=args.municipios, anos=args.anos)


if __name__ == "__main__":
    main()
