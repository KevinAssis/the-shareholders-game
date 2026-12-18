#!/usr/bin/env bash
set -euo pipefail

banco=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
xadrez=$(cd -- "${XADREZ_DIR:-$HOME/r/xadrez}" && pwd)
sftp_waifly=${WAIFLY_SCRIPT:-$HOME/r/waifly.sh}
modo=${1:-}
case "$modo" in
  ''|--somente-build) ;;
  *) printf 'Uso: bash scripts/deploy-waifly.sh [--somente-build]\n' >&2; exit 2 ;;
esac
if [[ $# -gt 1 ]]; then
  printf 'Uso: bash scripts/deploy-waifly.sh [--somente-build]\n' >&2
  exit 2
fi

temporario=$(mktemp -d /tmp/waifly-conjunto.XXXXXXXX)
nome="jogos-$(date -u +%Y%m%dT%H%M%S)-${temporario##*.}"
release="$temporario/$nome"
mkdir -p "$release/banco/server/src/lib" "$temporario/node_modules"
printf 'Preparando %s\n' "$release"

(cd "$xadrez/web" && "$xadrez/node_modules/.bin/vite" build --configLoader runner --outDir "$release/web-xadrez")
apk="$banco/android/dist/the-shareholders-game.apk"
if [[ -s "$apk" ]]; then
  export VITE_APK_BANCO=the-shareholders-game.apk
fi
(cd "$banco/web" && "$banco/node_modules/.bin/vite" build --configLoader runner --base /the-shareholders-game/ --outDir "$release/web-banco")
if [[ -s "$apk" ]]; then
  cp -- "$apk" "$release/web-banco/the-shareholders-game.apk"
fi
node "$banco/scripts/waifly/build-servidores.mjs" "$banco" "$xadrez" "$release"
cp -- "$banco/scripts/waifly/iniciar.mjs" "$release/iniciar.mjs"
cp -- "$banco"/server/{titulos-geograficos,titulos-especiais,titulos-paises-legados,codigos-de-bandeiras}.json "$release/banco/server/"
cp -- "$banco/server/src/lib/avancado/hibrido-pesos.bin" "$release/banco/server/src/lib/"
ln -s -- "$banco/node_modules/express" "$temporario/node_modules/express"
ln -s -- "$xadrez/node_modules/cors" "$temporario/node_modules/cors"
printf 'await import("./%s/iniciar.mjs");\n' "$nome" > "$temporario/prod-entry.mjs"
if [[ "$modo" == --somente-build ]]; then
  printf 'Build local pronto em %s\n' "$temporario"
  exit 0
fi

node "$banco/scripts/waifly/verificar.mjs" "$temporario/prod-entry.mjs"

# O wrapper do usuário fornece a conexão. Todos os comandos abaixo usam a mesma raiz do Xadrez.
sftp_comandos() {
  printf '%s\n' "$@" 'bye' | timeout 900 bash "$sftp_waifly"
}

sftp_comandos "get package.json \"$temporario/remoto.json\"" "get prod-entry.mjs \"$temporario/anterior.mjs\""
test -s "$temporario/anterior.mjs"
node --input-type=module - "$temporario/remoto.json" <<'JS'
import { readFileSync } from 'node:fs';
const pacote = JSON.parse(readFileSync(process.argv[2], 'utf8'));
if (pacote.main !== 'prod-entry.mjs' || !pacote.dependencies?.express || !pacote.dependencies?.cors) {
  throw new Error('O pacote remoto usa um ponto de entrada ou dependências diferentes do deploy do Xadrez.');
}
JS

sftp_comandos "put -R \"$release\" \"$nome\"" "get -R \"$nome\" \"$temporario/verificado\""
diff -qr "$release" "$temporario/verificado"

backup="prod-entry.anterior-$nome.mjs"
novo="prod-entry.proximo-$nome.mjs"
sftp_comandos "put \"$temporario/anterior.mjs\" \"$backup\"" "get \"$backup\" \"$temporario/backup.mjs\"" \
  "put \"$temporario/prod-entry.mjs\" \"$novo\"" "get \"$novo\" \"$temporario/proximo.mjs\""
cmp "$temporario/anterior.mjs" "$temporario/backup.mjs"
cmp "$temporario/prod-entry.mjs" "$temporario/proximo.mjs"

# Alguns servidores SFTP só permitem renomear para um caminho que ainda não existe.
confirmacao="$temporario/confirmacao.mjs"
sftp_comandos "rename \"$novo\" prod-entry.mjs" "get prod-entry.mjs \"$confirmacao\"" || true
if cmp -s "$temporario/anterior.mjs" "$confirmacao" && ! cmp -s "$temporario/prod-entry.mjs" "$confirmacao"; then
  retirado="prod-entry.substituido-$nome.mjs"
  confirmacao="$temporario/confirmacao-troca.mjs"
  sftp_comandos "rename prod-entry.mjs \"$retirado\"" "rename \"$novo\" prod-entry.mjs" \
    "get prod-entry.mjs \"$confirmacao\"" || true
  if ! cmp -s "$temporario/prod-entry.mjs" "$confirmacao"; then
    # Neste servidor, a restauração só ocupa o caminho se ele estiver vago.
    confirmacao="$temporario/confirmacao-recuperacao.mjs"
    sftp_comandos "rename \"$retirado\" prod-entry.mjs" "get prod-entry.mjs \"$confirmacao\"" || true
  fi
fi
if ! cmp -s "$temporario/prod-entry.mjs" "$confirmacao"; then
  printf 'Release %s enviada. O SFTP não confirmou a troca de prod-entry.mjs.\n' "$nome" >&2
  printf 'A cópia anterior está em %s. Confira o console antes de reiniciar.\n' "$backup" >&2
  exit 1
fi
printf 'Release %s pronta para o próximo restart no painel do Waifly.\n' "$nome"
printf 'Ponto de entrada anterior: %s\n' "$backup"
