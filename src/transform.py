"""
Módulo de Transformação — Pipeline ETL Finanças Públicas Municipais
Transforma dados brutos da API IBGE em DRE Fiscal estruturada.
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
    Transforma dados brutos da API em DataFrame com estrutura de DRE.

    Returns:
        DataFrame com colunas:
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
    logger.info(f"DRE montada: {len(df)} registros, "
                f"{df['municipio_cod'].nunique()} municípios, "
                f"{df['ano'].nunique()} anos")
    return df


def calcular_resultado(df: pd.DataFrame) -> pd.DataFrame:
    """
    Calcula resultado fiscal e indicadores para cada município/ano.

    Returns:
        DataFrame com colunas:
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

        # Transferências = correntes + capital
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
    logger.info(f"Resultado fiscal calculado: {len(df_resultado)} registros")
    return df_resultado


def gerar_dre_formatada(df_resultado: pd.DataFrame,
                        df_detalhado: pd.DataFrame,
                        municipio_cod: str,
                        ano: int) -> str:
    """
    Gera DRE fiscal formatada para um município/ano específico.

    Returns:
        String com o demonstrativo formatado.
    """
    res = df_resultado[
        (df_resultado["municipio_cod"] == municipio_cod)
        & (df_resultado["ano"] == ano)
    ]

    if res.empty:
        return f"Dados não encontrados para {municipio_cod} em {ano}"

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

    sinal = "SUPERÁVIT" if r["resultado_fiscal"] >= 0 else "DÉFICIT"
    largura = 62

    linhas = [
        "=" * largura,
        f"  DRE FISCAL — {nome} ({ano})".center(largura),
        "=" * largura,
        "",
        "  RECEITAS CORRENTES",
        f"    Impostos, Taxas e Contrib.    {fmt(_val(165603))}",
        f"    Contribuições                 {fmt(_val(165607))}",
        f"    Receita Patrimonial           {fmt(_val(165608))}",
        f"    Receita Agropecuária          {fmt(_val(165609))}",
        f"    Receita Industrial            {fmt(_val(165610))}",
        f"    Receita de Serviços           {fmt(_val(165611))}",
        f"    Transferências Correntes      {fmt(_val(165612))}",
        f"    Outras Receitas Correntes     {fmt(_val(165613))}",
        f"  TOTAL RECEITAS CORRENTES        {fmt(r['receita_corrente'])}",
        "",
        "  RECEITAS DE CAPITAL",
        f"    Operações de Crédito          {fmt(_val(165614))}",
        f"    Alienação de Bens             {fmt(_val(165615))}",
        f"    Amortização de Empréstimos    {fmt(_val(165616))}",
        f"    Transferências de Capital     {fmt(_val(165617))}",
        f"    Outras Receitas de Capital    {fmt(_val(165618))}",
        f"  TOTAL RECEITAS DE CAPITAL       {fmt(r['receita_capital'])}",
        "",
        "-" * largura,
        f"  RECEITA TOTAL                   {fmt(r['receita_total'])}",
        "-" * largura,
        "",
        "  DESPESAS LIQUIDADAS",
        f"    Despesas Correntes            {fmt(r['despesa_corrente'])}",
        f"    Despesas de Capital           {fmt(r['despesa_capital'])}",
        "",
        "-" * largura,
        f"  DESPESA TOTAL                   {fmt(r['despesa_total'])}",
        "-" * largura,
        "",
        "=" * largura,
        f"  {sinal}                         {fmt(r['resultado_fiscal'])}",
        "=" * largura,
        "",
        "  INDICADORES",
        f"    Dependência de Transferências:  {r['pct_transferencias']:.1f}%",
        f"    Receita Própria:                {r['pct_receita_propria']:.1f}%",
        f"    Rigidez Orçamentária:           {r['rigidez_orcamentaria']:.1f}%",
        f"    Capacidade de Investimento:     {r['capacidade_investimento']:.1f}%",
        "=" * largura,
    ]

    return "\n".join(linhas)


def transformar_siconfi(dados_siconfi: list) -> pd.DataFrame:
    """
    Transforma dados do SICONFI para o mesmo formato do montar_dre().
    Cada item em dados_siconfi tem: localidade, nome, ano, indicadores (dict id→valor).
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
        logger.info(f"SICONFI transformado: {len(df)} registros, "
                    f"{df['municipio_cod'].nunique()} municípios, "
                    f"{df['ano'].nunique()} anos")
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
