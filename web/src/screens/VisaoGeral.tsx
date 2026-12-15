import { useEffect, useRef } from 'react'
import { contagemCasas, contagemDefesas, type CasaProposta, type JogadorDTO, type QuantidadesPorNivel, type SubtipoTitulo, type Titulo, type TituloBase } from '@core'
import { corDoTexto, corExibida, type CoresEspeciais, type Paleta } from '../preferencias/cores.ts'
import { figuraPeao } from './imagemPeao.ts'
import casaSvg from '../assets/casa.svg'
import defesaSvg from '../assets/tabuleiro/shield.svg'
import { encurtarNomeCidade, indicadorQuantidade } from './formatos.ts'
import { ilustracaoTitulo } from './arteTabuleiro.ts'
import type { MarcaTabuleiro } from './Tabuleiro.tsx'
import { terreno, tipoParque } from './terrenoTabuleiro.ts'

const coresConstrucoes = ['#43c982', '#52c8f8', '#f8cf49', '#ff8fb0', '#a797fe']

export interface Peao extends JogadorDTO {
  posicao: number
  marcador?: { numero: number; cor: string; destaque?: boolean }
}

type Coordenadas = Pick<CasaProposta, 'posX' | 'posY'>

interface Vista {
  passo: number
  esquerda: number
  topo: number
}

type PeaoNoMapa = Peao & { casa?: Coordenadas }

function desenharMarcadores(contexto: CanvasRenderingContext2D, peoes: PeaoNoMapa[],
  centro: (casa: Coordenadas) => { x: number; y: number }, passo: number, largura: number, altura: number,
  figura: (peao: Peao) => HTMLImageElement | undefined) {
  const raio = Math.min(largura > 630 ? 19 : 14, Math.max(10, passo * .33));
  const faixa = Math.max(1, Math.ceil(raio * 2 / passo));
  const grupos = new Map<string, { peao: Peao; x: number; y: number }[]>();
  for (const peao of peoes) {
    if (!peao.casa || !peao.marcador) continue;
    const chave = `${Math.floor(peao.casa.posX / faixa)},${Math.floor(peao.casa.posY / faixa)}`;
    const grupo = grupos.get(chave) ?? [];
    grupo.push({ peao, ...centro(peao.casa) });
    grupos.set(chave, grupo);
  }

  function marcador(x: number, y: number, cor: string, rotulo: string, destaque = false, imagem?: HTMLImageElement) {
    contexto.beginPath();
    contexto.arc(x, y, raio, 0, Math.PI * 2);
    contexto.fillStyle = cor;
    contexto.fill();
    contexto.lineWidth = destaque ? 4 : 2.5;
    contexto.strokeStyle = destaque ? "#ffe26b" : "#fffaf0";
    contexto.stroke();
    if (imagem) {
      const lado = raio * 1.25;
      contexto.drawImage(imagem, x - lado / 2, y - lado * .6, lado, lado);
      contexto.fillStyle = cor;
      contexto.fillRect(x - raio * .55, y + raio * .35, raio * 1.1, raio * .68);
    }
    contexto.fillStyle = corDoTexto(cor);
    contexto.font = `bold ${imagem ? raio * .68 : raio}px system-ui, sans-serif`;
    contexto.textAlign = "center";
    contexto.textBaseline = "middle";
    contexto.fillText(rotulo, x, imagem ? y + raio * .68 : y + .5, raio * 1.65);
  }

  for (const grupo of grupos.values()) {
    const origem = grupo[0];
    const orbita = grupo.length > 1 && grupo.length <= 8 ? raio * (grupo.length > 5 ? 2.95 : 2.2) : 0;
    const margem = raio + orbita + 3;
    const x = Math.max(margem, Math.min(largura - margem, origem.x));
    const y = Math.max(margem, Math.min(altura - margem, origem.y));
    const pontos = grupo.length > 8
      ? [{ ...origem, destinoX: x, destinoY: y, cor: "#25203f", rotulo: `+${grupo.length}`,
        destaque: grupo.some(({ peao }) => peao.marcador?.destaque) }]
      : grupo.map((p, i) => {
        const angulo = i * 2 * Math.PI / grupo.length - Math.PI / 2;
        const { numero, cor, destaque } = p.peao.marcador!;
        return { ...p, destinoX: x + Math.cos(angulo) * orbita, destinoY: y + Math.sin(angulo) * orbita,
          cor: p.peao.corPeao ?? cor, rotulo: String(numero), destaque };
      });
    for (const p of pontos) {
      if (Math.hypot(p.destinoX - p.x, p.destinoY - p.y) <= raio) continue;
      contexto.beginPath();
      contexto.moveTo(p.x, p.y);
      contexto.lineTo(p.destinoX, p.destinoY);
      contexto.strokeStyle = "#251b3d";
      contexto.lineWidth = 4;
      contexto.stroke();
      contexto.strokeStyle = "#fffaf0";
      contexto.lineWidth = 2;
      contexto.stroke();
    }
    for (const p of pontos) {
      const imagem = grupo.length <= 8 ? figura(p.peao) : undefined
      marcador(p.destinoX, p.destinoY, p.cor, p.rotulo, p.destaque, imagem)
      if (imagem && p.peao.nomeComIcone && passo >= 36) {
        const larguraNome = Math.min(raio * 2.5, passo - raio * 2)
        const direita = p.destinoX + raio + 2
        const inicio = direita + larguraNome <= largura ? direita : p.destinoX - raio - larguraNome - 2
        desenharRotuloPeao(contexto, p.peao.nome, p.cor, inicio, p.destinoY, larguraNome)
      }
    }
  }
}

const nomesCompanhias: Partial<Record<SubtipoTitulo, string>> = {
  SEGURO: 'Seguro', TRANSPORTE: 'Pedágio', COMBUSTIVEL: 'Combustível', CONSTRUCAO: 'Construção',
  MATERIAIS: 'Materiais', DEFESA: 'Defesa', ATAQUE: 'Ataque', AVIACAO: 'Aeroporto', BENEFICIO_SOCIAL: 'Benefício',
}

const segmentador = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' })

function textoDaCasa(contexto: CanvasRenderingContext2D, texto: string, largura: number): string {
  if (contexto.measureText(texto).width <= largura) return texto
  let prefixo = ''
  for (const { segment } of segmentador.segment(texto)) {
    if (contexto.measureText(`${prefixo}${segment}…`).width > largura) break
    prefixo += segment
  }
  return prefixo ? `${prefixo.trimEnd()}…` : contexto.measureText('…').width <= largura ? '…' : ''
}

function desenharRotuloPeao(contexto: CanvasRenderingContext2D, nome: string, cor: string,
  x: number, y: number, largura: number) {
  if (largura < 14) return
  contexto.font = '600 10px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
  contexto.textAlign = 'center'
  contexto.textBaseline = 'middle'
  const rotulo = textoDaCasa(contexto, nome, largura - 4)
  const larguraRotulo = contexto.measureText(rotulo).width + 4
  contexto.fillStyle = cor
  contexto.fillRect(x, y - 7, larguraRotulo, 14)
  contexto.fillStyle = corDoTexto(cor)
  contexto.fillText(rotulo, x + larguraRotulo / 2, y)
}

function desenharNome(contexto: CanvasRenderingContext2D, texto: string, x: number, y: number, lado: number, linhaUnica: boolean) {
  const tamanho = Math.max(8, Math.min(16, lado * .24))
  const largura = lado - 5
  contexto.font = `600 ${tamanho}px system-ui, sans-serif`
  contexto.textAlign = 'center'
  contexto.textBaseline = 'middle'
  if (linhaUnica) {
    contexto.fillText(textoDaCasa(contexto, texto, largura), x + lado / 2, y + lado / 2, largura)
    return
  }
  const palavras = texto.split(/\s+/)
  let primeira = palavras.shift() ?? ''
  while (palavras.length && contexto.measureText(`${primeira} ${palavras[0]}`).width <= largura) {
    primeira += ` ${palavras.shift()}`
  }
  const meioY = y + lado / 2
  contexto.fillText(textoDaCasa(contexto, primeira, largura), x + lado / 2,
    palavras.length ? meioY - tamanho * .55 : meioY, largura)
  if (palavras.length) {
    contexto.fillText(textoDaCasa(contexto, palavras.join(' '), largura), x + lado / 2, meioY + tamanho * .55, largura)
  }
}

function desenharIndicador(ctx: CanvasRenderingContext2D, quantidade: number, niveis: QuantidadesPorNivel,
  x: number, y: number, largura: number, icone: HTMLImageElement | undefined, defesa: boolean) {
  if (largura < 13) return
  const { texto, cor } = indicadorQuantidade(quantidade)
  ctx.font = '700 8px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'top'
  const larguraSelo = Math.min(largura, ctx.measureText(texto).width + (icone ? 14 : 5))
  const inicio = defesa ? x : x + largura - larguraSelo
  ctx.fillStyle = defesa ? '#dbeaff' : '#fff8ec'
  ctx.fillRect(inicio, y, larguraSelo, 10)
  ctx.fillStyle = cor
  ctx.fillRect(inicio, y, 1.5, 10)
  ctx.fillText(texto, inicio + larguraSelo - 2, y + 1, larguraSelo - (icone ? 12 : 3))
  if (icone) ctx.drawImage(icone, inicio + 2, y + 1, 8, 8)
  if (largura >= 23) {
    let xNivel = inicio + larguraSelo - 3
    niveis.forEach((total, i) => {
      if (!total || xNivel < inicio) return
      ctx.fillStyle = coresConstrucoes[i]
      ctx.fillRect(xNivel, y + 10, 3, 3)
      xNivel -= 4
    })
  }
}

function desenharParque(ctx: CanvasRenderingContext2D, x: number, y: number, lado: number, tipo: ReturnType<typeof tipoParque>) {
  ctx.fillStyle = tipo === 'praca' ? '#dce8ae' : '#adc884'
  ctx.fillRect(x, y, lado, lado)
  if (lado < 10) return
  const arvore = (a: number, b: number, cor = '#407e4f', raio = .15) => {
    ctx.beginPath()
    ctx.arc(x + a * lado, y + b * lado, raio * lado, 0, Math.PI * 2)
    ctx.fillStyle = cor
    ctx.fill()
  }
  ctx.fillStyle = '#f1dab0'
  if (tipo !== 'bosque') ctx.fillRect(x + lado * .43, y, lado * .14, lado)
  if (tipo === 'praca') {
    ctx.fillRect(x, y + lado * .43, lado, lado * .14)
    arvore(.5, .5, '#6aaeb3', .21)
    arvore(.5, .5, '#baeced', .10)
  }
  arvore(.23, .26)
  arvore(.74, .29, '#649754')
  arvore(.25, .73, '#649754')
  arvore(.74, .73)
  if (tipo === 'bosque') arvore(.52, .52, '#347552', .22)
}

export function VisaoGeral({ casas, colunas, linhas, peoes, meuId, selecionada, caminho, paleta, cores, bases, rotular, coresEspeciais,
  terrenoMapa, ruas, sementeParques, ilustracoes, peaoGrande, limiteNomeCidade, focar, sedeOlimpiadas, camada }: {
  casas: CasaProposta[]
  colunas: number
  linhas: number
  peoes: PeaoNoMapa[]
  meuId?: number
  selecionada?: Coordenadas
  caminho?: ReadonlyMap<number, string>
  paleta: Paleta
  cores: string[] | null
  bases: Map<number, TituloBase>
  rotular: boolean
  coresEspeciais: CoresEspeciais
  terrenoMapa?: Uint8Array
  ruas: boolean
  sementeParques: number
  ilustracoes: boolean
  peaoGrande: boolean
  limiteNomeCidade: number
  focar: (x: number, y: number) => void
  sedeOlimpiadas?: CasaProposta
  camada?: ReadonlyMap<number, MarcaTabuleiro>
}) {
  const elemento = useRef<HTMLCanvasElement>(null)
  const vista = useRef<Vista>({ passo: 0, esquerda: 0, topo: 0 })
  const cacheImagens = useRef(new Map<string, HTMLImageElement>())

  useEffect(() => {
    const canvas = elemento.current
    if (!canvas) return
    const contexto = canvas.getContext('2d')
    if (!contexto) return
    const imagens = cacheImagens.current
    const carregando = new Set<HTMLImageElement>()
    const jogadores = new Map(peoes.map((peao) => [peao.id, peao]))
    const figuras = new Set(peoes.map(figuraPeao))
    if (casas.some((casa) => casa.casas)) figuras.add(casaSvg)
    if (casas.some((casa) => casa.defesas)) figuras.add(defesaSvg)
    if (ilustracoes) for (const base of bases.values()) figuras.add(ilustracaoTitulo(base))
    for (const url of imagens.keys()) if (!figuras.has(url)) imagens.delete(url)
    for (const url of figuras) {
      if (!url) continue
      let imagem = imagens.get(url)
      if (!imagem) {
        imagem = new Image()
        imagem.src = url
        imagens.set(url, imagem)
      }
      if (!imagem.complete) carregando.add(imagem)
    }

    function figura(peao: Peao) {
      const url = figuraPeao(peao)
      const imagem = url ? imagens.get(url) : undefined
      return imagem?.naturalWidth ? imagem : undefined
    }

    function desenhar() {
      if (!canvas || !contexto) return
      const largura = canvas.clientWidth
      const altura = canvas.clientHeight
      if (largura < 16 || altura < 16) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(largura * dpr)
      canvas.height = Math.round(altura * dpr)
      contexto.scale(dpr, dpr)

      const passo = Math.min((largura - 12) / colunas, (altura - 12) / linhas)
      const esquerda = (largura - passo * colunas) / 2
      const topo = (altura - passo * linhas) / 2
      vista.current = { passo, esquerda, topo }
      const espaco = Math.min(ruas ? 5 : 3, passo * .2)
      const lado = passo - espaco
      if (terrenoMapa) {
        for (let i = 0; i < terrenoMapa.length; i++) {
          const col = i % colunas
          const lin = Math.floor(i / colunas)
          const x = esquerda + passo * col
          const y = topo + passo * lin
          if (terrenoMapa[i] === terreno.parque) desenharParque(contexto, x, y, lado, tipoParque(col, lin, sementeParques))
          else if (ruas && terrenoMapa[i] === terreno.titulo) {
            const espessura = lado * .35
            const margem = (lado - espessura) / 2
            const conectaLeste = col + 1 < colunas && terrenoMapa[i + 1] === terreno.titulo
            const conectaSul = lin + 1 < linhas && terrenoMapa[i + colunas] === terreno.titulo
            contexto.fillStyle = '#555a70'
            if (conectaLeste) contexto.fillRect(x + lado, y + margem, espaco, espessura)
            if (conectaSul) contexto.fillRect(x + margem, y + lado, espessura, espaco)
            if (espaco >= 2.5 && lado >= 12) {
              contexto.fillStyle = '#f8d88f'
              if (conectaLeste) contexto.fillRect(x + lado + espaco * .2, y + lado / 2 - .5, espaco * .6, 1)
              if (conectaSul) contexto.fillRect(x + lado / 2 - .5, y + lado + espaco * .2, 1, espaco * .6)
            }
          }
        }
      }
      for (const [ordem, casa] of casas.entries()) {
        const x = esquerda + passo * casa.posX
        const y = topo + passo * casa.posY
        const base = bases.get(casa.tituloBaseId)
        const marca = camada?.get(ordem)
        const fundo = marca?.cor ?? corExibida(base, casa.cor, cores, coresEspeciais) ?? paleta.painel
        contexto.fillStyle = fundo
        contexto.fillRect(x, y, lado, lado)
        if (ilustracoes && lado >= 25) {
          const url = ilustracaoTitulo(base)
          const figura = url && imagens.get(url)
          if (figura && figura.naturalWidth) {
            const tamanho = Math.min(34, lado * .6)
            contexto.save()
            contexto.globalAlpha = .32
            contexto.fillStyle = '#fff8ec'
            contexto.fillRect(x + lado - tamanho, y + lado - tamanho, tamanho, tamanho)
            contexto.drawImage(figura, x + lado - tamanho, y + lado - tamanho, tamanho, tamanho)
            contexto.restore()
          }
        }
        if (rotular && lado >= 29 && base) {
          const nome = 'subtipo' in base ? nomesCompanhias[base.subtipo] ?? base.nome : base.nome
          contexto.fillStyle = corDoTexto(fundo)
          const cidade = base.tipo === 'CIDADE'
          const rotulo = cidade ? encurtarNomeCidade(nome, limiteNomeCidade) : casa.nivel ? `${nome} N${casa.nivel}` : nome
          desenharNome(contexto, lado >= 37 && marca ? marca.rotulo : rotulo, x, y, lado, cidade && !marca)
        }
        if (lado >= 16) {
          const espaco = casa.casas && casa.defesas ? (lado - 2) / 2 : lado
          const casaIcone = espaco >= 26 ? imagens.get(casaSvg) : undefined
          const defesaIcone = espaco >= 26 ? imagens.get(defesaSvg) : undefined
          if (casa.casas) desenharIndicador(contexto, casa.casas, contagemCasas(casa), x + lado - espaco, y, espaco,
            casaIcone?.naturalWidth ? casaIcone : undefined, false)
          if (casa.defesas) desenharIndicador(contexto, casa.defesas, contagemDefesas(casa), x, y, espaco,
            defesaIcone?.naturalWidth ? defesaIcone : undefined, true)
        }
        if (lado >= 24 && 'jogadorId' in casa) {
          const titulo = casa as Titulo
          const dono = titulo.jogadorId === null ? undefined : jogadores.get(titulo.jogadorId)
          const cotista = meuId !== undefined && titulo.jogadorId !== meuId && titulo.cotas?.[meuId] ? jogadores.get(meuId) : undefined
          let margem = 1
          for (const peao of [dono, cotista]) {
            const imagem = peao && figura(peao)
            if (!imagem) continue
            const tamanho = Math.min(16, lado * .28)
            const esquerdaIcone = x + lado - tamanho - margem
            contexto.fillStyle = peao.corPeao ?? paleta.painel
            contexto.fillRect(esquerdaIcone, y + lado - tamanho - 1, tamanho, tamanho)
            contexto.drawImage(imagem, esquerdaIcone, y + lado - tamanho - 1, tamanho, tamanho)
            margem += tamanho + 1
          }
        }
      }

      for (const [indice, ordem] of caminho ?? []) {
        const casa = casas[indice]
        if (!casa) continue
        contexto.strokeStyle = '#fff5be'
        contexto.lineWidth = Math.max(1, lado / 8)
        const x = esquerda + passo * casa.posX
        const y = topo + passo * casa.posY
        contexto.strokeRect(x, y, lado, lado)
        if (lado >= 30) {
          contexto.save()
          contexto.font = 'bold 11px system-ui'
          contexto.textAlign = 'right'
          contexto.textBaseline = 'middle'
          const largura = Math.min(lado, Math.max(16, contexto.measureText(ordem).width + 6))
          contexto.fillStyle = '#251f3b'
          contexto.fillRect(x + lado - largura, y, largura, 15)
          contexto.fillStyle = '#fff5be'
          contexto.fillText(ordem, x + lado - 4, y + 7, largura - 6)
          contexto.restore()
        }
      }
      if (selecionada) {
        contexto.strokeStyle = paleta.destaque
        contexto.lineWidth = Math.max(1, Math.min(3, passo / 5))
        contexto.strokeRect(esquerda + passo * selecionada.posX, topo + passo * selecionada.posY, lado, lado)
      }
      const peoesPorCasa = new Map<number, PeaoNoMapa[]>()
      for (const peao of peoes) {
        if (!peao.casa || peao.marcador) continue
        const indice = peao.casa.posY * colunas + peao.casa.posX
        const grupo = peoesPorCasa.get(indice) ?? []
        grupo.push(peao)
        peoesPorCasa.set(indice, grupo)
      }
      for (const [indice, grupo] of peoesPorCasa) {
        const x = esquerda + passo * (indice % colunas)
        const y = topo + passo * Math.floor(indice / colunas)
        const grande = peaoGrande && lado >= 16 && (grupo.find((peao) => peao.id === meuId && figura(peao)) ?? grupo.find(figura))
        const restantes = grande ? grupo.filter((peao) => peao.id !== grande.id) : grupo
        if (grande) {
          const tamanho = lado * .9
          const margem = (lado - tamanho) / 2
          const fundo = grande.corPeao ?? (grande.id === meuId ? paleta.peao : paleta.destaque)
          contexto.save()
          contexto.globalAlpha = .75
          contexto.fillStyle = fundo
          contexto.fillRect(x + margem, y + margem, tamanho, tamanho)
          contexto.drawImage(figura(grande)!, x + margem, y + margem, tamanho, tamanho)
          contexto.restore()
          if (grande.nomeComIcone) desenharRotuloPeao(contexto, grande.nome, fundo, x + 1, y + lado - 8, lado - 2)
        }
        if (!restantes.length) continue
        const larguraNome = lado / restantes.length
        const centroY = y + lado * (grande ? .23 : .5)
        if (larguraNome < 10 || (larguraNome < 18 && !restantes.some(figura))) {
          const destaque = restantes.find(({ id }) => id === meuId) ?? restantes[0]
          contexto.fillStyle = destaque.corPeao ?? (destaque.id === meuId ? paleta.peao : paleta.destaque)
          contexto.beginPath()
          contexto.arc(x + lado / 2, centroY, Math.max(1.4, lado / (grande ? 7 : 4)), 0, 2 * Math.PI)
          contexto.fill()
          contexto.strokeStyle = paleta.painel
          contexto.lineWidth = 1
          contexto.stroke()
          continue
        }
        restantes.forEach((peao, i) => {
          const inicio = x + larguraNome * i
          const fundo = peao.corPeao ?? (peao.id === meuId ? paleta.peao : paleta.destaque)
          const imagem = figura(peao)
          if (imagem) {
            const tamanho = Math.min(24, larguraNome - 2, lado * (grande ? .4 : 1) - 2)
            const comNome = peao.nomeComIcone && larguraNome >= tamanho + 14
            const esquerdaIcone = comNome ? inicio : inicio + (larguraNome - tamanho) / 2
            contexto.fillStyle = fundo
            contexto.fillRect(esquerdaIcone, centroY - tamanho / 2, tamanho, tamanho)
            contexto.drawImage(imagem, esquerdaIcone + 1, centroY - tamanho / 2 + 1, tamanho - 2, tamanho - 2)
            if (comNome) desenharRotuloPeao(contexto, peao.nome, fundo, inicio + tamanho, centroY, larguraNome - tamanho - 1)
            return
          }
          desenharRotuloPeao(contexto, peao.nome, fundo, inicio + 1, centroY, larguraNome - 2)
        })
      }
      if (peoes.some((peao) => peao.marcador)) {
        desenharMarcadores(contexto, peoes, (casa) => ({
          x: esquerda + passo * casa.posX + lado / 2,
          y: topo + passo * casa.posY + lado / 2,
        }), passo, largura, altura, figura)
      }
      if (sedeOlimpiadas) {
        const x = esquerda + passo * sedeOlimpiadas.posX
        const y = topo + passo * sedeOlimpiadas.posY
        contexto.strokeStyle = '#ffcf36'
        contexto.lineWidth = 2
        contexto.strokeRect(x, y, lado, lado)
        contexto.font = '16px system-ui'
        contexto.textAlign = 'left'
        contexto.textBaseline = 'top'
        contexto.fillText('🏅', x, y)
      }
    }

    desenhar()
    for (const imagem of carregando) imagem.addEventListener('load', desenhar)
    const redimensionar = new ResizeObserver(desenhar)
    redimensionar.observe(canvas)
    return () => {
      redimensionar.disconnect()
      for (const imagem of carregando) imagem.removeEventListener('load', desenhar)
    }
  }, [casas, colunas, linhas, peoes, meuId, selecionada, caminho, paleta, cores, bases, rotular, coresEspeciais,
    terrenoMapa, ruas, sementeParques, ilustracoes, peaoGrande, limiteNomeCidade, sedeOlimpiadas, camada])

  return <canvas ref={elemento} className="visao-geral" role="img"
    aria-label={`Visão geral do tabuleiro. Toque numa região para aproximar.${sedeOlimpiadas
      ? ` Sede das Olimpíadas em ${bases.get(sedeOlimpiadas.tituloBaseId)?.nome ?? 'uma cidade'}.` : ''}`}
    onClick={(e) => {
      const { esquerda, topo, passo } = vista.current
      if (!passo) return
      const area = e.currentTarget.getBoundingClientRect()
      const x = Math.floor((e.clientX - area.left - esquerda) / passo)
      const y = Math.floor((e.clientY - area.top - topo) / passo)
      if (x >= 0 && x < colunas && y >= 0 && y < linhas) focar(x, y)
    }} />
}
