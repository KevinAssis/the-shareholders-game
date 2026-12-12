#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.."
origem="${1:-server/data/treino/noturno}"
destino="${2:-server/data/treino/noturno-proximo}"
mkdir -p -- "$destino"
exec 9>"$destino/noturno.lock"
if ! flock -n 9; then
  printf 'Já existe uma execução noturna em %s.\n' "$destino" >&2
  exit 1
fi
if [[ ! -f "$origem/checkpoint.pt" ]]; then
  printf 'Checkpoint inicial ausente em %s\n' "$origem" >&2
  exit 1
fi
if [[ "$origem/checkpoint.pt" -ef "$destino/checkpoint.pt" ]]; then
  printf 'Escolha um diretório diferente para o candidato.\n' >&2
  exit 1
fi

export PYTHONDONTWRITEBYTECODE=1
python3 -c 'import torch; assert torch.cuda.is_available(), "ROCm indisponível"'
if [[ ! -f "$destino/checkpoint.pt" ]]; then
  cp -- "$origem/checkpoint.pt" "$destino/checkpoint.pt"
fi

status=0
timeout --signal=INT --kill-after=20s 430m python3 server/src/treino/treinar.py \
  --device cuda --liga-campeoes --horizonte-incerto --treinar-hibrido HIBRIDO_ROTA_TOP \
  --limite-minutos 420 --partidas 250000 --mesas 48 --episodios-por-lote 72 --processos 5 \
  --saida "$destino" >> "$destino/execucao.ndjson" 2>> "$destino/treino.log" || status=$?
if (( status != 0 && status != 124 )); then
  printf 'Treino encerrou com código %s. Veja %s/treino.log.\n' "$status" "$destino" >&2
  exit "$status"
fi

avaliar() {
  timeout --signal=INT --kill-after=10s 15m python3 server/src/treino/treinar.py \
    --device cpu --avaliar 192 --duelo --liga-ampla --horizonte-incerto \
    --seed-duelo 2318074120 --semente-amostragem 15861 --agente HIBRIDO_ROTA_TOP \
    --rival HIBRIDO_SERVIDOR --mesas 32 --processos 5 --saida "$1"
}
avaliar "$origem" > "$destino/avaliacao-origem.ndjson"
avaliar "$destino" > "$destino/avaliacao-candidato.ndjson"
printf 'Avaliações disponíveis em %s.\n' "$destino"
