# Atualização dos bots: direitos de movimento

Os bots ainda precisam avaliar a declaração conjunta e escolher o ajuste com base nas possibilidades de rota. O protocolo continua aceitando as ações antigas.

- Em `DADO_AJUSTADO`, `produto` continua obrigatório. Para declarar os dois direitos, envie também `produtos: ["MAIS_UM", "MENOS_UM"]`. Cada direito declarado é consumido no lançamento, inclusive quando não for usado; é necessário possuir ambos.
- Na fase `AJUSTE`, `turno.ajustesDeclarados` lista os direitos declarados. Partidas antigas podem conter somente `turno.ajusteMovimento`.
- `caminhosAjuste` apresenta uma entrada sem `ajuste` para a distância dos dados e uma para cada direito declarado. Cada entrada contém `caminhos`, com destinos alcançáveis e grupos de sorteio no mesmo formato da prévia de caminho. Um destino sem `caminho` depende de sorteio; resultados com `passosParaEscolher` indicam uma escolha posterior em propriedade do jogador. As probabilidades são condicionais ao grupo, não probabilidades de uma estratégia completa.
- Para escolher, envie `DECIDIR_AJUSTE` com `usar: false`, ou `usar: true` e `ajuste: "MAIS_UM"` ou `"MENOS_UM"`. Sem `ajuste`, `usar: true` mantém o comportamento antigo e usa o primeiro direito declarado. O movimento continua pela fase `CAMINHO`, respeitando escolhas em propriedades e sorteios nos demais cruzamentos.
- As políticas atuais ainda não avaliam a nova declaração conjunta nem usam essas prévias para escolher; atualize tanto as opções do bot quanto sua avaliação e treinamento, incluindo escolhas futuras após sorteios.
