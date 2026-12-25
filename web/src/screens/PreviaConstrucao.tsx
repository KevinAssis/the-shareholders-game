import { limiteValorCentavos, projetarConstrucao, type EstadoPartida, type NivelCasa, type Titulo } from '@core'
import { useFormatosNumericos } from './formatos.ts'

export function PreviaConstrucao({ estado, titulo, jogadorId, nivel, quantidade, custo }: {
  estado: EstadoPartida
  titulo: Titulo
  jogadorId: number
  nivel: NivelCasa
  quantidade: number
  custo: number
}) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  if (!Number.isSafeInteger(quantidade) || quantidade <= 0 || !Number.isSafeInteger(titulo.casas + quantidade)) return null
  if (custo > limiteValorCentavos) return <p>O custo do lote ultrapassa o limite monetário da partida.</p>
  const cor = estado.cotacoes?.find(cotacao => cotacao.tituloId === titulo.id)?.bonusCor ?? 1
  const evento = estado.olimpiadas
  const olimpico = evento?.tituloId === titulo.id ? 1 + evento.bonus / 100 : 1
  const previa = projetarConstrucao(titulo, jogadorId, nivel, quantidade, custo, estado.configuracao, estado.economia?.indice, cor, olimpico)
  const historico = titulo.historico
  const visitasDeOutros = historico && Math.max(0, historico.chegadas - (historico.visitantes[jogadorId] ?? 0))
  const dividaAtual = estado.carteira.dividas.reduce((total, d) => total + d.valorCentavos, 0)
  const rivais = estado.patrimonios?.filter(p => p.jogadorId !== jogadorId)
  const aluguelAcimaDoCaixa = rivais?.filter(p => p.saldoCentavos < previa.depois).length
  return <div className="registro" aria-live="polite">
    <strong>Prévia do lote</strong>
    <p>Custo antes de imposto e abatimentos {dinheiro(custo)}</p>
    {estado.turno && <p>Dívida atual {dinheiro(dividaAtual)} · Com o custo bruto do lote {dinheiro(dividaAtual + custo)}</p>}
    <p>Aluguel por visita {dinheiro(previa.antes)} → {dinheiro(previa.depois)}
      {previa.depois === limiteValorCentavos && ' · teto da partida'}</p>
    {!!aluguelAcimaDoCaixa && <p>O aluguel projetado supera o saldo atual de {aluguelAcimaDoCaixa} de {rivais?.length} rivais.</p>}
    <p>Acréscimo na sua parcela por visita {dinheiro(previa.aumentoPorVisita)}</p>
    <p>{previa.visitasParaPagar === undefined
      ? 'A obra não se paga pelo aumento do aluguel nas condições atuais.'
      : `Visitas com pagamento integral para recuperar o custo · ${numeroDePainel(previa.visitasParaPagar, 0)}`}</p>
    {previa.visitasParaPagar !== undefined && <p>
      {previa.saldoPrimeiraVisita >= 0 ? 'Sobra após uma visita' : 'Falta após uma visita'} {dinheiro(Math.abs(previa.saldoPrimeiraVisita))}
    </p>}
    {visitasDeOutros !== undefined && <p>Visitas de outros jogadores registradas até agora · {visitasDeOutros}</p>}
    <small>O valor recebido depende do pagamento do visitante. A projeção usa as regras e a cotação atuais.</small>
  </div>
}
