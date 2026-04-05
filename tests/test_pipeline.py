"""Testes do Pipeline ETL — Finanças Públicas Municipais."""

import sqlite3
import tempfile
from pathlib import Path
from unittest.mock import patch

import pandas as pd
import pytest

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.extract import TODOS_INDICADORES, _fazer_requisicao
from src.transform import (
    _converter_valor,
    calcular_resultado,
    gerar_dre_formatada,
    montar_dre,
)
from src.load import exportar_csv, salvar_sqlite


# ── Fixtures ─────────────────────────────────────────────────

DADOS_BRUTOS_MOCK = [
    {
        "localidade": "3550308",
        "nome": "São Paulo",
        "dados": [
            {
                "id": 165603,
                "res": [{"localidade": "3550308", "res": {"2024": "50000000000.00"}}],
            },
            {
                "id": 165607,
                "res": [{"localidade": "3550308", "res": {"2024": "3000000000.00"}}],
            },
            {
                "id": 165608,
                "res": [{"localidade": "3550308", "res": {"2024": "2000000000.00"}}],
            },
            {
                "id": 165609,
                "res": [{"localidade": "3550308", "res": {"2024": "0"}}],
            },
            {
                "id": 165610,
                "res": [{"localidade": "3550308", "res": {"2024": "0"}}],
            },
            {
                "id": 165611,
                "res": [{"localidade": "3550308", "res": {"2024": "100000000.00"}}],
            },
            {
                "id": 165612,
                "res": [{"localidade": "3550308", "res": {"2024": "20000000000.00"}}],
            },
            {
                "id": 165613,
                "res": [{"localidade": "3550308", "res": {"2024": "1000000000.00"}}],
            },
            {
                "id": 165614,
                "res": [{"localidade": "3550308", "res": {"2024": "500000000.00"}}],
            },
            {
                "id": 165615,
                "res": [{"localidade": "3550308", "res": {"2024": "10000000.00"}}],
            },
            {
                "id": 165616,
                "res": [{"localidade": "3550308", "res": {"2024": "5000000.00"}}],
            },
            {
                "id": 165617,
                "res": [{"localidade": "3550308", "res": {"2024": "2000000000.00"}}],
            },
            {
                "id": 165618,
                "res": [{"localidade": "3550308", "res": {"2024": "100000000.00"}}],
            },
            {
                "id": 28136,
                "res": [{"localidade": "3550308", "res": {"2024": "70000000000.00"}}],
            },
            {
                "id": 28135,
                "res": [{"localidade": "3550308", "res": {"2024": "8000000000.00"}}],
            },
            {
                "id": 28144,
                "res": [{"localidade": "3550308", "res": {"2024": "76100000000.00"}}],
            },
            {
                "id": 28142,
                "res": [{"localidade": "3550308", "res": {"2024": "2615000000.00"}}],
            },
            {
                "id": 28141,
                "res": [{"localidade": "3550308", "res": {"2024": "78715000000.00"}}],
            },
            {
                "id": 29749,
                "res": [{"localidade": "3550308", "res": {"2024": "78000000000.00"}}],
            },
        ],
    }
]


# ── Testes de Extração ───────────────────────────────────────

class TestExtracao:
    def test_fazer_requisicao_sucesso(self):
        """Testa requisição com mock de sucesso."""
        mock_response = [{"id": 1, "res": []}]

        with patch("src.extract.requests.get") as mock_get:
            mock_get.return_value.status_code = 200
            mock_get.return_value.json.return_value = mock_response
            mock_get.return_value.raise_for_status.return_value = None

            resultado = _fazer_requisicao("https://fake-url.com")
            assert resultado == mock_response

    def test_fazer_requisicao_falha(self):
        """Testa que retorna None após esgotar retries."""
        with patch("src.extract.requests.get") as mock_get:
            mock_get.side_effect = Exception("Erro de conexão")

            resultado = _fazer_requisicao("https://fake-url.com", max_retries=1)
            assert resultado is None


# ── Testes de Transformação ──────────────────────────────────

class TestTransformacao:
    def test_converter_valor_valido(self):
        assert _converter_valor("1234567.89") == 1234567.89

    def test_converter_valor_nulo(self):
        assert _converter_valor(None) is None
        assert _converter_valor("") is None
        assert _converter_valor("-") is None
        assert _converter_valor("...") is None

    def test_montar_dre(self):
        df = montar_dre(DADOS_BRUTOS_MOCK)
        assert not df.empty
        assert "municipio_cod" in df.columns
        assert "valor" in df.columns
        assert df["municipio_cod"].unique().tolist() == ["3550308"]
        assert df["ano"].unique().tolist() == [2024]

    def test_calcular_resultado(self):
        df = montar_dre(DADOS_BRUTOS_MOCK)
        resultado = calcular_resultado(df)

        assert len(resultado) == 1
        r = resultado.iloc[0]

        # Receita corrente = soma dos indicadores de receita corrente
        assert r["receita_corrente"] == 76_100_000_000.00
        # Receita capital
        assert r["receita_capital"] == 2_615_000_000.00
        # Receita total
        assert r["receita_total"] == 78_715_000_000.00
        # Despesas
        assert r["despesa_corrente"] == 70_000_000_000.00
        assert r["despesa_capital"] == 8_000_000_000.00
        # Resultado fiscal = receita - despesa
        assert r["resultado_fiscal"] == 78_715_000_000.00 - 78_000_000_000.00

    def test_gerar_dre_formatada(self):
        df = montar_dre(DADOS_BRUTOS_MOCK)
        resultado = calcular_resultado(df)
        dre = gerar_dre_formatada(resultado, df, "3550308", 2024)

        assert "São Paulo" in dre
        assert "2024" in dre
        assert "RECEITAS CORRENTES" in dre
        assert "DESPESAS LIQUIDADAS" in dre

    def test_gerar_dre_municipio_inexistente(self):
        df = montar_dre(DADOS_BRUTOS_MOCK)
        resultado = calcular_resultado(df)
        dre = gerar_dre_formatada(resultado, df, "0000000", 2024)

        assert "não encontrados" in dre.lower()


# ── Testes de Carga ──────────────────────────────────────────

class TestCarga:
    def test_salvar_sqlite(self):
        df = montar_dre(DADOS_BRUTOS_MOCK)
        resultado = calcular_resultado(df)

        with tempfile.TemporaryDirectory() as tmpdir:
            caminho = Path(tmpdir) / "test.db"
            salvar_sqlite(df, resultado, caminho)

            assert caminho.exists()

            with sqlite3.connect(caminho) as conn:
                tabelas = pd.read_sql(
                    "SELECT name FROM sqlite_master WHERE type='table'", conn
                )
                assert "dre_detalhado" in tabelas["name"].values
                assert "dre_resultado" in tabelas["name"].values

                det = pd.read_sql("SELECT COUNT(*) as n FROM dre_detalhado", conn)
                assert det["n"].iloc[0] > 0

    def test_exportar_csv(self):
        df = montar_dre(DADOS_BRUTOS_MOCK)
        resultado = calcular_resultado(df)

        with tempfile.TemporaryDirectory() as tmpdir:
            caminho_det, caminho_res = exportar_csv(df, resultado, tmpdir)

            assert caminho_det.exists()
            assert caminho_res.exists()

            df_lido = pd.read_csv(caminho_res)
            assert len(df_lido) == 1
            assert "resultado_fiscal" in df_lido.columns
