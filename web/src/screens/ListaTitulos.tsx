import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { cotasDoTitulo, type Cotacao, type JogadorDTO, type Titulo, type TituloBase } from '@core'
import { corDoTexto, corExibida } from '../preferencias/cores.ts'
import { usePreferencias } from '../preferencias/store.ts'
import { localCidade, nomeCasa, useFormatosNumericos } from './formatos.ts'
import { CotasTitulo } from './CotasTitulo.tsx'
import { ResumoCasas, ResumoDefesas } from './Construcoes.tsx'
import { bandeiraTitulo, ilustracaoTitulo } from './arteTabuleiro.ts'

type Escopo = 'todos' | 'meus' | 'disponiveis'
type Ordem = 'tabuleiro' | 'casas-desc' | 'casas-asc' | 'aluguel-desc' | 'aluguel-asc' | 'defesas-desc' | 'valor-desc' | 'valor-asc' | 'nome'
type PosicaoEspeciais = 'juntos' | 'antes' | 'depois'
type Agrupamento = 'nenhum' | 'jogador' | 'cor'

export interface CatalogoSelecao {
  bases: Map<number, TituloBase>
  cotacoes: Map<number, Cotacao>
  jogadores: JogadorDTO[]
  jogadorId: number
}
interface DadosLista extends CatalogoSelecao {
  casas: Titulo[]
  renderizar?: (titulo: Titulo, detalhada: boolean) => ReactNode
  noTabuleiro?: (titulo: Titulo) => void
  selecionar?: (titulo: Titulo) => void
  selecionadoId?: number
}

interface Grupo {
  chave: string
  nome?: string
  cor?: string
  casas: Titulo[]
}

const POR_PAGINA = 30

function geografico(base?: TituloBase): boolean {
  return base?.tipo === 'CIDADE' || base?.tipo === 'PAIS'
}

function comparar(c: Titulo, d: Titulo, ordem: Ordem, cotacoes: Map<number, Cotacao>): number {
  switch (ordem) {
    case 'defesas-desc': return d.defesas - c.defesas
    case 'valor-desc': return d.valorCentavos - c.valorCentavos
    case 'valor-asc': return c.valorCentavos - d.valorCentavos
    case 'casas-desc': return d.casas - c.casas
    case 'casas-asc': return c.casas - d.casas
    case 'aluguel-desc': return (cotacoes.get(d.id)?.aluguelCentavos ?? 0) - (cotacoes.get(c.id)?.aluguelCentavos ?? 0)
    case 'aluguel-asc': return (cotacoes.get(c.id)?.aluguelCentavos ?? 0) - (cotacoes.get(d.id)?.aluguelCentavos ?? 0)
    default: return 0
  }
}

export function ListaTitulos({ casas, bases, cotacoes, jogadores, jogadorId, renderizar, noTabuleiro, selecionar, selecionadoId,
  escopoInicial = 'todos', escopoFixo = false }: DadosLista & { escopoInicial?: Escopo; escopoFixo?: boolean }) {
  const { dinheiro } = useFormatosNumericos()
  const cores = usePreferencias(({ dados }) => dados.coresTitulos)
  const especiais = usePreferencias(({ dados }) => dados.coresEspeciais)
  const aparencia = usePreferencias(({ dados }) => dados.aparenciaTabuleiro)
  const [salvas] = useState(() => {
    try { return JSON.parse(localStorage.getItem('banco:lista-titulos') ?? '{}') as Record<string, unknown> } catch { return {} }
  })
  const [escopo, setEscopo] = useState<Escopo>(() => !escopoFixo && ['todos', 'meus', 'disponiveis'].includes(String(salvas.escopo)) ? salvas.escopo as Escopo : escopoInicial)
  const [ordem, setOrdem] = useState<Ordem>(() => ['tabuleiro', 'casas-desc', 'casas-asc', 'aluguel-desc', 'aluguel-asc', 'defesas-desc', 'valor-desc', 'valor-asc', 'nome'].includes(String(salvas.ordem)) ? salvas.ordem as Ordem : 'tabuleiro')
  const [posicaoEspeciais, setPosicaoEspeciais] = useState<PosicaoEspeciais>(() => ['juntos', 'antes', 'depois'].includes(String(salvas.posicaoEspeciais)) ? salvas.posicaoEspeciais as PosicaoEspeciais : 'juntos')
  const [agrupamento, setAgrupamento] = useState<Agrupamento>(() => ['nenhum', 'jogador', 'cor'].includes(String(salvas.agrupamento)) ? salvas.agrupamento as Agrupamento : 'nenhum')
  const detalhada = usePreferencias(({ dados }) => dados.titulosDetalhados) && !selecionar
  const atualizarPreferencias = usePreferencias(({ atualizar }) => atualizar)
  const porPagina = detalhada ? 60 : POR_PAGINA
  const [abertos, setAbertos] = useState(false)
  const [alteracaoAbertos, setAlteracaoAbertos] = useState(0)
  useEffect(() => {
    try {
      const anterior = JSON.parse(localStorage.getItem('banco:lista-titulos') ?? '{}')
      localStorage.setItem('banco:lista-titulos', JSON.stringify({ ...anterior, ordem, posicaoEspeciais, agrupamento, ...(!escopoFixo ? { escopo } : {}) }))
    } catch { /* armazenamento indisponível */ }
  }, [escopo, escopoFixo, ordem, posicaoEspeciais, agrupamento])
  const [busca, setBusca] = useState('')
  const [pagina, setPagina] = useState(0)

  const nomes = useMemo(() => new Map(jogadores.map(({ id, nome }) => [id, nome])), [jogadores])
  const { grupos, total } = useMemo(() => {
    const consulta = busca.trim().toLocaleLowerCase('pt-BR')
    const filtradas = casas.filter((casa) => {
      const base = bases.get(casa.tituloBaseId)
      if (escopo === 'meus' && casa.jogadorId !== jogadorId && !(cotasDoTitulo(casa)[jogadorId] > 0)) return false
      if (escopo === 'disponiveis' && (casa.jogadorId !== null || base?.tipo === 'ESPECIAL')) return false
      const dono = casa.jogadorId === null ? 'Banco' : nomes.get(casa.jogadorId)
      return !consulta || `${nomeCasa(base, casa.nivel)} ${localCidade(base)} ${dono ?? ''}`.toLocaleLowerCase('pt-BR').includes(consulta)
    })
    filtradas.sort((a, b) => {
      if (posicaoEspeciais !== 'juntos') {
        const classe = Number(geografico(bases.get(a.tituloBaseId))) - Number(geografico(bases.get(b.tituloBaseId)))
        if (classe) return posicaoEspeciais === 'antes' ? classe : -classe
      }
      if (ordem === 'nome') return nomeCasa(bases.get(a.tituloBaseId)).localeCompare(nomeCasa(bases.get(b.tituloBaseId)), 'pt-BR')
      return comparar(a, b, ordem, cotacoes)
    })
    if (agrupamento === 'nenhum') return { grupos: [{ chave: 'todos', casas: filtradas }], total: filtradas.length }

    const donos = new Map(jogadores.map(({ id, nome }) => [id, nome]))
    const mapa = new Map<string, Grupo>()
    for (const casa of filtradas) {
      const base = bases.get(casa.tituloBaseId)
      const cor = geografico(base) ? casa.cor?.toUpperCase() : undefined
      const chave = agrupamento === 'jogador' ? String(casa.jogadorId) : cor ?? (geografico(base) ? 'sem-cor' : 'especiais')
      let grupo = mapa.get(chave)
      if (!grupo) {
        const nome = agrupamento === 'jogador'
          ? donos.get(casa.jogadorId ?? -1) ?? 'Disponíveis'
          : cor ? `Grupo #${cor}` : chave === 'especiais' ? 'Companhias e especiais' : 'Cidades sem grupo de cor'
        grupo = { chave, nome, cor: agrupamento === 'cor' && cor ? corExibida(base, cor, cores, especiais) : undefined, casas: [] }
        mapa.set(chave, grupo)
      }
      grupo.casas.push(casa)
    }
    return { grupos: [...mapa.values()], total: filtradas.length }
  }, [agrupamento, busca, bases, casas, cores, cotacoes, escopo, especiais, jogadorId, jogadores, nomes, ordem, posicaoEspeciais])

  const totalPaginas = Math.max(1, Math.ceil(total / porPagina))
  const paginaAtual = Math.min(pagina, totalPaginas - 1)
  const inicial = paginaAtual * porPagina
  const visiveis: (Grupo & { trecho: Titulo[] })[] = []
  let acumulado = 0
  for (const grupo of grupos) {
    if (acumulado >= inicial + porPagina) break
    const de = Math.max(0, inicial - acumulado)
    const ate = Math.min(grupo.casas.length, inicial + porPagina - acumulado)
    if (de < ate) visiveis.push({ ...grupo, trecho: grupo.casas.slice(de, ate) })
    acumulado += grupo.casas.length
  }

  return <div className="lista-titulos">
    <div className="filtros-titulos">
      {!escopoFixo && <label>Exibir<select value={escopo} onChange={(e) => { setEscopo(e.target.value as Escopo); setPagina(0) }}>
        <option value="todos">Todos os títulos</option><option value="meus">Meus títulos</option><option value="disponiveis">Disponíveis</option>
      </select></label>}
      <label>Buscar título ou proprietário<input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(0) }} /></label>
      <label>Ordenar por<select value={ordem} onChange={(e) => { setOrdem(e.target.value as Ordem); setPagina(0) }}>
        <option value="tabuleiro">Posição no tabuleiro</option>
        <option value="casas-desc">Mais casas</option><option value="casas-asc">Menos casas</option>
        <option value="defesas-desc">Mais defesas</option><option value="valor-desc">Maior valor-base</option>
        <option value="valor-asc">Menor valor-base</option><option value="nome">Nome</option>
        <option value="aluguel-desc">Maior aluguel</option><option value="aluguel-asc">Menor aluguel</option>
      </select></label>
      <label>Companhias e especiais<select value={posicaoEspeciais}
        onChange={(e) => { setPosicaoEspeciais(e.target.value as PosicaoEspeciais); setPagina(0) }}>
        <option value="juntos">Na mesma ordem das cidades</option><option value="antes">Antes das cidades</option>
        <option value="depois">Depois das cidades</option>
      </select></label>
      <label>Agrupar por<select value={agrupamento} onChange={(e) => { setAgrupamento(e.target.value as Agrupamento); setPagina(0) }}>
        <option value="nenhum">Sem agrupamento</option><option value="jogador">Jogador</option><option value="cor">Cor do grupo</option>
      </select></label>
    </div>
    {renderizar && <label className="check"><input type="checkbox" checked={detalhada} onChange={(e) => {
      atualizarPreferencias({ titulosDetalhados: e.target.checked })
      setPagina(0)
    }} /> Mostrar detalhes dos títulos por padrão</label>}
    {renderizar && !detalhada && total > 0 && <button type="button" onClick={() => { setAbertos(!abertos); setAlteracaoAbertos((n) => n + 1) }}>
      {abertos ? 'Fechar todos os cards' : 'Abrir todos os cards'}
    </button>}
    {!total && <p>Nenhum título encontrado.</p>}
    {visiveis.map((grupo) => <section className="grupo-titulos" key={grupo.chave}>
      {grupo.nome && <h3>{grupo.cor && <span className="amostra-cor" style={{ background: grupo.cor }} />} {grupo.nome} · {grupo.casas.length}</h3>}
      <div className="cards-titulos">
        {grupo.trecho.map((casa) => {
          const base = bases.get(casa.tituloBaseId)
          const cotacao = cotacoes.get(casa.id)
          const cor = corExibida(base, casa.cor, cores, especiais)
          const bandeira = aparencia.bandeiras ? bandeiraTitulo(base) : undefined
          const ilustracao = aparencia.ilustracoes ? ilustracaoTitulo(base) : undefined
          return <article className="titulo-card" key={casa.id} style={cor ? {
            '--fundo-titulo-card': cor, '--texto-titulo-card': corDoTexto(cor),
          } as CSSProperties : undefined}>
            {renderizar ? <details key={`${detalhada}:${alteracaoAbertos}`} open={detalhada || abertos}>
              <summary><strong>{bandeira && <img className="bandeira-titulo" src={bandeira} alt="" />}
                {ilustracao && <span className="ilustracao-resumo" aria-hidden="true" style={{ maskImage: `url("${ilustracao}")` }} />}
                {nomeCasa(base, casa.nivel)}</strong><span className="melhorias-titulo"><ResumoCasas titulo={casa} /><ResumoDefesas titulo={casa} /></span></summary>
              <div className="titulo-card-detalhes">{renderizar(casa, detalhada)}</div>
            </details> : <strong>{nomeCasa(base, casa.nivel)}</strong>}
            <p className="dados-selecao-titulo">
              {localCidade(base) && <span>{localCidade(base)}</span>}
              <span>Casa no mapa · {casa.posX + 1}, {casa.posY + 1}</span>
              {base?.tipo !== 'ESPECIAL' && <>
                <span>Controle · {casa.jogadorId === null ? 'Banco' : nomes.get(casa.jogadorId) ?? `Jogador #${casa.jogadorId}`}</span>
                <span>Valor-base {dinheiro(casa.valorCentavos)}</span>
                {geografico(base) ? <>
                  <span>{casa.casas} {casa.casas === 1 ? 'casa' : 'casas'} · {casa.defesas} {casa.defesas === 1 ? 'defesa' : 'defesas'}</span>
                  <span>Aluguel atual {dinheiro(cotacao?.aluguelCentavos ?? 0)}</span>
                </> : cotacao?.pedagioCentavos !== undefined ?
                  <span>Pedágio atual {dinheiro(cotacao.pedagioCentavos)}</span> : cotacao?.taxaCentavos !== undefined &&
                  <span>Tarifa atual {dinheiro(cotacao.taxaCentavos)}</span>}
              </>}
            </p>
            {renderizar && <CotasTitulo titulo={casa} jogadores={jogadores} />}
            {selecionar && <button type="button" aria-pressed={selecionadoId === casa.id}
              onClick={() => selecionar(casa)}>{selecionadoId === casa.id ? 'Selecionado' : 'Selecionar'}</button>}
            {noTabuleiro && <button type="button" onClick={() => noTabuleiro(casa)}>Ver no tabuleiro</button>}
          </article>
        })}
      </div>
    </section>)}
    {totalPaginas > 1 && <div className="botoes pags-titulos">
      <button disabled={!paginaAtual} onClick={() => setPagina(paginaAtual - 1)}>Anteriores</button>
      <span>{paginaAtual + 1} / {totalPaginas}</span>
      <button disabled={paginaAtual + 1 >= totalPaginas} onClick={() => setPagina(paginaAtual + 1)}>Próximos</button>
    </div>}
  </div>
}

export function TitulosDoJogador({ nome = "Títulos", ...props }: DadosLista & { nome?: string }) {
  const [aberto, setAberto] = useState(false)
  return <details onToggle={(event) => setAberto(event.currentTarget.open)}>
    <summary>{nome}</summary>
    {aberto && <ListaTitulos {...props} escopoInicial="meus" escopoFixo />}
  </details>
}
