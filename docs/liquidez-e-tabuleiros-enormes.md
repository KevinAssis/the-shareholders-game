# Liquidez e escolha de bots por tamanho do tabuleiro

## O que mudou

Os perfis com estratégia de mercado podem atender ordens de compra de cotas, inclusive quando já atingiram a reserva de caixa. Antes, essa iniciativa ficava concentrada no Negociador. Eles priorizam o maior prêmio em relação à referência entre os pedidos visíveis. Os limites abaixo são decisões dos bots. As regras de negociação para os humanos continuam iguais.

- Transferem até 200 cotas por operação, descontando as já anunciadas. Mantêm 600 cotas nos títulos que controlam. Nas participações de terceiros, guardam 100 cotas ou o mínimo maior exigido para acesso ao balcão de uma companhia.
- Em geral exigem 99% da referência. Com menos de 15% do saldo inicial disponível para investir, podem aceitar 94% em um título sem casas.
- Ao atender o pedido de outro bot, descontam do saldo dele pelo menos 25% do caixa inicial ou a reserva básica maior do perfil. O lote inclui o imposto no cálculo de quanto o comprador consegue pagar. Essa precaução se aplica à venda iniciada pelo bot. Ordens que cruzam automaticamente continuam seguindo as regras da partida.
- Na avaliação de obras, o crédito que o bot espera receber de um visitante fica limitado a um saldo inicial além da média de caixa dos rivais. Com horizonte superior a uma rodada, descarta projetos que ultrapassem esse teto de aluguel ou que só acrescentem valor de revenda depois de esgotada a capacidade de pagamento. O objetivo é evitar que aluguéis exponenciais façam uma obra parecer lucrativa por gerar dívidas difíceis de receber.

## Comparação com a revisão f702a2e

Testamos alternativas em quatro mil sementes com quatro bots por mesa. Confirmamos a escolhida em outras quatro mil, sorteando quatro dos 12 perfis sem reposição. Cada versão jogou as mesmas sementes por 12 rodadas, com 32 ou 58 títulos. Em metade das mesas, impostos, aluguel, regras de ataque, construção e frequência dos juros mudaram na sétima rodada. As estratégias podem consumir sorteios em sequências diferentes depois da primeira decisão divergente.

| Indicador na confirmação | Antes | Depois | Intervalo de 95% da diferença |
| --- | ---: | ---: | ---: |
| Cotas transferidas por partida | 1.041,63 | 1.250,52 | +196,35 a +221,44 |
| Cotas negociadas em dinheiro | 654,46 | 838,15 | +174,13 a +193,24 |
| Trocas privadas por partida | 2,013 | 2,070 | +0,021 a +0,094 |
| Parceiros por jogador | 1,777 | 1,824 | +0,035 a +0,059 |
| Jogadores com déficit | 23,69% | 23,83% | −0,44 a +0,72 p.p. |
| Rodadas negativas por jogador | 1,208 | 1,221 | −0,020 a +0,046 |
| Jogadores com déficit grave | 18,08% | 9,59% | −9,11 a −7,86 p.p. |
| Sem controle de títulos ao final | 3,01% | 3,24% | −0,01 a +0,47 p.p. |

O volume conta o lado recebido de cada transferência. A medida de parceiros conta contrapartes distintas. Déficit significa pelo menos uma rodada encerrada com saldo negativo. Definimos déficit grave como saldo abaixo de menos um saldo inicial. Os intervalos usam a média das diferenças por par de mesas e 1,96 erros padrão. A redução dos déficits graves é clara. Os dados admitem pequenas variações em qualquer direção na frequência de déficit e na falta de títulos.

## Testes por centena

Em cada tamanho simulamos 48 mesas com um bot de cada perfil, 20 rodadas, R$ 10 mil de saldo inicial, bônus de R$ 5 mil e leilões a cada cinco rodadas. Os assentos giram quatro vezes. Em 24 mesas há mudanças de regras na 11ª rodada. Os lotes usam sementes distintas. O critério principal é o número de vitórias na liquidação oficial. A posição média ajuda a interpretar os resultados.

O número de rodadas permanece fixo. Nos mapas maiores, uma parte menor do tabuleiro pode ser visitada. Os dados medem esse tipo de partida com bots. A força relativa pode mudar em partidas longas ou com humanos.


| Títulos | Proprietário | Estrategista | Retorno | Híbrido | Negociador | Planejador | Outros |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 200 | 11 | **16** | 4 | 5 | 5 | 5 | 2 |
| 300 | **12** | 9 | 5 | 4 | 8 | 9 | 1 |
| 400 | **13** | 9 | 9 | 8 | 3 | 5 | 1 |
| 500 | 14 | **15** | 7 | 5 | 6 | 1 | 0 |
| 600 | **17** | 12 | 6 | 3 | 7 | 2 | 1 |
| 700 | **13** | 7 | 11 | 7 | 6 | 3 | 1 |
| 800 | **11** | **11** | 6 | 9 | 6 | 5 | 0 |
| 900 | **12** | 6 | 10 | 7 | 9 | 4 | 0 |
| 1000 | **11** | 9 | **11** | 5 | 7 | 5 | 0 |
| 1100 | **15** | 12 | 6 | 7 | 2 | 5 | 1 |
| 1200 | 11 | **16** | 5 | 5 | 8 | 3 | 0 |
| 1300 | 7 | 8 | **12** | 7 | 6 | 8 | 0 |
| 1400 | **13** | 10 | 6 | 9 | 8 | 1 | 1 |
| 1500 | **15** | 8 | 11 | 8 | 2 | 3 | 1 |

A interface mantém a categoria pequena até 112 títulos. Na faixa grande, que inclui 200, usamos também 48 partidas extras com 166 títulos. Proprietário, Estrategista e Negociador venceram 37, 35 e 22 das 144 partidas. A partir de 400 títulos a indicação passa a Proprietário, Estrategista e Retorno. Venceram respectivamente 152, 123 e 100 das 576 partidas nessa faixa. A escolha de 400 é uma convenção de interface. A amostra por centena é pequena para afirmar que o melhor perfil muda a cada variação de 100 títulos.

## Reprodução

Use uma pasta nova ao trocar de código, para evitar reutilizar resultados antigos. O script valida os lotes e salva o andamento em `progresso.json`. Para comparar a liquidez, gere `antes.jsonl` na revisão f702a2e com os mesmos argumentos usados para `depois.jsonl`.

~~~sh
python3 -B server/src/treino/centenas.py resultados > centenas.json
python3 -B server/src/treino/liga.py --inicio 2399857 --modo todos --titulos 166 --grande --partidas 48 --rodadas 20 --lote 24 --processos 2 > t166.jsonl
python3 -B server/src/treino/liga.py --inicio 2600001 --modo liga --partidas 4000 --rodadas 12 --processos 3 --lote 250 > depois.jsonl
python3 -B server/src/treino/liquidez.py antes.jsonl depois.jsonl
~~~

## Partidas com os preços proporcionais

A classificação por tamanho acima foi medida com a economia anterior. Para conferir os bots com as novas fórmulas, repetimos 192 sementes, com os 12 perfis e 16 rodadas, em duas condições. As 384 partidas começaram com aluguel de 20%, casa de 33% e defesa de 25% do valor do imóvel, além de ataque de R$ 70. Casa, defesa e ataque usam o multiplicador de nível.

Na segunda execução de cada semente, o simulador alterou os preços na rodada 9 para 12%, 65%, 8% e R$ 25, além de mudar impostos, curva de aluguel, comparação de níveis, acesso à construção pelo banco e periodicidade de juros. A simulação aplica as regras aprovadas diretamente. Os testes de integração cobrem a votação.

| Títulos | Regras | Partidas | Mais vitórias | Ataques comprados no mercado | Defesas compradas no mercado |
|---|---|---:|---|---:|---:|
| 58 | Estáveis | 96 | Negociador (15) | 6.209 | 736 |
| 58 | Alteradas | 96 | Estrategista (16) | 3.114 | 794 |
| 200 | Estáveis | 96 | Estrategista (19) | 815 | 171 |
| 200 | Alteradas | 96 | Negociador (19) | 723 | 193 |

As contagens de mercado somam unidades negociadas pela ação NEGOCIAR. As mudanças simultâneas impedem atribuir as diferenças a uma única regra. Estes resultados de partidas curtas entre bots ainda não permitem prever a força relativa contra humanos.

Para reproduzir, execute `npm run simular:bots -w server -- 24 16 381001 --todos --titulos=58 --formulas` com e sem `--mudancas`. Use oito blocos de 24 sementes, somando 24 à semente inicial por bloco. Troque o tamanho para 200 nos últimos quatro blocos.
