"""Estresse de caixa a partir de saldos observados e bootstrap de comparações pareadas."""
import argparse
import json
from pathlib import Path
from itertools import zip_longest
import torch


def ler(caminho):
    with caminho.open() as arquivo:
        for linha in arquivo:
            yield json.loads(linha)


def comparar(a, b, dispositivo, amostras):
    def medidas(mesa):
        r = mesa["resultados"]
        bot = next(p for p in r if p["perfil"] == "ESTRATEGISTA")
        empates = sum(p["patrimonioCentavos"] == r[0]["patrimonioCentavos"] for p in r)
        vitoria = float(bot["patrimonioCentavos"] == r[0]["patrimonioCentavos"]) / empates
        return [vitoria, bot["colocacao"], vitoria - .1 * (bot["colocacao"] - 1), float(bot["deficit"] > 0)]

    def chave(m):
        return [m.get(k) for k in ("id", "rodadas", "titulos", "virada", "regras")] + [
            sorted((p["jogadorId"], p["perfil"]) for p in m["resultados"])]

    pares = []
    ids = set()
    for x, y in zip_longest(ler(a), ler(b)):
        if x is None or y is None or chave(x) != chave(y) or x["id"] in ids:
            raise ValueError("sementes repetidas ou cenários incompatíveis")
        ids.add(x["id"])
        pares.append([medidas(x), medidas(y)])
    dados = torch.tensor(pares, device=dispositivo)
    delta = dados[:, 1] - dados[:, 0]
    medias = []
    for i in range(0, amostras, 256):
        indices = torch.randint(len(pares), (min(256, amostras - i), len(pares)), device=dispositivo)
        medias.append(delta[indices].mean(1))
    limites = torch.quantile(torch.cat(medias), torch.tensor([.025, .975], device=dispositivo), dim=0)
    return dict(n=len(pares), ordem=["vitoria", "posicao", "nota", "deficit"], medias=dados.mean(0).tolist(),
                diferenca=delta.mean(0).tolist(), intervalo95=limites.tolist())


def estresse(caminho, dispositivo):
    # Preserva as trajetórias completas de três rodadas, inclusive a correlação dos fluxos.
    # Simula um gasto extra imediato. O retorno desse gasto é zero durante o horizonte.
    fluxos = []
    for m in ler(caminho):
        for p in m["resultados"]:
            if not p.get("saldos") or len(p["saldos"]) != m["rodadas"] + 1 or m["rodadas"] < 4:
                raise ValueError("use --fluxo e pelo menos quatro rodadas")
            fluxos.append(p["saldos"])
    reservas = torch.arange(0, 61, device=dispositivo) / 100
    totais = torch.zeros((3, len(reservas)), dtype=torch.float64, device=dispositivo)
    casos = 0
    for i in range(0, len(fluxos), 4096):
        saldos = torch.tensor(fluxos[i:i + 4096], dtype=torch.float32, device=dispositivo)
        relativos = saldos / saldos[:, :1]
        janelas = relativos[:, 1:].unfold(1, 4, 1)
        atual = janelas[:, :, 0:1]
        minimo = janelas[:, :, 1:].amin(2, keepdim=True)
        # Uma oportunidade que custa até 20% do saldo inicial, limitada pela reserva.
        gasto = (atual - reservas).clamp(0, .20)
        deficit = minimo < gasto
        extra = deficit & (minimo >= 0)
        totais += torch.stack([gasto, deficit, extra]).sum((1, 2))
        casos += janelas.shape[0] * janelas.shape[1]
    rates = (totais / casos).T.tolist()
    return dict(janelas=casos, cenarios=casos * len(reservas), ordem=["gasto", "deficit", "deficit_adicional"],
                por_reserva_percentual=dict(enumerate(rates)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("arquivo", type=Path)
    parser.add_argument("--comparar", type=Path)
    parser.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    parser.add_argument("--amostras", type=int, default=20000)
    args = parser.parse_args()
    torch.manual_seed(937)
    dispositivo = torch.device(args.device)
    saida = (comparar(args.arquivo, args.comparar, dispositivo, args.amostras) if args.comparar
             else estresse(args.arquivo, dispositivo))
    saida["dispositivo"] = torch.cuda.get_device_name(dispositivo) if dispositivo.type == "cuda" else str(dispositivo)
    print(json.dumps(saida))
