"""
Load module | ETL pipeline for Brazilian municipal public finances
Saves processed data to SQLite, CSV and JSON.
"""

import json
import logging
import sqlite3
from pathlib import Path
from typing import Tuple, Union

import pandas as pd

logger = logging.getLogger(__name__)


def salvar_sqlite(df_detalhado: pd.DataFrame,
                  df_resultado: pd.DataFrame,
                  caminho_db: Union[str, Path]) -> Path:
    """
    Saves DataFrames to a SQLite database.

    Tables created:
    - dre_detalhado: every line item per municipality/year
    - dre_resultado: consolidated fiscal result per municipality/year
    """
    caminho_db = Path(caminho_db)
    caminho_db.parent.mkdir(parents=True, exist_ok=True)

    with sqlite3.connect(caminho_db) as conn:
        df_detalhado.to_sql("dre_detalhado", conn, if_exists="replace", index=False)
        df_resultado.to_sql("dre_resultado", conn, if_exists="replace", index=False)

        # Create indexes for fast queries
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_det_mun_ano "
            "ON dre_detalhado(municipio_cod, ano)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_res_mun_ano "
            "ON dre_resultado(municipio_cod, ano)"
        )

    logger.info(f"SQLite saved to {caminho_db} "
                f"({len(df_detalhado)} detailed records, "
                f"{len(df_resultado)} results)")
    return caminho_db


def exportar_csv(df_detalhado: pd.DataFrame,
                 df_resultado: pd.DataFrame,
                 diretorio: Union[str, Path]) -> Tuple[Path, Path]:
    """
    Exports DataFrames to CSV.

    Returns:
        Tuple with the file paths (detailed, result).
    """
    diretorio = Path(diretorio)
    diretorio.mkdir(parents=True, exist_ok=True)

    caminho_det = diretorio / "dre_detalhado.csv"
    caminho_res = diretorio / "dre_resultado.csv"

    df_detalhado.to_csv(caminho_det, index=False, encoding="utf-8-sig")
    df_resultado.to_csv(caminho_res, index=False, encoding="utf-8-sig")

    logger.info(f"CSVs exported to {diretorio}")
    return caminho_det, caminho_res


def exportar_json(df_detalhado: pd.DataFrame,
                  df_resultado: pd.DataFrame,
                  caminho: Union[str, Path]) -> Path:
    """
    Exports data as JSON optimised for the frontend dashboard.
    """
    caminho = Path(caminho)
    caminho.parent.mkdir(parents=True, exist_ok=True)

    # Unique municipalities
    municipios = {}
    for _, row in df_resultado.drop_duplicates("municipio_cod").iterrows():
        municipios[row["municipio_cod"]] = row["municipio_nome"]

    # Available years
    anos = sorted(df_resultado["ano"].unique().tolist())

    # Compact detailed data
    detalhado = []
    for _, row in df_detalhado.iterrows():
        detalhado.append({
            "cod": row["municipio_cod"],
            "ano": int(row["ano"]),
            "id": int(row["indicador_id"]),
            "valor": round(row["valor"], 2),
        })

    # Compact result data
    resultado = []
    for _, row in df_resultado.iterrows():
        resultado.append({
            "cod": row["municipio_cod"],
            "ano": int(row["ano"]),
            "rec_corrente": round(row["receita_corrente"], 2),
            "rec_capital": round(row["receita_capital"], 2),
            "rec_total": round(row["receita_total"], 2),
            "desp_corrente": round(row["despesa_corrente"], 2),
            "desp_capital": round(row["despesa_capital"], 2),
            "desp_total": round(row["despesa_total"], 2),
            "resultado": round(row["resultado_fiscal"], 2),
            "pct_transf": round(row["pct_transferencias"], 1),
            "pct_propria": round(row["pct_receita_propria"], 1),
            "rigidez": round(row["rigidez_orcamentaria"], 1),
            "cap_invest": round(row["capacidade_investimento"], 1),
        })

    data = {
        "municipios": municipios,
        "anos": anos,
        "detalhado": detalhado,
        "resultado": resultado,
    }

    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)

    logger.info(f"JSON exported to {caminho} ({len(resultado)} results)")
    return caminho
