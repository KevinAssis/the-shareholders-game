import { useFormatosNumericos } from './formatos.ts'
import { CamposPausaTurno } from './CamposPausaTurno.tsx'
import { GuiaJuros } from './GuiaJuros.tsx'
import { useEffect, useRef, useState } from 'react'
import { EntradaMonetaria } from './EntradaMonetaria.tsx'
import { EntradaDecimal } from './EntradaDecimal.tsx'
import { pesoNivelAluguel, precosNovos, configuracaoPadrao, bloqueiaCasasDoBancoPorCompanhia, bonusInicioPadraoCentavos, limitePropostas, limiteGruposDeCidades, limiteValorCentavos, maximoEspacoExtra, minimoDeTitulos,
  periodosJuros, regrasMercadoPadrao, saldoInicialDaPartida,
  type CampoRegraBooleana, type Configuracao, type Distribuicao } from '@core'
import { AjudaConfiguracao, CampoConfiguracao } from './AjudaConfiguracao.tsx'
import { AjudaPrecos } from './AjudaEconomia.tsx'
import { ConfigImpostos } from './ConfigImpostos.tsx'
import { CamposRegrasMercado } from './CamposRegrasMercado.tsx'
import { PreferenciasMalha } from './PreferenciasMalha.tsx'
import { ReservasDoTabuleiro } from './ReservasDoTabuleiro.tsx'
import { IndicadorNivel3 } from './IndicadorNivel3.tsx'

const medidas: { chave: keyof Distribuicao; rotulo: string; ajuda: string }[] = [
  { chave: 'minimo', rotulo: 'Mínimo', ajuda: 'Menor valor permitido. Sorteios abaixo dele ficam no mínimo.' },
  { chave: 'maximo', rotulo: 'Máximo', ajuda: 'Maior valor permitido. Sorteios acima dele ficam no máximo.' },
  { chave: 'media', rotulo: 'Média', ajuda: 'Centro do sorteio. Os valores tendem a se concentrar perto dele.' },
  { chave: 'desvio', rotulo: 'Desvio padrão', ajuda: 'Espalhamento dos sorteios. Quanto maior, mais os resultados variam; zero fixa o valor na média.' },
]

const distribuicoes = [
  ['valor', 'Valor dos títulos (centavos)', 'Preço-base de compra de cada cidade ou companhia. O sorteio ocorre quando a proposta é aprovada. 25.000 centavos equivalem a R$ 250; o valor corrente acompanha a economia.'],
  ['taxa', 'Tarifas-base das companhias (centavos)', 'O servidor sorteia uma tarifa-base para cada companhia. 1.500 centavos equivalem a R$ 15. A tarifa entra no pedágio, no voo direto, e no aluguel de dados no local. Na casa de benefício social, é a base do valor pago ao jogador. O jogo multiplica a tarifa pelo índice de preços do momento. Com índice 1,5, R$ 15 passam a R$ 22,50.'],
  ['repasse', 'Repasse a materiais (%)', 'Percentual do preço de construção, ataque ou defesa que vai para a fornecedora de Materiais do mesmo nível. Exemplo: 25% de R$ 40 equivale a R$ 10.'],
  ['participacaoSocial', 'Participação da companhia no benefício (%)', 'Percentual do benefício social pago aos cotistas quando alguém passa ou para num Banco Privado com dono. Enquanto estiver com o banco, quem passa ou para recebe o valor integral antes dos impostos.'],
] as const

const camposNumericos: Partial<Record<keyof Configuracao, string>> = {
  cotasParaBalcao: "Número mínimo de cotas na própria companhia para usar seu balcão em qualquer turno. Zero desativa o acesso por cotas.",
  segundosPorTurno: 'Zero desativa o relógio. O tempo vale para todo o turno, inclusive duplas. Ao esgotar, o jogo conclui o trajeto já iniciado por sorteio e passa a vez.',
  quantidade: 'Total de títulos do tabuleiro, incluindo cidades, companhias e casas especiais. O mínimo depende das reservas e do número de jogadores.',
  gruposCidades: 'Cada grupo tem sua própria cor. As cidades são divididas de maneira equilibrada e embaralhadas no tabuleiro. Ter mais de uma cidade do mesmo grupo aumenta o aluguel. O padrão é cinco grupos.',
  propostas: 'Quantidade de alternativas geradas antes de distribuir os títulos. Com a ocupação compacta, os formatos com menor área têm prioridade.',
  proporcao: 'Razão máxima entre o lado maior e o menor da grade. Com 1,8, uma grade de 10 casas de altura pode ter até 18 de largura.',
  espacoExtra: 'Aumenta a área mínima da grade sem acrescentar títulos. Contorno com ruas longas e Circuito sinuoso já reservam espaço para o desenho das ruas. A opção de ocupação compacta substitui este ajuste.',
  metaInflacao: 'Inflação desejada ao fim de cada rodada, medida pela mudança no saldo médio. A diferença entre a inflação observada e a meta ajusta os juros e o imposto adaptativo.',
  limiteInflacao: 'Quando a inflação observada ultrapassa este limite, o jogo aplica uma correção extra sobre os juros e o imposto adaptativo. A meta precisa ser menor ou igual ao limite.',
  monopolio: 'Percentual de cotas controladas em um mesmo tipo de companhia acima do qual pode haver multa. Ofertas públicas a preço justo reduzem a exposição.',
  cidadesAdjacentes: 'Limite de concentração em um conjunto de cidades conectadas pelos lados. Cotas parciais contam proporcionalmente.',
  lucroJusto: 'Margem percentual usada para comparar ordens com a cotação atual. Uma margem de 15% permite considerar justo oferecer por até R$ 115 um título cotado a R$ 100.',
  carenciaOfertaMulta: 'Número de rodadas completas em que uma oferta pública de venda de cotas deve ficar aberta para atenuar a multa. Com carência 1, uma oferta publicada na rodada 3 começa a contar no fechamento da rodada 4, se o preço continuar justo.',
  intervaloOlimpiadas: 'Use zero para desativar. Com intervalo 3, as sedes são definidas no início das rodadas 3, 6, 9 e assim por diante. O bônus dura até o fim da rodada da sede.',
  intervaloLeiloes: 'Zero desativa. Na rodada indicada, o jogo sorteia um título livre e suspende sua compra no balcão. Lances fechados são resolvidos no fim da rodada.',
  baseAluguelExponencial: 'Base elevada ao peso das casas quando a fórmula exponencial estiver ativa. O padrão é 1,75.',
  baseAluguelLogaritmico: 'Base do logaritmo aplicado a 1 mais o peso das casas. O padrão é o número de Euler, aproximadamente 2,718.',
  percentualPedagio: 'Aplica-se apenas às transportadoras, ao passar ou parar. Com tarifa corrigida de R$ 15, 50% cobra R$ 7,50 antes do imposto. Use 100% para a tarifa integral ou 0% para passagem gratuita.',
  multiplicadorNiveisAluguel: 'Zero usa o número do nível como peso. Valor positivo usa o multiplicador elevado ao nível menos um.',
  tarifaMaisUmCentavos: 'Preço-base de balcão de um direito +1. É corrigido pelo índice de preços e pode mudar por votação.',
  tarifaMenosUmCentavos: 'Preço-base de balcão de um direito −1. É corrigido pelo índice de preços e pode mudar por votação.',
  intervaloJurosSazonais: 'Zero desativa. Nas rodadas múltiplas do intervalo, o juro variável recebe o adicional sazonal. O jogo anuncia a mudança com uma rodada de antecedência.',
  adicionalJurosSazonais: 'Pontos percentuais somados à taxa variável na rodada sazonal. Empréstimos com taxa fixa mantêm a taxa contratada.',
  bonusOlimpiadas: 'Percentual acrescentado ao aluguel da cidade-sede durante a rodada. Com 50%, um aluguel de R$ 100 passa a R$ 150 antes do imposto.',
  saldoInicialTesouroSocialCentavos: 'Saldo inicial do caixa social em centavos. Os pagamentos efetivos ao banco alimentam esse caixa durante a partida.',
  percentualTesouroPorBeneficio: 'Limite da parcela do caixa efetivamente arrecadado que pode ser distribuída numa passagem. Tarifas abaixo de R$ 50 reduzem o benefício proporcionalmente; tarifas maiores não ultrapassam o teto.',
  ajusteJurosPercentual: 'Pontos percentuais somados aos juros adaptativos a cada período. Valores negativos reduzem a taxa corrente até zero. Adicionais sazonais e por idade da dívida são calculados à parte.',
  janelaBonusInicio: 'Quantidade de rodadas usadas para suavizar a média. Zero usa o bônus indexado tradicional. Com a janela ativa, o bônus aumenta se a média cair e diminui se a média subir.',
  carenciaJurosAntigos: 'Quantidade de rodadas completas antes de haver adicional em uma dívida variável.',
  adicionalJurosAntigos: 'Acréscimo em pontos percentuais por rodada além da carência. Zero desativa. A taxa resultante incide no período de cobrança escolhido.',
  tetoJurosAntigos: 'Teto em pontos percentuais para a parte da taxa que aumenta com a idade da dívida.',
  taxaVoo: 'Adicional percentual para passagens que permitem sair de qualquer casa. A categoria com dado opcional usa o dobro desse adicional.',
}

export function CamposConfiguracaoPartida({ config, alterar, maximoTitulos = 50011 }: {
  config: Configuracao; alterar?: (dados: Configuracao) => void; maximoTitulos?: number
}) {
  const { numeroDePainel } = useFormatosNumericos()
  const [busca, setBusca] = useState('')
  const [encontrados, setEncontrados] = useState(0)
  const area = useRef<HTMLDivElement>(null)
  const anteriores = useRef(new Map<HTMLDetailsElement, boolean>())
  useEffect(() => {
    const termo = busca.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const raiz = area.current
    if (!raiz) return
    const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const grupos = [...raiz.querySelectorAll<HTMLDetailsElement>('details:not(.ajuda-configuracao)')]
    const principais = [...raiz.querySelectorAll<HTMLDetailsElement>('.campos-configuracao-partida > details, :scope > details')]
    principais.forEach((g, i) => { g.id = `secao-config-${i}` })
    const campos = [...raiz.querySelectorAll<HTMLElement>('.campo-com-ajuda, .formula-configuracao, .aliquota-consulta, label:has(> input), label:has(> select)')]
      .filter(c => !c.closest('.busca-configuracoes-campo, .previa-economia') && (!c.matches('label') || !c.closest('.campo-com-ajuda, .formula-configuracao')))
    if (termo && anteriores.current.size === 0) for (const g of grupos) anteriores.current.set(g, g.open)
    let total = 0
    for (const campo of campos) {
      const nome = normalizar(campo.textContent ?? '')
      const nomeGrupo = grupos.filter(g => g.contains(campo))
        .map(g => normalizar(g.querySelector(':scope > summary')?.textContent ?? '')).join(' ')
      const corresponde = !termo || nome.includes(termo) || nomeGrupo.includes(termo)
      campo.hidden = !corresponde
      if (termo && corresponde) total++
    }
    for (const grupo of grupos.reverse()) {
      const resumo = normalizar(grupo.querySelector(':scope > summary')?.textContent ?? '')
      const tem = !termo || resumo.includes(termo) || campos.some(c => !c.hidden && grupo.contains(c))
      grupo.hidden = !tem
      if (termo && tem) grupo.open = true
      else if (!termo && anteriores.current.has(grupo)) grupo.open = anteriores.current.get(grupo)!
    }
    if (!termo) anteriores.current.clear()
    setEncontrados(total)
  }, [busca, config])
  const atualizar = (dados: Configuracao) => alterar?.(dados)

  function numero(chave: keyof Configuracao, rotulo: string, minimo: number, maximo: number | undefined, passo: number | 'any' = 1) {
    const Entrada = String(chave).endsWith('Centavos') ? EntradaMonetaria : 'input'
    const padrao = chave === 'baseAluguelExponencial' ? 1.75 : chave === 'baseAluguelLogaritmico' ? Math.E : 0
    if (['baseAluguelExponencial', 'baseAluguelLogaritmico', 'multiplicadorNiveisAluguel'].includes(chave)) return <CampoConfiguracao key={chave} nome={rotulo} ajuda={camposNumericos[chave] ?? ''}>
      <EntradaDecimal minimo={minimo} maximo={maximo ?? 10} valor={Number(config[chave] ?? padrao)} mudar={valor => atualizar({ ...config, [chave]: valor })} />
    </CampoConfiguracao>
    return <CampoConfiguracao key={chave} nome={rotulo} ajuda={camposNumericos[chave] ?? ''}>
      <Entrada required type="number" min={minimo} max={maximo} step={passo} value={Number(config[chave] ?? configuracaoPadrao[chave] ?? padrao)}
        onChange={(e) => {
          const valor = e.target.valueAsNumber || 0
          atualizar(chave === 'metaInflacao'
            ? { ...config, metaInflacao: valor, limiteInflacao: Math.max(config.limiteInflacao, valor) }
            : { ...config, [chave]: valor })
        }} />
    </CampoConfiguracao>
  }

  function opcao(chave: CampoRegraBooleana, nome: string, ajuda: string) {
    return <CampoConfiguracao nome={nome} ajuda={ajuda}><input type="checkbox" checked={config[chave] ?? configuracaoPadrao[chave] ?? false}
      onChange={(e) => atualizar({ ...config, [chave]: e.target.checked })} /></CampoConfiguracao>
  }

  return <div className="busca-configuracoes" ref={area} onInvalidCapture={(evento) => {
    if (!busca) return
    const campo = evento.target as HTMLElement
    setBusca('')
    requestAnimationFrame(() => { campo.closest('details')?.setAttribute('open', ''); campo.focus() })
  }}>
    <header><h3>Encontre uma configuração</h3><p>Pesquise pelo nome ou pela explicação e abra as seções para ajustar a partida.</p></header>
    <label className="busca-configuracoes-campo">Pesquisar configurações
      <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Ex.: aluguel, juros, ataques" />
    </label>
    {busca.trim() && <p role="status">{encontrados ? `${encontrados} configurações encontradas` : 'Nenhuma configuração encontrada.'}</p>}
    <nav className="navegacao-configuracoes" aria-label="Seções de configuração">
      {['Partida e tabuleiro', 'Posição dos títulos', 'Ataques e defesas', 'Olimpíadas', 'Movimento, investimentos e eventos', 'Valores, taxas e economia', 'Negociação automática no mercado', 'Impostos'].map((nome, i) =>
        <a href={`#secao-config-${i}`} key={nome} onClick={() => { const g = area.current?.querySelectorAll<HTMLDetailsElement>('.campos-configuracao-partida > details, :scope > details')[i]; if (g) g.open = true }}>{nome}</a>)}
    </nav>
    <fieldset className="campos-configuracao-partida" disabled={!alterar}>
      <details open><summary>Partida e tabuleiro</summary>
      <CampoConfiguracao nome="Sortear a ordem dos turnos" ajuda="Humanos e bots entram no mesmo sorteio quando a partida começa.">
        <input type="checkbox" checked={config.sortearTurnos !== false}
          onChange={(e) => atualizar({ ...config, sortearTurnos: e.target.checked })} />
      </CampoConfiguracao>
      {numero('cotasParaBalcao', 'Cotas para comprar no balcão à distância', 0, 1000)}
      <div className="campos">
        {numero('quantidade', 'Número de títulos', minimoDeTitulos(config.minimoPorCompanhia, config.reservasCompanhias, 0, config.quantidadesCompanhias), maximoTitulos)}
        {numero('segundosPorTurno', 'Tempo por turno (segundos, 0 sem limite)', 0, 604800)}
        <CamposPausaTurno pausa={config.pausaTurno} mudar={pausaTurno => atualizar({ ...config, pausaTurno })} />
        <CampoConfiguracao nome="Saldo inicial por jogador (centavos)"
          ajuda="Valor que cada jogador cadastrado recebe ao iniciar a partida. O padrão é R$ 1.500,00. Esse valor é a referência do índice de preços e da fiança. Quem entrar depois recebe o saldo médio dos jogadores presentes.">
          <EntradaMonetaria required min="1" max={limiteValorCentavos}
            value={saldoInicialDaPartida(config)}
            onChange={(e) => atualizar({ ...config, saldoInicialCentavos: e.target.valueAsNumber || 0 })} />
        </CampoConfiguracao>
        {numero('gruposCidades', 'Grupos de cidades', 1, limiteGruposDeCidades(config.quantidade, config.reservasCompanhias, 0, config.quantidadesCompanhias))}
        {numero('propostas', 'Número de propostas', 2, limitePropostas(config.quantidade))}
        {numero('proporcao', 'Proporção máxima entre lados', 1.1, 4, .1)}
        {!config.malha.ocuparTabuleiro && numero('espacoExtra', 'Espaço extra na grade (%)', 0, maximoEspacoExtra)}
        <CampoConfiguracao nome="Fórmula do aluguel"
          ajuda="O aluguel parte do percentual configurado do valor do título e considera economia e bônus de cor. A fórmula exponencial amplifica mais rápido cada nível de casas. A logarítmica dá aumentos menores conforme o nível sobe.">
          <select value={config.aluguel} onChange={(e) => atualizar({ ...config, aluguel: e.target.value as Configuracao['aluguel'] })}>
            <option value="LOGARITMICO">Logarítmica</option><option value="EXPONENCIAL">Exponencial</option>
          </select>
        </CampoConfiguracao>
        <CampoConfiguracao nome="Cobrança dos juros"
          ajuda="Rodada cobra após todos jogarem. Jogada cobra quando termina o turno de qualquer jogador. Minuto cobra a cada virada de minuto do relógio. O juro incide sobre a dívida pendente.">
          <select value={config.periodicidadeJuros} onChange={(e) => atualizar({
            ...config, periodicidadeJuros: e.target.value as Configuracao['periodicidadeJuros'],
          })}>
            {Object.entries(periodosJuros).map(([valor, nome]) => <option key={valor} value={valor}>Por {nome.toLowerCase()}</option>)}
          </select>
        </CampoConfiguracao>
        <CampoConfiguracao nome="Restringir construção pelo banco nos níveis com dono"
          ajuda="Ativado por padrão. Nos níveis com uma construtora controlada, quem não controla uma construtora desse nível precisa negociar no mercado ou visitar um balcão. O dono sempre pode contratar o serviço da própria construtora pelo banco. A regra pode mudar por votação.">
          <input type="checkbox" checked={bloqueiaCasasDoBancoPorCompanhia(config)}
            onChange={(e) => atualizar({ ...config, bloquearCasasDoBancoPorCompanhia: e.target.checked })} />
        </CampoConfiguracao>
      </div>
      <PreferenciasMalha malha={config.malha} especiais={config.especiaisNosBecos}
        cruzamentos={config.especiaisNosCruzamentos}
        passagemInicio={config.priorizarPassagemInicio}
        alterar={(malha) => atualizar({ ...config, malha })}
        alterarEspeciais={(especiaisNosBecos) => atualizar({ ...config, especiaisNosBecos })}
        alterarCruzamentos={(especiaisNosCruzamentos) => atualizar({ ...config, especiaisNosCruzamentos })}
        alterarPassagemInicio={(priorizarPassagemInicio) => atualizar({ ...config, priorizarPassagemInicio })} />
      <ReservasDoTabuleiro config={config} alterar={atualizar} />
      </details>
      <details><summary>Posição dos títulos</summary>
        <p>As escolhas orientam a distribuição ao aprovar uma proposta. As distâncias são medidas pelo caminho mais curto pelas ruas.</p>
        <div className="campos">
          {([
            ['separarCompanhias', 'Separar companhias do mesmo tipo', 'Afasta, por exemplo, duas construtoras mesmo que tenham níveis diferentes.'],
            ['separarCores', 'Separar cidades do mesmo grupo de cor', 'Dá prioridade a reduzir a concentração de cidades da mesma cor nas mesmas ruas.'],
            ['aeroportosLonge', 'Afastar aeroportos do Início', 'Prioriza casas que exigem mais passos a partir do Início. Combine com a separação de companhias para espalhar os aeroportos também entre si.'],
          ] as const).map(([campo, nome, ajuda]) => <CampoConfiguracao key={campo} nome={nome} ajuda={ajuda}>
            <input type="checkbox" checked={config.distribuicaoTitulos?.[campo] ?? false} onChange={(e) => atualizar({
              ...config, distribuicaoTitulos: { separarCompanhias: false, separarCores: false, aeroportosLonge: false,
                ...config.distribuicaoTitulos, [campo]: e.target.checked },
            })} />
          </CampoConfiguracao>)}
        </div>
      </details>
      <details><summary>Ataques e defesas</summary>
        <div className="campos">
          <CampoConfiguracao nome="Comparação de níveis" ajuda="Ignorar: cada ataque destrói uma proteção. Bloquear: rejeita ataques inferiores à primeira proteção; os demais somam força. Somar força: sempre permite atacar. Em ambos, ataques, defesas e casas têm a mesma pontuação por nível.">
            <select value={config.regraNiveisAtaque ?? 'IGNORAR'} onChange={(e) => atualizar({ ...config, regraNiveisAtaque: e.target.value as Configuracao['regraNiveisAtaque'] })}>
              <option value="IGNORAR">Ignorar níveis</option><option value="BLOQUEAR">Bloquear ataque inferior</option><option value="EQUIVALENCIA">Somar força dos ataques</option>
            </select>
          </CampoConfiguracao>
          {numero('fatorNiveisAtaque', 'Valor de cada nível em relação ao anterior', 2, 4)}
          <CampoConfiguracao nome="Ataques superiores removem mais defesas" ajuda="Opção mantida por compatibilidade: agora todo lote usa sua força completa e pode atingir várias defesas e casas.">
            <input type="checkbox" checked={config.ataqueSuperiorMultiplo ?? false} onChange={(e) => atualizar({ ...config, ataqueSuperiorMultiplo: e.target.checked })} />
          </CampoConfiguracao>
        </div>
      </details>
      <details><summary>Olimpíadas</summary>
        <div className="campos">
          {numero('intervaloOlimpiadas', 'Intervalo em rodadas (0 desativa)', 0, 100000)}
          {numero('bonusOlimpiadas', 'Bônus de aluguel (%)', 0, 10000, .01)}
          {opcao('candidaturaOlimpiadas', 'Permitir candidaturas', 'Na rodada anterior, cada jogador pode candidatar uma cidade e oferecer patrocínio. O maior lance válido vence. Sem candidata válida, a sede é sorteada.')}
        </div>
      </details>
      <details><summary>Movimento, investimentos e eventos</summary>
        <div className="campos">
          {opcao('direitosMovimento', 'Direitos de movimento +1 e −1', 'Distribuidoras vendem direitos separados no mercado e no balcão. O jogador declara antes de lançar. Depois de ver os dados, usa ou descarta o direito.')}
          {numero('tarifaMaisUmCentavos', 'Direito +1 (centavos)', 0, limiteValorCentavos)}
          {numero('tarifaMenosUmCentavos', 'Direito −1 (centavos)', 0, limiteValorCentavos)}
          {numero('intervaloLeiloes', 'Leilão a cada quantas rodadas', 0, 100000)}
          {opcao('contratosOperacao', 'Permitir contratos de operação', 'O controlador pode ceder temporariamente a operação da companhia por um preço e uma comissão nas receitas.')}
          {opcao('acompanharTitulos', 'Detalhar histórico e retorno dos títulos', 'Registra visitas, recebimentos e investimentos por título e por jogador. No detalhe, veja como uma nova obra mudaria o aluguel.')}
          {opcao('liquidarObrasPorCusto', 'Liquidar obras pelo custo registrado', 'Na liquidação, casas rendem até 80% do custo físico registrado, ajustado pelo índice. Casas removidas perdem o valor correspondente.')}
        </div>
      </details>
      <details><summary>Valores, taxas e economia</summary>
        <div className="formulas-configuracao">
          <h4>Preços proporcionais</h4>
          <p>Aluguel usa um percentual do valor-base do imóvel. Casa e defesa usam o percentual multiplicado pelo nível. O ataque usa o preço fixo por nível. No mercado, o preço é definido livremente na oferta. Deixe desmarcado para manter a fórmula anterior.</p>
          <div className="campos">
            {numero('percentualPedagio', 'Pedágio (% da tarifa de transporte)', 0, 1000, 'any')}
            {numero('baseAluguelExponencial', 'Base do aluguel exponencial', 1.01, 10, 'any')}
            {numero('baseAluguelLogaritmico', 'Base do logaritmo de aluguel', 1.01, 10, 'any')}
            {numero('multiplicadorNiveisAluguel', 'Multiplicador dos níveis das casas (0 usa soma dos níveis)', 0, 10, 'any')}
          </div>
          <p>Peso por casa · {[1, 2, 3, 4, 5].map(n => `N${n}: ${numeroDePainel(pesoNivelAluguel(n as 1 | 2 | 3 | 4 | 5, config))}`).join(' · ')}</p>
          {([
            ['percentualAluguel', 'Aluguel básico (% do título)', precosNovos.percentualAluguel],
            ['percentualCasa', 'Casa (% do título)', precosNovos.percentualCasa],
            ['percentualDefesa', 'Defesa (% do título)', precosNovos.percentualDefesa],
            ['precoAtaquePorNivelCentavos', 'Ataque por nível (centavos)', precosNovos.precoAtaquePorNivelCentavos],
          ] as const).map(([chave, nome, sugestao]) => <div className="formula-configuracao" key={chave}>
            <label><input type="checkbox" checked={config[chave] !== undefined} onChange={e => atualizar({
              ...config, [chave]: e.target.checked ? sugestao : undefined,
            })} /> {nome}</label>
            {config[chave] !== undefined && (chave === 'precoAtaquePorNivelCentavos'
              ? <EntradaMonetaria aria-label={nome} min="0" max={limiteValorCentavos} required value={config[chave]}
                onChange={e => atualizar({ ...config, [chave]: e.target.valueAsNumber || 0 })} />
              : <input aria-label={nome} type="number" min="0" max={1000} step="any" required value={config[chave]}
                onChange={e => atualizar({ ...config, [chave]: e.target.valueAsNumber || 0 })} />)}
          </div>)}
          <IndicadorNivel3 config={config} />
        </div>
        <div className="campos">
          {opcao('comprarComDividas', 'Permitir compras com dívidas', 'Usa o saldo em caixa para autorizar cada transação. Compras em aberto podem acumular dívidas. O saldo só diminui quando o jogador paga, e os juros continuam sujeitos às regras da partida.')}
          {opcao('financiarAcimaDoCaixa', 'Financiar compras acima do caixa', 'Permite assumir dívidas mesmo quando o valor da compra supera o saldo em caixa. O pagamento continua sujeito ao caixa disponível.')}
          {opcao('beneficioComArrecadacao', 'Financiar Bancos Privados com o caixa social', 'Pagamentos ao banco entram no caixa quando efetivados. Cada passagem distribui até o percentual configurado do caixa atual.')}
          {numero('saldoInicialTesouroSocialCentavos', 'Saldo inicial do caixa social (centavos)', 0, limiteValorCentavos)}
          {numero('percentualTesouroPorBeneficio', 'Limite do caixa por passagem (%)', 0, 100, 'any')}
          {opcao('indiceComReservas', 'Incluir reservas privadas no índice', 'O índice de preços e a inflação incluem valores já reservados para pagar outros jogadores. Assim a quitação de uma dívida privada não cria um salto artificial de inflação.')}
          {numero('janelaBonusInicio', 'Janela do bônus do Início (rodadas)', 0, 30)}
          {numero('carenciaJurosAntigos', 'Carência das dívidas antigas (rodadas)', 0, 100000)}
          {numero('adicionalJurosAntigos', 'Acréscimo por rodada de atraso (p.p.)', 0, 20, 'any')}
          {numero('tetoJurosAntigos', 'Teto do acréscimo por idade (p.p.)', 0, 20, 'any')}
          {numero('intervaloJurosSazonais', 'Juros sazonais a cada quantas rodadas', 0, 100000)}
          {numero('adicionalJurosSazonais', 'Adicional sazonal (pontos percentuais)', 0, 20, 'any')}
        </div>
        <AjudaPrecos config={config} />
        <CampoConfiguracao nome="Bônus do Início (centavos)"
          ajuda="Valor-base recebido ao passar ou parar no Início durante o movimento. O jogo corrige esse valor pelo índice de preços e aplica o imposto correspondente. Zero desativa o bônus. Uma votação pode alterar o valor durante a partida.">
          <EntradaMonetaria required min="0" max={limiteValorCentavos}
            value={config.bonusInicioCentavos ?? bonusInicioPadraoCentavos}
            onChange={(e) => atualizar({ ...config, bonusInicioCentavos: e.target.valueAsNumber || 0 })} />
        </CampoConfiguracao>
        {distribuicoes.map(([chave, titulo, texto]) =>
          <fieldset key={chave} className="distribuicao-config"><legend>{titulo}</legend>
            <AjudaConfiguracao nome={titulo} texto={texto} />
            <div className="campos">
              {medidas.map(({ chave: medida, rotulo, ajuda }) =>
                <CampoConfiguracao key={medida} nome={rotulo} ajuda={ajuda}>
                  {(() => { const Entrada = chave === 'valor' || chave === 'taxa' ? EntradaMonetaria : 'input'; return <Entrada type="number" min="0" max={chave === 'repasse' || chave === 'participacaoSocial' ? 100 : 100000000}
                    step=".01" required value={config[chave][medida]}
                    onChange={(event) => atualizar({ ...config, [chave]: { ...config[chave], [medida]: event.target.valueAsNumber || 0 } })} /> })()}
                </CampoConfiguracao>)}
            </div>
          </fieldset>)}
        <div className="campos">
          {numero('ajusteJurosPercentual', 'Ajuste dos juros correntes (p.p. por período)', -20, 20, 'any')}
          {numero('metaInflacao', 'Meta de inflação por rodada (%)', -100, undefined, 'any')}
          {numero('limiteInflacao', 'Limite de inflação (%)', Math.max(0, config.metaInflacao), undefined, 'any')}
        </div>
        <GuiaJuros periodicidade={config.periodicidadeJuros} />
        <div className="campos">
          {numero('monopolio', 'Limite de cotas por tipo (%)', 0, 100, .1)}
          {numero('cidadesAdjacentes', 'Limite de cidades adjacentes', 1, 50011)}
          {numero('lucroJusto', 'Margem de preço justo (%)', 0, 1000, .1)}
          {numero('carenciaOfertaMulta', 'Carência de ofertas para a multa (rodadas)', 1, 100)}
          {numero('taxaVoo', 'Adicional de voo remoto (%)', 0, 10000, .1)}
        </div>
      </details>
      <details><summary>Negociação automática no mercado</summary>
        <CamposRegrasMercado regras={config.mercado ?? regrasMercadoPadrao}
          alterar={alterar && ((mercado) => atualizar({ ...config, mercado }))} />
      </details>
    </fieldset>
    <ConfigImpostos impostos={config.impostos} alterar={alterar && ((impostos) => alterar({ ...config, impostos }))} />
  </div>
}
