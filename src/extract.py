"""
Módulo de Extração — Pipeline ETL Finanças Públicas Municipais
Extrai dados da API do IBGE (Pesquisa 21 - Finanças Públicas)
"""

import json
import logging
import time
from pathlib import Path
from typing import Dict, List, Optional

import requests

logger = logging.getLogger(__name__)

BASE_URL = "https://servicodados.ibge.gov.br/api/v1/pesquisas/21/indicadores"

# Indicadores de Receita
RECEITAS_CORRENTES = {
    165603: "Impostos, Taxas e Contrib. de Melhoria",
    165607: "Contribuições",
    165608: "Receita Patrimonial",
    165609: "Receita Agropecuária",
    165610: "Receita Industrial",
    165611: "Receita de Serviços",
    165612: "Transferências Correntes",
    165613: "Outras Receitas Correntes",
}

RECEITAS_CAPITAL = {
    165614: "Operações de Crédito",
    165615: "Alienação de Bens",
    165616: "Amortização de Empréstimos",
    165617: "Transferências de Capital",
    165618: "Outras Receitas de Capital",
}

# Indicadores de Despesa (Empenhadas — compromisso firmado, mais conservador)
DESPESAS = {
    28136: "Despesas Correntes Empenhadas",
    28135: "Despesas de Capital Empenhadas",
}

# Totais (para validação)
TOTAIS = {
    28144: "Total Receitas Correntes",
    28142: "Total Receitas de Capital",
    28141: "Receita Total",
    29749: "Despesa Total Empenhada",
}

TODOS_INDICADORES = {**RECEITAS_CORRENTES, **RECEITAS_CAPITAL, **DESPESAS, **TOTAIS}

# Capitais brasileiras (código IBGE 7 dígitos)
CAPITAIS = {
    "1100205": "Porto Velho",
    "1200401": "Rio Branco",
    "1302603": "Manaus",
    "1400100": "Boa Vista",
    "1501402": "Belém",
    "1600303": "Macapá",
    "1721000": "Palmas",
    "2111300": "São Luís",
    "2211001": "Teresina",
    "2304400": "Fortaleza",
    "2408102": "Natal",
    "2507507": "João Pessoa",
    "2611606": "Recife",
    "2704302": "Maceió",
    "2800308": "Aracaju",
    "2927408": "Salvador",
    "3106200": "Belo Horizonte",
    "3205309": "Vitória",
    "3304557": "Rio de Janeiro",
    "3550308": "São Paulo",
    "4106902": "Curitiba",
    "4205407": "Florianópolis",
    "4314902": "Porto Alegre",
    "5002704": "Campo Grande",
    "5103403": "Cuiabá",
    "5208707": "Goiânia",
    "5300108": "Brasília",
}


def extrair_indicadores(localidades: Optional[List[str]] = None,
                        periodos: Optional[List[str]] = None,
                        max_retries: int = 3) -> List[dict]:
    """
    Extrai indicadores de finanças públicas da API do IBGE.

    Args:
        localidades: Lista de códigos IBGE (7 dígitos). Default: todas as capitais.
        periodos: Lista de anos (ex: ["2023", "2024"]). Default: todos disponíveis.
        max_retries: Número máximo de tentativas por requisição.

    Returns:
        Lista de dicts com dados brutos da API.
    """
    if localidades is None:
        localidades = list(CAPITAIS.keys())

    ids_indicadores = "|".join(str(i) for i in TODOS_INDICADORES.keys())
    todos_dados = []

    for localidade in localidades:
        nome = CAPITAIS.get(localidade, localidade)
        logger.info(f"Extraindo dados de {nome} ({localidade})...")

        url = f"{BASE_URL}/{ids_indicadores}/resultados/{localidade}"
        dados = _fazer_requisicao(url, max_retries)

        if dados is None:
            logger.warning(f"Falha ao extrair dados de {nome}")
            continue

        todos_dados.append({
            "localidade": localidade,
            "nome": nome,
            "dados": dados,
        })

        # Respeita rate limit da API
        time.sleep(0.5)

    logger.info(f"Extração concluída: {len(todos_dados)}/{len(localidades)} municípios")
    return todos_dados


def salvar_dados_brutos(dados: List[dict], diretorio) -> Path:
    """Salva dados brutos em JSON no diretório especificado."""
    diretorio = Path(diretorio)
    diretorio.mkdir(parents=True, exist_ok=True)

    timestamp = time.strftime("%Y%m%d_%H%M%S")
    caminho = diretorio / f"financas_bruto_{timestamp}.json"

    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(dados, f, ensure_ascii=False, indent=2)

    logger.info(f"Dados brutos salvos em {caminho}")
    return caminho


def _fazer_requisicao(url: str, max_retries: int = 3) -> Optional[List[dict]]:
    """Faz requisição GET com retry."""
    for tentativa in range(1, max_retries + 1):
        try:
            response = requests.get(url, timeout=30)
            response.raise_for_status()
            return response.json()
        except Exception as e:
            logger.warning(f"Tentativa {tentativa}/{max_retries} falhou: {e}")
            if tentativa < max_retries:
                time.sleep(2 * tentativa)

    return None


# ═══════════════════════════════════════════════════════════════
# SICONFI (Tesouro Nacional) — RREO bimestral (2025+)
# ═══════════════════════════════════════════════════════════════

SICONFI_BASE = "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rreo"

# Mapeamento: conta SICONFI (uppercase normalizado) → indicador_id FINBRA
# Nomes normalizados sem acentos para matching robusto
SICONFI_RECEITAS_MAP = {
    "IMPOSTOS, TAXAS E CONTRIBUICOES DE MELHORIA": 165603,
    "CONTRIBUICOES": 165607,
    "RECEITA PATRIMONIAL": 165608,
    "RECEITA DE SERVICOS": 165611,
    "TRANSFERENCIAS CORRENTES": 165612,
    "OUTRAS RECEITAS CORRENTES": 165613,
    "OPERACOES DE CREDITO": 165614,
    "ALIENACAO DE BENS": 165615,
    "AMORTIZACOES DE EMPRESTIMOS": 165616,
    "TRANSFERENCIAS DE CAPITAL": 165617,
}


def _normalizar_conta(nome):
    """Remove acentos e normaliza para matching."""
    import unicodedata
    nfkd = unicodedata.normalize('NFKD', nome)
    return ''.join(c for c in nfkd if not unicodedata.combining(c)).upper().strip()


def extrair_siconfi(localidades: Optional[List[str]] = None,
                    exercicios: Optional[List[int]] = None,
                    max_retries: int = 3) -> List[dict]:
    """
    Extrai dados do SICONFI/RREO (Tesouro Nacional) para anos recentes (2025+).

    Para cada município/exercício, busca:
    - Anexo 01: Receitas (contas detalhadas)
    - Anexo 14: Resumo (despesa empenhada total + despesa de capital)

    Returns:
        Lista de dicts com estrutura compatível com o FINBRA:
        [{"localidade": "3550308", "nome": "São Paulo", "ano": 2025, "indicadores": {id: valor}}]
    """
    if localidades is None:
        localidades = list(CAPITAIS.keys())
    if exercicios is None:
        exercicios = [2025, 2026]

    todos_dados = []

    for exercicio in exercicios:
        # 2026 pode ter apenas período 1; 2025 tem período 6 (ano completo)
        periodo = 6 if exercicio <= 2025 else 1

        for localidade in localidades:
            nome = CAPITAIS.get(localidade, localidade)
            logger.info(f"SICONFI: {nome} ({localidade}) — {exercicio} período {periodo}...")

            indicadores = {}

            # ── Receitas (Anexo 01) ──
            receitas = _buscar_siconfi_anexo(
                exercicio, periodo, "RREO-Anexo 01", localidade, max_retries
            )
            if receitas:
                for item in receitas:
                    conta_norm = _normalizar_conta(item.get("conta", ""))
                    if conta_norm in SICONFI_RECEITAS_MAP:
                        coluna = item.get("coluna", "")
                        if "Bimestre" in coluna and "No Bimestre" not in coluna:
                            valor = item.get("valor")
                            if valor is not None:
                                ind_id = SICONFI_RECEITAS_MAP[conta_norm]
                                val = float(valor)
                                # Pode haver duplicatas (orçamentário + intraorçamentário)
                                # Mantém o maior valor (o principal, não o intra)
                                if ind_id not in indicadores or val > indicadores[ind_id]:
                                    indicadores[ind_id] = val

            # ── Despesas (Anexo 14 — resumo) ──
            resumo = _buscar_siconfi_anexo(
                exercicio, periodo, "RREO-Anexo 14", localidade, max_retries
            )
            if resumo:
                desp_total = None
                desp_capital = None
                for item in resumo:
                    conta = item.get("conta", "").strip()
                    coluna = item.get("coluna", "")
                    valor = item.get("valor")
                    if valor is None:
                        continue
                    # Despesa empenhada total: coluna "Até o Bimestre"
                    if conta == "Despesas Empenhadas" and "Bimestre" in coluna and "No Bimestre" not in coluna:
                        desp_total = float(valor)
                    # Despesa de capital: coluna "Valor Apurado no Exercício"
                    elif "Despesa de Capital" in conta and "Apurado" in coluna:
                        desp_capital = float(valor)

                if desp_total is not None:
                    if desp_capital is not None:
                        desp_corrente = desp_total - desp_capital
                        indicadores[28136] = desp_corrente
                        indicadores[28135] = desp_capital
                    else:
                        # Dados parciais (ex: 1o bimestre) — sem split corrente/capital
                        # Usa total como corrente (conservador)
                        indicadores[28136] = desp_total
                        indicadores[28135] = 0.0

            if indicadores:
                todos_dados.append({
                    "localidade": localidade,
                    "nome": nome,
                    "ano": exercicio,
                    "periodo": periodo,
                    "indicadores": indicadores,
                })

            time.sleep(0.3)

        logger.info(f"SICONFI {exercicio}: {sum(1 for d in todos_dados if d['ano'] == exercicio)} municípios extraídos")

    return todos_dados


def _buscar_siconfi_anexo(exercicio: int, periodo: int, anexo: str,
                          id_ente: str, max_retries: int = 3) -> Optional[List[dict]]:
    """Busca um anexo do RREO no SICONFI."""
    params = {
        "an_exercicio": exercicio,
        "nr_periodo": periodo,
        "co_tipo_demonstrativo": "RREO",
        "no_anexo": anexo,
        "co_esfera": "M",
        "id_ente": id_ente,
    }

    for tentativa in range(1, max_retries + 1):
        try:
            response = requests.get(SICONFI_BASE, params=params, timeout=30)
            response.raise_for_status()
            data = response.json()
            items = data.get("items", [])
            if not items:
                return None
            return items
        except Exception as e:
            logger.warning(f"SICONFI tentativa {tentativa}/{max_retries}: {e}")
            if tentativa < max_retries:
                time.sleep(2 * tentativa)

    return None
