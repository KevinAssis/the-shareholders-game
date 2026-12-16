"""Busca evolutiva com mesas pareadas e confirmação fora da seleção."""
import argparse
import json
import os
from pathlib import Path
import random
import statistics
import subprocess
from concurrent.futures import ThreadPoolExecutor

SERVIDOR = Path(__file__).resolve().parents[2]
TSX = SERVIDOR.parent / "node_modules/.bin/tsx"
LIMITES = dict(reserva=(.04, .26), horizonte=(4, 18), tetoLance=(1.08, 1.65),
               custoObra=(.85, 1.35), obras=(1, 3), agressividade=(.12, 1.2))


def variar(rng, pais):
    filho = {}
    for chave, (a, b) in LIMITES.items():
        if not pais:
            v = rng.uniform(a, b)
        else:
            v = rng.choice(pais)[chave]
            if rng.random() < .6:
                v += rng.gauss(0, (b - a) / 4)
        filho[chave] = round(max(a, min(v, b)), 3) if isinstance(a, float) else round(max(a, min(v, b)))
    return filho


def jogar(pesos, inicio, quantidade, confirmar=False, rodadas=18, mudancas=False):
    modo = "--confirmar" if confirmar else "--evolucao"
    cmd = [TSX, "src/simulacoes/bots.ts", str(quantidade), "24" if confirmar else str(rodadas), str(inicio), modo]
    if mudancas:
        cmd.append("--mudancas")
    saida = subprocess.run(cmd, cwd=SERVIDOR, text=True, check=True, stdout=subprocess.PIPE,
                           env={**os.environ, "BANCO_PESOS_SIMULACAO": json.dumps(pesos)})
    mesas = []
    for linha in saida.stdout.splitlines():
        mesa = json.loads(linha)
        placar = mesa["resultados"]
        bot = next(x for x in placar if x["perfil"] == "ESTRATEGISTA")
        empate = sum(p["patrimonioCentavos"] == placar[0]["patrimonioCentavos"] for p in placar)
        vitoria = float(bot["patrimonioCentavos"] == placar[0]["patrimonioCentavos"]) / empate
        mesas.append(dict(id=mesa["id"], vitoria=vitoria, posicao=bot["colocacao"],
                          mapa=mesa["titulos"], vencedor=placar[0]["perfil"], aperto=bot["aperto"] / mesa["rodadas"], deficit=bot["deficit"] > 0))
    if len(mesas) != quantidade:
        raise ValueError(f"lote incompleto em {inicio}")
    return mesas


def resumo(pesos, mesas, penalidade=0):
    vitorias = sum(m["vitoria"] for m in mesas)
    posicao = statistics.mean(m["posicao"] for m in mesas)
    deficit = statistics.mean(m["deficit"] for m in mesas)
    return dict(pesos=pesos, n=len(mesas), vitorias=vitorias, posicao=posicao,
                deficit=deficit, aperto=statistics.mean(m["aperto"] for m in mesas),
                nota=vitorias / len(mesas) - .1 * (posicao - 1) - penalidade * deficit)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--processos", type=int, default=8)
    parser.add_argument("--semente", type=int, default=871003)
    parser.add_argument("--geracoes", type=int, default=4)
    parser.add_argument("--mesas", type=int, default=64)
    parser.add_argument("--rodadas", type=int, default=18)
    parser.add_argument("--alternar-regras", action="store_true")
    parser.add_argument("--so-selecao", action="store_true")
    parser.add_argument("--penalidade-deficit", type=float, default=0.)
    args = parser.parse_args()
    if min(args.processos, args.geracoes, args.mesas, args.rodadas, args.semente) < 1:
        parser.error("use valores positivos")
    if not 0 <= args.penalidade_deficit <= 1:
        parser.error("penalidade de déficit fora de 0 a 1")
    rng = random.Random(args.semente)
    base = json.loads(subprocess.check_output(
        [TSX, "-e", 'import {pesosIniciais} from "./src/lib/avancado/estrategista.ts"; console.log(JSON.stringify(pesosIniciais))'],
        cwd=SERVIDOR, text=True))
    grupo = [base] + [variar(rng, []) for _ in range(7)]
    with ThreadPoolExecutor(max_workers=args.processos) as pool:
        for geracao in range(args.geracoes):
            inicio = args.semente + args.mesas * geracao
            tarefas = [(p, pool.submit(jogar, p, inicio, args.mesas, False, args.rodadas,
                                       args.alternar_regras and geracao % 2 == 1)) for p in grupo]
            ranking = sorted([resumo(p, t.result(), args.penalidade_deficit) for p, t in tarefas], key=lambda r: -r["nota"])
            print(json.dumps(dict(geracao=geracao, inicio=inicio, penalidade=args.penalidade_deficit, ranking=ranking)), flush=True)
            pais = [r["pesos"] for r in ranking[:2]]
            grupo = pais + [variar(rng, pais) for _ in range(6)]
        if args.so_selecao:
            return
        for nome, p in [("inicial", base), ("finalista", pais[0])]:
            lotes = [pool.submit(jogar, p, args.semente + max(10000, args.geracoes * args.mesas) + i * 18, 18, True) for i in range(8)]
            mesas = [m for lote in lotes for m in lote.result()]
            print(json.dumps(dict(confirmacao=nome, **resumo(p, mesas, args.penalidade_deficit), mesas=mesas)), flush=True)


if __name__ == "__main__":
    main()
