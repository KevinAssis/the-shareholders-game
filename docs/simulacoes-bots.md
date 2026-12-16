# Estratégias dos bots e resultados das simulações

Veja os [testes com mudanças de regras e análise de caixa](evolucao-adaptativa.md), a [avaliação do Estrategista e dos 12 perfis](estrategista.md) e o [guia das trocas privadas](trocas-e-perfis.md).

A [avaliação de mercado, leilões e combate](avaliacao-mercado-bots.md) cobre os 11 perfis anteriores. Os resultados abaixo são da primeira liga.

Os bots **Básico** e **Estratégico** conservam suas estratégias anteriores. Os três novos perfis usam as ações normais da partida e as mesmas regras de mercado e de antimonopólio que valem para os jogadores humanos.

| Perfil | Comportamento |
| --- | --- |
| **Investidor** | Mantém a menor reserva dos três novos perfis. Investe mais em cidades visitadas, disputa leilões com lances mais altos e reinveste em imóveis que já rendem. |
| **Negociador** | Mantém uma reserva intermediária. Faz ordens de cotas em lotes maiores, busca participações em títulos de terceiros e concentra menos recursos em obras. |
| **Prudente** | Mantém a maior reserva, faz lances próximos ao mínimo e exige um desconto maior para comprar cotas. Evita comprar quando a transação aumentaria significativamente a multa. |

Os novos perfis consultam a previsão oficial antes de comprar títulos e cotas. Se projetam uma multa, procuram uma quantidade de cotas que possam ofertar publicamente a um preço justo. A ordem acompanha a referência e a previsão considera o fechamento em que a carência termina. Uma ordem pendente na faixa de justiça já entra na previsão, inclusive quando ainda falta cumprir carência. Os bots iniciais continuam sem esse comportamento.

## Método

As partidas começaram com saldos iguais, tabuleiros gerados pelo jogo com 32 ou 58 títulos, leilão a cada três rodadas e histórico de títulos. Os experimentos permitiram construção avulsa pelo banco. A cada três sementes, usamos limites de concentração mais apertados. As rodadas de carência alternaram entre uma e duas. Cada partida experimental durou 32 rodadas. O placar usou o patrimônio calculado pelo jogo ao fim, com a posição inicial alternada entre as sementes.

Foram 150 partidas com cinco bots, uma de cada perfil, e 150 repetindo as mesmas sementes com o controle antimonopólio dos novos perfis desativado. As multas do jogo continuaram ativas na repetição. As mesmas sementes reproduzem o cenário inicial. Depois que as estratégias divergem, as jogadas podem consumir sorteios em ordens diferentes.

A liga só com os perfis novos põe dois bots de cada perfil na mesma partida. Ela mede o desempenho quando todos na mesa já administram a concentração. Os resultados medem estas configurações de jogo e a classificação pode mudar com a duração, a formação do tabuleiro ou a presença de jogadores humanos.

## Liga mista com controle antimonopólio

| Perfil | Vitórias em 150 | Posição média | Patrimônio médio | Compras de cotas por partida | Multas por partida |
| --- | ---: | ---: | ---: | ---: | ---: |
| Prudente | 61 | 1,88 | R$ 1.578,61 | 0,00 | 0,00 |
| Negociador | 47 | 1,91 | R$ 1.572,29 | 16,17 | 0,04 |
| Investidor | 42 | 2,23 | R$ 1.521,23 | 21,37 | 0,93 |
| Estratégico | 0 | 4,46 | R$ 21,51 | 6,53 | 41,69 |
| Básico | 0 | 4,52 | −R$ 36,16 | 0,00 | 38,88 |

O mercado movimentou cotas em todas as 150 partidas e registrou 6.609 compras. Os novos perfis receberam **146 multas** somando R$ 320,57. Com seu controle de risco desativado, os mesmos perfis receberam **14.846 multas** somando R$ 256.013,20. As partidas repetidas também tiveram negociação em todos os jogos, com 4.137 compras de cotas.

## Liga só com os perfis novos

| Perfil | Vitórias em 60 | Posição média | Patrimônio médio | Casas por bot | Compras de cotas por bot |
| --- | ---: | ---: | ---: | ---: | ---: |
| Investidor | 52 | 2,37 | R$ 3.055,66 | 20,62 | 16,55 |
| Negociador | 6 | 3,73 | R$ 2.346,34 | 8,92 | 10,57 |
| Prudente | 2 | 4,40 | R$ 2.061,51 | 8,55 | 0,00 |

Com seis bots por partida, essa liga registrou 3.254 compras de cotas e quatro multas, no total de R$ 7,03. Foram registradas dez ofertas específicas para reduzir exposição, todas do Investidor. O Investidor ganhou mais em mesas onde a concentração já era bem administrada. O Prudente conservou mais caixa e ganhou mais na liga mista. O Negociador ficou entre os dois na liga de seis, com resultados próximos aos do Prudente na mista.

## Como repetir

O simulador roda em memória e não usa partidas salvas. Cada linha da saída é um objeto JSON com a semente, o cenário e os resultados por bot. Os contadores de compras e multas vêm dos lançamentos no extrato. Os logs recentes também incluem o número de ofertas feitas especificamente para reduzir multas.

```sh
npm run simular:bots --workspace=server -- 150 32 1001 > com-controle.ndjson
npm run simular:bots --workspace=server -- 150 32 1001 --sem-controle-multas > sem-controle.ndjson
npm run simular:bots --workspace=server -- 60 32 2001 --liga-novos > liga-novos.ndjson
```
