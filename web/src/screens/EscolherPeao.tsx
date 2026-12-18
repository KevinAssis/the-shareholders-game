import { iconesPeao, ladoFotoPeao, preferenciaPeaoPadrao, type IconePeao, type SessaoJogador } from '@core'
import { useId, useRef, useState } from 'react'
import { mensagemErro } from '../repositories/http.ts'
import { consultarPeao, enviarModeloPeao, salvarPeao } from '../repositories/jogador.ts'
import { imagemPeao, urlArquivoPeao } from './imagemPeao.ts'
import { corDoTexto } from '../preferencias/cores.ts'
import { EspacoBibliotecaPeoes } from './BibliotecaPeoes.tsx'
import { lerBiblioteca, lembrarPeao } from '../preferencias/bibliotecaPeoes.ts'
import { modelosProntos } from './tabuleiro3d/modelosProntos.ts'

type Categoria = keyof typeof iconesPeao
const categorias = Object.keys(iconesPeao) as Categoria[]

async function prepararFoto(arquivo: File) {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(arquivo.type) || arquivo.size > 5 * 1024 * 1024) {
    throw new Error('Escolha uma imagem PNG, JPG, WebP ou GIF de até 5 MB.')
  }
  const imagem = await createImageBitmap(arquivo)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = ladoFotoPeao
    const contexto = canvas.getContext('2d')
    if (!contexto) throw new Error('Não foi possível preparar a imagem.')
    const escala = ladoFotoPeao / Math.max(imagem.width, imagem.height)
    const largura = imagem.width * escala
    const altura = imagem.height * escala
    contexto.drawImage(imagem, (ladoFotoPeao - largura) / 2, (ladoFotoPeao - altura) / 2, largura, altura)
    const rgba = contexto.getImageData(0, 0, ladoFotoPeao, ladoFotoPeao).data
    return { previa: canvas.toDataURL('image/png'), pixels: btoa(String.fromCharCode(...rgba)) }
  } finally {
    imagem.close()
  }
}

export function EscolherPeao({ idJogo, jogador, aoSalvar }: {
  idJogo: number; jogador: SessaoJogador; aoSalvar?: (dados: Awaited<ReturnType<typeof consultarPeao>>) => void
}) {
  const titulo = useId()
  const dialogo = useRef<HTMLDialogElement>(null)
  const [aparencia, setAparencia] = useState(preferenciaPeaoPadrao)
  const [categoria, setCategoria] = useState<Categoria>('Animais')
  const [foto, setFoto] = useState<Awaited<ReturnType<typeof prepararFoto>> & { nome: string }>()
  const [arquivoModelo, setArquivoModelo] = useState<File>()
  const [fotoSalva, setFotoSalva] = useState<string>()
  const [arquivarFoto, setArquivarFoto] = useState(false)
  const [biblioteca, setBiblioteca] = useState(lerBiblioteca)
  const [revisaoEspaco, setRevisaoEspaco] = useState(0)
  const [preparandoFoto, setPreparandoFoto] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [carregado, setCarregado] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  async function carregar() {
    setCarregado(false)
    setCarregando(true)
    setErro('')
    try {
      const salvo = await consultarPeao(idJogo, jogador.token)
      setAparencia(salvo)
      setFoto(undefined)
      setArquivoModelo(undefined)
      setFotoSalva(undefined)
      setArquivarFoto(false)
      lembrarPeao(salvo.fotoPeao, 'Imagem do peão')
      lembrarPeao(salvo.modeloPeao, 'Modelo do peão.glb')
      setBiblioteca(lerBiblioteca())
      setRevisaoEspaco((valor) => valor + 1)
      setCategoria(categorias.find((item) => salvo.iconePeao && Object.hasOwn(iconesPeao[item], salvo.iconePeao)) ?? 'Animais')
      setCarregado(true)
    } catch (error) {
      setErro(mensagemErro(error))
    } finally {
      setCarregando(false)
    }
  }

  async function salvar() {
    setSalvando(true)
    setErro('')
    try {
      const { fotoPeao, ...opcoes } = aparencia
      let modeloPeao = opcoes.modeloPeao ?? null
      if (arquivoModelo) {
        const enviado = await enviarModeloPeao(idJogo, jogador.token, arquivoModelo)
        modeloPeao = enviado.modeloPeao
        lembrarPeao(modeloPeao, arquivoModelo.name)
        setBiblioteca(lerBiblioteca())
        setAparencia((atual) => ({ ...atual, modeloPeao }))
        setArquivoModelo(undefined)
      }
      const salvo = await salvarPeao(idJogo, jogador.token, { ...opcoes, modeloPeao }, {
        pixelsFoto: fotoSalva ? undefined : foto?.pixels ?? (fotoPeao ? undefined : null), fotoSalva, arquivarFoto,
      })
      lembrarPeao(salvo.fotoPeao, foto?.nome ?? 'Imagem do peão')
      lembrarPeao(salvo.modeloPeao, arquivoModelo?.name ?? 'Modelo do peão.glb')
      aoSalvar?.(salvo)
      dialogo.current?.close()
    } catch (error) {
      setErro(mensagemErro(error))
    } finally {
      setRevisaoEspaco((valor) => valor + 1)
      setSalvando(false)
    }
  }

  function escolherIcone(iconePeao: IconePeao | null) {
    setFoto(undefined)
    setFotoSalva(undefined)
    setArquivarFoto(false)
    setAparencia({ ...aparencia, iconePeao, fotoPeao: null })
  }

  async function carregarFoto(arquivo: File) {
    setPreparandoFoto(true)
    setErro('')
    try {
      setFoto({ ...await prepararFoto(arquivo), nome: arquivo.name })
      setFotoSalva(undefined)
      setArquivarFoto(true)
      setAparencia((atual) => ({ ...atual, iconePeao: null, fotoPeao: null }))
    } catch (error) {
      setErro(error instanceof Error && !(error instanceof DOMException) ? error.message : 'Não foi possível abrir a imagem.')
    } finally {
      setPreparandoFoto(false)
    }
  }

  const figura = foto?.previa ?? urlArquivoPeao(fotoSalva ?? aparencia.fotoPeao) ?? (aparencia.iconePeao ? imagemPeao(aparencia.iconePeao) : undefined)

  const imagens = biblioteca.filter(({ url }) => url.endsWith('.png'))
  const modelos = biblioteca.filter(({ url }) => url.endsWith('.glb'))

  return <>
    <button type="button" onClick={() => { dialogo.current?.showModal(); void carregar() }}>Meu peão</button>
    <dialog ref={dialogo} className="escolher-peao" aria-labelledby={titulo}
      onCancel={(event) => { if (salvando || preparandoFoto) event.preventDefault() }}>
      <h2 id={titulo}>Meu peão</h2>
      {carregando && <p role="status">Carregando peão…</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {carregado && <form onSubmit={(event) => { event.preventDefault(); void salvar() }}>
        <fieldset disabled={salvando || preparandoFoto}>
          <legend>Como você aparece no tabuleiro</legend>
          <div className="previa-peao nome-com-emoji" aria-label="Prévia do peão" style={{
            backgroundColor: aparencia.corPeao ?? undefined,
            color: aparencia.corPeao ? corDoTexto(aparencia.corPeao) : undefined,
          }}>
            {figura && <img src={figura} alt="Peão escolhido" width="24" height="24" />}
            {(!figura || aparencia.nomeComIcone) && <span>{jogador.nome}</span>}
          </div>
          <label className="peao-com-nome"><input type="radio" name="peao" checked={!figura}
            onChange={() => escolherIcone(null)} />Usar só meu nome</label>
          <label>Imagem personalizada<input type="file" accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(event) => {
              const arquivo = event.target.files?.[0]
              event.target.value = ''
              if (arquivo) void carregarFoto(arquivo)
            }} /></label>
          {(foto || aparencia.fotoPeao && !imagens.some(({ url }) => url === aparencia.fotoPeao)) &&
            <label className="peao-com-nome"><input type="checkbox" checked={arquivarFoto}
              onChange={(event) => setArquivarFoto(event.target.checked)} />Guardar imagem na biblioteca</label>}
          {preparandoFoto && <p role="status">Preparando imagem…</p>}
          {(figura || arquivoModelo || aparencia.modeloPeao) && <label className="peao-com-nome"><input type="checkbox" checked={aparencia.nomeComIcone}
            onChange={(event) => setAparencia({ ...aparencia, nomeComIcone: event.target.checked })} />Mostrar nome ao lado</label>}
          <div className="cor-peao-editor">
            <label>Cor de fundo <input type="color" value={aparencia.corPeao ?? '#6240bd'}
              onChange={(event) => setAparencia({ ...aparencia, corPeao: event.target.value })} /></label>
            {aparencia.corPeao && <button type="button" onClick={() => setAparencia({ ...aparencia, corPeao: null })}>Usar cor padrão</button>}
          </div>
          <label>Categoria dos ícones<select value={categoria} onChange={(event) => setCategoria(event.target.value as Categoria)}>
            {categorias.map((item) => <option key={item}>{item}</option>)}
          </select></label>
          <div className="opcoes-peao">
            {Object.entries(iconesPeao[categoria]).map(([chave, nome]) => <label key={chave}>
              <input type="radio" name="peao" checked={aparencia.iconePeao === chave} onChange={() => escolherIcone(chave as IconePeao)} />
              <img src={imagemPeao(chave as IconePeao)} alt="" width="32" height="32" />
              <span>{nome}{modelosProntos.has(chave as IconePeao) && <small> · 3D</small>}</span>
            </label>)}
          </div>
        </fieldset>
        <fieldset disabled={salvando || preparandoFoto}>
          <legend>Biblioteca de peões</legend>
          <EspacoBibliotecaPeoes revisao={revisaoEspaco} />
          <p>Os arquivos ficam no servidor. Os atalhos desta biblioteca ficam neste navegador.</p>
          {imagens.length > 0 && <label>Imagens salvas<select value={fotoSalva ?? aparencia.fotoPeao ?? ''} onChange={(event) => {
            const url = event.target.value
            if (!url) return
            setFoto(undefined)
            setFotoSalva(url)
            setArquivarFoto(false)
            setAparencia((atual) => ({ ...atual, iconePeao: null, fotoPeao: null }))
          }}>
            <option value="">Escolher imagem salva</option>
            {imagens.map(({ url, nome }) => <option key={url} value={url}>{nome}</option>)}
          </select></label>}
          <label>Modelo 3D (.glb, até 2 MiB)<input type="file" accept=".glb,model/gltf-binary" onChange={(event) => {
            const arquivo = event.target.files?.[0]
            event.target.value = ''
            if (!arquivo) return
            if (!/\.glb$/i.test(arquivo.name) || arquivo.size > 2 * 1024 ** 2) {
              setErro('Escolha um arquivo GLB de até 2 MiB.')
              return
            }
            setErro('')
            setArquivoModelo(arquivo)
          }} /></label>
          {modelos.length > 0 && <label>Modelos salvos<select value={arquivoModelo ? '' : aparencia.modeloPeao ?? ''} onChange={(event) => {
            setArquivoModelo(undefined)
            setAparencia((atual) => ({ ...atual, modeloPeao: event.target.value || null }))
          }}>
            <option value="">Sem modelo customizado</option>
            {modelos.map(({ url, nome }) => <option key={url} value={url}>{nome}</option>)}
          </select></label>}
          {arquivoModelo && <p>{arquivoModelo.name} · aguardando salvar</p>}
          {(arquivoModelo || aparencia.modeloPeao) && <button type="button" onClick={() => {
            setArquivoModelo(undefined)
            setAparencia((atual) => ({ ...atual, modeloPeao: null }))
          }}>Retirar modelo 3D do peão</button>}
        </fieldset>
        <button className="primario" disabled={salvando || preparandoFoto}>{salvando ? 'Salvando…' : 'Salvar peão'}</button>
      </form>}
      {!carregado && !carregando && <button onClick={() => void carregar()}>Tentar novamente</button>}
      <button type="button" disabled={salvando || preparandoFoto} onClick={() => dialogo.current?.close()}>Fechar</button>
    </dialog>
  </>
}
