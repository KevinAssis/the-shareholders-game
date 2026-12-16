import { controlesDaMalha, type Configuracao, type PreferenciasMalha as Dados } from '@core'
import { Fragment } from 'react'
import { CampoConfiguracao } from './AjudaConfiguracao.tsx'

const intensidades = ['Muito menos', 'Menos', 'Sem preferência', 'Mais', 'Muito mais'] as const

export function PreferenciasMalha({ malha, especiais, cruzamentos, passagemInicio, alterar, alterarEspeciais, alterarCruzamentos, alterarPassagemInicio }: {
  malha: Dados; especiais: Configuracao['especiaisNosBecos']; alterar: (dados: Dados) => void
  alterarEspeciais: (valor: Configuracao['especiaisNosBecos']) => void
  cruzamentos?: boolean; alterarCruzamentos: (valor: boolean) => void
  passagemInicio?: boolean; alterarPassagemInicio: (valor: boolean) => void
}) {
  const modo = malha.modelo ?? 'sorteio'
  const controles = controlesDaMalha(malha)
  const campos = [
    ['comprimentoRuas', 'Comprimento das ruas retas',
      modo === 'sinuoso' ? 'Compara o comprimento médio das retas entre as dobras disponíveis para a grade.'
        : 'Favorece trechos com mais ou menos casas consecutivas em linha reta.',
      ['Bem mais curtas', 'Mais curtas', 'Sem preferência', 'Mais longas', 'Bem mais longas']],
    ['cruzamentos', 'Cruzamentos',
      modo === 'sinuoso' ? 'Favorece mais ou menos casas com três ou quatro vizinhas. Com a meta de quarteirões em branco, também ajusta quantas ligações o gerador tenta abrir entre as dobras.'
        : 'Favorece mais ou menos casas com três ou quatro vizinhas, que oferecem caminhos alternativos aos peões.',
      intensidades],
    ['orientacao', 'Direção predominante', 'Favorece mais ligações horizontais ou verticais entre as orientações que cabem na proporção escolhida.',
      ['Mais vertical', 'Um pouco vertical', 'Sem preferência', 'Um pouco horizontal', 'Mais horizontal']],
  ] as const
  const metas = [
    ['metaQuarteiroes', 'quarteiroes', 'quarteirões fechados', controles.preferirQuarteiroes, true,
      {
        sorteio: 'Informe quantas áreas cercadas por ruas você quer na proposta inteira. Deixe em branco para usar só a preferência relativa.',
        contorno: 'Informe quantas áreas cercadas por ruas você quer na proposta inteira. Com a meta em branco e sem preferência relativa, o gerador mira cerca de 2 a 3 quarteirões por 100 títulos.',
        sinuoso: 'Informe quantas áreas cercadas por ruas você quer na proposta inteira. O circuito principal já fecha um quarteirão. As ligações entre as dobras criam os demais. Com a meta em branco, a quantidade de ligações depende do tamanho e das preferências de quarteirões e cruzamentos.',
      }[modo],
      'Com a meta em branco, favorece propostas com mais ou menos áreas cercadas por ruas.'],
    ['metaBecos', 'semSaida', 'becos sem saída', controles.preferirBecos, controles.metaBecos,
      {
        sorteio: 'Informe quantas casas com uma única vizinha você quer na proposta inteira. Deixe em branco para usar só a preferência relativa.',
        contorno: 'Informe quantas casas com uma única vizinha você quer na proposta inteira. Com a meta em branco e sem preferência relativa, o gerador mira cerca de 8 becos por 100 títulos.',
        sinuoso: 'O Circuito sinuoso tenta manter a rota principal fechada. A meta e a preferência de becos ficam disponíveis nos outros modelos.',
      }[modo],
      modo === 'sinuoso' ? 'O Circuito sinuoso tenta manter a rota principal fechada.'
        : 'Com a meta em branco, favorece propostas com mais ou menos casas com uma única vizinha.'],
  ] as const

  return <details><summary>Ruas e quarteirões</summary>
    <p>Uma meta de 4 pede cerca de quatro quarteirões ou becos na proposta inteira. Com a meta em branco, escolha “Mais” ou “Menos” para orientar o sorteio sem pedir um total.</p>
    <div className="campos">
      <CampoConfiguracao nome="Desenho das ruas" ajuda="Sorteio padrão combina grades regulares com ruas sorteadas conforme as preferências. Contorno com ruas longas parte da borda e acrescenta trechos retos. Circuito sinuoso dobra uma rota fechada e liga alguns trechos entre si.">
        <select value={modo} onChange={(e) => alterar({ ...malha, modelo: e.target.value as Dados['modelo'] })}>
          <option value="sorteio">Sorteio padrão</option>
          <option value="contorno">Contorno com ruas longas</option>
          <option value="sinuoso">Circuito sinuoso</option>
        </select>
      </CampoConfiguracao>
      <CampoConfiguracao nome="Ocupar o máximo do tabuleiro"
        ajuda="Em todos os modelos, usa uma grade mais compacta e prioriza reduzir os vazios de 2 × 2 casas, especialmente nos cantos. A ocupação tem prioridade ao comparar propostas. Substitui o espaço extra na grade e respeita a proporção escolhida.">
        <input type="checkbox" checked={malha.ocuparTabuleiro ?? false}
          onChange={(event) => alterar({ ...malha, ocuparTabuleiro: event.target.checked })} />
      </CampoConfiguracao>
      {metas.map(([meta, relativa, nome, usaRelativa, usaMeta, ajudaMeta, ajudaRelativa]) => <Fragment key={meta}>
        <CampoConfiguracao nome={`Meta de ${nome}`} ajuda={ajudaMeta}>
          <input disabled={!usaMeta} type="number" min="0" max="50011" step="1" value={usaMeta ? malha[meta] ?? '' : ''}
            placeholder={!usaMeta ? 'Indisponível' : modo === 'sorteio' ? 'Sem meta' : 'Automática'}
            onChange={(e) => alterar({ ...malha, [meta]: e.target.value === '' ? undefined : e.target.valueAsNumber })} />
        </CampoConfiguracao>
        <CampoConfiguracao nome={`Preferência por ${nome}`}
          ajuda={usaMeta && !usaRelativa ? 'A meta numérica está em uso. Limpe a meta para escolher uma preferência relativa.' : ajudaRelativa}>
          <select disabled={!usaRelativa} value={usaRelativa ? malha[relativa] : ''}
            onChange={(e) => alterar({ ...malha, [relativa]: Number(e.target.value) })}>
            {!usaRelativa && <option value="">{usaMeta ? 'Segue a meta' : 'Indisponível'}</option>}
            {intensidades.map((opcao, i) => <option key={opcao} value={i - 2}>{opcao}</option>)}
          </select>
        </CampoConfiguracao>
      </Fragment>)}
      {campos.map(([chave, nome, ajuda, opcoes]) => <CampoConfiguracao key={chave} nome={nome} ajuda={ajuda}>
        <select value={malha[chave]} onChange={(event) => alterar({ ...malha, [chave]: Number(event.target.value) })}>
          {opcoes.map((opcao, i) => <option key={opcao} value={i - 2}>{opcao}</option>)}
        </select>
      </CampoConfiguracao>)}
      {modo === 'sinuoso' && <CampoConfiguracao nome="Limite de cruzamentos"
        ajuda="Define o máximo de casas com três ou quatro vizinhas. Use 6 para limitar a proposta a seis cruzamentos ou 0 para eliminá-los. O limite tem prioridade sobre a meta de quarteirões e pode exigir uma rota aberta. Deixe em branco para gerar sem limite.">
        <input type="number" min="0" max="50011" step="1" placeholder="Sem limite" value={malha.maximoCruzamentos ?? ''}
          onChange={(e) => alterar({ ...malha, maximoCruzamentos: e.target.value === '' ? undefined : e.target.valueAsNumber })} />
      </CampoConfiguracao>}
      <CampoConfiguracao nome="Ocupação das bordas" ajuda={{
        sorteio: 'Escolha quanto preservar das bordas. Permitir aberturas dá mais liberdade para distribuir ruas no interior.',
        contorno: 'O contorno é o ponto de partida deste modelo. A escolha manual de bordas fica disponível no Sorteio padrão.',
        sinuoso: 'As dobras do circuito determinam onde as ruas chegam às bordas. A escolha manual de bordas fica disponível no Sorteio padrão.',
      }[modo]}>
        <select disabled={!controles.bordas} value={controles.bordas ? malha.bordas : ''} onChange={(event) => alterar({ ...malha, bordas: event.target.value as Dados['bordas'] })}>
          {!controles.bordas && <option value="">Definida pelo modelo</option>}
          <option value="preferir">Preferir as bordas</option><option value="preservar">Preservar as bordas</option>
          <option value="livre">Permitir aberturas</option>
        </select>
      </CampoConfiguracao>
      <CampoConfiguracao nome="Casas especiais nos becos" ajuda="Vale na aprovação de propostas de qualquer modelo que tenham becos. A preferência por cruzamentos tem prioridade para o Início, a Detenção e os Bancos Privados.">
        <select value={especiais} onChange={(event) => alterarEspeciais(event.target.value as Configuracao['especiaisNosBecos'])}>
          <option value="livre">Sem preferência</option><option value="priorizar">Priorizar becos</option><option value="evitar">Evitar becos</option>
        </select>
      </CampoConfiguracao>
      <CampoConfiguracao nome="Início, Detenção e Bancos Privados nos cruzamentos"
        ajuda="Prioriza casas com três ou quatro vizinhas. A Detenção ocupa o cruzamento disponível mais perto do Início pelo caminho mais curto nas ruas.">
        <input type="checkbox" checked={cruzamentos ?? false} onChange={(event) => alterarCruzamentos(event.target.checked)} />
      </CampoConfiguracao>
      <CampoConfiguracao nome="Favorecer a passagem pelo Início"
        ajuda="Na aprovação, procura colocar o Início onde contorná-lo exige um desvio maior pelas ruas. No Circuito sinuoso, também aproxima os atalhos das curvas para preservar os trechos longos da rota principal. A preferência por cruzamentos continua valendo.">
        <input type="checkbox" checked={passagemInicio ?? false} onChange={(event) => alterarPassagemInicio(event.target.checked)} />
      </CampoConfiguracao>
    </div>
  </details>
}
