# The Shareholder’s Game

[English](#english) · [Português](#português)

## English

The Shareholder’s Game is a multiplayer economic strategy board game for the browser, inspired by Elizabeth Magie's *The Landlord's Game*. Build a board, buy properties and companies, collect rent, and trade shares while the players vote on the rules that shape the economy. [Elizabeth Magie and The Landlord's Game](https://blogs.loc.gov/inside_adams/2022/09/elizabeth-j-magie/)

### Play a match

1. Create a match from the lobby. Generate board proposals, choose a layout, and edit the grid if you like. Set the starting cash, company mix, taxes, and other rules before starting.
2. Have friends select the same match from the lobby and register their players. You can also add computer opponents with different strategies. Select **Iniciar partida** to start.
3. On your turn, roll the dice and move through the grid. Choose a route where the rules allow it, buy available titles, and use company services such as construction, flights, and insurance.
4. Trade title shares and control rights, negotiate loans, and follow your cash, debt, and net worth. Players can vote on changes to rules such as rent, taxes, and ownership limits. Select **Assistir** to open a live spectator view with the board and scoreboard.

### Run locally

Install Node.js 22.12+ or a newer LTS release with npm. From the root of the cloned repository, run:

```sh
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). To play from another device on your local network, open the host's network address on port 5173. The interface is in Brazilian Portuguese.

The Vite development server forwards HTTP requests under `/api` and WebSocket connections at `/api/ws` to the Express server on port 8643. Matches are saved in `server/data/` by default. Set `BANCO_DATA_DIR` to use a different directory.

- `npm test` runs the server tests.
- `npm run typecheck` checks TypeScript across the workspaces.
- `npm run build` builds the frontend into `web/dist`. A running backend is needed to play.

The workspaces are `core/` for shared types and rules, `server/` for the API and persistence, and `web/` for the React client. The [bot simulations](docs/simulacoes-bots.md) and [training experiments](docs/treino-bots.md) are documented in Portuguese.

### 3D board and pawn library

In a match, use the board's **Visualização** selector for the 3D board, ownership, or rent view. Drag to orbit, use the scroll wheel or pinch to zoom, and use the arrows to browse the sequence of tiles or pan with the camera in free mode.

In **Meu peão**, upload a static glTF 2.0 binary file (`.glb`, up to 2 MiB), or save a custom image for reuse in another match. Files are stored in `peoes-salvos/` inside the server data directory. The browser remembers your library shortcuts. **Preferências → Tabuleiro** displays the server's storage usage and free space.

`BANCO_PEOES_LIMITE_MIB` sets the shared quota (default 64 MiB). `BANCO_PEOES_RESERVA_DISCO_MIB` sets the free disk space the library should leave available (default 32 MiB). Both settings use whole MiB.

### Android

Install the APK from the [latest release](https://github.com/KevinAssis/the-shareholders-game/releases/latest) on Android 8 or later. The same Banco account works across matches on the web and in the app, which saves your session. Open an existing match and use **Migrar jogador desta partida** with your previous credentials, or sign in to a Banco account and choose **Vincular jogador antigo**. Open **Info → Notificações** to enable background monitoring for all matches linked to your account.

Build the APK with `npm run android:build` after installing Android SDK Platform 36, Build Tools 36.0.0 and a JDK. The build embeds the React client and writes the APK to `android/dist/the-shareholders-game.apk`.

### License

You can fork, modify, and redistribute the project code under the [MIT license](LICENSE), keeping the copyright and permission notices. Third-party assets and data retain the licenses listed under [Credits](#credits).

## Português

The Shareholder’s Game é um jogo de tabuleiro de estratégia econômica para vários jogadores no navegador, inspirado em *The Landlord's Game*, de Elizabeth Magie. Monte um tabuleiro, compre propriedades e companhias, receba aluguéis e negocie cotas enquanto os jogadores votam nas regras que determinam como a economia funciona. [Elizabeth Magie e The Landlord's Game](https://blogs.loc.gov/inside_adams/2022/09/elizabeth-j-magie/)

### Como jogar

1. Crie uma partida na tela inicial. Gere propostas de tabuleiro, escolha uma e edite a grade se quiser. Defina o saldo inicial, a composição das companhias, os impostos e as demais regras antes de iniciar.
2. Peça aos amigos que selecionem a mesma partida na tela inicial e cadastrem seus jogadores. Você também pode adicionar bots com estratégias diferentes. Selecione **Iniciar partida** para começar.
3. Na sua vez, lance os dados e percorra a grade. Escolha o trajeto quando as regras permitirem, compre títulos disponíveis e use serviços de companhias, como construção, voos e seguros.
4. Negocie cotas, direitos de controle e empréstimos e acompanhe seu saldo, suas dívidas e seu patrimônio. Os jogadores podem votar em mudanças nas regras de aluguel, nos impostos e nos limites de concentração de cotas. Selecione **Assistir** para acompanhar o tabuleiro e o placar ao vivo.

### Como rodar localmente

Instale o Node.js 22.12+ ou uma versão LTS mais recente com npm. Na raiz do repositório clonado, rode:

```sh
npm ci
npm run dev
```

Abra [http://localhost:5173](http://localhost:5173). Para jogar de outro dispositivo na rede local, abra o endereço de rede da máquina que está rodando o jogo na porta 5173. A interface está em português brasileiro.

O servidor de desenvolvimento do Vite encaminha as requisições HTTP de `/api` e as conexões WebSocket de `/api/ws` ao Express na porta 8643. As partidas são salvas em `server/data/` por padrão. Defina `BANCO_DATA_DIR` para usar outro diretório.

- `npm test` executa os testes do servidor.
- `npm run typecheck` verifica os tipos TypeScript nos workspaces.
- `npm run build` gera o frontend em `web/dist`. Para jogar, é preciso ter o backend rodando.

Os workspaces são `core/` para tipos e regras compartilhados, `server/` para a API e a persistência e `web/` para o cliente React. Veja também as [simulações dos bots](docs/simulacoes-bots.md) e os [experimentos de treinamento](docs/treino-bots.md).

### Tabuleiro 3D e biblioteca de peões

Em uma partida, escolha o tabuleiro 3D padrão, por proprietário ou de aluguéis no seletor **Visualização**. Arraste para girar, use a roda do mouse ou a pinça para aproximar e use as setas para percorrer a sequência de títulos ou deslocar a câmera no modo livre.

Em **Meu peão**, envie um modelo estático no formato binário glTF 2.0 (`.glb`, até 2 MiB) ou guarde uma imagem customizada para reutilizar em outras partidas. Os arquivos ficam em `peoes-salvos/` dentro do diretório de dados do servidor. O navegador guarda os atalhos da sua biblioteca. **Preferências → Tabuleiro** mostra o uso do armazenamento e o espaço disponível no servidor.

`BANCO_PEOES_LIMITE_MIB` define a cota compartilhada (padrão de 64 MiB). `BANCO_PEOES_RESERVA_DISCO_MIB` define quanto espaço livre a biblioteca deve reservar no disco (padrão de 32 MiB). As duas variáveis aceitam valores inteiros em MiB.

### Android

Instale o APK da [release mais recente](https://github.com/KevinAssis/the-shareholders-game/releases/latest) no Android 8 ou superior. A mesma conta do Banco vale para todas as partidas no navegador e no app, que guarda a sessão. Em uma partida antiga, use **Migrar jogador desta partida** com as credenciais anteriores ou entre numa conta do Banco e escolha **Vincular jogador antigo**. Abra **Info → Notificações** para ativar o monitoramento em segundo plano de todas as partidas vinculadas à conta.

O botão **Atualizar interface** aparece quando o servidor oferece uma revisão mais nova. Quando há um APK novo, toque em **Baixar e instalar** e confirme a instalação no Android. Na primeira migração, a interface dos APKs anteriores oferece um endereço para abrir no navegador.

Para publicar uma atualização, gere o APK e a interface assinada a partir do mesmo commit da `main`. Anexe o APK à release pública estável no GitHub com o nome `banco-android-v<versionName>.apk`, usando três componentes na versão. Incremente também o `versionCode` do Android a cada APK distribuído.

Para gerar o APK, instale o Android SDK Platform 36, o Build Tools 36.0.0 e um JDK e execute `npm run android:build`. O APK inclui o cliente React e fica em `android/dist/the-shareholders-game.apk`.

### Licença

Você pode fazer forks, modificar e redistribuir o código do projeto sob a [licença MIT](LICENSE), mantendo os avisos de copyright e de permissão. Os recursos e dados de terceiros seguem as licenças em [Créditos](#credits).

## Credits

- Bamwor Open Data v1.0.0 supplies the geographic data. The game uses selected rows and fields, reorganized as playable titles. Os dados geográficos foram adaptados com seleção de linhas e campos e reorganizados como títulos do jogo. [Bamwor Open Data](https://github.com/bamwor-dev/bamwor-open-data) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Board icons and flags / Ícones do tabuleiro e bandeiras. [Tabler Icons](https://github.com/tabler/tabler-icons) · [Tabler MIT notice](web/public/licencas/tabler.txt) · [flag-icons](https://github.com/lipis/flag-icons) · [flag-icons MIT notice](web/public/licencas/flag-icons.txt)
- Pawn icons / Ícones dos peões. [Google Noto Emoji](https://github.com/googlefonts/noto-emoji/tree/99701e07d3d1fe1bdbcdb14964547f0fd592966f/2D/svg) · [Copyright notice](web/public/peoes/LICENSE.txt) · [Apache 2.0](web/public/peoes/Apache-2.0.txt)
