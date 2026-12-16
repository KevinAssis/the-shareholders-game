# Bots com leilões, mercado e combate por níveis

A referência é o servidor em 659a598. Cada grupo tem 144 mesas de sete bots e 20 rodadas. Híbrido, Proprietário e Planejador jogam todas as mesas. Quatro dos outros oito perfis se alternam a cada semente, com 72 participações por perfil. A posição inicial gira. O placar usa a liquidação oficial. Contamos o controle de títulos antes da liquidação, separado das cotas.

| Perfil | Vitórias em mapas de 32 ou 58 títulos | Vitórias com 166 títulos | Vitórias com 166 títulos a preço 5× |
| --- | ---: | ---: | ---: |
| Básico | 0 | 1 | 1 |
| Estratégico | 0 | 0 | 2 |
| Investidor | 4 | 1 | 2 |
| Negociador | 2 | 0 | 0 |
| Prudente | 7 | 0 | 2 |
| Expansão | 1 | 0 | 1 |
| Obras | 2 | 0 | 0 |
| Retorno | 5 | 0 | 0 |
| Planejador | 10 | 20 | 12 |
| Proprietário | 62 | 97 | 75 |
| Híbrido | 51 | 25 | 49 |

Cada grupo cruza duas prioridades e quatro preços de mercado, três regras de combate, fatores 2, 3 e 4 e os dois valores da opção legada de ataque superior. O motor já aplica toda a força do lote independentemente dessa opção. Em IGNORAR, o fator também não muda o combate. Os 144 conjuntos de parâmetros não representam 144 mecânicas distintas. A prioridade e o preço valem para o cruzamento automático. Ao aceitar diretamente uma venda, o preço é o do anúncio.

As mesas grandes têm saldo inicial de R$ 10 mil, bônus de R$ 5 mil e leilão a cada cinco rodadas. A média configurada de preço passa de R$ 250 a R$ 1.250 no terceiro grupo. As cotas recebidas durante ações de ordem ou negociação caíram de 651.788 para 396.273 no conjunto dos bots. As do Híbrido subiram de 7.371 para 13.000. Esses volumes incluem compras diretas e cruzamentos durante essas ações. Eles não medem a aceitação por humanos. Preços maiores também alteram aluguel, custo de obras e liquidação.

## O que mudou no Híbrido

| Grupo | Sem controle antes → depois | Lances antes → depois | Leilões ganhos antes → depois | Vitórias antes → depois |
| --- | ---: | ---: | ---: | ---: |
| 32 ou 58 títulos | 13 → 4 | 1 → 307 | 1 → 213 | 50 → 51 |
| 166 títulos | 77 → 0 | 5 → 339 | 3 → 192 | 2 → 25 |

O Híbrido prioriza o primeiro título e oportunidades que custam até 8% do orçamento disponível. Usa a reserva e a tolerância à multa do Planejador e tenta até 125% do mínimo no leilão. Um lance consome orçamento das próximas compras e obras, mas o servidor só verifica o saldo final no fechamento. Os desempates favorecem lances anteriores. O Híbrido pode agir antes do dado, o que ajuda contra outros perfis com o mesmo limite.

As novas ordens de compra de cotas do Híbrido têm no máximo 200 cotas e duas ordens abertas. O bot evita cancelá-las nas três primeiras rodadas. O prêmio sobre a referência fica limitado a 5% e depende da frequência de visitas e do aluguel estimado por cota. A compra de todas as cotas por si só não transfere o controle.

O Básico conserva a política simples de compra e dívida. O Estratégico mantém a seleção de rotas, ofertas e lances. Os outros nove perfis comparam e anunciam obras. Esses nove também anunciam e compram ataques e defesas no mercado e avaliam o balcão. Usam a prévia oficial para evitar permissões bloqueadas ou sem efeito e poupar excedentes do mesmo nível. A busca de compras vai até oito permissões por vez. Não otimiza combinações arbitrárias de níveis diferentes.

## Como o bot calcula a tarifa de uma obra

Só o operador anuncia. O número de operadores do mesmo nível afeta a primeira tarifa. Ter cotas pode dar acesso ao balcão e participação na receita. Para cada cidade, o bot estima o aumento de aluguel em oito rodadas e o valor adicional na liquidação, proporcionais às cotas do comprador. Compara uma casa de cada nível no banco, no balcão acessível e nas vendas visíveis. Exige margem de 10% sobre o desembolso e estima a maior tarifa que ainda supera a melhor alternativa na mesma cidade. Considera o adicional da cidade, o caixa, os impostos e os abatimentos. Escolhe a oferta pública que projeta a maior receita própria depois do repasse e da divisão entre cotistas e operador.

A primeira tentativa usa 65% do teto mais 25% divididos pelo número de operadores do nível. Uma venda efetivada permite tentar mais 10%. Após três rodadas sem venda o bot cancela e tenta menos 15% em rodada posterior. A memória usa a tarifa sem inflação por companhia, vale por oito rodadas e exige o mesmo operador. O teto é recalculado. Uma venda só confirma que alguém aceitou aquele preço. O procedimento não garante o máximo possível nem mede o lucro líquido da partida.

No teste com aluguel logarítmico, três cidades de R$ 200, imposto zero, índice 1, banco bloqueado nos níveis controlados e N5 dividida igualmente entre dois cotistas, a tarifa inicial da N5 foi R$ 146,42. Uma N4 anunciada a R$ 1 reduziu a tarifa da N5 para R$ 49,55. Com o comprador no balcão N5 de R$ 20, a oferta caiu para R$ 17,99. Somam-se R$ 50 de adicional da cidade para N5 ou R$ 40 para N4. Nas 432 mesas houve 234 anúncios e 170 obras negociadas diretamente.

## Ataque e defesa

Para comprar ataques, o bot desconta sua participação na cidade rival, estima a perda de patrimônio e de aluguel e admite gastar até metade do efeito incremental. Considera o estoque compatível que já possui. Para comprar defesa, simula o imóvel com e sem a nova proteção diante de lotes de 1, 2, 4 e 8 ataques dos níveis presentes no mapa. Usa um quarto da maior perda evitada por permissão, proporcional às suas cotas. São hipóteses de decisão, sem previsão de qual adversário vai atacar.

O operador estima a demanda com a mesma avaliação, desconta o benefício da melhor alternativa visível e aplica os reajustes usados nas obras. Não consulta o estoque do adversário. O bot não compra para atingir quem vendeu as permissões. A regra de bloqueio, a equivalência e as proteções são reavaliadas a cada decisão.

Nas 432 partidas finais, os bots publicaram 451 ofertas de ataque e 543 de defesa. As compras diretas no mercado somaram 1.366 permissões e 196 defesas. Contando também outras fontes, houve 2.618 ações de ataque e 1.647 instalações de defesa. Uma ordem pode vender várias permissões. A contagem de usos inclui lotes.

## Limites e reprodução

Os mesmos números de semente reproduzem o início. Depois de decisões diferentes, os sorteios podem divergir. Os perfis e parte das configurações variam juntos. A comparação mede a mudança do conjunto de bots e não isola cada regra. As mesas não reproduzem jogadores humanos, alterações de regras no meio do jogo nem todas as combinações de mapas, crédito, impostos, governo e contratos.

A avaliação separada do checkpoint de 98.592 episódios por GPU usou 192 duelos em oito famílias. A versão com rota e seleção de obras em lote ganhou 92 contra 87 do Proprietário. A variante simplificada ganhou 53 contra 125 em outras execuções das mesmas sementes. A avaliação neural usa o ambiente de pesquisa. As tabelas acima usam os bots do servidor em CPU. A diferença de cinco vitórias nos duelos não demonstra superioridade. Enquanto as regras mudam, vale manter o checkpoint para comparação e priorizar o código. Antes de retreinar, atualizar o ambiente de pesquisa e as entradas da rede para as regras novas, incluindo níveis e mercado, e reservar cenários inéditos de confirmação.

```sh
npm run simular:bots -w server -- 288 20 1 --matriz
npm run simular:bots -w server -- 144 20 145 --matriz --caros
python3 server/src/treino/treinar.py --device cuda --avaliar 192 --duelo --rival FOCO_TITULOS --liga-ampla --agente HIBRIDO_COMBINADO --processos 3 --saida server/data/treino/noturno
```

Para repetir o controle anterior, use apenas o simulador atualizado sobre 659a598. O comando de GPU requer o checkpoint local. Para a variante simplificada substitua `--agente HIBRIDO_COMBINADO` por `--hibrido`.
