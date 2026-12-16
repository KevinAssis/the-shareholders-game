import { contagemCasas, contagemDefesas, type QuantidadesPorNivel } from './construcoes';
import type { Titulo } from './types';
import type { Configuracao } from './avancado';

/** Defesas são atingidas antes das casas, sempre do maior nível para o menor. */
export function simularAtaque(alvo: Titulo, ataques: { nivel: number }[], config?: Configuracao) {
  const regra = config?.regraNiveisAtaque ?? 'IGNORAR';
  const fator = config?.fatorNiveisAtaque ?? 2;
  const defesas = [...contagemDefesas(alvo)] as QuantidadesPorNivel;
  const casas = [...contagemCasas(alvo)] as QuantidadesPorNivel;
  const nivelProtecao = defesas.some(Boolean) ? 5 - [...defesas].reverse().findIndex(Boolean) : 5 - [...casas].reverse().findIndex(Boolean);
  const bloqueado = regra === 'BLOQUEAR' && ataques.every((ataque) => ataque.nivel < nivelProtecao);
  let forca = regra === 'IGNORAR' ? ataques.length : ataques.reduce((s, a) => s + fator ** (a.nivel - 1), 0);
  const inicial = forca;
  if (!bloqueado) for (const grupo of [defesas, casas]) {
    for (let i = grupo.length - 1; i >= 0; i--) {
      const custo = regra === 'IGNORAR' ? 1 : fator ** i;
      const removidas = Math.min(grupo[i], Math.floor(forca / custo));
      grupo[i] -= removidas;
      forca -= removidas * custo;
      // Não atravessa uma proteção que não consegue destruir.
      if (grupo[i] > 0) return { bloqueado, defesas, casas, forca: inicial, restante: forca };
    }
  }
  return { bloqueado, defesas, casas, forca: inicial, restante: forca };
}
