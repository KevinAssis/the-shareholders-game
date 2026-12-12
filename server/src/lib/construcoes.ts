import { contagemCasas, contagemDefesas, type CasasPorNivel, type NivelCasa, type QuantidadesPorNivel, type Titulo } from "@core";
import { exigir } from "./partida/estado.ts";

function atualizarCasas(titulo: Titulo, porNivel: CasasPorNivel) {
  titulo.casas = porNivel.reduce((total, quantidade) => total + quantidade, 0);
  titulo.casasPorNivel = porNivel;
}

export function validarAumentoCasas(titulo: Titulo, quantidade: number): void {
  exigir(Number.isSafeInteger(quantidade) && quantidade > 0 && Number.isSafeInteger(titulo.casas + quantidade),
    "quantidade de construções inválida");
}

export function alterarCasas(titulo: Titulo, nivel: NivelCasa, diferenca: number): void {
  const porNivel = [...contagemCasas(titulo)] as CasasPorNivel;
  porNivel[nivel - 1] += diferenca;
  atualizarCasas(titulo, porNivel);
}

export function destruirCasas(titulo: Titulo, quantidade: number): void {
  const porNivel = [...contagemCasas(titulo)] as CasasPorNivel;
  for (let i = porNivel.length - 1; i >= 0 && quantidade > 0; i--) {
    const removidas = Math.min(porNivel[i], quantidade);
    porNivel[i] -= removidas;
    quantidade -= removidas;
  }
  atualizarCasas(titulo, porNivel);
}

export function validarAumentoDefesas(titulo: Titulo, quantidade: number): void {
  exigir(Number.isSafeInteger(quantidade) && quantidade > 0 && Number.isSafeInteger(titulo.defesas + quantidade),
    "quantidade de defesas inválida");
}

export function adicionarDefesas(titulo: Titulo, nivel: NivelCasa, quantidade: number): void {
  const porNivel = [...contagemDefesas(titulo)] as QuantidadesPorNivel;
  porNivel[nivel - 1] += quantidade;
  titulo.defesas += quantidade;
  titulo.defesasPorNivel = porNivel;
}

export function consumirDefesa(titulo: Titulo): void {
  const porNivel = [...contagemDefesas(titulo)] as QuantidadesPorNivel;
  for (let i = porNivel.length - 1; i >= 0; i--) {
    if (porNivel[i] === 0) continue;
    porNivel[i]--;
    titulo.defesas--;
    titulo.defesasPorNivel = porNivel;
    return;
  }
}
