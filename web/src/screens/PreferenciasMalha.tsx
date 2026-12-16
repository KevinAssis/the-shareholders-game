import type { Configuracao, PreferenciasMalha as Dados } from '@core'
import { CampoConfiguracao } from './AjudaConfiguracao.tsx'

const campos = [
  ['quarteiroes', 'Quarteirões fechados', 'Um quarteirão fechado é uma área cercada por um circuito de ruas. Priorize menos para abrir o desenho ou mais para criar rotas alternativas.', ['Muito menos', 'Menos', 'Livre', 'Mais', 'Muito mais']],
  ['semSaida', 'Becos sem saída', 'Um beco sem saída é uma casa ligada a uma única vizinha. Mais becos favorecem trechos que exigem voltar por onde se entrou.', ['Muito menos', 'Menos', 'Livre', 'Mais', 'Muito mais']],
  ['comprimentoRuas', 'Comprimento das ruas retas', 'O comprimento conta casas consecutivas na horizontal ou na vertical. Ruas curtas favorecem curvas e interrompem trechos retos.', ['Bem mais curtas', 'Mais curtas', 'Livre', 'Mais longas', 'Bem mais longas']],
  ['cruzamentos', 'Cruzamentos', 'Um cruzamento tem três ou quatro vizinhas e oferece mais direções durante o movimento.', ['Muito menos', 'Menos', 'Livre', 'Mais', 'Muito mais']],
  ['orientacao', 'Direção predominante', 'Equilibra o total de ligações horizontais e verticais. Mantém os formatos e a proporção das propostas.', ['Mais vertical', 'Um pouco vertical', 'Livre', 'Um pouco horizontal', 'Mais horizontal']],
] as const

export function PreferenciasMalha({ malha, especiais, cruzamentos, alterar, alterarEspeciais, alterarCruzamentos }: {
  malha: Dados; especiais: Configuracao['especiaisNosBecos']; alterar: (dados: Dados) => void
  alterarEspeciais: (valor: Configuracao['especiaisNosBecos']) => void
  cruzamentos?: boolean; alterarCruzamentos: (valor: boolean) => void
}) {
  return <details><summary>Ruas e quarteirões</summary>
    <p>As preferências orientam o sorteio. Combine intensidades diferentes quando duas escolhas competirem.</p>
    <div className="campos">
      <CampoConfiguracao nome="Desenho das ruas" ajuda="Contorno com ruas longas liga a borda por trechos retos. Circuito sinuoso dobra a rua principal e abre poucas ligações entre os trechos, formando quarteirões grandes.">
        <select value={malha.modelo ?? 'sorteio'} onChange={(e) => alterar({ ...malha, modelo: e.target.value as Dados['modelo'] })}>
          <option value="sorteio">Sorteio padrão</option>
          <option value="contorno">Contorno com ruas longas</option>
          <option value="sinuoso">Circuito sinuoso</option>
        </select>
      </CampoConfiguracao>
      <CampoConfiguracao nome="Meta de quarteirões fechados" ajuda="O gerador tenta se aproximar do total. Em Contorno com ruas longas, deixar vazio usa cerca de 2 a 3 por 100 casas.">
        <input type="number" min="0" max="50011" step="1" placeholder="Automática" value={malha.metaQuarteiroes ?? ''}
          onChange={(e) => alterar({ ...malha, metaQuarteiroes: e.target.value === '' ? undefined : e.target.valueAsNumber })} />
      </CampoConfiguracao>
      <CampoConfiguracao nome="Meta de becos sem saída" ajuda="Em Contorno com ruas longas, deixar vazio usa cerca de 8 por 100 casas. Circuito sinuoso mantém a rua principal fechada.">
        <input disabled={malha.modelo === 'sinuoso'} type="number" min="0" max="50011" step="1" placeholder="Automática" value={malha.metaBecos ?? ''}
          onChange={(e) => alterar({ ...malha, metaBecos: e.target.value === '' ? undefined : e.target.valueAsNumber })} />
      </CampoConfiguracao>
      {campos.map(([chave, nome, ajuda, opcoes]) => <CampoConfiguracao key={chave} nome={nome} ajuda={ajuda}>
        <select value={malha[chave]} onChange={(event) => alterar({ ...malha, [chave]: Number(event.target.value) })}>
          {opcoes.map((opcao, i) => <option key={opcao} value={i - 2}>{opcao}</option>)}
        </select>
      </CampoConfiguracao>)}
      <CampoConfiguracao nome="Ocupação das bordas" ajuda="No sorteio padrão, escolha quanto preservar das bordas.">
        <select disabled={malha.modelo === 'contorno' || malha.modelo === 'sinuoso'} value={malha.bordas} onChange={(event) => alterar({ ...malha, bordas: event.target.value as Dados['bordas'] })}>
          <option value="preferir">Preferir as bordas</option><option value="preservar">Preservar as bordas</option>
          <option value="livre">Permitir aberturas</option>
        </select>
      </CampoConfiguracao>
      <CampoConfiguracao nome="Casas especiais nos becos" ajuda="Na aprovação, priorize ou evite becos para casas especiais. A preferência por cruzamentos tem prioridade para o Início, a Detenção e os Bancos Privados.">
        <select value={especiais} onChange={(event) => alterarEspeciais(event.target.value as Configuracao['especiaisNosBecos'])}>
          <option value="livre">Sem preferência</option><option value="priorizar">Priorizar becos</option><option value="evitar">Evitar becos</option>
        </select>
      </CampoConfiguracao>
      <CampoConfiguracao nome="Início, Detenção e Bancos Privados nos cruzamentos"
        ajuda="Prioriza casas com três ou quatro vizinhas. A Detenção ocupa o cruzamento disponível mais perto do Início pelo caminho mais curto nas ruas.">
        <input type="checkbox" checked={cruzamentos ?? false} onChange={(event) => alterarCruzamentos(event.target.checked)} />
      </CampoConfiguracao>
    </div>
  </details>
}
