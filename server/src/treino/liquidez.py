"""Compara duas ligas com mesas e sementes iguais. Cada par recebe peso igual."""
import argparse
from itertools import zip_longest
import json
from pathlib import Path
import statistics


def medidas(mesa):
    jogadores = mesa["resultados"]
    n = len(jogadores)
    inicial = mesa["regras"].get("saldoInicialCentavos", 150_000)
    volume = sum(p["cotasRecebidas"] for p in jogadores)
    return dict(volume=volume, mercado=volume - sum(p["cotasPorTroca"] for p in jogadores),
                trocas=sum(p["trocasFechadas"] for p in jogadores) / 2,
                parceiros=statistics.mean(p["parceiros"] for p in jogadores),
                deficit=100 * sum(p["deficit"] > 0 for p in jogadores) / n,
                rodadas_negativas=statistics.mean(p["deficit"] for p in jogadores),
                deficit_grave=100 * sum(p["menorSaldo"] < -inicial for p in jogadores) / n,
                sem_controle=100 * sum(p["controle"] == 0 for p in jogadores) / n)


def cenario(m):
    return [m.get(k) for k in ("id", "titulos", "rodadas", "regras", "virada")] + [
        bool(m.get("formulas")), bool(m.get("curvas")), bool(m.get("direitos")), bool(m.get("saldoLiquido")),
        sorted((p["jogadorId"], p["perfil"]) for p in m["resultados"])]


def comparar(antes, depois):
    ids = set()
    pares = []
    for a, b in zip_longest(antes, depois):
        if not a or not b:
            raise ValueError("número de mesas diferente")
        x, y = json.loads(a), json.loads(b)
        if cenario(x) != cenario(y) or x["id"] in ids:
            raise ValueError("cenário diferente ou semente duplicada")
        ids.add(x["id"])
        pares.append((medidas(x), medidas(y)))
    if len(pares) < 2:
        raise ValueError("faltam pares")
    resumo = {}
    for k in pares[0][0]:
        delta = [y[k] - x[k] for x, y in pares]
        media = statistics.mean(delta)
        margem = 1.96 * statistics.stdev(delta) / len(pares)**.5
        resumo[k] = dict(antes=statistics.mean(x[k] for x, _ in pares),
                         depois=statistics.mean(y[k] for _, y in pares),
                         delta=media, intervalo95=[media - margem, media + margem])
    return dict(pares=len(pares), indicadores=resumo)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("antes", type=Path)
    parser.add_argument("depois", type=Path)
    args = parser.parse_args()
    with args.antes.open() as a, args.depois.open() as b:
        print(json.dumps(comparar(a, b), indent=2))
