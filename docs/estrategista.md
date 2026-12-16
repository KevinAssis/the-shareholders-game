# Estrategista

A [avaliação com regras variáveis](evolucao-adaptativa.md) documenta as mudanças posteriores a este experimento. Para repetir os resultados desta página, use a revisão aef04de.

O Estrategista combina rotas do Planejador com uma avaliação financeira ao fim de cada jogada. O perfil funciona em código e adapta as decisões à partida em curso. Os outros perfis conservam estilos próprios.

## Como decide

- A reserva parte de 10% do saldo inicial e cresce com o maior aluguel de imóveis construídos dos rivais e com os juros. O limite é 35%.
- Nos leilões, o bot observa os últimos seis resultados disponíveis entre os 12 armazenados, excluindo as próprias vitórias. Os mais recentes pesam mais. Conta um leilão sem vencedor pelo mínimo e limita a proposta a 140% do mínimo, sujeito a caixa, retorno, imposto e multa. Lances fechados e perdedores ficam fora da memória.
- O bot guarda até 32 registros de suas negociações na partida. Considera preços de cotas em relação ao patrimônio e tarifas de serviços corrigidas pelo índice. Em trocas, dá preferência aos tipos de título aceitos pelo parceiro. Após uma recusa, evita repetir aquele título ao mesmo destinatário. Com duas recusas em 12 rodadas, dá uma pausa com esse parceiro. Retirada pelo próprio autor e expiração não contam como recusa.
- Quando um adversário lidera por mais de 8% sobre o segundo, o bot evita trocas com ele, desconta o benefício de comprar dele cotas e serviços táticos e prioriza seus imóveis entre os alvos viáveis. Ofertas públicas ainda podem beneficiar qualquer jogador.
- O bot compara retorno de obras, compras, juros evitados e efeito estimado de ataques e defesas. Reavalia depois de cada ação. Pode fazer até duas operações de construção por turno e mantém limites por categoria para encerrar a jogada. As trocas e os anúncios de serviços entram depois das ações de investimento.
- A projeção parte de dez rodadas, encurta com os juros e cai para duas durante votação de liquidação. Usa visitas, aluguéis, revenda e juros compostos, com uma aproximação de um minuto por rodada quando os juros são por minuto. São estimativas de retorno futuro. O bot não simula cada sequência de respostas dos adversários.

## Seleção e confirmação

~~~sh
python3 server/src/treino/evoluir.py --processos 8 --semente 871003 > evolucao.jsonl
npm run simular:bots -w server -- 72 20 5001 --todos
~~~

A busca usa processos de simulação em CPU. O script testa oito configurações por geração em 64 mesas iguais para os candidatos, com quatro bots e 18 rodadas. A nota é a fração de vitórias menos 0,1 por posição média abaixo do primeiro. As duas melhores configurações passam à geração seguinte e originam seis variações. Quatro gerações somam 2.048 partidas. A saída registra os pesos e as notas sem alterar o servidor.

A confirmação usa 144 sementes a partir de 881003, repetidas para cada versão, com seis bots e 24 rodadas. Os assentos giram dentro de cada tamanho de mapa. Variam preços e prioridades do mercado, níveis de ataque, aluguéis, impostos, histórico, obras, leilões e periodicidade dos juros. Há combinações correlacionadas, inclusive mais dinheiro nos mapas de 166 títulos. O resultado mede esses cenários. As decisões podem mudar a sequência de sorteios.

| Versão | Vitórias em 32 títulos | Em 58 | Em 166 | Total | Posição média |
| --- | ---: | ---: | ---: | ---: | ---: |
| Inicial | 6 | 6 | 12 | 24 | 3,40 |
| Finalista | 5 | 7 | 13 | 25 | 3,53 |

Mantivemos a inicial. O finalista elevou a reserva para 19%, reduziu o horizonte para quatro rodadas e o teto dos lances para 108%. Manteve duas obras e passou os fatores de custo e agressividade de 1,1 e 0,5 para 0,93 e 0,369. Perdeu na nota combinada. A diferença de vitórias foi de +0,7 ponto percentual com margem aproximada de ±6,3 pontos a 95%, calculada sobre as diferenças por semente.

Nas 144 mesas com a versão inicial, Proprietário venceu 41, Híbrido 40, Estrategista 24, Negociador 17, Retorno 12 e Planejador 10. O Híbrido venceu 32 das 96 mesas menores. Vale mantê-lo enquanto se avaliam as novas regras, sem exigir novo treino para cada ajuste do Estrategista.

## Mesa cheia

Usamos 72 mesas de 166 títulos com 12 perfis, 20 rodadas, R$ 10 mil iniciais e bônus de R$ 5 mil. A classificação segue a liquidação oficial. As sementes de 5001 a 5072 permitem comparar o cenário com o da [liga anterior](trocas-e-perfis.md), mas o número de participantes mudou.

| Bot | Vitórias | Posição média | Títulos controlados em média antes da liquidação |
| --- | ---: | ---: | ---: |
| Estrategista | 19 | 3,74 | 8,35 |
| Proprietário | 18 | 3,25 | 9,75 |
| Retorno | 17 | 3,94 | 6,60 |
| Negociador | 9 | 4,62 | 9,71 |
| Híbrido | 4 | 5,60 | 8,79 |
| Planejador | 2 | 4,74 | 8,29 |
| Estratégico | 1 | 8,40 | 13,86 |
| Obras | 1 | 8,94 | 7,96 |
| Básico | 1 | 9,47 | 10,15 |
| Investidor | 0 | 8,26 | 8,01 |
| Prudente | 0 | 8,47 | 8,15 |
| Expansão | 0 | 8,56 | 11,72 |

Os três primeiros somaram 54 vitórias. A diferença entre eles é pequena para estabelecer uma ordem de força. O Híbrido deu 219 lances sem vencer leilões, mas sempre chegou à liquidação controlando títulos. Expansão venceu 203 leilões e nenhuma partida. Disputar mais agressivamente cada título pode custar caro. Esses resultados são de mesas automatizadas e não permitem estimar a força dos bots contra humanos.
