# Memória de negociação e escolha dos dados

A memória pertence ao bot na partida. Não há treino durante a jogada nem transferência de dados entre mesas. O histórico de negócios guarda até 32 registros por bot. O Negociador, o Estrategista e o Híbrido dão mais peso a respostas recentes, com janela de 12 rodadas. Ambos os lados de uma troca aprendem qual título o parceiro aceitou receber. Uma ordem de compra visível sinaliza interesse. Os bots continuam exigindo benefício para os dois lados e verificando as multas.

Uma proposta que expira sem resposta evita a repetição do mesmo par de títulos por um tempo. O silêncio não conta como recusa. As recusas explícitas e retiradas do próprio autor têm efeitos diferentes. Quando mudam regras de preços, os bots abandonam os testes de preços anteriores e reavaliam suas ordens.

## Distribuidoras de combustível

O operador anuncia um lote de três aluguéis por vez e compara ofertas públicas de dados com o mesmo número de faces. Começa em 90% da tarifa de referência, testa um aumento de 10% se vendeu ou reduz 15% depois de uma tentativa sem venda. Os ajustes usam a tarifa antes da correção monetária.

Para decidir o lançamento, o bot compara o par normal com cada tipo em estoque. Considera as probabilidades das somas, a detenção pela terceira dupla, as escolhas de caminho, os aluguéis, as passagens e os bônus. Guarda o aluguel quando a vantagem não supera 0,5% do saldo inicial. Para comprar, os perfis que planejam rotas comparam ofertas visíveis com as opções de balcão, deduzem impostos e parcelas próprias e exigem vantagem também num cenário sem bônus ou novas aquisições. O cálculo estima o valor da próxima jogada. As escolhas futuras dos rivais continuam incertas.

## O que mudou nas partidas simuladas

Usamos as mesmas 2.048 sementes em quatro versões, totalizando 8.192 partidas de quatro bots sorteados, com 12 rodadas. As regras variam por semente. Metade das partidas teve alterações na sétima rodada. Cada execução começa com jogadores sem histórico. A referência é a v0.6.0. A versão com memória isolada inclui as mudanças nas propostas e a atualização do perfil do parceiro.

| Versão | Cotas transferidas por partida | Trocas por partida | Sem controle de título | Déficit grave |
| --- | ---: | ---: | ---: | ---: |
| Referência | 1.399,74 | 2,371 | 2,76% | 3,45% |
| Só memória | 1.399,73 | 2,375 | 2,76% | 3,45% |
| Só avaliação de compra após dupla | 1.443,79 | 2,515 | 2,28% | 3,30% |
| Conjunto | 1.446,95 | 2,527 | 2,21% | 3,28% |

O conjunto ganhou 47,22 cotas por partida, com intervalo aproximado de 95% entre +31,44 e +62,99. Avaliar a compra antes de lançar de novo após uma dupla já ganhou 44,05 cotas. A diferença adicional do conjunto sobre essa mudança ficou entre −4,81 e +11,14. A proporção de participantes que passaram uma rodada no negativo foi de 16,60% para 16,99%, com intervalo da diferença entre −0,37 e +1,15 ponto percentual. O déficit grave considera saldo abaixo de menos um saldo inicial. A medida de controle é distinta da posse de cotas.

Para repetir a amostra, use oito blocos de 256 sementes a partir de 931001, incrementando a primeira semente de cada bloco em 256. O primeiro comando é `npm run simular:bots -w server -- 256 12 931001 --liga --formulas --produtos`. Use `--curvas` no lugar de `--formulas` nos quatro últimos blocos e acrescente `--mudancas` nos blocos pares, numerando a partir de 1. Compare arquivos JSONL com `server/src/treino/liquidez.py`. O relatório de produtos requer a instrumentação nova.

## Produtos

O parâmetro `--produtos` registra anúncios, execuções de mercado e contratações diretas separadamente. Cada execução conta uma negociação concluída, inclusive por cruzamento automático. Uma ordem pode ser preenchida por várias negociações. Trocas privadas têm contagem própria. Ações diretas incluem construção, balcão, compra do banco e voo direto.

| Execuções de mercado com o conjunto | 2.048 partidas de 4 bots | 256 partidas de 12 bots |
| --- | ---: | ---: |
| Cotas | 29.416 | 15.729 |
| Ataques | 572 | 6.430 |
| Defesas | 576 | 1.960 |
| Casas | 512 | 2.194 |
| Dados | 42 | 1.106 |

Nas mesas de 12 bots, usamos 58 títulos, 16 rodadas e sementes de 717001 a 717256, em blocos de 32 com `--todos --titulos=58` e a mesma alternância de regras. Houve 44 ações diretas de voo ou passagem. O volume de cotas passou de 6.888,64 para 6.947,81, com intervalo da diferença entre −123,31 e +241,64. O déficit grave caiu de 16,63% para 14,13%. O tamanho da mesa, o saldo, o tabuleiro e a duração mudam entre as duas amostras, portanto não se pode isolar o efeito da quantidade de jogadores usando essas contagens.

Não houve execução de mercado de controle de propriedade, demolição, voo, seguro, empréstimo ou direitos +1 e −1 nessas amostras. Essa ausência também pode refletir regras desativadas ou falta de oferta. Para avaliar esses produtos é preciso criar situações com demanda e medir ganho e risco para ambos os lados. A memória adicional não mostrou ganho consistente contra outros bots. Seu efeito em mesas humanas permanece sem medição.

## Reavaliação com a v0.8.0

Desde a mudança na cobrança, o saldo da carteira pode incluir dinheiro comprometido. Os bots agora usam o saldo disponível para decidir investimentos. Para pagar uma conta comum, podem usar o dinheiro comprometido com ela. O principal de empréstimos tem tratamento separado. O simulador mede o saldo disponível no fechamento de cada rodada nas três versões. O comparador rejeita pares que misturem essa medição com o saldo bruto.

Comparamos a versão publicada (`14083ff`), a intermediária com memória e dados (`5be0441`) e a revisão com saldo disponível e previsão de destinos otimizada. Usamos o mesmo simulador nas três, com oito processos em CPU, 14 rodadas e as mesmas sementes por cenário. Ao todo foram 2.592 partidas. Déficit indica a parcela de jogadores que fecharam ao menos uma rodada com saldo disponível negativo. Déficit grave exige saldo abaixo do negativo do capital inicial.

| Mesa e indicador | v0.8.0 | Intermediária | Revisão |
| --- | ---: | ---: | ---: |
| 4 bots, cotas transferidas por partida | 1.501,79 | 1.562,63 | 1.640,37 |
| 4 bots, déficit | 30,70% | 32,23% | 22,23% |
| 4 bots, déficit grave | 6,28% | 6,71% | 3,91% |
| 12 bots, cotas transferidas por partida | 5.915,34 | 5.940,18 | 5.927,51 |
| 12 bots, déficit | 20,31% | 20,40% | 17,19% |
| 12 bots, déficit grave | 10,68% | 12,85% | 9,81% |

Com quatro bots, o intervalo aproximado de 95% da diferença entre a revisão e a v0.8.0 foi de +108 a +169 cotas e de −10,03 a −6,90 pontos percentuais de déficit. Com 12 bots, os intervalos foram de −233 a +258 cotas e de −7,72 a +1,47 pontos. Nessa mesa, a redução do déficit ficou mais clara na comparação com a intermediária (−5,85 a −0,57 pontos). As diferenças usam pares de partidas e aproximação normal. A amostra menor tem incerteza maior.

Na liga de quatro, o Híbrido terminou em primeiro por patrimônio em 90 de 266 participações, ante 89 na v0.8.0. A incidência de déficit caiu de 25,94% para 14,66%, mas as partidas encerradas sem controle de título passaram de 5 para 8. O Estrategista caiu de 94 para 73 primeiros lugares em 249 participações. Nas mesas de 12, passou de 13 para 22 em 96. Como todos os oponentes mudaram juntos, esses resultados sugerem investigar o efeito da reserva por perfil antes de alterar recomendações ou retreinar o Híbrido.

Na revisão, as mesas de quatro e 12 bots somaram 17.499 execuções de cotas, 2.045 de ataques, 1.057 de casas, 926 de defesas e 407 de dados. Mesmo com direitos habilitados, +1 e −1 só apareceram em compras diretas e declarações. Também houve voos diretos. Continuaram sem execução no mercado os sete produtos listados acima. O próximo experimento sugerido é avaliar os direitos de ajuste pela diferença entre os destinos alcançáveis e descontar o valor de guardar o direito antes de anunciá-lo.

Para reproduzir, use `npm run simular:bots -w server -- 96 14 985001 --liga --formulas --direitos --produtos` em oito blocos numerados de 0 a 7, somando 96 à semente inicial a cada bloco. Para 12 bots, use blocos de 12, primeira semente 1065001, incremento 12 e substitua `--liga` por `--todos --titulos=58`. Inclua `--sinuoso` nos blocos ímpares, `--compacto` nos blocos 2, 3, 6 e 7 e `--mudancas` nos quatro últimos. Use o simulador desta revisão também nas bases históricas. A instrumentação de execuções de mercado só está presente a partir da intermediária.

## Auditoria da partida

O servidor grava os eventos no próprio JSON da partida. Uma partida em andamento começa a registrar com a primeira ação correspondente após a atualização. Reiniciar o servidor preserva os eventos já gravados. Cada lista guarda os últimos 2.400 eventos e fica disponível no arquivo do servidor.

- `auditoriaMercado` guarda publicações, cancelamentos, expirações de trocas, trocas concluídas e execuções. Os registros incluem ID da ordem, autor, destinatários, quantidade, cotação, índice e taxa do banco por período, quando aplicáveis. Execuções registram comprador, vendedor, caixa e dívida dos dois antes e depois, taxa efetivamente contratada do empréstimo e administração e cotas antes e depois da transferência.
- `auditoriaEconomica` guarda decisões econômicas executadas pelos bots, recusas registradas antes de recorrer a outra ação, aluguéis em chegadas e serviços de construtoras e agências. Nas obras, inclui canal, companhia, título, nível, quantidade, preço bruto, casas e aluguel antes e depois. Os aluguéis incluem cobertura do seguro e a mudança no saldo e na dívida de quem chegou. Uma cobrança registrada ainda pode aguardar pagamento.

Os valores monetários dos registros usam centavos. `jurosBanco` é uma fração por período, enquanto as taxas das ordens e `jurosContratados` usam pontos percentuais. O histórico anterior à atualização permanece com os campos que já existiam.
