import { useEffect, useState } from 'react'
import { EntradaMonetaria } from './EntradaMonetaria.tsx'
import { beneficioSocialPadrao, regrasDeTitulo, type Jogo, type Titulo, type TituloBase } from '@core'
import { bases as carregarBases } from '../repositories/jogo.ts'
import { mensagemErro } from '../repositories/http.ts'
import { Tabuleiro } from './Tabuleiro.tsx'
import { nomeCasa } from './formatos.ts'

export function EditorTabuleiroAprovado({ jogo, ocupado, trocar, salvarBeneficio, marcar }: {
  jogo: Jogo; ocupado: boolean; marcar: (sujo: boolean) => void; trocar: (revisao: number, primeiro: number, segundo: number) => Promise<void>;
  salvarBeneficio: (revisao: number, tituloId: number, valorCentavos: number, repasse: number) => Promise<void>;
}) {
  const [aberto, setAberto] = useState(false)
  const [beneficiosAbertos, setBeneficiosAbertos] = useState(false)
  const [beneficioId, setBeneficioId] = useState<number>()
  const [bases, setBases] = useState(new Map<number, TituloBase>())
  const [erro, setErro] = useState('')
  const [selecao, setSelecao] = useState<{ revisao: number; primeiro: Titulo; segundo?: Titulo }>()
  const mapa = jogo.mapa
  const revisao = jogo.revisaoMapa
  const ativa = selecao?.revisao === revisao ? selecao : undefined
  const casas = mapa?.titulos
  const carregarCatalogo = aberto || beneficiosAbertos
  const destacados = new Set<number>()
  if (ativa && casas) {
    destacados.add(casas.findIndex(({ id }) => id === ativa.primeiro.id))
    if (ativa.segundo) destacados.add(casas.findIndex(({ id }) => id === ativa.segundo?.id))
  }

  useEffect(() => {
    if (!carregarCatalogo) return
    let vigente = true
    carregarBases(jogo.id).then((dados) => {
      if (vigente) { setBases(new Map(dados.map((base) => [base.id, base]))); setErro('') }
    }).catch((error) => { if (vigente) setErro(mensagemErro(error)) })
    return () => { vigente = false }
  }, [carregarCatalogo, jogo.id, revisao])

  if (!mapa || revisao === undefined) return null
  const nome = (titulo: Titulo) => nomeCasa(bases.get(titulo.tituloBaseId), titulo.nivel)
  const bancos = mapa.titulos.filter((titulo) => {
    const base = bases.get(titulo.tituloBaseId)
    return base?.tipo === 'COMPANHIA' && base.subtipo === 'BENEFICIO_SOCIAL'
  })
  const escolhido = bancos.find(({ id }) => id === beneficioId) ?? bancos[0]
  return <><details onToggle={(event) => setAberto(event.currentTarget.open)}>
    <summary>Trocar títulos de posição</summary>
    {aberto && <>
      <p>Selecione dois títulos do tabuleiro aprovado e confirme a troca.</p>
      {erro && <p role="alert" className="erro">{erro}</p>}
      <Tabuleiro grade={mapa} casas={mapa.titulos} bases={bases} selecionada={null} destinos={destacados}
        clicar={(titulo) => {
          if (ocupado) return
          marcar(true)
          setSelecao((atual) => {
            if (!atual || atual.revisao !== revisao || atual.segundo) return { revisao, primeiro: titulo }
            return titulo.id !== atual.primeiro.id ? { ...atual, segundo: titulo } : atual
          })
        }} />
      {ativa && <div className="botoes" aria-live="polite">
        <span>{nome(ativa.primeiro)}{ativa.segundo && ` ↔ ${nome(ativa.segundo)}`}</span>
        {ativa.segundo && <button className="primario" disabled={ocupado} onClick={() => {
          if (ativa.segundo) void trocar(revisao, ativa.primeiro.id, ativa.segundo.id)
        }}>Confirmar troca</button>}
        <button disabled={ocupado} onClick={() => { setSelecao(undefined); marcar(false) }}>Limpar seleção</button>
      </div>}
    </>}
  </details>
    <details onToggle={(event) => setBeneficiosAbertos(event.currentTarget.open)}>
      <summary>Editar benefício social</summary>
      {beneficiosAbertos && <>
        {erro ? <p role="alert" className="erro">{erro}</p> : !bases.size ? <p>Carregando títulos…</p> :
          !escolhido ? <p>O tabuleiro aprovado não tem títulos de benefício social.</p> : <>
            <label>Banco Privado<select value={escolhido.id} disabled={ocupado}
              onChange={(e) => setBeneficioId(Number(e.target.value))}>
              {bancos.map((titulo) => <option key={titulo.id} value={titulo.id}>
                {nome(titulo)} · Casa {mapa.titulos.indexOf(titulo) + 1}
              </option>)}
            </select></label>
            <form key={`${escolhido.id}:${escolhido.taxaCentavos}:${escolhido.repasse}`} onChange={() => marcar(true)} onSubmit={(e) => {
              e.preventDefault()
              const dados = new FormData(e.currentTarget)
              void salvarBeneficio(revisao, escolhido.id, Number(dados.get('valor')), Number(dados.get('repasse')))
            }}>
              <div className="campos">
                <label>Valor-base do benefício (centavos)<EntradaMonetaria disabled={ocupado} name="valor" min="0" max={regrasDeTitulo.taxaCentavos.maximo}
                  required defaultValue={escolhido.taxaCentavos ?? beneficioSocialPadrao.valorCentavos} /></label>
                <label>Participação dos cotistas (%)<input disabled={ocupado} name="repasse" type="number" min="0" max="100" step="any" required
                  defaultValue={Number(((escolhido.repasse ?? beneficioSocialPadrao.repasse) * 100).toPrecision(14))} /></label>
              </div>
              <button disabled={ocupado}>Salvar benefício social</button>
            </form>
          </>}
      </>}
    </details>
  </>
}
