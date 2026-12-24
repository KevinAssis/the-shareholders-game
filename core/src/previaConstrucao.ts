import { cotasDoTitulo, cotasPorTitulo, type Configuracao } from "./avancado";
import type { NivelCasa } from "./construcoes";
import { calcularAluguel, pesoCasasAluguel, pesoNivelAluguel } from "./regras";
import type { Titulo } from "./types";

export function projetarConstrucao(titulo: Titulo, jogadorId: number, nivel: NivelCasa, quantidade: number,
  custo: number, config?: Configuracao, indice = 1, bonusCor = 1, bonusOlimpico = 1) {
  const peso = pesoCasasAluguel(titulo, config);
  const aluguel = (p: number) => calcularAluguel(titulo.valorCentavos, p, config, indice, bonusCor, bonusOlimpico);
  const antes = aluguel(peso);
  const depois = aluguel(peso + quantidade * pesoNivelAluguel(nivel, config));
  const partes = cotasDoTitulo(titulo);
  const anteriores = Object.entries(partes).reduce((total, [id, cotas]) => Number(id) < jogadorId ? total + cotas : total, 0);
  const acumuladas = anteriores + (partes[jogadorId] ?? 0);
  const parcela = (valor: number) => Math.round(valor * acumuladas / cotasPorTitulo) - Math.round(valor * anteriores / cotasPorTitulo);
  const aumentoPorVisita = parcela(depois) - parcela(antes);
  const visitasParaPagar = aumentoPorVisita > 0 ? Math.ceil(custo / aumentoPorVisita) : undefined;
  return { antes, depois, aumentoPorVisita, visitasParaPagar, saldoPrimeiraVisita: aumentoPorVisita - custo };
}
