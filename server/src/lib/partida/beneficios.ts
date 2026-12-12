import { beneficioSocialDoTitulo, type Titulo } from "@core";
import { registrarReceitaTitulo } from "../avancado/historicoTitulos.ts";
import { economia, saldoDoTesouroSocial, taxaImposto } from "../avancado/economia.ts";
import { contextoPara, parcelasDosCotistas } from "../avancado/transacoes.ts";
import { creditar, tributo } from "./carteira.ts";
import type { ContextoPartida } from "./estado.ts";

export function creditarBeneficio(ctx: ContextoPartida, valor: number, motivo: string,
  transacao: "BONUS_INICIO" | "BENEFICIO_SOCIAL", titulo?: Titulo): void {
  creditar(ctx, valor, motivo);
  if (ctx.jogo.turno) tributo(ctx, Math.round(valor * taxaImposto(ctx.jogo, transacao, titulo)), motivo);
}

export function pagarBeneficioSocial(ctx: ContextoPartida, titulo: Titulo): void {
  const caixa = saldoDoTesouroSocial(ctx.jogo);
  const { visitanteCentavos, cotistasCentavos } = beneficioSocialDoTitulo(titulo, economia(ctx.jogo).indice, caixa,
    ctx.jogo.configuracao?.percentualTesouroPorBeneficio);
  if (caixa !== undefined) {
    ctx.jogo.tesouroSocial = caixa - visitanteCentavos - cotistasCentavos;
    delete ctx.jogo.tributosDaRodada;
  }
  creditarBeneficio(ctx, visitanteCentavos, "Benefício social", "BENEFICIO_SOCIAL", titulo);
  if (!cotistasCentavos) return;
  for (const [id, valor] of parcelasDosCotistas(titulo, cotistasCentavos)) {
    creditarBeneficio(contextoPara(ctx, id), valor, "Participação no benefício social", "BENEFICIO_SOCIAL", titulo);
    registrarReceitaTitulo(ctx, titulo, id, valor);
  }
}
