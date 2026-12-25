import { pesoNivelAluguel, saldoInicialDaPartida, type Configuracao, type NivelCasa } from '@core'
import { useFormatosNumericos } from './formatos.ts'

export function AjudaPrecos({ config }: { config: Configuracao }) {
  const { dinheiro } = useFormatosNumericos()
  return <details><summary>Como os preços acompanham a inflação</summary>
    <p>O índice de preços divide a média dos saldos pelo saldo inicial de {dinheiro(saldoInicialDaPartida(config))} e tem piso de 0,1. Com a opção de reservas privadas ativa, a média inclui os valores reservados para outros jogadores. O jogo multiplica os preços-base pelo índice e arredonda ao centavo. Uma tarifa de R$ 15,00 passa a R$ 22,50 com índice de 1,5. Um imposto de 4% sobre essa tarifa dá R$ 0,90.</p>
    <p>O índice atualiza valores de títulos, aluguéis, tarifas de balcão, benefícios e ordens de construção, demolição, defesa, ataque, dados e passagens. Preços negociados de cotas, prêmios de seguro, principais de empréstimos e transferências avulsas ficam em valores nominais. O índice acompanha o saldo médio, que pode variar fora da meta de inflação.</p>
  </details>
}

export function AjudaImpostos() {
  return <details><summary>Como o imposto é calculado e quando é cobrado</summary>
    <p>O governo multiplica o valor sujeito a imposto pela alíquota e arredonda ao centavo. Em compras e serviços, o pagador arca com o imposto sobre a parte que vai ao banco ou a outros jogadores. Quando há repasse, Materiais pode ter alíquota própria sobre sua parcela.</p>
    <p>O imposto se aplica a títulos e cotas, aluguéis, pedágios, construção, tarifa de demolição, defesa, ataque, dados, voos e prêmio de seguro. A seguradora paga sobre a cobertura que assume. O credor paga sobre o principal do empréstimo. Quem recebe o benefício social ou o bônus de Início paga sobre o crédito.</p>
    <p>Em transferências que também quitam dívidas, só o excedente é tributado. A quitação de dívida, o uso de passagem já paga, o crédito pela revenda da casa demolida e multas ficam fora da cobrança.</p>
    <p>O imposto adaptativo parte de 2,5%. Soma 0,5 ponto percentual por ponto de diferença entre a inflação observada e a meta, e mais 1 ponto percentual por ponto acima do limite. O resultado respeita a faixa configurada, que começa em 0% a 40%. Com a faixa padrão, inflação de 6%, meta de 2% e limite de 8%, fica em 4,5%. Alíquotas fixas seguem seus próprios valores.</p>
    <p>Da maior para a menor prioridade, o jogo procura a taxa de transação da companhia por nível, a taxa de transação da companhia, a taxa de companhia por nível, a taxa de companhia, a taxa geral da transação, o padrão fixo e o adaptativo. Uma taxa de 0% é uma isenção explícita.</p>
  </details>
}

export function AjudaCalculos({ config }: { config: Configuracao }) {
  const { numeroDePainel } = useFormatosNumericos()
  return <details><summary>Cálculos da partida</summary>
    <AjudaPrecos config={config} />
    <details><summary>Inflação e juros</summary>
      <p>Ao fim da rodada, o jogo divide a variação do saldo médio pelo valor absoluto da média anterior. O divisor tem piso de 1% do saldo inicial, com mínimo de um centavo. O jogo multiplica o resultado por 100 para obter a inflação em porcentagem.</p>
      <p>A inflação mede o caixa em circulação. O bônus do Início põe dinheiro em circulação. Uma compra a prazo gera dívida sem creditar caixa. A quitação ao banco retira dinheiro de circulação. Empréstimos entre jogadores transferem o principal do credor ao devedor.</p>
      <p>Os juros e os impostos adaptativos respondem à inflação. Uma alíquota fixa substitui o imposto adaptativo na operação correspondente. Juros acumulados aumentam a dívida e afetam o patrimônio, mesmo quando o caixa e a inflação medidos variam pouco.</p>
      <p>A meta e o limite de inflação aceitam valores acima de 100%. Ao elevar a meta acima do limite atual, o limite sobe junto. Você pode definir um limite maior para acionar a correção extra só mais tarde.</p>
      <p>Os juros por período partem de 0,25%. Somam 0,05 ponto percentual por ponto de diferença entre a inflação observada e a meta, e mais 0,10 ponto por ponto acima do limite. A taxa base fica entre 0% e 5% e incide sobre a dívida pendente ao fim do período configurado.</p>
      <p>Com juros sazonais, o jogo soma o adicional configurado à taxa variável nas rodadas previstas. A projeção mantém a inflação atual como referência e informa a mudança da próxima rodada. O adicional não incide sobre empréstimos com taxa fixa.</p>
      <p>Pedágios do banco, impostos, fianças e outras receitas entram no caixa social quando efetivamente pagos. Ao ativar o financiamento dos benefícios, cada passagem distribui até o percentual configurado do caixa atual. Tarifas-base abaixo de R$ 50 reduzem a parcela proporcionalmente. O valor inclui a parte do visitante e a dos cotistas.</p>
      <p>Os juros são compostos. O cálculo de cada período usa a dívida com os juros acumulados. Se ativado, o adicional por idade cresce gradualmente depois da carência e respeita o teto definido.</p>
      <p>Com a janela adaptativa, o bônus do Início aumenta ao cair a média das rodadas fechadas e diminui quando ela sobe. Ele varia entre um quarto e três vezes o bônus-base.</p>
      <p>Compras de títulos, bens e serviços entram na dívida, inclusive acima do saldo em caixa. Pagar dívidas, enviar dinheiro e liberar o principal de um empréstimo exigem caixa. O ajuste dos juros correntes soma ou subtrai pontos percentuais da taxa adaptativa. Os empréstimos contratados no mercado usam a taxa fixa escolhida pelo credor. A periodicidade da partida determina quando esses juros incidem sobre o saldo restante do empréstimo.</p>
    </details>
    <details><summary>Detenção e fiança</summary>
      <p>A detenção dura três turnos do próprio jogador. O primeiro é obrigatório. No segundo, pagar a fiança libera os dados na hora. No terceiro, a fiança custa metade, ou é possível cumprir o último turno e sair de graça.</p>
      <p>Antes de lançar, escolha os dados normais ou um dos pares alugados da carteira. O par escolhido é consumido e os demais ficam guardados. Os direitos +1 e −1 usam o par escolhido.</p>
      <p>Ao cumprir o primeiro turno, o jogo fixa o valor integral. Usa 10% do saldo inicial, multiplicado pelo índice de preços, pelo fator de inflação da última rodada e por 1 mais a alíquota padrão de imposto. O fator de inflação é 1 mais a inflação em decimal, com piso de 0,1. O pagamento vai direto ao banco em um único lançamento.</p>
    </details>
    <details><summary>Aluguéis, obras e patrimônio</summary>
      <p>O peso das casas soma a quantidade de cada nível multiplicada pelo peso configurado. Nesta partida, {[1, 2, 3, 4, 5].map(n => `N${n} vale ${numeroDePainel(pesoNivelAluguel(n as NivelCasa, config))}`).join(', ')}. O aluguel parte de {numeroDePainel(config.percentualAluguel ?? 10)}% do valor-base do título, multiplicado pelo índice de preços, pelo fator de casas e pelo fator de cor.</p>
      <p>O fator de casas nesta partida é <strong>{config.aluguel === 'EXPONENCIAL' ? `${config.baseAluguelExponencial ?? 1.75} elevado ao peso` : `1 + 2 × log na base ${config.baseAluguelLogaritmico ?? Math.E} de (1 + peso)`}</strong>. Cada cidade adicional da mesma cor que o dono controla acrescenta 15% ao fator de cor. As Olimpíadas aplicam o bônus da rodada ao aluguel da cidade-sede, antes do imposto.</p>
      <p>{config.percentualCasa === undefined ? 'Construir pelo banco custa a tarifa-base da construtora mais 5% do valor-base do imóvel por nível escolhido, com ajuste pelo índice de preços.' : `Construir pelo banco custa ${numeroDePainel(config.percentualCasa)}% do valor-base do imóvel por nível escolhido, com ajuste pelo índice de preços.`} Se o tabuleiro não tiver construtora daquele nível, a tarifa-base do banco é R$ 50,00. O preço por casa é arredondado antes de multiplicar pela quantidade. O imposto de construção pelo banco é calculado à parte.</p>
      <p>No mercado, o preço anunciado e a referência comparam a tarifa por casa, já corrigida pelo índice. {config.percentualCasa === undefined ? 'A cobrança da obra acrescenta 5% do valor-base atualizado do imóvel por nível.' : 'A cobrança usa a tarifa negociada, sem parcela adicional pelo imóvel.'} Uma ordem para qualquer construtora usa como referência a média das tarifas das construtoras do nível com dono. Na ausência delas, usa as tarifas do nível no tabuleiro ou a tarifa padrão.</p>
      <p>Com liquidação pelo custo, a venda ao banco usa o valor-base do título mais 80% do custo físico das casas ainda de pé, corrigidos pelo índice. A tarifa da construtora não compõe esse custo.</p>
      <p>No patrimônio, cada ponto de peso acrescenta 24% ao valor-base do título e cada defesa acrescenta {config.percentualDefesa === undefined ? 'R$ 15,00' : `${numeroDePainel(config.percentualDefesa)}% do valor-base por nível`} à base, antes de aplicar o índice. O patrimônio do jogador soma saldo, sua parte nos títulos e valores a receber, descontando a parte das dívidas ainda sem reserva no saldo.</p>
    </details>
  </details>
}
