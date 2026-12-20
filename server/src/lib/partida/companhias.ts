import { ehNivelCasa, type SubtipoTitulo, type Titulo } from "@core";
import { cobrar, podeFinanciarCompra, valorValido } from "./carteira.ts";
import { adicionarDefesas, alterarCasas, consumirDefesa, destruirCasas, validarAumentoCasas, validarAumentoDefesas } from "../construcoes.ts";
import { exigir, geografico, subtipo, tituloPorId, type ContextoPartida } from "./estado.ts";
import { tituloAtual } from "./movimento.ts";

function oferta(ctx: ContextoPartida, tipo: SubtipoTitulo): Titulo {
  const titulo = tituloAtual(ctx);
  exigir(!ctx.carteira.ofertasUsadas && !ctx.carteira.detido && subtipo(titulo) === tipo,
    "a oferta só pode ser usada ao cair na companhia");
  ctx.carteira.ofertasUsadas = true;
  return titulo;
}

function despesa(ctx: ContextoPartida, pagamentos: [number | null, number][]): void {
  const total = pagamentos.reduce((soma, [credor, valor]) => soma + (credor === ctx.jogador.id ? 0 : valor), 0);
  exigir(!total || valorValido(total), "valor da despesa inválido");
  exigir(podeFinanciarCompra(ctx, total), "saldo insuficiente");
  for (const [credor, valor] of pagamentos) cobrar(ctx, credor, valor);
}

function custoComMateriais(ctx: ContextoPartida, vendedor: number | null, nivel: number, valor: number) {
  const materiais = ctx.jogo.titulos.find((item) => subtipo(item) === "MATERIAIS" && item.nivel === nivel);
  despesa(ctx, [[vendedor, valor / 2], [materiais?.jogadorId ?? null, valor / 2]]);
}

export function comprarTitulo(ctx: ContextoPartida): void {
  const titulo = tituloAtual(ctx);
  exigir(!ctx.carteira.detido && titulo.valorCentavos > 0 && titulo.jogadorId === null, "título indisponível");
  despesa(ctx, [[null, titulo.valorCentavos]]);
  titulo.jogadorId = ctx.jogador.id;
}

export function alugarDado(ctx: ContextoPartida): void {
  const titulo = oferta(ctx, "COMBUSTIVEL");
  const nivel = titulo.nivel ?? 1;
  despesa(ctx, [[titulo.jogadorId, nivel * 1_000]]);
  ctx.carteira.dado = [8, 16, 32][nivel - 1];
}

export function comprarAtaque(ctx: ContextoPartida): void {
  const titulo = oferta(ctx, "ATAQUE");
  const nivel = titulo.nivel ?? 1;
  custoComMateriais(ctx, titulo.jogadorId, nivel, 4_000 * nivel);
  ctx.carteira.ataques.push({ vendedorId: titulo.jogadorId, nivel });
}

function propriedade(ctx: ContextoPartida, tituloId: number): Titulo {
  const titulo = tituloPorId(ctx.jogo, tituloId);
  exigir(geografico(titulo) && titulo.jogadorId === ctx.jogador.id, "escolha uma propriedade sua");
  return titulo;
}

export function construir(ctx: ContextoPartida, tituloId: number, nivel = 1, quantidade = 1): void {
  const titulo = propriedade(ctx, tituloId);
  exigir(ehNivelCasa(nivel), "nível de construção inválido");
  validarAumentoCasas(titulo, quantidade);
  const valor = 5_000 * nivel * quantidade;
  exigir(valorValido(valor), "valor da construção inválido");
  const construtora = ctx.jogo.titulos.find((item) => subtipo(item) === "CONSTRUCAO" && item.nivel === nivel);
  custoComMateriais(ctx, construtora?.jogadorId ?? null, nivel, valor);
  alterarCasas(titulo, nivel, quantidade);
}

export function defender(ctx: ContextoPartida, tituloId: number, companhiaId: number): void {
  const titulo = propriedade(ctx, tituloId);
  const companhia = tituloPorId(ctx.jogo, companhiaId);
  exigir(subtipo(companhia) === "DEFESA" && companhia.jogadorId !== null, "escolha uma agência de defesa com dono");
  const nivel = companhia.nivel ?? 1;
  exigir(ehNivelCasa(nivel), "nível de defesa inválido");
  validarAumentoDefesas(titulo, 1);
  const vendedor = companhia.jogadorId === ctx.jogador.id ? null : companhia.jogadorId;
  despesa(ctx, [[vendedor, 3_000 * nivel]]);
  adicionarDefesas(titulo, nivel, 1);
}

export function atacar(ctx: ContextoPartida, tituloId: number, indice: number, vendedorId: number | null, nivel: number): void {
  const titulo = tituloPorId(ctx.jogo, tituloId);
  const permissao = Number.isInteger(indice) ? ctx.carteira.ataques[indice] : undefined;
  exigir(permissao && permissao.vendedorId === vendedorId && permissao.nivel === nivel, "permissão de ataque inválida");
  exigir(geografico(titulo) && titulo.jogadorId !== null && titulo.jogadorId !== ctx.jogador.id &&
    titulo.jogadorId !== permissao.vendedorId, "este ataque não pode ser usado nesta propriedade");
  exigir(titulo.defesas > 0 || titulo.casas > 0, "a propriedade não possui casas nem defesas");
  ctx.carteira.ataques.splice(indice, 1);
  if (titulo.defesas) consumirDefesa(titulo);
  else destruirCasas(titulo, 1);
}
