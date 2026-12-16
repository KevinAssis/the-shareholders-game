"""Liga paralela com sementes independentes e comparação opcional do motor."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import subprocess
import sys
from evoluir import SERVIDOR, TSX


def lote(inicio, n, mudanca, args, pesos):
    cmd = [TSX, "src/simulacoes/bots.ts", str(n), str(args.rodadas), str(inicio), "--" + args.modo]
    for flag in ("grande", "fluxo", "caros"):
        if getattr(args, flag):
            cmd.append("--" + flag)
    if args.titulos is not None:
        cmd.append(f"--titulos={args.titulos}")
    if mudanca:
        cmd.append("--mudancas")
    env = dict(os.environ)
    env.pop("BANCO_PESOS_SIMULACAO", None)
    if pesos:
        env["BANCO_PESOS_SIMULACAO"] = json.dumps(pesos)
    dados = subprocess.check_output(cmd, env=env, cwd=SERVIDOR)
    if args.verificar:
        referencia = subprocess.check_output(cmd + ["--referencia"], env=env, cwd=SERVIDOR)
        if dados != referencia:
            raise ValueError(f"divergência no lote iniciado em {inicio}")
    if dados.count(b"\n") != n:
        raise ValueError(f"lote incompleto em {inicio}")
    return dados


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--modo", choices=["liga", "evolucao", "todos", "confirmar"], default="liga")
    parser.add_argument("--titulos", type=int, help="número de títulos, independente do caixa inicial")
    parser.add_argument("--inicio", type=int, required=True)
    parser.add_argument("--partidas", type=int, required=True)
    parser.add_argument("--rodadas", type=int, required=True)
    parser.add_argument("--processos", type=int, default=8)
    parser.add_argument("--lote", type=int, default=250)
    parser.add_argument("--mudancas", choices=["todas", "metade", "nenhuma"], default="metade")
    parser.add_argument("--finalista", type=Path, help="JSONL da busca evolutiva")
    for flag in ("verificar", "grande", "fluxo", "caros"):
        parser.add_argument("--" + flag, action="store_true")
    args = parser.parse_args()
    if min(args.inicio, args.partidas, args.rodadas, args.processos, args.lote) < 1:
        parser.error("use valores positivos")
    pesos = None
    if args.finalista:
        linhas = (json.loads(linha) for linha in args.finalista.read_text().splitlines())
        pesos = [x["ranking"][0]["pesos"] for x in linhas if "ranking" in x][-1]
    # Os blocos são fixos para manter o mesmo experimento ao mudar o paralelismo.
    with ThreadPoolExecutor(args.processos) as pool:
        for inicio in range(0, args.partidas, args.processos * args.lote):
            tarefas = []
            for i in range(inicio, min(inicio + args.processos * args.lote, args.partidas), args.lote):
                mudar = args.mudancas == "todas" or (args.mudancas == "metade" and i // args.lote % 2 == 1)
                tarefas.append(pool.submit(lote, args.inicio + i, min(args.lote, args.partidas - i), mudar, args, pesos))
            for tarefa in tarefas:
                sys.stdout.buffer.write(tarefa.result())
            sys.stdout.buffer.flush()


if __name__ == "__main__":
    main()
