import type { EspacoPeoesSalvos } from '@core'
import { useEffect, useState } from 'react'
import { consultarEspacoPeoes } from '../repositories/jogador.ts'

const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

function formatarBytes(bytes: number) {
  if (bytes < 1024) return `${numero.format(bytes)} B`
  if (bytes < 1024 ** 2) return `${numero.format(bytes / 1024)} KiB`
  if (bytes < 1024 ** 3) return `${numero.format(bytes / 1024 ** 2)} MiB`
  return `${numero.format(bytes / 1024 ** 3)} GiB`
}

export function EspacoBibliotecaPeoes({ revisao = 0, configuracao = false }: { revisao?: number; configuracao?: boolean }) {
  const [espaco, setEspaco] = useState<EspacoPeoesSalvos>()
  const [erro, setErro] = useState(false)

  useEffect(() => {
    let ativo = true
    void consultarEspacoPeoes().then((dados) => {
      if (ativo) { setEspaco(dados); setErro(false) }
    }, () => { if (ativo) setErro(true) })
    return () => { ativo = false }
  }, [revisao])

  if (erro) return <p role="status">Espaço da biblioteca indisponível.</p>
  if (!espaco) return <p role="status">Consultando espaço da biblioteca…</p>
  return <div className="espaco-biblioteca-peoes" role="status">
    <p><strong>{formatarBytes(espaco.restanteBytes)} disponíveis</strong> para novos peões.
      {' '}{formatarBytes(espaco.usoBytes)} usados de {formatarBytes(espaco.limiteBytes)}.</p>
    {configuracao && <>
      <p>Disco do servidor com {formatarBytes(espaco.livreDiscoBytes)} livres e reserva de {formatarBytes(espaco.reservaDiscoBytes)}.
        {' '}{espaco.arquivos} {espaco.arquivos === 1 ? 'arquivo salvo' : 'arquivos salvos'}.</p>
      <p>Ajuste <code>BANCO_PEOES_LIMITE_MIB</code> e <code>BANCO_PEOES_RESERVA_DISCO_MIB</code> nas variáveis do servidor.</p>
    </>}
  </div>
}
