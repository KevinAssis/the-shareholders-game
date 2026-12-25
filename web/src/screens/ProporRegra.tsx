import { CamposPausaTurno } from './CamposPausaTurno.tsx'
import { GuiaJuros } from './GuiaJuros.tsx'
import { useState, type FormEvent } from 'react'
import { EntradaMonetaria } from './EntradaMonetaria.tsx'
import { bloqueiaCasasDoBancoPorCompanhia, camposDeTitulo, configuracaoPadrao, periodosJuros, regrasDeTitulo, regrasMercadoPadrao,
  regrasNumericas, regrasBooleanas, modosNiveisAtaque, valorRegraDeTitulo, type AcaoPartida,
  type CampoRegraBooleana, type CampoRegraDeTitulo, type CampoRegraNumerica, type Configuracao, type ImpostosConfigurados,
  type MudancaRegra, type PausaTurno, type PeriodicidadeJuros, type RegrasMercado, type Titulo, type TituloBase } from '@core'
import { CamposRegrasMercado } from './CamposRegrasMercado.tsx'
import { ConfigImpostos } from './ConfigImpostos.tsx'
import { localCidade, nomeCasa, useFormatosNumericos } from './formatos.ts'
import { DiferencasImpostos } from './ResumoVotoRegra.tsx'
import { diferencasImpostos } from './diferencasImpostos.ts'
import { PreviaEconomia, regraTemPrevia } from './PreviaEconomia.tsx'

const numeros = Object.keys(regrasNumericas) as CampoRegraNumerica[]
const precos: CampoRegraNumerica[] = ['percentualPedagio', 'percentualAluguel', 'baseAluguelExponencial', 'baseAluguelLogaritmico', 'multiplicadorNiveisAluguel', 'percentualCasa', 'percentualDefesa', 'precoAtaquePorNivelCentavos', 'tarifaMaisUmCentavos', 'tarifaMenosUmCentavos', 'bonusInicioCentavos']
const booleanas = Object.keys(regrasBooleanas) as CampoRegraBooleana[]
type Opcao = CampoRegraNumerica | CampoRegraBooleana | 'NIVEIS_ATAQUE' | 'ALUGUEL' | 'PERIODICIDADE' | 'MERCADO' | 'CASAS_DO_BANCO' | 'IMPOSTOS' | 'TITULO' | 'BENEFICIO_SOCIAL' | 'PAUSA_TURNO'

export function ProporRegra({ config, titulos, bases, indice, caixaSocial, travado, executar }: {
  config: Configuracao
  titulos: Titulo[]
  bases: Map<number, TituloBase>
  indice?: number
  caixaSocial?: number
  travado: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
}) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const [opcao, setOpcao] = useState<Opcao>('lucroJusto')
  const [valor, setValor] = useState('')
  const [impostos, setImpostos] = useState<ImpostosConfigurados>(config.impostos ?? {})
  const [pausa, setPausa] = useState<PausaTurno | null>(config.pausaTurno ?? null)
  const [mercado, setMercado] = useState<RegrasMercado>()
  const [termo, setTermo] = useState('')
  const [buscaRegra, setBuscaRegra] = useState('')
  const [tituloId, setTituloId] = useState<number>()
  const [campoTitulo, setCampoTitulo] = useState<CampoRegraDeTitulo>('valorCentavos')
  const titulo = tituloId === undefined ? undefined : titulos.find(({ id }) => id === tituloId)
  const porTitulo = opcao === 'TITULO' || opcao === 'BENEFICIO_SOCIAL'
  const social = opcao === 'BENEFICIO_SOCIAL'
  const camposDisponiveis = (item: Titulo): CampoRegraDeTitulo[] => {
    const base = bases.get(item.tituloBaseId)
    if (!social) return camposDeTitulo(base)
    return base?.tipo === 'COMPANHIA' && base.subtipo === 'BENEFICIO_SOCIAL' ? ['taxaCentavos', 'repasse'] : []
  }
  const rotuloTitulo = (item: Titulo) => {
    const base = bases.get(item.tituloBaseId)
    return [nomeCasa(base, item.nivel), localCidade(base), `(${item.posX + 1}, ${item.posY + 1})`].filter(Boolean).join(' · ')
  }
  const opcoesTitulo = porTitulo ? titulos.filter((item) => camposDisponiveis(item).length > 0 &&
    (item.id === tituloId || rotuloTitulo(item).toLocaleLowerCase('pt-BR').includes(termo.trim().toLocaleLowerCase('pt-BR')))).slice(0, 60) : []
  if (porTitulo && titulo && camposDisponiveis(titulo).length && !opcoesTitulo.includes(titulo)) opcoesTitulo.unshift(titulo)
  const definicao = opcao in regrasNumericas ? regrasNumericas[opcao as CampoRegraNumerica] : undefined
  const EntradaNumero = definicao?.unidade === 'centavos' ? EntradaMonetaria : 'input'
  const EntradaTitulo = campoTitulo === 'repasse' ? 'input' : EntradaMonetaria
  const campoBooleano = booleanas.find((campo) => campo === opcao)
  const opcaoAtiva = campoBooleano && (config[campoBooleano] ?? configuracaoPadrao[campoBooleano] ?? false)
  const numero = Number(valor.replace(',', '.'))
  const atualTitulo = titulo && valorRegraDeTitulo(titulo, campoTitulo, bases.get(titulo.tituloBaseId))
  const padraoNumero = opcao === 'baseAluguelExponencial' ? 1.75 : opcao === 'baseAluguelLogaritmico' ? Math.E : opcao === 'multiplicadorNiveisAluguel' ? 0 : undefined
  const atualNumero = config[opcao as CampoRegraNumerica] ?? configuracaoPadrao[opcao as CampoRegraNumerica] ?? padraoNumero
  const formulaLegada = ['percentualCasa', 'percentualDefesa', 'precoAtaquePorNivelCentavos'].includes(opcao) && atualNumero === undefined
  const impostosMudaram = opcao === 'IMPOSTOS' && diferencasImpostos(config.impostos, impostos).length > 0
  const mercadoAtual = config.mercado ?? regrasMercadoPadrao
  const mercadoMudou = mercado && (mercado.prioridade !== mercadoAtual.prioridade || mercado.preco !== mercadoAtual.preco)
  const pausaMudou = (!pausa || pausa.inicio !== pausa.fim) &&
    (pausa?.inicio !== config.pausaTurno?.inicio || pausa?.fim !== config.pausaTurno?.fim)
  const podeEnviar = opcao === 'PAUSA_TURNO' ? pausaMudou : opcao === 'IMPOSTOS' ? impostosMudaram : opcao === 'MERCADO' ? mercadoMudou : !!valor

  function montarRegra(): MudancaRegra | undefined {
    switch (opcao) {
      case 'NIVEIS_ATAQUE': return { tipo: 'NIVEIS_ATAQUE', valor: valor as keyof typeof modosNiveisAtaque }
      case 'PAUSA_TURNO': return { tipo: 'PAUSA_TURNO', valor: pausa }
      case 'ALUGUEL': return { tipo: 'ALUGUEL', valor: valor as Configuracao['aluguel'] }
      case 'PERIODICIDADE': return { tipo: 'PERIODICIDADE', valor: valor as PeriodicidadeJuros }
      case 'CASAS_DO_BANCO':
        return valor === 'bloquear' || valor === 'permitir' ? { tipo: 'CASAS_DO_BANCO', valor: valor === 'bloquear' } : undefined
      case 'MERCADO':
        return mercadoMudou ? { tipo: 'MERCADO', valor: mercado } : undefined
      case 'IMPOSTOS':
        return impostosMudaram ? { tipo: 'IMPOSTOS', valor: impostos } : undefined
      case 'TITULO':
      case 'BENEFICIO_SOCIAL':
        if (!titulo || !Number.isFinite(numero) || numero < 0 || numero > regrasDeTitulo[campoTitulo].maximo) return
        return { tipo: 'TITULO', tituloId: titulo.id, campo: campoTitulo, valor: numero }
      default:
        if (campoBooleano) return { tipo: 'OPCAO', campo: campoBooleano, valor: valor === 'sim' }
        if (!definicao || !Number.isFinite(numero) || numero < definicao.minimo || numero > (definicao.maximo ?? Infinity)) return
        return { tipo: 'NUMERO', campo: opcao as CampoRegraNumerica, valor: numero }
    }
  }

  const regra = podeEnviar ? montarRegra() : undefined

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!regra) return
    if (await executar({ tipo: 'VOTO', assunto: 'REGRA', regra })) {
      setValor('')
      setMercado(undefined)
    }
  }

  const combinar = (nome: string) => nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .includes(combinarBusca)
  const combinarBusca = buscaRegra.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const especiais: [Opcao, string][] = [
    ['PAUSA_TURNO', 'Pausa noturna do relógio'],
    ['ALUGUEL', 'Fórmula do aluguel'], ['PERIODICIDADE', 'Periodicidade dos juros'],
    ['MERCADO', 'Negociação automática no mercado'], ['CASAS_DO_BANCO', 'Construção pelo banco nos níveis com dono'],
    ['IMPOSTOS', 'Alíquotas de imposto'], ['NIVEIS_ATAQUE', 'Comparação de níveis no combate'],
    ['BENEFICIO_SOCIAL', 'Benefício social'], ['TITULO', 'Valor-base, tarifa ou repasse de um título'],
  ]
  const manter = (chave: Opcao, nome: string) => chave === opcao || combinar(nome)
  return <><form onSubmit={(e) => void enviar(e)}>
    <label>Pesquisar regra<input type="search" value={buscaRegra} onChange={e => setBuscaRegra(e.target.value)} placeholder="Ex.: aluguel, juros, ataques" /></label>
    <label>Regra da proposta<select value={opcao} onChange={(e) => {
      setOpcao(e.target.value as Opcao)
      setValor('')
      setImpostos(config.impostos ?? {})
      setMercado(undefined)
      setTituloId(undefined)
      setTermo('')
    }}>
      <optgroup label="Fórmulas e regras gerais">{especiais.filter(([chave, nome]) => manter(chave, nome)).map(([chave, nome]) => <option key={chave} value={chave}>{nome}</option>)}</optgroup>
      <optgroup label="Opções">{booleanas.filter(campo => manter(campo, regrasBooleanas[campo])).map((campo) => <option key={campo} value={campo}>{regrasBooleanas[campo]}</option>)}</optgroup>
      <optgroup label="Preços e aluguéis">{precos.filter(campo => manter(campo, regrasNumericas[campo].nome)).map(campo => <option key={campo} value={campo}>{regrasNumericas[campo].nome}</option>)}</optgroup>
      <optgroup label="Valores e limites">{numeros.filter(campo => !precos.includes(campo) && manter(campo, regrasNumericas[campo].nome)).map((campo) => <option key={campo} value={campo}>{regrasNumericas[campo].nome}</option>)}</optgroup>
    </select></label>
    {campoBooleano && <>
      <p>Em vigor · {opcaoAtiva ? 'Ativada' : 'Desativada'}</p>
      <label>Nova opção<select required value={valor} onChange={(e) => setValor(e.target.value)}>
        <option value="">Selecione</option>
        <option value="sim" disabled={opcaoAtiva}>Ativar</option>
        <option value="nao" disabled={!opcaoAtiva}>Desativar</option>
      </select></label>
    </>}
    {opcao === 'NIVEIS_ATAQUE' && <p>Ignorar: cada ataque destrói uma proteção. Bloquear: rejeita lotes inferiores à primeira proteção e soma a força dos demais. Somar força: sempre permite atacar. Defesas vêm antes das casas; os níveis têm a mesma pontuação para todos.</p>}
    {opcao === 'NIVEIS_ATAQUE' && <label>Comparação de níveis<select required value={valor} onChange={(e) => setValor(e.target.value)}>
      <option value="">Selecione</option>
      {Object.entries(modosNiveisAtaque).map(([modo, nome]) =>
        <option key={modo} value={modo} disabled={modo === (config.regraNiveisAtaque ?? 'IGNORAR')}>{nome}</option>)}
    </select></label>}
    {opcao === 'PAUSA_TURNO' && <CamposPausaTurno pausa={pausa} mudar={setPausa} />}
    {definicao && <>
      <p>Em vigor · {formulaLegada ? 'Fórmula anterior' : definicao.unidade === 'centavos' ? dinheiro(atualNumero ?? 0) : `${numeroDePainel(atualNumero ?? (opcao === 'percentualAluguel' ? 10 : 0))} ${definicao.unidade}`}</p>
      {opcao === 'segundosPorTurno' && <p>Vale a partir do próximo turno. Zero desativa o relógio.</p>}
      {opcao === 'metaInflacao' && numero > config.limiteInflacao && <p>O limite de correção extra também sobe para {numeroDePainel(numero)}% se a proposta passar.</p>}
      {opcao === 'ajusteJurosPercentual' && <p>Soma ou subtrai pontos percentuais dos juros adaptativos por período. A taxa corrente tem piso de zero.</p>}
      {opcao === 'percentualTesouroPorBeneficio' && <p>Limita a parcela do caixa social que pode ser distribuída em cada passagem, incluindo o repasse aos cotistas.</p>}
      {opcao === 'cotasParaBalcao' && <p>Zero desativa o acesso por cotas.</p>}
      {opcao === 'intervaloOlimpiadas' && <p>Zero desativa as próximas edições. Mudanças nas Olimpíadas valem a partir da rodada seguinte.</p>}
      {opcao === 'bonusInicioCentavos' && <p>O novo valor-base vale para as próximas passagens pelo Início após a aprovação. Zero desativa o bônus.</p>}
      <label>Novo valor ({definicao.unidade})<EntradaNumero key={opcao} type={['baseAluguelExponencial', 'baseAluguelLogaritmico', 'multiplicadorNiveisAluguel'].includes(opcao) ? 'text' : 'number'} inputMode="decimal" required value={valor} onChange={(e) => {
        const novo = e.target.value
        if (['baseAluguelExponencial', 'baseAluguelLogaritmico', 'multiplicadorNiveisAluguel'].includes(opcao)) {
          const n = Number(novo.replace(',', '.'))
          const valido = /^\d+(?:[.,]\d*)?$/.test(novo) && n >= definicao.minimo && n <= (definicao.maximo ?? Infinity)
          e.target.setCustomValidity(valido ? '' : `Informe um número entre ${definicao.minimo} e ${definicao.maximo}.`)
        }
        setValor(novo)
      }}
        min={opcao === 'limiteInflacao' ? Math.max(config.metaInflacao, 0) : definicao.minimo}
        max={definicao.maximo}
        step={definicao.unidade === '%' || ['baseAluguelExponencial', 'baseAluguelLogaritmico', 'multiplicadorNiveisAluguel'].includes(opcao) ? 'any' : 1} /></label>
    </>}
    {opcao === 'ALUGUEL' && <>
      <p>Em vigor · {config.aluguel === 'EXPONENCIAL' ? 'Exponencial' : 'Logarítmica'}</p>
      <label>Nova fórmula<select value={valor} required onChange={(e) => setValor(e.target.value)}>
        <option value="">Selecione</option><option value="LOGARITMICO">Logarítmica</option><option value="EXPONENCIAL">Exponencial</option>
      </select></label>
    </>}
    {opcao === 'PERIODICIDADE' && <>
      <p>Em vigor · Por {periodosJuros[config.periodicidadeJuros ?? 'RODADA'].toLowerCase()}</p>
      <label>Nova periodicidade<select value={valor} required onChange={(e) => setValor(e.target.value)}>
        <option value="">Selecione</option>
        {Object.entries(periodosJuros).map(([chave, nome]) => <option key={chave} value={chave}>Por {nome.toLowerCase()}</option>)}
      </select></label>
    </>}
    {opcao === 'IMPOSTOS' && <>
      <ConfigImpostos impostos={impostos} alterar={setImpostos} />
      {impostosMudaram && <DiferencasImpostos antes={config.impostos} depois={impostos} />}
    </>}
    {opcao === 'MERCADO' && <>
      <p>Se a proposta for aprovada, as ordens em aberto passam a seguir as novas regras.</p>
      <CamposRegrasMercado regras={mercado ?? mercadoAtual} alterar={setMercado} />
    </>}
    {opcao === 'CASAS_DO_BANCO' && <>
      <p>Em vigor · {bloqueiaCasasDoBancoPorCompanhia(config) ? 'Bloqueada' : 'Permitida'}</p>
      <p>Nos níveis com uma construtora controlada, o bloqueio exige mercado ou visita ao balcão para quem não controla uma construtora do nível. O dono sempre pode comprar o próprio serviço pelo banco.</p>
      <label>Construção avulsa nos níveis com dono<select required value={valor} onChange={(e) => setValor(e.target.value)}>
        <option value="">Selecione</option>
        <option value="bloquear" disabled={bloqueiaCasasDoBancoPorCompanhia(config)}>Bloquear</option>
        <option value="permitir" disabled={!bloqueiaCasasDoBancoPorCompanhia(config)}>Permitir</option>
      </select></label>
    </>}
    {porTitulo && <>
      <label>Buscar título<input value={termo} onChange={(e) => setTermo(e.target.value)} /></label>
      <label>Título da proposta<select required value={tituloId ?? ''} onChange={(e) => {
        setTituloId(e.target.value ? Number(e.target.value) : undefined)
        setCampoTitulo(social ? 'taxaCentavos' : 'valorCentavos')
        setValor('')
      }}>
        <option value="">{social && !opcoesTitulo.length && !termo ? 'Nenhum Banco Privado nesta partida' : 'Selecione'}</option>
        {opcoesTitulo.map((item) => <option key={item.id} value={item.id}>{rotuloTitulo(item)}</option>)}
      </select></label>
      {titulo && <>
        <label>Campo do título<select value={campoTitulo} onChange={(e) => {
          setCampoTitulo(e.target.value as CampoRegraDeTitulo)
          setValor('')
        }}>
          {camposDisponiveis(titulo).map((campo) =>
            <option key={campo} value={campo}>{social ? campo === 'taxaCentavos' ? 'Valor-base do benefício' : 'Parcela dos cotistas' : regrasDeTitulo[campo].nome}</option>)}
        </select></label>
        <p>Em vigor · {atualTitulo === undefined ? 'Padrão do jogo' :
          campoTitulo === 'repasse' ? `${numeroDePainel(atualTitulo)}%` : dinheiro(atualTitulo)}</p>
        {social && <p>O banco paga o benefício quando alguém termina o movimento nesta casa. O valor-base é corrigido pelo índice de preços.</p>}
        <label>Novo valor ({regrasDeTitulo[campoTitulo].unidade})<EntradaTitulo type="number" required value={valor}
          onChange={(e) => setValor(e.target.value)} min="0" max={regrasDeTitulo[campoTitulo].maximo}
          step={campoTitulo === 'repasse' ? 'any' : 1} /></label>
      </>}
    </>}
    <button disabled={travado || !regra}>Enviar proposta</button>
    {['ajusteJurosPercentual', 'PERIODICIDADE', 'adicionalJurosAntigos', 'adicionalJurosSazonais'].includes(opcao) &&
      <GuiaJuros periodicidade={opcao === 'PERIODICIDADE' && valor ? valor as PeriodicidadeJuros : config.periodicidadeJuros} />}
  </form>
    {regraTemPrevia(regra) && <PreviaEconomia config={config} titulos={titulos} bases={bases}
      indice={indice} caixaSocial={caixaSocial} regra={regra} />}
  </>
}
