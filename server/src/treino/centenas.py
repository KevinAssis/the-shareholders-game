"""Liga de mesas cheias por tamanho, com lotes retomáveis e conferência automática."""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
import json
from pathlib import Path
from time import monotonic

from liga import lote
from resumir_liga import resumir


@dataclass(frozen=True)
class Mesa:
    titulos: int
    rodadas: int
    modo: str = "todos"
    grande: bool = True
    caros: bool = False
    fluxo: bool = False
    verificar: bool = False


def conferir(dados, mesa, inicio, n, mudar):
    linhas = dados.splitlines()
    if len(linhas) != n:
        raise ValueError("lote incompleto")
    for i, linha in enumerate(linhas):
        m = json.loads(linha)
        perfis = {p["perfil"] for p in m["resultados"]}
        if (m["id"] != inicio + i or m["titulos"] != mesa.titulos or m["rodadas"] != mesa.rodadas
                or len(perfis) != 12 or len(m["resultados"]) != 12
                or m.get("virada") != (mesa.rodadas // 2 + 1 if mudar else None)):
            raise ValueError(f"cenário incompatível em {inicio + i}")


def simular(pasta, mesa, inicio, n, mudar):
    caminho = pasta / f"{mesa.titulos}-{inicio}.jsonl"
    if caminho.exists():
        conferir(caminho.read_bytes(), mesa, inicio, n, mudar)
        return caminho
    dados = lote(inicio, n, mudar, mesa, None)
    conferir(dados, mesa, inicio, n, mudar)
    temporario = caminho.with_suffix(".tmp")
    temporario.write_bytes(dados)
    temporario.replace(caminho)
    return caminho


def linhas(arquivos):
    for arquivo in sorted(arquivos):
        with arquivo.open() as f:
            yield from f


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("pasta", type=Path)
    parser.add_argument("--processos", type=int, default=8)
    parser.add_argument("--rodadas", type=int, default=20)
    parser.add_argument("--partidas", type=int, default=48)
    parser.add_argument("--inicio", type=int, default=2400001)
    args = parser.parse_args()
    if min(args.inicio, args.processos, args.partidas, args.rodadas) < 1 or args.partidas % 24:
        parser.error("use números positivos e múltiplos de 24 para partidas")
    args.pasta.mkdir(parents=True, exist_ok=True)
    inicio = monotonic()
    arquivos = []
    with ThreadPoolExecutor(args.processos) as pool:
        tarefas = []
        for i, tamanho in enumerate(range(200, 1501, 100)):
            for j in range(0, args.partidas, 4):
                semente = args.inicio + i * max(144, args.partidas) + j
                tarefas.append(pool.submit(simular, args.pasta, Mesa(tamanho, args.rodadas), semente, 4,
                                           j >= args.partidas // 2))
        try:
            for tarefa in as_completed(tarefas):
                arquivos.append(tarefa.result())
                situacao = dict(concluidas=len(arquivos)*4, total=len(tarefas)*4, segundos=round(monotonic()-inicio))
                (args.pasta / "progresso.json").write_text(json.dumps(situacao))
        except Exception:
            for tarefa in tarefas:
                tarefa.cancel()
            raise
    resultado = resumir(linhas(arquivos), "titulos")
    print(json.dumps(resultado, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
