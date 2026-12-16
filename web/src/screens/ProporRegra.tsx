import { useState, type FormEvent } from 'react'
import { bloqueiaCasasDoBancoPorCompanhia, camposDeTitulo, configuracaoPadrao, periodosJuros, regrasDeTitulo, regrasMercadoPadrao,
  regrasNumericas, regrasBooleanas, modosNiveisAtaque, valorRegraDeTitulo, type AcaoPartida,
  type CampoRegraBooleana, type CampoRegraDeTitulo, type CampoRegraNumerica, type Configuracao, type ImpostosConfigurados,
  type MudancaRegra, type PeriodicidadeJuros, type RegrasMercado, type Titulo, type TituloBase } from '@core'
import { CamposRegrasMercado } from './CamposRegrasMercado.tsx'
import { ConfigImpostos } from './ConfigImpostos.tsx'
import { dinheiro, localCidade, nomeCasa, numeroDePainel } from './formatos.ts'
import { DiferencasImpostos } from './ResumoVotoRegra.tsx'
import { diferencasImpostos } from './diferencasImpostos.ts'

const numeros = Object.keys(regrasNumericas) as CampoRegraNumerica[]
const booleanas = Object.keys(regrasBooleanas) as CampoRegraBooleana[]
type Opcao = CampoRegraNumerica | CampoRegraBooleana | 'NIVEIS_ATAQUE' | 'ALUGUEL' | 'PERIODICIDADE' | 'MERCADO' | 'CASAS_DO_BANCO' | 'IMPOSTOS' | 'TITULO' | 'BENEFICIO_SOCIAL'

export function ProporRegra({ config, titulos, bases, travado, executar }: {
  config: Configuracao
  titulos: Titulo[]
  bases: Map<number, TituloBase>
  travado: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
}) {
  const [opcao, setOpcao] = useState<Opcao>('lucroJusto')
  const [valor, setValor] = useState('')
  const [impostos, setImpostos] = useState<ImpostosConfigurados>(config.impostos ?? {})
  const [mercado, setMercado] = useState<RegrasMercado>()
  const [termo, setTermo] = useState('')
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
  const campoBooleano = booleanas.find((campo) => campo === opcao)
  const numero = Number(valor)
  const atualTitulo = titulo && valorRegraDeTitulo(titulo, campoTitulo, bases.get(titulo.tituloBaseId))
  const atualNumero = config[opcao as CampoRegraNumerica] ?? configuracaoPadrao[opcao as CampoRegraNumerica]
  const impostosMudaram = opcao === 'IMPOSTOS' && diferencasImpostos(config.impostos, impostos).length > 0
  const mercadoAtual = config.mercado ?? regrasMercadoPadrao
  const mercadoMudou = mercado && (mercado.prioridade !== mercadoAtual.prioridade || mercado.preco !== mercadoAtual.preco)
  const podeEnviar = opcao === 'IMPOSTOS' ? impostosMudaram : opcao === 'MERCADO' ? mercadoMudou : !!valor

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    let regra: MudancaRegra
    switch (opcao) {
      case 'NIVEIS_ATAQUE': regra = { tipo: 'NIVEIS_ATAQUE', valor: valor as keyof typeof modosNiveisAtaque }; break
      case 'ALUGUEL': regra = { tipo: 'ALUGUEL', valor: valor as Configuracao['aluguel'] }; break
      case 'PERIODICIDADE': regra = { tipo: 'PERIODICIDADE', valor: valor as PeriodicidadeJuros }; break
      case 'CASAS_DO_BANCO':
        if (valor !== 'bloquear' && valor !== 'permitir') return
        regra = { tipo: 'CASAS_DO_BANCO', valor: valor === 'bloquear' }
        break
      case 'MERCADO':
        if (!mercadoMudou) return
        regra = { tipo: 'MERCADO', valor: mercado }
        break
      case 'IMPOSTOS':
        if (!impostosMudaram) return
        regra = { tipo: 'IMPOSTOS', valor: impostos }
        break
      case 'TITULO':
      case 'BENEFICIO_SOCIAL':
        if (!titulo) return
        regra = { tipo: 'TITULO', tituloId: titulo.id, campo: campoTitulo, valor: numero }
        break
      default: regra = campoBooleano ? { tipo: 'OPCAO', campo: campoBooleano, valor: valor === 'sim' } :
        { tipo: 'NUMERO', campo: opcao as CampoRegraNumerica, valor: numero }
    }
    if (await executar({ tipo: 'VOTO', assunto: 'REGRA', regra })) {
      setValor('')
      setMercado(undefined)
    }
  }

  return <form onSubmit={(e) => void enviar(e)}>
    <label>Regra da proposta<select value={opcao} onChange={(e) => {
      setOpcao(e.target.value as Opcao)
      setValor('')
      setImpostos(config.impostos ?? {})
      setMercado(undefined)
      setTituloId(undefined)
      setTermo('')
    }}>
      <option value="ALUGUEL">Fórmula do aluguel</option>
      <option value="PERIODICIDADE">Periodicidade dos juros</option>
      <option value="MERCADO">Negociação automática no mercado</option>
      <option value="CASAS_DO_BANCO">Construção pelo banco nos níveis com dono</option>
      <option value="IMPOSTOS">Alíquotas de imposto</option>
      <option value="NIVEIS_ATAQUE">Comparação de níveis no combate</option>
      {booleanas.map((campo) => <option key={campo} value={campo}>{regrasBooleanas[campo]}</option>)}
      {numeros.map((campo) => <option key={campo} value={campo}>{regrasNumericas[campo].nome}</option>)}
      <option value="BENEFICIO_SOCIAL">Benefício social</option>
      <option value="TITULO">Valor-base, tarifa ou repasse de um título</option>
    </select></label>
    {campoBooleano && <>
      <p>Em vigor · {config[campoBooleano] ? 'Ativada' : 'Desativada'}</p>
      <label>Nova opção<select required value={valor} onChange={(e) => setValor(e.target.value)}>
        <option value="">Selecione</option>
        <option value="sim" disabled={config[campoBooleano] === true}>Ativar</option>
        <option value="nao" disabled={config[campoBooleano] !== true}>Desativar</option>
      </select></label>
    </>}
    {opcao === 'NIVEIS_ATAQUE' && <p>Ignorar: cada ataque destrói uma proteção. Bloquear: rejeita lotes inferiores à primeira proteção e soma a força dos demais. Somar força: sempre permite atacar. Defesas vêm antes das casas; os níveis têm a mesma pontuação para todos.</p>}
    {opcao === 'NIVEIS_ATAQUE' && <label>Comparação de níveis<select required value={valor} onChange={(e) => setValor(e.target.value)}>
      <option value="">Selecione</option>
      {Object.entries(modosNiveisAtaque).map(([modo, nome]) =>
        <option key={modo} value={modo} disabled={modo === (config.regraNiveisAtaque ?? 'IGNORAR')}>{nome}</option>)}
    </select></label>}
    {definicao && <>
      <p>Em vigor · {definicao.unidade === 'centavos' ? dinheiro(atualNumero ?? 0) : `${numeroDePainel(atualNumero ?? 0)} ${definicao.unidade}`}</p>
      {opcao === 'segundosPorTurno' && <p>Vale a partir do próximo turno. Zero desativa o relógio.</p>}
      {opcao === 'cotasParaBalcao' && <p>Zero desativa o acesso por cotas.</p>}
      {opcao === 'intervaloOlimpiadas' && <p>Zero desativa as próximas edições. Mudanças nas Olimpíadas valem a partir da rodada seguinte.</p>}
      {opcao === 'bonusInicioCentavos' && <p>O novo valor-base vale para as próximas passagens pelo Início após a aprovação. Zero desativa o bônus.</p>}
      <label>Novo valor ({definicao.unidade})<input type="number" required value={valor} onChange={(e) => setValor(e.target.value)}
        min={opcao === 'limiteInflacao' ? Math.max(config.metaInflacao, 0) : definicao.minimo}
        max={opcao === 'metaInflacao' ? config.limiteInflacao : definicao.maximo}
        step={definicao.unidade === '%' ? 'any' : 1} /></label>
      {definicao.unidade === 'centavos' && !!valor && <p>{dinheiro(numero)} antes do índice de preços.</p>}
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
        <label>Novo valor ({regrasDeTitulo[campoTitulo].unidade})<input type="number" required value={valor}
          onChange={(e) => setValor(e.target.value)} min="0" max={regrasDeTitulo[campoTitulo].maximo}
          step={campoTitulo === 'repasse' ? 'any' : 1} /></label>
        {campoTitulo !== 'repasse' && !!valor && <p>{dinheiro(numero)} de valor-base, antes do índice de preços.</p>}
      </>}
    </>}
    <button disabled={travado || !podeEnviar}>Enviar proposta</button>
  </form>
}
