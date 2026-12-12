import { carregarHibrido, ordenarHibrido, ordenarRotas, type RespostaBot, type TrabalhoBot } from '@core'

const arquivo = new URL('../../../server/src/lib/avancado/hibrido-pesos.bin', import.meta.url)
let modelo: Promise<ReturnType<typeof carregarHibrido>> | undefined

function carregarModelo() {
  return modelo ??= fetch(arquivo).then(async (resposta) => {
    if (!resposta.ok) throw new Error('Pesos do Híbrido indisponíveis')
    return carregarHibrido(new DataView(await resposta.arrayBuffer()))
  }).catch((erro: unknown) => {
    modelo = undefined
    throw erro
  })
}

self.onmessage = async ({ data }: MessageEvent<TrabalhoBot>) => {
  const { id, versao, quantidade, hibrido, rota } = data
  try {
    const ordem = hibrido
      ? ordenarHibrido((await carregarModelo())(hibrido.estado, hibrido.acoes), hibrido.aleatoriedade)
      : rota ? ordenarRotas(rota) : Array.from({ length: quantidade }, (_, i) => i)
    const resposta: RespostaBot = { tipo: 'resultado-bot', id, versao, ordem }
    self.postMessage(resposta)
  } catch {
    // O servidor retoma o passo quando o prazo vence.
  }
}
