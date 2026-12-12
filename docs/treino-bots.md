# Experimentos com bots em The Shareholder’s Game

Os experimentos usaram o executor de regras do servidor em memória. Cada mesa foi gerada a partir de uma semente, teve de quatro a seis assentos e terminou com a liquidação oficial. O ambiente de treino usa um relógio simulado para os juros por minuto e oferece ao agente uma janela de ação após o próprio turno. A duração dos episódios foi definida pelo experimento, pois no jogo o momento de liquidação depende de votação humana.

## Bots por código

Foram comparadas variações do Investidor substituindo o mesmo assento em versões do mesmo cenário. Metade das mesas tinha cinco Investidores. A outra metade misturava Investidor, Negociador e Prudente. O teste usou oito famílias de configuração, de 32 a 72 títulos e de 24 a 40 rodadas. Os cenários de confirmação usaram sementes diferentes das de seleção.

| Perfil | Vitórias na confirmação | Ganho pareado contra Investidor |
| --- | ---: | ---: |
| Investidor | 18,8% | — |
| Expansão | 31,7% | +12,9 p.p. ± 5,0 p.p. |
| Obras | 30,0% | +11,3 p.p. ± 6,0 p.p. |
| Contextual | 25,0% | +6,3 p.p. ± 4,9 p.p. |
| Liquidez | 17,9% | −0,8 p.p. ± 3,5 p.p. |
| Seletor treinado | 32,1% | +13,3 p.p. ± 5,7 p.p. |

Cada linha usa 240 cenários de confirmação. Os intervalos de confiança aproximados de 95% usam a diferença por cenário. A taxa credita a cada vencedor uma fração em caso de empate. Na mesa forte, o Expansão ganhou 30,8% e o Obras 24,2%. Na liga mista, os resultados foram 32,5% e 35,8%, respectivamente.

O Expansão reduz a reserva inicial de 18% para 8%, aumenta o lance de 118% para 128% do mínimo e aumenta o limite de obras de nível 1 por cidade. O Obras exige um desconto maior nas compras de cotas e dedica mais recursos à construção. O seletor usa regressão regularizada para escolher um perfil no início conforme a configuração, o tamanho da mesa e o grupo de adversários. Seus 32,1% ficaram perto do Expansão e a colocação média foi ligeiramente inferior. Expansão e Obras entraram como opções no cadastro de bots.

O **Retorno** entrou depois dessa rodada de seleção. Ele estima, para cada cidade controlada e nível de construção permitido, o custo da obra, seu efeito marginal no aluguel e seu valor na liquidação. Usa a frequência de visitas dos adversários quando disponível e limita a receita projetada pelo caixa médio dos rivais. O horizonte de receita de oito rodadas é uma heurística fixa. A ação escolhida passa pelo executor normal do servidor.

Em 144 cenários novos, o Retorno venceu 81,3%, contra 26,4% de Expansão e Obras e 16,7% do Investidor, cada um ocupando o mesmo assento em sua própria versão da mesa. Em outros 96 cenários, com Expansão e Obras entre os adversários, tabuleiros de até 96 títulos e de 16 a 96 rodadas, o Retorno venceu 66,7%, contra 18,8% do Expansão e 12,5% do Investidor. Foi adicionado ao cadastro junto aos dois perfis anteriores.

## Aprendizado por reforço

O piloto usa PPO com uma política inicial aleatória. As decisões recebem atributos públicos do jogo e as ações candidatas do ambiente. Os adversários são os perfis por código, cópias da política atual e versões anteriores. A recompensa final vem da colocação na liquidação. A política avalia somente as ações que o ambiente enumera. Os preços, as quantidades e o número de ações opcionais por turno foram discretizados para o piloto.

A avaliação separou as sementes do treino e incluiu uma família de configuração combinada reservada. Na Radeon RX 9060 XT, o piloto terminou com 1.536 episódios em 7 min 24 s, incluindo coleta, inferência e atualização da rede. Nessa vazão, 100 mil episódios consumiriam cerca de oito horas e 300 mil, cerca de 24 horas.

| Política | Vitórias em 144 mesas inéditas contra os perfis originais |
| --- | ---: |
| Rede inicial aleatória | 14 |
| Rede após 192 episódios | 16 |
| Rede após 1.536 episódios | 110 |

Ao jogar na **mesma mesa** do Retorno em outros 144 cenários, com Expansão e outros perfis por código entre os quatro adversários restantes, a rede venceu 58 mesas e o Retorno venceu 70. Os demais bots ganharam 16. O Retorno ficou à frente da rede em 81 partidas, e a rede ficou à frente em 63. Essa comparação usa uma única execução de treinamento. O checkpoint local do piloto permite repetir a avaliação ou retomar o treino.

O híbrido reutiliza a mesma rede. A política escolhe quando construir, e o cálculo do Retorno restringe a opção ao imóvel e nível de maior ganho estimado. Nas mesmas 144 sementes do confronto, o híbrido ganhou 64 mesas e o Retorno ganhou 68. Os demais bots ganharam 12. A pequena diferença em relação à rede pura precisa de confirmação com mais sementes.

## Reprodução

O treinamento requer Python com PyTorch e NumPy. Usa ROCm quando a Radeon está disponível, pela opção `--device cuda`. O simulador usa as dependências normais do servidor Node. A opção `--saida` guarda o checkpoint e o histórico do treino. Reusar o diretório retoma a partir do último checkpoint.

```sh
python3 server/src/treino/comparar.py --cenarios 96 --confirmacao 240 --seed 1380791104 --perfis EXPANSAO LIQUIDEZ CONTEXTUAL OBRAS
python3 server/src/treino/comparar.py --cenarios 144 --seed 1630791004 --processos 4 --perfis RETORNO OBRAS EXPANSAO
python3 server/src/treino/comparar.py --cenarios 96 --seed 1730710122 --processos 3 --perfis RETORNO EXPANSAO --desafio
python3 server/src/treino/treinar.py --device cuda --partidas 1536 --saida server/data/treino/piloto
python3 server/src/treino/treinar.py --device cpu --avaliar 144 --saida server/data/treino/piloto
python3 server/src/treino/treinar.py --device cpu --avaliar 144 --duelo --saida server/data/treino/piloto
python3 server/src/treino/treinar.py --device cpu --avaliar 144 --duelo --hibrido --saida server/data/treino/piloto
```

## Segunda rodada de experimentos

O Planejador avalia lotes de uma, duas, três ou cinco casas, ajusta a reserva de caixa e calcula o valor esperado da rota em cruzamentos controlados. A rota inclui pagamentos por passagem, como pedágios e bônus de Início, além do aluguel e da possibilidade de comprar o título no destino. O executor normal continua validando qualquer ação escolhida.

| Candidato | Primeira triagem de 96 cenários | Segunda amostra de 128 cenários |
| --- | ---: | ---: |
| Retorno | 28,1% | 25,0% |
| Planejador | 47,9% | 44,5% |
| Planejador com ataques | — | 43,0% |

Na segunda amostra, trocar o Retorno pelo Planejador no mesmo assento elevou a taxa de vitória em **19,5 pontos percentuais**, com intervalo pareado aproximado de 95% de **9,6 a 29,5 pontos**. A bateria incluiu oito famílias, quatro horizontes de 16 a 96 rodadas e mesas compostas só de Retorno ou por Retorno, Expansão e Obras. O Planejador entrou no seletor do jogo. Adicionar viagens ficou em 28,1% contra 21,9% do Planejador em uma bateria mais forte de 96 cenários. O intervalo pareado incluiu zero.

A primeira triagem híbrida usou o checkpoint de 1.536 partidas. Em 64 jogos com as mesmas sementes e o Retorno como rival, a rede pura venceu 29, o híbrido original venceu 26, a variante com três obras em lote venceu 43 e a variante com projeção pelo executor e avaliação neural dos estados seguintes venceu 44. O ganho maior apareceu ao oferecer os lotes. A diferença de uma partida entre os dois híbridos com lotes justifica manter a projeção como hipótese experimental.

A rodada usou como ponto de partida o checkpoint da primeira rodada. As versões passaram a jogar contra uma liga que inclui os bots mais fortes. A avaliação com horizonte incerto fornece à rede uma estimativa baseada na rodada atual. O ponto real de liquidação de cada episódio fica oculto.

A rede pura terminou com um checkpoint de 3.504 episódios. A cópia híbrida partiu do checkpoint de 3.072 e treinou com as rotas calculadas e até três obras candidatas em lote, chegando a 3.696 episódios. Nesta rodada, os dois ramos somaram aproximadamente 18 minutos de treinamento na Radeon. O último bloco da rede pura foi interrompido após salvar o checkpoint.

No torneio final, a rede pura, o híbrido e o Planejador dividiram a mesa com Retorno, Expansão e Obras. Foram 120 sementes novas com o horizonte real oculto e obras em lote disponíveis para a rede pura. O híbrido venceu 49 mesas, a rede pura 36, o Planejador 22 e os demais bots 13. O teste usa um checkpoint por abordagem e adversários simulados. O Planejador e o Híbrido estão disponíveis no jogo. O servidor usa os pesos do ator exportados em Float32 e faz a inferência em Node.js, com o mesmo extrator de atributos do treinamento. Os checkpoints da rede e do híbrido ficaram em `server/data/treino/liga-forte/` para repetir a avaliação.

Para reproduzir o arquivo de pesos usado pelo servidor a partir do checkpoint local de 3.696 episódios:

```sh
python3 server/src/treino/exportar.py server/data/treino/liga-forte/hibrido/checkpoint.pt server/src/lib/avancado/hibrido-pesos.bin
```

### Treino noturno opcional

A proposta é refinar uma cópia do Híbrido que já ganhou o torneio. A rede continua escolhendo as ações e o algoritmo mantém as rotas e a seleção de obras em lote. O treino inclui Proprietário, Planejador, Retorno e outras políticas como adversários e usa previsão de horizonte em vez de revelar a rodada final.

```sh
bash server/src/treino/noturno.sh
```

O script exige a Radeon disponível no PyTorch local. Planeja sete horas de treino, encerra no fim do lote e tem um limite externo de sete horas e dez minutos. Grava o último checkpoint de lote em `server/data/treino/noturno-proximo/`, começando pelo checkpoint promovido em `server/data/treino/noturno/`. Depois, avalia o modelo inicial e o candidato contra o Híbrido publicado nas mesmas 192 mesas inéditas, com até quinze minutos por avaliação. Se iniciar às 23h, a janela reservada vai até cerca de 6h40 do dia seguinte.

Os dois arquivos `avaliacao-*.ndjson` registram vitórias e colocação. Se o candidato ganhar força, confirme o ganho com outras sementes antes de exportar novos pesos. O script preserva o checkpoint original e os pesos servidos pelo jogo.

### Proprietário

A rodada seguinte comparou mudanças de reserva, lance, número de obras e alocação de caixa. Na triagem de 72 mesas, o Híbrido executado pelo servidor venceu 54,2%, e o Planejador venceu 27,8%. Os ajustes isolados de reserva e lance ficaram entre 22,2% e 27,8%. Em outras 96 mesas, aumentar apenas o número de obras levou as variantes a 20,8%–21,9%, com 20,8% para o Planejador.

O **Proprietário** preserva as rotas e a avaliação de obras do Planejador, concentra o caixa em adquirir títulos e pode fazer até duas obras por turno. A variante confirmou o ganho ao substituir o Planejador no mesmo assento, em sementes reservadas para confirmação.

| Avaliação pareada | Planejador | Proprietário | Diferença e IC aproximado de 95% |
| --- | ---: | ---: | ---: |
| 128 cenários inéditos | 31,3% | 43,8% | +12,5 ± 10,0 p.p. |
| 64 cenários inéditos com o Híbrido entre os adversários | 10,9% | 35,9% | +25,0 ± 13,1 p.p. |

A presença do Híbrido na segunda bateria testa o desempenho dos dois perfis de código em mesas mais fortes. As taxas comparam Proprietário e Planejador, que ocupam o mesmo assento em versões pareadas de cada mesa.

```sh
python3 server/src/treino/comparar.py --controle PLANEJADOR --cenarios 128 --seed 1979164907 --perfis FOCO_TITULOS
python3 server/src/treino/comparar.py --controle PLANEJADOR --com-hibrido --cenarios 64 --seed 2519975106 --perfis FOCO_TITULOS
```


### Resultado do treino noturno

O checkpoint final chegou a **98.592 episódios**, com 94.896 adicionais desde a cópia híbrida de 3.696. A execução recuperada registrou cerca de sete horas de treino adicional. Um erro anterior na troca de `checkpoint.tmp` motivou a exclusão mútua no script e no treinador. A execução retomada chegou ao limite previsto, salvou os pesos e completou as duas avaliações.

| Avaliação | Resultado |
| --- | --- |
| Avaliação noturna, 192 mesas | Candidato 105 vitórias, Híbrido publicado 73 |
| Confirmação com outras 192 sementes | Candidato 98 vitórias, Híbrido publicado 76 |
| Torneio de 192 mesas com os mesmos pesos na rede pura e no híbrido | Híbrido 74 vitórias, Proprietário 70, rede pura 29, demais perfis 19 |

O teste da rede pura expôs obras em lote, mas deixou a escolha de rotas e obras para a rede. Os pesos haviam sido treinados com as heurísticas híbridas. O modelo promovido usa a configuração híbrida, preservando a seleção de rotas e das três obras candidatas no servidor.

```sh
python3 server/src/treino/exportar.py server/data/treino/noturno/checkpoint.pt server/src/lib/avancado/hibrido-pesos.bin
```

### Compra antes de rolar

O Proprietário passou a aproveitar compras legais no início do turno e entre lançamentos após duplas, com as mesmas condições de caixa, imposto e concentração aplicadas depois do movimento. Em 128 cenários de confirmação, venceu 37 vezes contra 33 da versão anterior. Em outros 64 cenários com o Híbrido atualizado, venceu 19 contra 16. As duas baterias somam **56 contra 49 vitórias** e a colocação média melhorou cerca de **0,20 posição**. O ganho em vitórias é pequeno para o tamanho da amostra.

Reter cotas, adiar pagamentos de juros baixos e mudar o valor estimado dos aluguéis a receber ficaram no simulador de pesquisa. Priorizar apenas cidades no início também ficou em avaliação.

```sh
python3 server/src/treino/comparar.py --controle PROPRIETARIO_BASE --cenarios 128 --seed 2804137906 --perfis FOCO_TITULOS CIDADES_ANTECIPADAS
python3 server/src/treino/comparar.py --controle PROPRIETARIO_BASE --com-hibrido --cenarios 64 --seed 2293001627 --perfis FOCO_TITULOS CIDADES_ANTECIPADAS
```
