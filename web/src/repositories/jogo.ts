import { CAMINHO_BANCO } from './backend.ts';
import { get, post, del, request } from './http.ts';
import { empacotarCelulas, type AcaoPartida, type Configuracao, type EstadoEdicao, type GrupoEdicao, type EstadoEspectador, type EstadoPartida, type GradeProposta, type Jogo, type JogadorDTO, type NivelBot, type OpcoesTabuleiro, type Titulo, type TituloBase } from '@core';
import type { OpcoesCopiaJogo } from '@core';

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
  return post<number>('/jogos', { usarPadrao: true, configuracao }, { nome });
}

export function copiar(id: number, nome: string, opcoes: OpcoesCopiaJogo): Promise<Jogo> {
  return post<Jogo>(`/jogos/${id}/copiar`, { nome, ...opcoes });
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
  sessaoEdicao: string = ''): Promise<Jogo> {
  return request({ method: "POST", path: `/jogos/${idJogo}/aprovar-proposta`, body: { propostaId, ordem, substituirTitulos }, sessaoEdicao })
}

export function editarProposta(idJogo: number, grade: GradeProposta, sessaoEdicao: string): Promise<GradeProposta> {
  const bytes = empacotarCelulas(grade.largura, grade.altura, grade.celulas);
  const ocupacao = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
  return request({ method: "PUT", path: `/jogos/${idJogo}/propostas/${grade.id}`, body: { ocupacao }, sessaoEdicao });
}

export function trocarTitulos(idJogo: number, revisao: number, primeiroId: number, segundoId: number, sessaoEdicao: string): Promise<Jogo> {
  return request({ method: "PUT", path: `/jogos/${idJogo}/tabuleiro/trocar`, body: { revisao, primeiroId, segundoId }, sessaoEdicao });
}

export function editarBeneficioSocial(idJogo: number, tituloId: number, revisao: number, valorCentavos: number, repasse: number, sessaoEdicao: string): Promise<Jogo> {
  return request({ method: "PUT", path: `/jogos/${idJogo}/tabuleiro/beneficio-social/${tituloId}`, body: { revisao, valorCentavos, repasse }, sessaoEdicao });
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

export function configuracaoPadraoServidor(): Promise<Configuracao> {
  return get('/jogos/configuracao-padrao')
}

export function configurar(idJogo: number, configuracao: Configuracao, sessaoEdicao: string,
  modo: 'auto' | 'manual' | 'gerar'): Promise<OpcoesTabuleiro> {
  return request({ method: modo === 'gerar' ? 'POST' : 'PUT', path: `/jogos/${idJogo}/configuracao`,
    body: modo === 'gerar' ? { ...configuracao } : { configuracao, salvarPadrao: modo === 'manual' }, sessaoEdicao })
}

export function consultarEdicao(id: number, sessaoEdicao: string): Promise<EstadoEdicao> {
  return request({ method: 'GET', path: `/jogos/${id}/edicao`, sessaoEdicao })
}

export function reservarEdicao(id: number, grupo: GrupoEdicao, sessaoEdicao: string, token: string | undefined,
  body: { operacao: 'assumir' | 'renovar' | 'liberar'; sujo?: boolean; propostaId?: number; versao: number }): Promise<void> {
  return request({ method: 'PUT', path: `/jogos/${id}/edicao/${grupo}`, sessaoEdicao, token, body })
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
