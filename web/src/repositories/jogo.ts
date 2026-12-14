import { CAMINHO_BANCO } from './backend.ts';
import { get, post, put, del, request } from './http.ts';
import { empacotarCelulas, type AcaoPartida, type Configuracao, type EstadoEspectador, type EstadoPartida, type GradeProposta, type Jogo, type JogadorDTO, type NivelBot, type OpcoesTabuleiro, type Titulo, type TituloBase } from '@core';

/**
 * GET /api/jogos
 * Lista todos os jogos.
 */
export function listarTodos(): Promise<Jogo[]> {
  return get<Jogo[]>('/jogos');
}

/**
 * POST /api/jogos?nome=...
 * Cria um novo jogo pelo nome (query param).
 * Retorna o id do jogo criado.
 */
export function criar(nome: string, configuracao?: Partial<Configuracao>): Promise<number> {
  return post<number>('/jogos', configuracao ? { configuracao } : undefined, { nome });
}

/**
 * GET /api/jogos/{id}
 * Busca um jogo por id.
 */
export function getById(id: number): Promise<Jogo> {
  return get<Jogo>(`/jogos/${id}`);
}

/**
 * DELETE /api/jogos/{id}
 * Exclui um jogo por id.
 * Retorna boolean (sucesso da exclusão).
 */
export function excluir(id: number): Promise<boolean> {
  return del<boolean>(`/jogos/${id}`);
}

export function propostas(idJogo: number): Promise<OpcoesTabuleiro> {
  return get(`/jogos/${idJogo}/propostas`)
}

export function aprovar(idJogo: number, propostaId: number, ordem: number[], substituirTitulos = false,
  especiaisNosBecos?: Configuracao['especiaisNosBecos']): Promise<Jogo> {
  return post(`/jogos/${idJogo}/aprovar-proposta`, { propostaId, ordem, substituirTitulos, especiaisNosBecos })
}

export function editarProposta(idJogo: number, grade: GradeProposta): Promise<GradeProposta> {
  const bytes = empacotarCelulas(grade.largura, grade.altura, grade.celulas);
  const ocupacao = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
  return put(`/jogos/${idJogo}/propostas/${grade.id}`, { ocupacao });
}

export function trocarTitulos(idJogo: number, revisao: number, primeiroId: number, segundoId: number): Promise<Jogo> {
  return put(`/jogos/${idJogo}/tabuleiro/trocar`, { revisao, primeiroId, segundoId });
}

export function editarBeneficioSocial(idJogo: number, tituloId: number, revisao: number, valorCentavos: number, repasse: number): Promise<Jogo> {
  return put(`/jogos/${idJogo}/tabuleiro/beneficio-social/${tituloId}`, { revisao, valorCentavos, repasse });
}

export function titulos(jogoId: number): Promise<Titulo[]> {
  return get('/titulos', { jogoId })
}

export function bases(jogoId: number): Promise<TituloBase[]> {
  return get('/titulos/bases', { jogoId })
}

export function partida(idJogo: number, token: string, desde?: number): Promise<EstadoPartida> {
  return request({ method: 'GET', path: `/jogos/${idJogo}/partida`, token, query: { desde } })
}

export function acao(idJogo: number, token: string, dados: AcaoPartida, versao?: number): Promise<EstadoPartida> {
  return request({ method: 'POST', path: `/jogos/${idJogo}/acoes`, body: { ...dados, versao }, token })
}

export function configurar(idJogo: number, dados: Configuracao): Promise<OpcoesTabuleiro> {
  return post(`/jogos/${idJogo}/configuracao`, { ...dados })
}

export function listarBots(idJogo: number): Promise<JogadorDTO[]> {
  return get(`/jogos/${idJogo}/bots`)
}

export function listarResponsaveisBot(idJogo: number, token: string): Promise<JogadorDTO[]> {
  return request({ method: 'GET', path: `/jogos/${idJogo}/bots/responsaveis`, token })
}

export function adicionarBot(idJogo: number, nome: string, bot: NivelBot, responsavelBotId?: number, token?: string): Promise<JogadorDTO> {
  return request({ method: 'POST', path: `/jogos/${idJogo}/bots`, body: { nome, bot, responsavelBotId }, token })
}

export function removerBot(idJogo: number, idBot: number): Promise<boolean> {
  return del(`/jogos/${idJogo}/bots/${idBot}`)
}

export function iniciar(idJogo: number): Promise<Jogo> {
  return post(`/jogos/${idJogo}/iniciar`)
}


export function enderecoEspectador(id: number): string {
  return `${CAMINHO_BANCO}?assistir=${id}`
}

export function espectador(id: number, mapa?: number): Promise<EstadoEspectador> {
  return get(`/jogos/${id}/espectador`, { mapa })
}
