import { useFormatosNumericos } from './formatos.ts'
import { useState } from 'react'
import { simularAtaque, type AcaoPartida, type Configuracao, type Titulo } from '@core'

export function AtaqueLote({ alvo, ataques, configuracao, travado, executar }: {
  alvo: Titulo; ataques: { vendedorId: number | null; nivel: number }[]; configuracao?: Configuracao;
  travado: boolean; executar: (acao: AcaoPartida) => Promise<boolean>
}) {
  const { numeroDePainel } = useFormatosNumericos()
  const grupos = ataques.flatMap((a, i) => a.vendedorId !== alvo.jogadorId &&
    !ataques.slice(0, i).some((anterior) => anterior.nivel === a.nivel && anterior.vendedorId !== alvo.jogadorId)
      ? [{ ...a, inicio: i, quantidade: ataques.filter((item) => item.nivel === a.nivel && item.vendedorId !== alvo.jogadorId).length }] : [])
  const [selecionado, setSelecionado] = useState(0)
  const [quantidade, setQuantidade] = useState(1)
  const grupo = grupos[selecionado] ?? grupos[0]
  if (!grupo) return null
  const tamanho = Math.min(Math.max(1, quantidade), grupo.quantidade)
  const resultado = simularAtaque(alvo, ataques.filter((item) => item.nivel === grupo.nivel && item.vendedorId !== alvo.jogadorId).slice(0, tamanho), configuracao)
  const defesas = alvo.defesas - resultado.defesas.reduce((s, n) => s + n, 0)
  const casas = alvo.casas - resultado.casas.reduce((s, n) => s + n, 0)
  return <div className="ataque-lote">
    <div className="botoes"><label>Nível do ataque<select value={grupos.indexOf(grupo)} onChange={(e) => { setSelecionado(Number(e.target.value)); setQuantidade(1) }}>
      {grupos.map((g, i) => <option key={g.inicio} value={i}>Nível {g.nivel} · {numeroDePainel(g.quantidade, 0)} disponíveis</option>)}
    </select></label><label>Tamanho do lote<input type="number" min="1" max={grupo.quantidade} value={tamanho} onChange={(e) => setQuantidade(e.target.valueAsNumber || 1)} /></label>
    <button disabled={travado || resultado.bloqueado} onClick={() => void executar({ tipo: 'ATACAR', tituloId: alvo.id, permissao: grupo.inicio, vendedorId: grupo.vendedorId, nivel: grupo.nivel, quantidade: tamanho, porNivel: true })}>Atacar</button></div>
    <p role="status">{resultado.bloqueado ? 'Ataque bloqueado pelo nível da proteção.' : `Previsão: ${numeroDePainel(defesas, 0)} defesa(s) e ${numeroDePainel(casas, 0)} casa(s) destruídas · força ${numeroDePainel(resultado.forca, 0)}.`}</p>
    <details><summary>ⓘ Como funcionam os ataques</summary><p>O lote atinge primeiro as defesas e depois as casas, do maior nível para o menor. A força que não consegue destruir a próxima proteção é perdida.</p>
      <p>Ignorar níveis: cada ataque destrói uma defesa ou casa. Bloquear: um lote inferior ao nível da primeira proteção é rejeitado; caso contrário usa a força total. Somar força: sempre permite atacar e compara a força total com cada proteção.</p>
      <p>Em Bloquear e Somar força, ataques, defesas e casas têm a mesma pontuação por nível. Com multiplicador 2, os níveis 1 a 5 valem 1, 2, 4, 8 e 16. Por exemplo, dois ataques N2 somam 4 e destroem uma defesa N3; um ataque N3 pode destruir duas casas N2.</p></details>
  </div>
}
