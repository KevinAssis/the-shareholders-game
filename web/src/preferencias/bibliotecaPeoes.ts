const chaveBiblioteca = 'banco:peoes-salvos'
const urlPeaoSalvo = /^\/api\/jogadores\/peoes-salvos\/[a-f\d]{64}\.(png|glb)$/
export type PeaoSalvo = { url: string; nome: string }

export function lerBiblioteca(): PeaoSalvo[] {
  try {
    const dados: unknown = JSON.parse(localStorage.getItem(chaveBiblioteca) ?? '[]')
    return Array.isArray(dados) ? dados.filter((item) =>
      item && typeof item.nome === 'string' && typeof item.url === 'string' && urlPeaoSalvo.test(item.url)) : []
  } catch {
    return []
  }
}

export function lembrarPeao(url: string | null | undefined, nome: string) {
  if (!url || !urlPeaoSalvo.test(url)) return
  const biblioteca = lerBiblioteca()
  if (biblioteca.some((item) => item.url === url)) return
  try {
    localStorage.setItem(chaveBiblioteca, JSON.stringify([{ url, nome: nome.slice(0, 100) }, ...biblioteca]))
  } catch {
    // A peça segue disponível na partida quando o armazenamento local não está acessível.
  }
}
