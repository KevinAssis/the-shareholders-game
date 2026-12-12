import argparse
from collections import defaultdict
import json
import random
import time

import numpy as np

from treinar import FAMILIAS, Simuladores, pontuar


PERFIS = ("INVESTIDOR", "EXPANSAO", "LIQUIDEZ", "CONTEXTUAL", "OBRAS", "RETORNO")
NOVOS = ("LOTES", "NAVEGADOR", "FIANCA", "AQUISICAO", "RECEBIVEIS", "PLANEJADOR", "TATICO",
         "INVESTIMENTO", "PORTFOLIO", "PLANEJADOR_TATICO", "MOBILIDADE", "TRAFEGO", "CAIXA", "LEILOEIRO", "ADAPTATIVO",
         "HIBRIDO_SERVIDOR", "REINVESTIDOR", "REINVESTIDOR_PRUDENTE", "REINVESTIDOR_TATICO", "FOCO_TITULOS", "OBRA_RAPIDA",
         "COTAS_RESERVADAS", "CREDITO_SELETIVO", "CAIXA_DE_OBRAS", "RETORNO_REALIZAVEL", "PROPRIETARIO_BASE",
         "CIDADES_PRIMEIRO", "CIDADES_ANTECIPADAS")
GRUPOS = ("geral", "forte", "mista", *FAMILIAS)


def pontuacao(placar, assento):
    maximo = max(placar)
    return (1 / placar.count(maximo) if placar[assento] == maximo else 0.0,
            pontuar(placar, assento))


def caracteristicas(pedido, contexto):
    return [
        1.0, *(float(pedido["familia"] == familia) for familia in FAMILIAS),
        float(contexto == "forte"), (pedido["quantidade"] - 50) / 20,
    ]


def comparar(simuladores, quantidade, semente, perfis, modelo=None, desafio=False, forte="EXPANSAO", progresso=0,
             com_hibrido=False):
    observacoes = defaultdict(list)
    treino_x, treino_y = [], []
    rng = random.Random(semente)
    for i in range(quantidade):
        familia = FAMILIAS[i % len(FAMILIAS)]
        contexto = "forte" if (i // len(FAMILIAS)) % 2 == 0 else "mista"
        assento = (i // (2 * len(FAMILIAS)) + i % len(FAMILIAS)) % 6
        adversarios = ["INVESTIDOR"] * 6 if contexto == "forte" else [
            "INVESTIDOR", "NEGOCIADOR", "PRUDENTE", "INVESTIDOR", "NEGOCIADOR", "PRUDENTE",
        ]
        if desafio:
            outros = ("OBRAS", "INVESTIDOR") if forte == "EXPANSAO" else ("EXPANSAO", "OBRAS")
            adversarios = [forte] * 6 if contexto == "forte" else [forte, *outros] * 2
        if com_hibrido:
            posicao_hibrido = (assento + 1 + (i // (2 * len(FAMILIAS))) % 5) % 6
            adversarios[posicao_hibrido] = "HIBRIDO_SERVIDOR"
        horizontes = (16, 32, 64, 96) if desafio else (24, 32, 40)
        tamanhos = (32, 44, 58, 72, 96) if desafio else (32, 44, 58, 72)
        pedido = {"semente": rng.randrange(1, 2**32), "rodadas": rng.choice(horizontes),
                  "quantidade": rng.choice(tamanhos), "familia": familia}
        x = caracteristicas(pedido, contexto)
        escolha = perfis[int(np.argmax(x @ modelo))] if modelo is not None else None
        pedidos = []
        for j, perfil in enumerate(perfis):
            mesa = list(adversarios)
            mesa[assento] = perfil
            pedidos.append({"id": j, "pedido": {**pedido, "assentos": mesa}})
        respostas = simuladores.executar(pedidos)
        vitoria_base, rank_base = pontuacao(respostas[0]["placar"], assento)
        y = []
        for j, perfil in enumerate(perfis):
            vitoria, rank = pontuacao(respostas[j]["placar"], assento)
            dados = (vitoria, rank, vitoria - vitoria_base, rank - rank_base)
            y.append(dados[2] + dados[3] / 3)
            for grupo in ("geral", contexto, familia):
                observacoes[(grupo, perfil)].append(dados)
                if perfil == escolha:
                    observacoes[(grupo, "SELETOR")].append(dados)
        treino_x.append(x)
        treino_y.append(y)
        if progresso and (i + 1) % progresso == 0 and i + 1 != quantidade:
            print(json.dumps({"fase": "parcial", "cenarios": i + 1, "resultados": {"geral": {
                perfil: resumir(observacoes[("geral", perfil)]) for perfil in perfis}}}), flush=True)
    perfis_de_saida = (*perfis, "SELETOR") if modelo is not None else perfis
    resultados = {grupo: {perfil: resumir(observacoes[(grupo, perfil)]) for perfil in perfis_de_saida}
                  for grupo in GRUPOS}
    return resultados, np.asarray(treino_x), np.asarray(treino_y)


def resumir(dados):
    nomes = ("vitoria", "rank", "delta_vitoria", "delta_rank")
    medidas = {"n": len(dados)}
    if len(dados):
        for nome, coluna in zip(nomes, zip(*dados)):
            media = sum(coluna) / len(coluna)
            medidas[nome] = round(media, 5)
            if len(coluna) > 1 and nome.startswith("delta"):
                variancia = sum((valor - media) ** 2 for valor in coluna) / (len(coluna) - 1)
                medidas[nome + "_ic95"] = round(1.96 * (variancia / len(coluna)) ** .5, 5)
    return medidas


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cenarios", type=int, default=96)
    parser.add_argument("--confirmacao", type=int, default=0)
    parser.add_argument("--seed", type=int, default=1_300_000_000)
    parser.add_argument("--processos", type=int, default=5)
    parser.add_argument("--progresso", type=int, default=0)
    parser.add_argument("--desafio", action="store_true", help="enfrenta Expansão e Obras em mesas de até 96 rodadas")
    parser.add_argument("--liga-retorno", action="store_true", help="mede o ganho pareado sobre o Retorno, contra o próprio Retorno e outros")
    parser.add_argument("--controle", choices=(*PERFIS, *NOVOS), help="perfil de referência na mesa forte")
    parser.add_argument("--com-hibrido", action="store_true", help="inclui o híbrido publicado entre os adversários")
    parser.add_argument("--perfis", nargs="+", choices=(*PERFIS[1:], *NOVOS), default=list(PERFIS[1:]))
    args = parser.parse_args()
    if min(args.cenarios, args.processos) < 1 or args.confirmacao < 0:
        parser.error("quantidades inválidas")
    controle = args.controle or ("RETORNO" if args.liga_retorno else "INVESTIDOR")
    perfis = (controle, *(perfil for perfil in dict.fromkeys(args.perfis) if perfil != controle))
    simuladores = Simuladores(args.processos)
    inicio = time.monotonic()
    try:
        desafio = args.desafio or args.liga_retorno or args.controle is not None
        forte = args.controle or ("RETORNO" if args.liga_retorno else "EXPANSAO")
        resultados, x, y = comparar(simuladores, args.cenarios, args.seed, perfis, desafio=desafio,
                                    forte=forte, progresso=args.progresso, com_hibrido=args.com_hibrido)
        print(json.dumps({"fase": "selecao", "segundos": round(time.monotonic() - inicio, 2),
                          "resultados": resultados}), flush=True)
        if args.confirmacao:
            regularizacao = 8 * np.eye(x.shape[1])
            regularizacao[0, 0] = 0
            modelo = np.linalg.solve(x.T @ x + regularizacao, x.T @ y)
            confirmacao, _, _ = comparar(simuladores, args.confirmacao, args.seed + 1, perfis, modelo,
                                        desafio=desafio, forte=forte, progresso=args.progresso, com_hibrido=args.com_hibrido)
            print(json.dumps({"fase": "confirmacao", "segundos": round(time.monotonic() - inicio, 2),
                              "resultados": confirmacao}), flush=True)
    finally:
        simuladores.fechar()
