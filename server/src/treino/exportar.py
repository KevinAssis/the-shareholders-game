"""Exporta apenas os pesos do ator para inferência no servidor Node."""
import argparse
from pathlib import Path

import torch


def exportar(origem: Path, destino: Path) -> None:
    modelo = torch.load(origem, map_location="cpu", weights_only=True)["modelo"]
    chaves = ("contexto.0.weight", "contexto.0.bias", "contexto.2.weight", "contexto.2.bias",
              "tipo.weight", "alvo.0.weight", "alvo.0.bias", "alvo.2.weight", "alvo.2.bias",
              "interacao.weight", "interacao.bias")
    destino.write_bytes(b"".join(modelo[chave].numpy().astype("<f4").tobytes() for chave in chaves))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("origem", type=Path)
    parser.add_argument("destino", type=Path)
    args = parser.parse_args()
    exportar(args.origem, args.destino)
