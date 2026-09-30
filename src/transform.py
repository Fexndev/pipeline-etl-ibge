"""
Transformation module | ETL pipeline for Brazilian municipal public finances
Turns raw IBGE API data into a structured fiscal statement.
"""

import logging
from typing import Optional

import pandas as pd

from src.extract import (
    CAPITAIS,
    DESPESAS,
    RECEITAS_CAPITAL,
    RECEITAS_CORRENTES,
    TODOS_INDICADORES,
    TOTAIS,
)

logger = logging.getLogger(__name__)


def montar_dre(dados_brutos: list[dict]) -> pd.DataFrame:
    """
    Turns raw API data into a DataFrame with a statement structure.

    Returns:
        DataFrame with columns:
        municipio_cod, municipio_nome, ano, indicador_id, indicador_nome,
        classificacao (receita_corrente, receita_capital, despesa, total), valor
    """
    registros = []

    for municipio_data in dados_brutos:
        cod = municipio_data["localidade"]
        nome = municipio_data["nome"]

        for indicador in municipio_data["dados"]:
            indicador_id = indicador["id"]
            indicador_nome = TODOS_INDICADORES.get(indicador_id, f"ID_{indicador_id}")
            classificacao = _classificar_indicador(indicador_id)

            for resultado in indicador.get("res", []):
                valores_por_ano = resultado.get("res", {})

                for ano, valor_str in valores_por_ano.items():
                    valor = _converter_valor(valor_str)
                    if valor is not None:
                        registros.append({
                            "municipio_cod": cod,
                            "municipio_nome": nome,
                            "ano": int(ano),
                            "indicador_id": indicador_id,
                            "indicador_nome": indicador_nome,
                            "classificacao": classificacao,
                            "valor": valor,
                        })

    df = pd.DataFrame(registros)
    logger.info(f"Statement built: {len(df)} records, "
                f"{df['municipio_cod'].nunique()} municipalities, "
                f"{df['ano'].nunique()} years")
    return df


def calcular_resultado(df: pd.DataFrame) -> pd.DataFrame:
    """
    Calculates the fiscal result and indicators for each municipality/year.

    Returns:
        DataFrame with columns:
        municipio_cod, municipio_nome, ano,
        receita_corrente, receita_capital, receita_total,
        despesa_corrente, despesa_capital, despesa_total,
        resultado_fiscal, pct_transferencias, pct_receita_propria,
        rigidez_orcamentaria, capacidade_investimento
    """
    resultados = []

    for (cod, nome, ano), grupo in df.groupby(
        ["municipio_cod", "municipio_nome", "ano"]
    ):
        rec_corrente = _soma_por_ids(grupo, RECEITAS_CORRENTES.keys())
        rec_capital = _soma_por_ids(grupo, RECEITAS_CAPITAL.keys())
        rec_total = rec_corrente + rec_capital

        desp_corrente = _soma_por_ids(grupo, [28136])
        desp_capital = _soma_por_ids(grupo, [28135])
        desp_total = desp_corrente + desp_capital

        # Transfers = current + capital
        transferencias = _soma_por_ids(grupo, [165612, 165617])

        resultado_fiscal = rec_total - desp_total

        resultados.append({
            "municipio_cod": cod,
            "municipio_nome": nome,
            "ano": ano,
            "receita_corrente": rec_corrente,
            "receita_capital": rec_capital,
            "receita_total": rec_total,
            "despesa_corrente": desp_corrente,
            "despesa_capital": desp_capital,
            "despesa_total": desp_total,
            "resultado_fiscal": resultado_fiscal,
            "pct_transferencias": (transferencias / rec_total * 100) if rec_total else 0,
            "pct_receita_propria": ((rec_total - transferencias) / rec_total * 100) if rec_total else 0,
            "rigidez_orcamentaria": (desp_corrente / desp_total * 100) if desp_total else 0,
            "capacidade_investimento": (desp_capital / desp_total * 100) if desp_total else 0,
        })

    df_resultado = pd.DataFrame(resultados)
    logger.info(f"Fiscal result calculated: {len(df_resultado)} records")
    return df_resultado


def gerar_dre_formatada(df_resultado: pd.DataFrame,
                        df_detalhado: pd.DataFrame,
                        municipio_cod: str,
                        ano: int) -> str:
    """
    Builds a formatted fiscal statement for a specific municipality/year.

    Returns:
        String with the formatted statement.
    """
    res = df_resultado[
        (df_resultado["municipio_cod"] == municipio_cod)
        & (df_resultado["ano"] == ano)
    ]

    if res.empty:
        return f"No data found for {municipio_cod} in {ano}"

    r = res.iloc[0]
    nome = r["municipio_nome"]

    det = df_detalhado[
        (df_detalhado["municipio_cod"] == municipio_cod)
        & (df_detalhado["ano"] == ano)
    ]

    def _val(indicador_id):
        linha = det[det["indicador_id"] == indicador_id]
        return linha["valor"].sum() if not linha.empty else 0

    def fmt(valor):
        return f"R$ {valor:>18,.2f}"

    sinal = "SURPLUS" if r["resultado_fiscal"] >= 0 else "DEFICIT"
    largura = 62

    linhas = [
        "=" * largura,
        f"  FISCAL STATEMENT | {nome} ({ano})".center(largura),
        "=" * largura,
        "",
        "  CURRENT REVENUE",
        f"    Taxes, Fees and Levies        {fmt(_val(165603))}",
        f"    Contributions                 {fmt(_val(165607))}",
        f"    Property Income               {fmt(_val(165608))}",
        f"    Agricultural Revenue          {fmt(_val(165609))}",
        f"    Industrial Revenue            {fmt(_val(165610))}",
        f"    Service Revenue               {fmt(_val(165611))}",
        f"    Current Transfers             {fmt(_val(165612))}",
        f"    Other Current Revenue         {fmt(_val(165613))}",
        f"  TOTAL CURRENT REVENUE           {fmt(r['receita_corrente'])}",
        "",
        "  CAPITAL REVENUE",
        f"    Credit Operations             {fmt(_val(165614))}",
        f"    Asset Sales                   {fmt(_val(165615))}",
        f"    Loan Repayments Received      {fmt(_val(165616))}",
        f"    Capital Transfers             {fmt(_val(165617))}",
        f"    Other Capital Revenue         {fmt(_val(165618))}",
        f"  TOTAL CAPITAL REVENUE           {fmt(r['receita_capital'])}",
        "",
        "-" * largura,
        f"  TOTAL REVENUE                   {fmt(r['receita_total'])}",
        "-" * largura,
        "",
        "  EXPENDITURE",
        f"    Current Expenditure           {fmt(r['despesa_corrente'])}",
        f"    Capital Expenditure           {fmt(r['despesa_capital'])}",
        "",
        "-" * largura,
        f"  TOTAL EXPENDITURE               {fmt(r['despesa_total'])}",
        "-" * largura,
        "",
        "=" * largura,
        f"  {sinal}                         {fmt(r['resultado_fiscal'])}",
        "=" * largura,
        "",
        "  INDICATORS",
        f"    Transfer Dependence:            {r['pct_transferencias']:.1f}%",
        f"    Own Revenue:                    {r['pct_receita_propria']:.1f}%",
        f"    Budget Rigidity:                {r['rigidez_orcamentaria']:.1f}%",
        f"    Investment Capacity:            {r['capacidade_investimento']:.1f}%",
        "=" * largura,
    ]

    return "\n".join(linhas)


def transformar_siconfi(dados_siconfi: list) -> pd.DataFrame:
    """
    Converts SICONFI data to the same format as montar_dre().
    Each item in dados_siconfi has: localidade, nome, ano, indicadores (dict id→value).
    """
    registros = []

    for item in dados_siconfi:
        cod = item["localidade"]
        nome = item["nome"]
        ano = item["ano"]

        for indicador_id, valor in item["indicadores"].items():
            indicador_nome = TODOS_INDICADORES.get(indicador_id, f"ID_{indicador_id}")
            classificacao = _classificar_indicador(indicador_id)

            registros.append({
                "municipio_cod": cod,
                "municipio_nome": nome,
                "ano": ano,
                "indicador_id": indicador_id,
                "indicador_nome": indicador_nome,
                "classificacao": classificacao,
                "valor": valor,
            })

    df = pd.DataFrame(registros)
    if not df.empty:
        logger.info(f"SICONFI transformed: {len(df)} records, "
                    f"{df['municipio_cod'].nunique()} municipalities, "
                    f"{df['ano'].nunique()} years")
    return df


def _classificar_indicador(indicador_id: int) -> str:
    if indicador_id in RECEITAS_CORRENTES:
        return "receita_corrente"
    elif indicador_id in RECEITAS_CAPITAL:
        return "receita_capital"
    elif indicador_id in DESPESAS:
        return "despesa"
    elif indicador_id in TOTAIS:
        return "total"
    return "desconhecido"


def _converter_valor(valor_str: Optional[str]) -> Optional[float]:
    if valor_str is None or valor_str in ("", "-", "..."):
        return None
    try:
        return float(valor_str)
    except (ValueError, TypeError):
        return None


def _soma_por_ids(grupo: pd.DataFrame, ids) -> float:
    mask = grupo["indicador_id"].isin(ids)
    return grupo.loc[mask, "valor"].sum()
