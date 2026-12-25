import { ehNivelCasa, indiceCasa, limiteValorCentavos, pesoCasas, precoServicoCompanhia, servicosDeCompanhia, type AcaoPartida, type EstadoPartida, type Titulo, type TituloBase } from '@core'
import { localCidade, nomeCasa, useFormatosNumericos } from './formatos.ts'
import { CotasTitulo } from './CotasTitulo.tsx'
import { ConstruirCasas, DetalhesMelhorias } from './Construcoes.tsx'

export function DetalheTitulo({ titulo, casas, bases, estado, meuId, estouAqui, travado, executar, mostrarNome = true }: {
  titulo: Titulo
  casas: Titulo[]
  bases: Map<number, TituloBase>
  estado: EstadoPartida
  meuId: number
  estouAqui: boolean
  travado: boolean
  mostrarNome?: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
}) {
  const { dinheiro } = useFormatosNumericos()
  const base = bases.get(titulo.tituloBaseId)
  const local = localCidade(base)
  const tipo = base && 'subtipo' in base ? base.subtipo : undefined
  const minha = titulo.jogadorId === meuId
  const geografia = base?.tipo === 'CIDADE' || base?.tipo === 'PAIS'
  const oportunidade = estouAqui && !estado.carteira.ofertasUsadas && !estado.carteira.detido
  const dono = estado.jogadores.find((jogador) => jogador.id === titulo.jogadorId)
  const daCompanhia = (item: Titulo, subtipo: string) => {
    const modelo = bases.get(item.tituloBaseId)
    return !!modelo && 'subtipo' in modelo && modelo.subtipo === subtipo
  }
  const vendeDefesa = casas.filter((item) => daCompanhia(item, 'DEFESA') && item.jogadorId !== null)
  const defesas = estado.turno ? vendeDefesa.filter((item) => item.jogadorId === meuId) : vendeDefesa
  const precoDefesa = (companhia: Titulo) => estado.turno
    ? precoServicoCompanhia('DEFESA', (companhia.taxaCentavos ?? servicosDeCompanhia.DEFESA.tarifaPadrao) * (estado.economia?.indice ?? 1), estado.economia?.indice ?? 1, ehNivelCasa(companhia.nivel) ? companhia.nivel : 1, titulo.valorCentavos, true, estado.configuracao).precoUnitario
    : servicosDeCompanhia.DEFESA.tarifaPadrao * (companhia.nivel ?? 1)
  function botao(acao: AcaoPartida, texto: string, chave = texto) {
    return <button key={chave} disabled={travado} onClick={() => void executar(acao)}>{texto}</button>
  }
  return <section className="painel detalhes">
    {mostrarNome && <h2>{nomeCasa(base, titulo.nivel)}</h2>}
    <p>Casa {indiceCasa(titulo.posX, titulo.posY) + 1}</p>
    {local && <p>{local}</p>}
    <dl>
      {titulo.valorCentavos > 0 && <><dt>Valor</dt><dd>{dinheiro(titulo.valorCentavos)}</dd>
        <dt>Proprietário</dt><dd>{dono?.nome ?? 'Banco'}</dd></>}
      {geografia && <><dt>Aluguel atual</dt><dd>{dinheiro(Math.min(limiteValorCentavos, titulo.valorCentavos / 10 * (pesoCasas(titulo) + 1)))}</dd></>}
    </dl>
    <CotasTitulo titulo={titulo} jogadores={estado.jogadores} />
    {geografia && <DetalhesMelhorias titulo={titulo} />}
    {minha && geografia && <ConstruirCasas key={titulo.id} ocupado={travado} precos={{ 1: 5000, 2: 10000, 3: 15000, 4: 20000, 5: 25000 }}
      construir={(nivel, quantidade) => executar({ tipo: 'CONSTRUIR', tituloId: titulo.id, nivel, quantidade })} />}
    <div className="botoes">
      {estouAqui && !estado.carteira.detido && titulo.jogadorId === null && titulo.valorCentavos > 0 &&
        botao({ tipo: 'COMPRAR_TITULO' }, `Comprar por ${dinheiro(titulo.valorCentavos)}`)}
      {oportunidade && tipo === 'COMBUSTIVEL' && botao({ tipo: 'ALUGAR_DADO' },
        `Alugar D${[8, 16, 32][(titulo.nivel ?? 1) - 1]} · ${dinheiro((titulo.nivel ?? 1) * 1000)}`)}
      {oportunidade && tipo === 'ATAQUE' && botao({ tipo: 'COMPRAR_ATAQUE' }, `Comprar ataque · ${dinheiro((titulo.nivel ?? 1) * 4000)}`)}
      {oportunidade && tipo === 'AVIACAO' && casas.filter((item) => item.id !== titulo.id && daCompanhia(item, 'AVIACAO'))
        .map((item) => botao({ tipo: 'VOAR', tituloId: item.id }, `Voar para casa ${item.posY + 1}, ${item.posX + 1} · R$ 25`, String(item.id)))}
      {minha && geografia && defesas.map((companhia) => botao({ tipo: 'DEFENDER', tituloId: titulo.id, companhiaId: companhia.id },
        `Defesa N${companhia.nivel ?? 1} · ${companhia.jogadorId === meuId ? 'Banco' :
          estado.jogadores.find((jogador) => jogador.id === companhia.jogadorId)?.nome} · ${dinheiro(precoDefesa(companhia))}`, String(companhia.id)))}
      {!minha && dono && geografia && (titulo.casas > 0 || titulo.defesas > 0) &&
        estado.carteira.ataques.map(({ vendedorId, nivel }, permissao) => vendedorId !== dono.id &&
          estado.carteira.ataques.findIndex((a) => a.vendedorId === vendedorId && a.nivel === nivel) === permissao &&
          botao({ tipo: 'ATACAR', tituloId: titulo.id, permissao, vendedorId, nivel }, `Atacar · N${nivel}`, String(permissao)))}
    </div>
  </section>
}
