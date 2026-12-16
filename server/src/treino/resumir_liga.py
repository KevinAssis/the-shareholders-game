"""Resumo por perfil, com uma observação por mesa e perfil."""
import argparse
import json
from collections import Counter, defaultdict
from math import sqrt
from pathlib import Path


def intervalo(vitorias, n):
    """Intervalo de Wilson aproximado. A liga alterna as configurações entre as sementes."""
    p = vitorias / n
    z = 1.96
    centro = (p + z*z/(2*n)) / (1 + z*z/n)
    margem = z * sqrt(p*(1-p)/n + z*z/(4*n*n)) / (1 + z*z/n)
    return [round(100 * (centro - margem), 2), round(100 * (centro + margem), 2)]


def resumir(arquivo, separar=None):
    ids = set()
    grupos = defaultdict(lambda: defaultdict(Counter))
    mesas = defaultdict(Counter)
    for linha in arquivo:
        m = json.loads(linha)
        if m["id"] in ids:
            raise ValueError(f"semente repetida {m['id']}")
        ids.add(m["id"])
        chave = str(m.get(separar, "sem mudança")) if separar else "total"
        jogadores = m["resultados"]
        if len({p["perfil"] for p in jogadores}) != len(jogadores):
            raise ValueError("use uma mesa com perfis distintos")
        total = sum(p["controle"] for p in jogadores)
        mesa = mesas[chave]
        mesa["n"] += 1
        mesa["cotas"] += sum(p["cotasRecebidas"] for p in jogadores)
        mesa["hhi"] += sum((p["controle"] / max(1, total)) ** 2 for p in jogadores)
        topo = jogadores[0]["patrimonioCentavos"]
        empate = sum(p["patrimonioCentavos"] == topo for p in jogadores)
        for p in jogadores:
            r = grupos[chave][p["perfil"]]
            r["n"] += 1
            r["vitorias"] += float(p["patrimonioCentavos"] == topo) / empate
            r["deficit"] += p["deficit"] > 0
            r["sem_controle"] += p["controle"] == 0
            for k in ("colocacao", "controle", "trocasFechadas", "vitoriasLeilao", "lances", "parceiros"):
                r[k] += p[k]
    if not ids:
        raise ValueError("arquivo sem partidas")
    saida = {}
    for chave, grupo in grupos.items():
        mesa = mesas[chave]
        linhas = []
        for perfil, totais in grupo.items():
            n, v = totais["n"], totais["vitorias"]
            medias = {k: round(x / n, 4) for k, x in totais.items() if k not in ("n", "vitorias")}
            linhas.append(dict(perfil=perfil, n=n, vitorias=v, percentual=round(100*v/n, 2),
                               intervalo95=intervalo(v, n), **medias))
        saida[chave] = dict(n=mesa["n"], hhi=mesa["hhi"]/mesa["n"], cotas=mesa["cotas"]/mesa["n"],
                            perfis=sorted(linhas, key=lambda r: -r["percentual"]))
    return saida


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("arquivo", type=Path)
    parser.add_argument("--separar", choices=["virada", "titulos"])
    args = parser.parse_args()
    with args.arquivo.open() as arquivo:
        print(json.dumps(resumir(arquivo, args.separar), ensure_ascii=False, indent=2))
