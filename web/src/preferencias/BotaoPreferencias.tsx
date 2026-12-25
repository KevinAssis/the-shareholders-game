import type { SubtipoTitulo } from '@core'
import { useId, useRef, useState } from 'react'
import { EspacoBibliotecaPeoes } from '../screens/BibliotecaPeoes.tsx'
import { bancoAndroid } from '../android.ts'
import { camposTema, coresDoCiclo, coresTemaPadrao, nomesGrupos, temas, titulosEspeciais, type Animar, type Papel, type Tema } from './cores.ts'
import { larguraMaximaTabuleiro, larguraMinimaTabuleiro, maxCaracteresCidade, minCaracteresCidade, usePreferencias } from './store.ts'

import { PreferenciasDeNumeros } from './PreferenciasDeNumeros.tsx'

type Secao = 'jogabilidade' | 'temas' | 'tabuleiro'

export function BotaoPreferencias({ secaoInicial = 'jogabilidade' }: { secaoInicial?: Secao }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [aba, setAba] = useState<Secao>(secaoInicial)
  const [nomeTema, setNomeTema] = useState('')
  const [temaSalvo, setTemaSalvo] = useState('')
  const { dados, atualizar, restaurar, abrirPainel, painelAberto } = usePreferencias()
  const trocarTema = (tema: Tema) => atualizar({ tema })
  const ciclo = coresDoCiclo(dados.tema, dados.paleta, dados.ciclo)
  const layout = dados.layoutTabuleiro
  const mudarLayout = (mudanca: Partial<typeof layout>) => atualizar({ layoutTabuleiro: { ...layout, ...mudanca } })

  function salvarTema() {
    const nome = nomeTema.trim()
    if (!nome) return
    const paleta = dados.tema === 'customizado' ? dados.paleta : temas[dados.tema].paleta
    const copia = { nome, paleta, animar: dados.animar, coresTitulos: dados.coresTitulos, coresEspeciais: dados.coresEspeciais, ciclo: [...ciclo], periodo: dados.periodo }
    atualizar({ temasSalvos: [...dados.temasSalvos.filter((item) => item.nome !== nome), copia] })
    setTemaSalvo(nome)
  }

  function aplicarTema() {
    const salvo = dados.temasSalvos.find((item) => item.nome === temaSalvo)
    if (!salvo) return
    const { nome, ...visual } = salvo
    atualizar({ ...visual, tema: 'customizado' })
    setNomeTema(nome)
  }

  return <>
    <button type="button" className="botao-preferencias" aria-haspopup="dialog" onClick={() => {
      dialogo.current?.showModal()
      if (dialogo.current?.open) abrirPainel(true)
    }}>
      <span aria-hidden="true">⚙</span> Preferências
    </button>
    <dialog className="preferencias" ref={dialogo} aria-labelledby={id} onClose={() => abrirPainel(false)}
      onClick={(event) => { if (event.target === event.currentTarget) dialogo.current?.close() }}>
      <section>
        <header className="cabecalho-painel">
          <h2 id={id}>{bancoAndroid ? 'Preferências' : 'Preferências do navegador'}</h2>
          <button type="button" aria-label="Fechar preferências" onClick={() => dialogo.current?.close()}>×</button>
        </header>
        <nav className="botoes" aria-label="Seções das preferências">
          <button type="button" aria-pressed={aba === 'jogabilidade'} onClick={() => setAba('jogabilidade')}>Jogabilidade</button>
          <button type="button" aria-pressed={aba === 'temas'} onClick={() => setAba('temas')}>Temas</button>
          <button type="button" aria-pressed={aba === 'tabuleiro'} onClick={() => setAba('tabuleiro')}>Tabuleiro</button>
        </nav>
        {aba === 'tabuleiro' ? <><fieldset>
          <legend>Área de jogo</legend>
          <label>Controles da jogada em paisagem
            <select value={layout.controlesPaisagem} onChange={(e) =>
              mudarLayout({ controlesPaisagem: e.target.value as typeof layout.controlesPaisagem })}>
              <option value="direita">À direita do tabuleiro</option>
              <option value="esquerda">À esquerda do tabuleiro</option>
              <option value="empilhados">Empilhados</option>
            </select>
          </label>
          <label>Controles empilhados
            <select value={layout.controlesEmpilhados} onChange={(e) =>
              mudarLayout({ controlesEmpilhados: e.target.value as typeof layout.controlesEmpilhados })}>
              <option value="acima">Acima do tabuleiro</option>
              <option value="abaixo">Abaixo do tabuleiro</option>
            </select>
          </label>
          {layout.controlesPaisagem !== 'empilhados' && <label>Largura do tabuleiro na divisão · {layout.larguraPaisagem}%
            <input type="range" min={larguraMinimaTabuleiro} max={larguraMaximaTabuleiro} value={layout.larguraPaisagem}
              onChange={(e) => mudarLayout({ larguraPaisagem: e.target.valueAsNumber })} />
          </label>}
          <label>Altura útil do tabuleiro em paisagem · {layout.alturaPaisagem}%
            <input type="range" min="55" max="100" step="5" value={layout.alturaPaisagem}
              onChange={(e) => mudarLayout({ alturaPaisagem: e.target.valueAsNumber })} />
          </label>
          <label className="check"><input type="checkbox" checked={layout.abrirMapaCompleto}
            onChange={(e) => mudarLayout({ abrirMapaCompleto: e.target.checked })} />Abrir com o mapa completo</label>
        </fieldset><fieldset>
          <legend>Elementos visuais</legend>
          {([['bandeiras', 'Bandeiras dos países'], ['ruas', 'Ruas entre títulos vizinhos'],
            ['parques', 'Parques e praças nos quarteirões'], ['ilustracoes', 'Ilustrações de companhias e especiais'],
            ['peaoGrande', 'Ícone do peão ampliado e centralizado na casa']] as const)
            .map(([chave, rotulo]) => <label className="check" key={chave}>
              <input type="checkbox" checked={dados.aparenciaTabuleiro[chave]}
                onChange={(event) => atualizar({ aparenciaTabuleiro: { ...dados.aparenciaTabuleiro, [chave]: event.target.checked } })} />{rotulo}
            </label>)}
          <label>Andares por torre de casas ou defesas no 3D
            <select value={dados.aparenciaTabuleiro.limiteAndares} onChange={(event) =>
              atualizar({ aparenciaTabuleiro: { ...dados.aparenciaTabuleiro, limiteAndares: Number(event.target.value) } })}>
              {[8, 20, 50, 100, 200, 500, 1000].map((n) => <option key={n} value={n}>Até {n}</option>)}
              <option value={0}>Todos</option>
            </select>
          </label>
          <label>Limite de caracteres do nome da cidade
            <input type="number" min={minCaracteresCidade} max={maxCaracteresCidade} step="1"
              key={dados.aparenciaTabuleiro.limiteNomeCidade} defaultValue={dados.aparenciaTabuleiro.limiteNomeCidade}
              onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
              onBlur={(event) => {
                const digitado = event.currentTarget.valueAsNumber
                const valor = Number.isFinite(digitado) ? Math.max(minCaracteresCidade, Math.min(maxCaracteresCidade, Math.round(digitado)))
                  : dados.aparenciaTabuleiro.limiteNomeCidade
                event.currentTarget.value = String(valor)
                atualizar({ aparenciaTabuleiro: { ...dados.aparenciaTabuleiro, limiteNomeCidade: valor } })
              }} />
          </label>
        </fieldset>{painelAberto && <fieldset>
          <legend>Armazenamento de peões no servidor</legend>
          <EspacoBibliotecaPeoes configuracao />
        </fieldset>}</> : aba === 'jogabilidade' ? <>
          <PreferenciasDeNumeros />
          <div className="campos">
            {([['dado', 'Duração dos dados'], ['roleta', 'Duração da roleta'],
              ['passo', 'Duração por casa']] as const).map(([chave, rotulo]) =>
              <label key={chave}>{rotulo} (ms)
                <input type="number" min="0" max="5000" step="5" value={dados.animacoes[chave]}
                  onChange={(e) => atualizar({ animacoes: { ...dados.animacoes,
                    [chave]: Math.max(0, Math.min(5000, e.target.valueAsNumber || 0)) } })} />
              </label>)}
          </div>
          <label>Mão dominante
            <select value={dados.maoDominante} onChange={(e) => atualizar({
              maoDominante: e.target.value === 'canhoto' ? 'canhoto' : 'destro',
            })}>
              <option value="destro">Destro · botões à direita</option>
              <option value="canhoto">Canhoto · botões à esquerda</option>
            </select>
          </label>
          <label>Rolagem do tabuleiro
            <select value={dados.seguirPeao ? 'auto' : 'manual'}
              onChange={(e) => atualizar({ seguirPeao: e.target.value === 'auto' })}>
              <option value="auto">Automática, segue o peão em movimento</option>
              <option value="manual">Manual, use os controles do tabuleiro</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={dados.cameraJogada}
            onChange={(e) => atualizar({ cameraJogada: e.target.checked })} />
            Aproximar o tabuleiro durante o movimento do peão
          </label>
          <label>Lançamento dos dados
            <select value={dados.dadosAutomaticos ? 'auto' : 'manual'}
              onChange={(e) => atualizar({ dadosAutomaticos: e.target.value === 'auto' })}>
              <option value="manual">Manual</option><option value="auto">Automático na sua vez</option>
            </select>
          </label>
          <label>Encerramento do turno
            <select value={dados.encerrarTurnoAutomaticamente ? 'auto' : 'manual'}
              onChange={(e) => atualizar({ encerrarTurnoAutomaticamente: e.target.value === 'auto' })}>
              <option value="manual">Manual</option><option value="auto">Automático após três segundos</option>
            </select>
          </label>
          <label>Giro da roleta
            <select value={dados.roletaAutomatica ? 'auto' : 'manual'}
              onChange={(e) => atualizar({ roletaAutomatica: e.target.value === 'auto' })}>
              <option value="manual">Manual</option><option value="auto">Automático em cruzamentos sorteados</option>
            </select>
          </label>
        </> : <>
          <label>Tema<select value={dados.tema} onChange={(e) => trocarTema(e.target.value as Tema)}>
            {Object.entries(temas).map(([chave, { nome }]) => <option key={chave} value={chave}>{nome}</option>)}
            <option value="customizado">Personalizado</option>
          </select></label>
          {dados.tema === 'customizado' && <div className="cores-preferencias">
            {(Object.entries(camposTema) as [Papel, string][]).map(([chave, rotulo]) =>
              <label key={chave}>{rotulo}<input type="color" value={dados.paleta[chave]}
                onChange={(e) => atualizar({ paleta: { ...dados.paleta, [chave]: e.target.value } })} /></label>)}
          </div>}
          <fieldset>
            <legend>Cores animadas</legend>
            {([['fundo', 'Fundo da página'], ['tabuleiro', 'Tabuleiro'],
              ['destaque', 'Destaque dos botões']] as [Animar, string][]).map(([papel, rotulo]) =>
              <label className="check" key={papel}><input type="checkbox" checked={dados.animar.includes(papel)}
                onChange={(e) => atualizar({ animar: e.target.checked ? [...dados.animar, papel] :
                  dados.animar.filter((nome) => nome !== papel) })} />{rotulo}</label>)}
            {!!dados.animar.length && <>
              <label>Duração do ciclo (segundos)<input type="number" min="2" max="60"
                value={dados.periodo} onChange={(e) => atualizar({ periodo: Math.max(2, Math.min(60, e.target.valueAsNumber || 2)) })} /></label>
              <div className="cores-preferencias ciclo-cores">
                {ciclo.map((cor, indice) => <div key={indice}>
                  <label>Cor {indice + 1} do ciclo<input type="color" value={cor}
                    onChange={(e) => atualizar({ ciclo: ciclo.map((valor, i) => i === indice ? e.target.value : valor) })} /></label>
                  <button type="button" title={`Remover cor ${indice + 1}`} aria-label={`Remover cor ${indice + 1}`}
                    disabled={ciclo.length <= 2} onClick={() => atualizar({ ciclo: ciclo.filter((_, i) => i !== indice) })}>×</button>
                </div>)}
              </div>
              <div className="botoes">
                <button type="button" onClick={() => atualizar({ ciclo: [...ciclo, '#ffb36b'] })}>Adicionar cor</button>
                {dados.ciclo && <button type="button" onClick={() => atualizar({ ciclo: null })}>Usar ciclo do tema</button>}
              </div>
            </>}
          </fieldset>
          <label className="check"><input type="checkbox" checked={dados.coresTitulos !== null}
            onChange={(e) => atualizar({ coresTitulos: e.target.checked ? [...coresTemaPadrao] : null })} />
            Personalizar cores dos grupos de títulos</label>
          {dados.coresTitulos && <div className="cores-preferencias">
            {dados.coresTitulos.map((cor, indice) => <label key={indice}>{nomesGrupos[indice]}
              <input type="color" value={cor} onChange={(e) => atualizar({
                coresTitulos: dados.coresTitulos?.map((valor, i) => i === indice ? e.target.value : valor),
              })} /></label>)}
          </div>}
          <details className="temas-salvos">
            <summary>Cores dos títulos especiais</summary>
            <div className="cores-preferencias">
              {(Object.keys(titulosEspeciais) as SubtipoTitulo[]).map((subtipo) => {
                const especial = titulosEspeciais[subtipo]
                return <label key={subtipo}>{especial.nome}
                  <input type="color" value={dados.coresEspeciais[subtipo] ?? especial.cor}
                    onChange={(e) => atualizar({ coresEspeciais: { ...dados.coresEspeciais, [subtipo]: e.target.value } })} />
                </label>
              })}
            </div>
            <button type="button" disabled={!Object.keys(dados.coresEspeciais).length}
              onClick={() => atualizar({ coresEspeciais: {} })}>Restaurar cores dos especiais</button>
          </details>
          <details className="temas-salvos">
            <summary>Temas personalizados salvos</summary>
            <div className="botoes">
              <label>Nome do tema<input value={nomeTema} maxLength={45} onChange={(e) => setNomeTema(e.target.value)} /></label>
              <button type="button" disabled={!nomeTema.trim()} onClick={salvarTema}>
                {dados.temasSalvos.some((item) => item.nome === nomeTema.trim()) ? 'Atualizar tema' : 'Salvar tema'}
              </button>
            </div>
            {dados.temasSalvos.length > 0 && <>
              <label>Tema salvo<select value={temaSalvo} onChange={(e) => setTemaSalvo(e.target.value)}>
                <option value="">Selecione</option>
                {dados.temasSalvos.map(({ nome }) => <option key={nome} value={nome}>{nome}</option>)}
              </select></label>
              <div className="botoes">
                <button type="button" disabled={!temaSalvo} onClick={aplicarTema}>Aplicar tema salvo</button>
                <button type="button" disabled={!temaSalvo} onClick={() => {
                  atualizar({ temasSalvos: dados.temasSalvos.filter((item) => item.nome !== temaSalvo) })
                  setTemaSalvo('')
                }}>Remover tema salvo</button>
              </div>
            </>}
          </details>
        </>}
        <footer className="botoes">
          <button type="button" onClick={restaurar}>Restaurar padrões</button>
          <button type="button" className="primario" onClick={() => dialogo.current?.close()}>Concluir</button>
        </footer>
      </section>
    </dialog>
  </>
}
