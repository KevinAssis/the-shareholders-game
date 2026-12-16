# Evolução dos bots com regras variáveis

## Como os bots reagem

O servidor usa a configuração em vigor a cada decisão. Depois de uma votação aprovada que muda impostos, aluguel, mercado, construção, níveis de ataque, requisitos de balcão ou atributos de um título, os bots marcam para retirada seus pedidos de compra de cotas, trocas que propuseram e ordens de construção, ataque e defesa. Eles retiram essas ordens no próximo passo compatível do turno. Até lá, a oferta ainda pode ser aceita. As vendas públicas de cotas permanecem no mercado, inclusive as que protegem contra multas. As propostas recebidas seguem a análise do destinatário.

O histórico de preços e tentativas de venda é reiniciado nessas mudanças. Preferências observadas em trocas e recusas continuam associadas ao parceiro. As alterações na periodicidade dos juros afetam o planejamento sem apagar o histórico de negociações.

| Perfis | Decisões |
| --- | --- |
| Proprietário, Planejador, Retorno, Negociador, Investidor, Obras, Expansão e Prudente | Ajustam a reserva aos juros, o limite dos lances aos impostos e resultados públicos e o orçamento de compra de cotas ao custo tributado. A votação de liquidação reduz o horizonte das obras. |
| Híbrido | Usa a adaptação no código que filtra as alternativas da rede. Sem título, admite um prêmio maior para superar os últimos arremates. A rede mantém os pesos anteriores. |
| Negociador e Estrategista | Podem pedir apenas as cotas que faltam para o balcão. Observam concentração de títulos, arremates, ofertas visíveis e negócios anteriores para escolher parceiros e testar tarifas. |
| Estrategista | Avalia 24 trajetórias de até três rodadas a partir da posição atual. Quando gastar até a reserva expõe o bot a déficit em mais de quatro trajetórias, ele tenta cobrir a 20ª menor perda, até 60% do caixa inicial. |
| Básico e Estratégico | Conservam políticas simples. Consideram a votação de liquidação em compras tributadas e o Estratégico interrompe novos lances nessa situação. |

A projeção de caixa amostra dados e saídas dos cruzamentos com gerador próprio. Estima aluguéis líquidos da participação do bot e inclui impostos. A estimativa mantém o tabuleiro atual e não antecipa novos negócios, decisões futuras dos oponentes, seguros, bônus e passagens. A reserva reduz parte do risco e não garante solvência.

O ajuste de tarifas compara o valor unitário observado por oferta em duas faixas de preço, contando tentativas sem venda como zero. Exige ao menos duas observações em cada faixa. Considera ainda as últimas tarifas aceitas pelo parceiro e respeita o teto econômico calculado com concorrentes, balcão e impostos. Isso estima a resposta ao preço com poucos dados. Uma oferta pode ter ficado sem comprador por falta de demanda ou de caixa.

## Simulação e auditoria

O motor de regras em TypeScript executa as partidas na CPU. Cada processo recebe sementes próprias. O modo rápido aplica ações diretamente na partida isolada e preserva os dados anteriores necessários para medir as transferências. Se uma ação for recusada, o processo descarta a tentativa inteira e repete a semente com cópia por candidato. Erros inesperados interrompem o lote. O servidor de partidas reais preserva o isolamento por cópia. A opção `--referencia` desliga a execução direta no simulador.

A primeira auditoria comparou 5.000 partidas com quatro bots e oito rodadas nos dois modos, antes de alterar as estratégias. Os JSONs de resultado coincidiram byte a byte. Em oito processos, os lotes de 625 partidas levaram de 12,6 a 13,7 segundos no modo rápido e de 54,3 a 55,7 segundos com cópias. A comparação cobre placares, ações agregadas e métricas. Estados intermediários podem ter diferenças que não aparecem no resultado.

No meio de cada partida com mudança programada, o simulador chama a validação e a aplicação oficiais das novas regras de impostos, aluguel, ataque, construção e periodicidade dos juros. A mudança equivale ao efeito de uma aprovação. Os testes automatizados também exercitam votos de humanos. Nas ligas, o padrão alterna blocos com e sem mudança.

As sementes fixam o cenário inicial. Decisões diferentes podem consumir sorteios em ordens diferentes. As regras variam em combinações correlacionadas, sem cobrir todas as permutações. Uma partida com caixa negativo em algum fechamento entra na taxa de déficit, mesmo que o jogador se recupere. Não há eliminação automática por esse critério.

## Experimentos

Os lotes cobrem cinco etapas. Os totais contam partidas simuladas. A auditoria usa os dois modos em cada cenário, e a seleção repete cenários entre candidatos. O número de sementes diferentes é menor que o número de execuções.

| Etapa | Partidas | Desenho |
| --- | ---: | --- |
| Auditoria | 5.000 cenários por versão | Quatro bots, oito rodadas, mudanças na quinta |
| Busca evolutiva | 100.000 | Dez gerações com oito candidatos e 1.250 sementes compartilhadas por geração, oito rodadas |
| Liga | 30.000 | Quatro perfis distintos sorteados entre os 12, dez rodadas, metade com mudanças |
| Confirmação | 10.000 | Dois candidatos nas mesmas 5.000 sementes inéditas, 16 rodadas |
| Mapa grande | 5.000 | Quatro jogadores, 166 títulos e 12 rodadas |

A seleção, a confirmação e o mapa grande confrontam o Estrategista com Proprietário, Retorno e um quarto jogador que alterna entre Negociador e Planejador. Os assentos giram. A busca alterna gerações com e sem mudanças de regras. A nota é a fração de vitórias menos 0,1 por posição média abaixo do primeiro. Uma vitória empatada é dividida entre os líderes. A busca roda sem carregar um modelo novo no servidor. Para incluir risco na seleção futura, a opção `--penalidade-deficit 0.25` subtrai da nota um quarto da fração de partidas com algum fechamento negativo. O experimento abaixo manteve a penalidade em zero para preservar o critério anterior e avaliou o risco na confirmação.

### Antes e depois nas sementes de auditoria

Rodamos os dois modos de simulação novamente com as estratégias atualizadas. Os resultados de 5.000 cenários coincidiram entre modo rápido e referência. Em 60 partidas adicionais com grupos sorteados e registro de saldos, a comparação também passou, inclusive quando foi necessário descartar uma tentativa por ação inválida.

| Perfil | Déficit antes | Déficit depois | Trocas privadas antes | Trocas privadas depois |
| --- | ---: | ---: | ---: | ---: |
| Proprietário | 27,96% | 26,44% | 1,02 | 1,04 |
| Estrategista | 29,08% | 28,32% | 0,99 | 1,02 |
| Negociador | 28,20% | 26,16% | 1,02 | 1,04 |
| Retorno | 28,90% | 27,70% | 0,85 | 0,88 |
| Planejador | 29,03% | 26,81% | 0,88 | 0,90 |

As médias por participação sugerem maior proteção de caixa. Houve uma perda de liquidez. O volume médio de cotas transferidas por ordens e trocas, contando o lado recebido, caiu de 1.251,57 para 1.011,16 por partida (−19,2%). A soma dos quadrados das frações dos títulos controlados por cada jogador, excluindo títulos livres, passou de 0,332 para 0,328. Os dois conjuntos usam as mesmas sementes e alteram todas as estratégias juntas. Esses dados não isolam a contribuição de uma mudança individual.

### Confirmação do Estrategista

Cada versão jogou as mesmas 5.000 sementes. A RX 9060 XT calculou 20 mil reamostragens com reposição dos pares. Os intervalos de 95% indicam a diferença do finalista em relação ao inicial. Todas as comparações desta etapa já incluem as novas decisões adaptativas.

| Medida | Inicial | Finalista | Intervalo de 95% da diferença |
| --- | ---: | ---: | ---: |
| Vitórias | 1.152 (23,04%) | 1.163 (23,26%) | −0,76 a +1,22 ponto percentual |
| Posição média | 2,555 | 2,540 | −0,040 a +0,009 |
| Nota | 0,07492 | 0,07864 | −0,00792 a +0,01562 |
| Pelo menos um fechamento com déficit | 40,64% | 43,24% | +1,58 a +3,62 pontos percentuais |

Mantivemos os parâmetros iniciais. O finalista diminuiu a reserva de partida de 10% para 4%, reduziu o horizonte de dez para seis rodadas e o teto de lance de 140% para 108%. Manteve duas obras, com fatores de custo e agressividade de 1,179 e 0,515. A pequena vantagem na nota é incerta e a piora de caixa é consistente.

No grupo inicial, 27,08% dos Estrategistas tiveram déficit nas partidas com regras fixas e 54,20% naquelas com mudanças. As sementes são diferentes entre os grupos. As intervenções alteram cinco regras juntas, inclusive a frequência de cobrança de juros. Esse desenho não identifica o efeito isolado de uma delas.

### Liga de quatro jogadores com 32 e 58 títulos

Cada perfil enfrentou diferentes combinações de adversários. A taxa de vitória usa somente as mesas em que aquele bot participou. Os intervalos de Wilson de 95% são aproximados e descrevem a mistura de cenários testados.

| Perfil | Partidas | Vitórias | Intervalo de 95% | Posição média | Déficit |
| --- | ---: | ---: | ---: | ---: | ---: |
| Proprietário | 9981 | 46,76% | 45,78% a 47,74% | 2,02 | 17,09% |
| Híbrido | 10002 | 43,79% | 42,82% a 44,77% | 1,99 | 15,68% |
| Negociador | 10018 | 37,79% | 36,85% a 38,75% | 2,17 | 16,47% |
| Retorno | 10036 | 37,51% | 36,57% a 38,47% | 2,13 | 16,52% |
| Estrategista | 10012 | 37,10% | 36,15% a 38,05% | 2,21 | 17,63% |
| Planejador | 9982 | 36,57% | 35,63% a 37,52% | 2,21 | 17,74% |
| Prudente | 9973 | 17,67% | 16,93% a 18,43% | 2,50 | 15,38% |
| Obras | 9986 | 15,22% | 14,53% a 15,94% | 2,58 | 15,24% |
| Investidor | 9949 | 13,35% | 12,69% a 14,03% | 2,60 | 15,33% |
| Expansão | 10056 | 12,02% | 11,40% a 12,67% | 2,68 | 15,03% |
| Estratégico | 10011 | 1,23% | 1,03% a 1,46% | 3,45 | 30,28% |
| Básico | 9994 | 0,96% | 0,79% a 1,17% | 3,46 | 32,05% |

O Híbrido ficou sem controle de título em 2,92% dessas mesas, contra 2,46% do Proprietário. Isso mede controle no fechamento da décima rodada. Um bot pode ter cotas de outros títulos sem controlar nenhum deles.

### Análise de risco na GPU

A RX 9060 XT avaliou 61 reservas, de 0% a 60% do saldo inicial, em 840 mil janelas sobrepostas dos saldos da liga. Foram 51,24 milhões de avaliações financeiras. Cada uma desconta um gasto extra de até 20% do saldo inicial, respeitando a reserva e mantendo os fluxos das três rodadas seguintes como observados. Contamos em quantas janelas um saldo antes não negativo passou a negativo.

| Reserva | Gasto médio sobre o saldo inicial | Janelas com déficit adicional |
| --- | ---: | ---: |
| 4% | 17,43% | 15,33% |
| 10% | 16,32% | 12,03% |
| 20% | 14,91% | 8,20% |
| 30% | 13,73% | 5,68% |

As janelas não são partidas independentes. A compra hipotética não gera receitas no período e não altera as próximas decisões. O teste estima exposição a um gasto imprevisto. Ele não determina a reserva ótima para ganhar o jogo.

### Quatro jogadores em mapas de 166 títulos

Nas 5.000 partidas, Proprietário venceu 29,56% (intervalo de 95% de 28,31% a 30,84%), Estrategista 28,38% (27,15% a 29,65%) e Retorno 25,00% (23,82% a 26,22%). O quarto assento coube ao Negociador em 3.333 partidas e ao Planejador em 1.667. A diferença entre os dois primeiros é pequena. O Estrategista registrou déficit em 17,10% das partidas, contra 20,30% do Proprietário e 20,82% do Retorno. A média foi de 1.837 cotas transferidas por partida.

### Mesa cheia

Repetimos também as 72 sementes de 5001 a 5072 em mapas de 166 títulos com os 12 perfis em 20 rodadas, sem mudança programada. Proprietário ganhou 25 partidas, Estrategista 19 e Retorno 11. Negociador fechou 380 trocas, ou 5,28 por mesa, e ganhou seis partidas.

| Indicador do Híbrido | [Versão anterior](estrategista.md) | Versão adaptativa |
| --- | ---: | ---: |
| Lances | 219 | 214 |
| Arremates | 0 | 20 |
| Títulos controlados por mesa | 8,79 | 8,82 |
| Partidas sem controle de título na liquidação | 0 | 0 |
| Vitórias | 4 | 5 |

Todos os perfis mudaram de contexto ao mesmo tempo. Não é possível atribuir o resultado a um único ajuste. Também não é uma avaliação contra humanos. A recomendação da interface usa o tamanho de mapa testado mais próximo, com a transição no ponto médio entre 58 e 166 títulos. É uma orientação, sem evidência de uma mudança abrupta nessa fronteira.

## Reprodução

Execute os comandos na raiz após instalar as dependências do projeto. A liga usa Python e Node. A análise vetorizada requer PyTorch. Para ROCm, use `--device cuda`. O mesmo script aceita `--device cpu`.

~~~sh
python3 -B server/src/treino/liga.py --modo evolucao --verificar --inicio 1100001 --partidas 5000 --rodadas 8 --mudancas todas --lote 625 > auditoria.jsonl
python3 server/src/treino/evoluir.py --semente 1200001 --geracoes 10 --mesas 1250 --rodadas 8 --alternar-regras --so-selecao > busca.jsonl
python3 -B server/src/treino/liga.py --inicio 1300001 --partidas 30000 --rodadas 10 --fluxo --processos 4 --lote 500 > torneio.jsonl
python3 -B server/src/treino/liga.py --modo evolucao --partidas 5000 --rodadas 16 --inicio 1400001 > inicial.jsonl
python3 -B server/src/treino/liga.py --modo evolucao --partidas 5000 --rodadas 16 --inicio 1400001 --finalista busca.jsonl > finalista.jsonl
python3 -B server/src/treino/liga.py --modo evolucao --partidas 5000 --rodadas 12 --inicio 1500001 --lote 125 --grande > grande.jsonl
python3 -B server/src/treino/liga.py --inicio 5001 --modo todos --partidas 72 --rodadas 20 --lote 6 --mudancas nenhuma > cheia.jsonl
python3 -B server/src/treino/resumir_liga.py torneio.jsonl --separar virada
python3 -B server/src/treino/avaliar_caixa.py torneio.jsonl --device cuda
python3 -B server/src/treino/avaliar_caixa.py inicial.jsonl --comparar finalista.jsonl --device cuda
~~~
