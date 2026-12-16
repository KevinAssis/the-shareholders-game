# Trocas privadas e escolha dos bots

No Mercado, abra **Propor troca de cotas**, escolha um jogador, o título e a quantidade que entrega e o título e a quantidade que deseja receber. A proposta só aparece para os dois jogadores. Ela reserva as cotas oferecidas, sem bloquear as do destinatário. O autor pode cancelar e o destinatário pode recusar. A proposta vale pela rodada de publicação e as duas seguintes.

A troca exige aceite explícito dos lotes completos. Cada lado paga o imposto de cotas sobre a cotação do lote recebido na hora do aceite. Não há pagamento de preço entre os dois jogadores. O servidor confere os dois saldos e as cotas livres antes de movimentar os lotes. Nenhum título muda de controlador. A proposta não participa do cruzamento automático nem dá desconto de multa por oferta pública.

## Critérios dos bots

Os bots avaliam cotação, renda estimada, acesso ao balcão, diversificação, imposto e variação da multa. São estimativas. O bônus por diversificação equivale a 5% do lote e o de acesso ao balcão a 18%. A renda usa as visitas observadas, com limite de 25% do valor. O proponente procura lotes de referência parecida e com ganho estimado para ambos. Só usa ofertas visíveis. Quem recebe reavalia a troca nas condições do momento.

O Negociador pode propor a cada três rodadas e os demais proponentes a cada cinco. O intervalo dobra para repetir o último parceiro. Básico e Estratégico respondem, mas não iniciam trocas. O Negociador também passa a responder a ordens de compra, renovar pedidos antigos e avaliar rotas e obras. O Retorno escolhe rotas econômicas e investe em até duas obras por turno, com lotes de até cinco casas.

## Mesas com os 11 perfis

Comparamos 72 mesas de 20 rodadas com os mesmos números de semente, antes e depois das mudanças de estratégia e das trocas. O controle usa as políticas de de44c15. Cada mesa tem 166 títulos, saldo inicial de R$ 10 mil, bônus de R$ 5 mil e leilão a cada cinco rodadas. O assento inicial gira. A classificação usa a liquidação oficial.

| Perfil | Vitórias antes | Vitórias depois | Posição média depois | Cotas recebidas por mesa | Cotas cedidas por mesa | Parceiros por mesa |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Proprietário | 44 | 25 | 2,40 | 551 | 2.196 | 6,46 |
| Retorno | 1 | 19 | 4,19 | 1.382 | 478 | 5,75 |
| Negociador | 1 | 9 | 4,65 | 1.811 | 742 | 6,24 |
| Híbrido | 13 | 8 | 4,92 | 483 | 2.405 | 7,14 |
| Planejador | 8 | 5 | 4,46 | 1.503 | 781 | 7,46 |
| Estratégico | 2 | 2 | 7,04 | 180 | 0 | 3,51 |
| Básico | 0 | 2 | 8,39 | 0 | 0 | 0 |
| Expansão | 2 | 1 | 7,32 | 1.907 | 614 | 6,17 |
| Obras | 1 | 1 | 8,07 | 517 | 1.560 | 5,97 |
| Investidor | 0 | 0 | 6,82 | 2.218 | 492 | 5,75 |
| Prudente | 0 | 0 | 7,74 | 479 | 1.760 | 5,39 |

O volume passou de 548.614 para 794.174 cotas (+44,8%). Das 2.341 propostas de troca, 1.456 foram aceitas e movimentaram 313.186 cotas, somando os dois lotes. As demais movimentações caíram para 480.988 cotas (−12,3%). A variação mede a combinação de mudanças, sem isolar o efeito da troca. A contagem considera os saldos líquidos de cotas por título durante publicação, negociação e aceite. Parceiros são estimados por variações opostas de mesma quantidade no mesmo título e ação. Cruzamentos múltiplos podem afetar essa estimativa.

## Cinco perfis em destaque

Em 72 mesas novas, Proprietário ganhou 41, Retorno 11, Híbrido 8, Negociador 7 e Planejador 5. O Negociador participou de 4,51 trocas por mesa e negociou com 3,92 dos quatro possíveis parceiros, em média.

Repetindo as sementes com uma sexta vaga, o total de cotas movimentadas foi 522.655 com um segundo Negociador, 511.132 com Investidor e 504.238 com Expansão. O segundo Negociador superou o Investidor em 39 de 72 mesas. A diferença média foi de 160 cotas por mesa com intervalo aproximado de 95% de −170 a +490. O Investidor é uma opção para aumentar a demanda. Não há vantagem conclusiva entre os dois para o volume total.

São mesas de bots. As simulações não estabelecem equivalência com habilidades humanas nem a probabilidade de uma pessoa aceitar uma proposta. Os sorteios podem divergir após decisões diferentes.

## Reprodução

Para obter a composição histórica com 11 perfis, use a revisão 3baad8d. Hoje `--todos` inclui o [Estrategista](estrategista.md).

~~~sh
npm run simular:bots -w server -- 72 20 5001 --todos
npm run simular:bots -w server -- 72 20 6501 --selecao
npm run simular:bots -w server -- 72 20 6501 --selecao --sexto=NEGOCIADOR
npm run simular:bots -w server -- 72 20 6501 --selecao --sexto=INVESTIDOR
npm run simular:bots -w server -- 72 20 6501 --selecao --sexto=EXPANSAO
~~~
