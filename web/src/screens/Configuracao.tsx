import { useEffect, useRef, useState } from 'react'
import { configuracaoPadrao, limiteGruposDeCidades, type Configuracao as Dados, type Jogo, type OpcoesTabuleiro } from '@core'
import { aprovar, configurar, editarBeneficioSocial, editarProposta, iniciar, propostas, trocarTitulos } from '../repositories/jogo.ts'
import { mensagemErro } from '../repositories/http.ts'
import { useJogo } from '../stores/jogo.ts'
import { CamposConfiguracaoPartida } from './CamposConfiguracaoPartida.tsx'
import { PrepararBots } from './Bots.tsx'
import { EditorProposta } from './EditorProposta.tsx'
import { EditorTabuleiroAprovado } from './EditorTabuleiroAprovado.tsx'

export function Configuracao({ jogo }: { jogo: Jogo }) {
  function ajustarGrupos(dados: Dados): Dados {
    return { ...dados, gruposCidades: Math.min(dados.gruposCidades,
      limiteGruposDeCidades(dados.quantidade, dados.reservasCompanhias, 0, dados.quantidadesCompanhias)) }
  }
  const [config, setConfig] = useState(() => ajustarGrupos({ ...configuracaoPadrao, ...jogo.configuracao }))
  const [opcoes, setOpcoes] = useState<OpcoesTabuleiro>()
  const [selecionada, setSelecionada] = useState<number>()
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [salvaId, setSalvaId] = useState<number>()
  const mutacaoOpcoes = useRef(0)
  const operando = useRef(false)

  useEffect(() => {
    let ativo = true
    const revisao = mutacaoOpcoes.current
    const leituraValida = () => ativo && revisao === mutacaoOpcoes.current
    propostas(jogo.id).then((dados) => { if (leituraValida()) setOpcoes(dados) })
      .catch((e) => { if (leituraValida()) setErro(mensagemErro(e)) })
    return () => { ativo = false }
  }, [jogo.id, jogo.configuracao])

  async function operar(trabalho: () => Promise<void>) {
    if (operando.current) return
    operando.current = true
    setOcupado(true)
    setErro('')
    setSalvaId(undefined)
    try { await trabalho() } catch (error) { setErro(mensagemErro(error)) } finally {
      operando.current = false
      setOcupado(false)
    }
  }

  const grades = [...(opcoes?.grades ?? [])].sort((a, b) =>
    Number(!!b.editadaManualmente) - Number(!!a.editadaManualmente) || (a.editadaManualmente ? b.id - a.id : a.id - b.id))
  const indice = Math.max(0, grades.findIndex((item) => item.id === selecionada))
  const grade = grades[indice]
  const pagina = Math.floor(indice / 12)
  const primeira = pagina * 12
  return <section className="painel montagem">
    <div className="cabecalho-painel"><div><h2>Preparar partida</h2>
      <p>Gere as propostas, escolha a grade e cadastre os jogadores antes de iniciar.</p></div>
      {jogo.preparado && <button className="primario" disabled={ocupado} onClick={() => void operar(async () => {
        const iniciado = await iniciar(jogo.id)
        if (useJogo.getState().jogo?.id === jogo.id) useJogo.getState().selecionar(iniciado)
      })}>Iniciar partida</button>}
    </div>
    <PrepararBots key={jogo.id} jogoId={jogo.id} />
    <form onSubmit={(event) => {
      event.preventDefault()
      void operar(async () => {
        const resultado = await configurar(jogo.id, config)
        mutacaoOpcoes.current++
        setOpcoes(resultado)
        setSelecionada(resultado.grades?.find((item) => !item.editadaManualmente)?.id)
        if (useJogo.getState().jogo?.id === jogo.id) useJogo.getState().selecionar({ ...jogo, preparado: false,
          configuracao: resultado.configuracao })
      })
    }}>
      <CamposConfiguracaoPartida config={config} alterar={(dados) => setConfig(ajustarGrupos(dados))}
        maximoTitulos={opcoes?.maximo} />
      <button disabled={ocupado}>Gerar propostas</button>
    </form>
    {erro && <p role="alert" className="erro">{erro}</p>}
    {salvaId !== undefined && <p role="status">Edição salva como proposta #{salvaId}.</p>}
    {grade && <>
      <div className="botoes" aria-label="Propostas">
        {primeira > 0 && <button disabled={ocupado} onClick={() => setSelecionada(grades[primeira - 1].id)}>Propostas anteriores</button>}
        {grades.slice(primeira, primeira + 12).map((item, i) => <button key={item.id}
          disabled={ocupado} aria-pressed={indice === primeira + i} onClick={() => setSelecionada(item.id)}>
          {item.largura} × {item.altura} · {item.id}{item.editadaManualmente && ' · Editada'}
        </button>)}
        {grades.length > primeira + 12 && <button disabled={ocupado} onClick={() => setSelecionada(grades[primeira + 12].id)}>
          Próximas propostas
        </button>}
      </div>
      <EditorProposta key={grade.id} grade={grade} ocupado={ocupado} preparado={jogo.preparado}
        salvar={(rascunho) => void operar(async () => {
          const alterada = await editarProposta(jogo.id, rascunho)
          mutacaoOpcoes.current++
          setOpcoes((atual) => atual && { ...atual,
            grades: [...(atual.grades ?? []).filter((item) => item.id !== alterada.id), alterada] })
          setSelecionada(alterada.id)
          setSalvaId(alterada.id)
        })}
        aprovar={() => void operar(async () => {
          const preparado = await aprovar(jogo.id, grade.id, [], true, config.especiaisNosBecos)
          if (preparado.configuracao) setConfig(ajustarGrupos(preparado.configuracao))
          if (useJogo.getState().jogo?.id === jogo.id) useJogo.getState().selecionar(preparado)
        })} />
    </>}
    {jogo.preparado && <>
      <p role="status">Tabuleiro aprovado com {jogo.mapa?.titulos.length ?? jogo.configuracao?.quantidade} títulos. Quem se cadastrar após o início recebe o saldo médio da partida.</p>
      <EditorTabuleiroAprovado jogo={jogo} ocupado={ocupado}
        trocar={(revisao, primeiro, segundo) => operar(async () => {
          const atualizado = await trocarTitulos(jogo.id, revisao, primeiro, segundo)
          if (useJogo.getState().jogo?.id === jogo.id) useJogo.getState().selecionar(atualizado)
        })}
        salvarBeneficio={(revisao, tituloId, valorCentavos, repasse) => operar(async () => {
          const atualizado = await editarBeneficioSocial(jogo.id, tituloId, revisao, valorCentavos, repasse)
          if (useJogo.getState().jogo?.id === jogo.id) useJogo.getState().selecionar(atualizado)
        })} />
    </>}
  </section>
}
