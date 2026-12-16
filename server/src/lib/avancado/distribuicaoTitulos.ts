import { randomInt } from "node:crypto";
import type { Configuracao, TituloBase } from "@core";

type Modelo = { base: TituloBase; cor?: string };
type Preferencias = NonNullable<Configuracao["distribuicaoTitulos"]>;

export function espacarTitulos(modelos: Modelo[], vizinhas: number[][], preferencias: Preferencias, fixos?: ReadonlySet<number>): void {
  if (!preferencias.separarCompanhias && !preferencias.separarCores && !preferencias.aeroportosLonge) return;
  const negociaveis = modelos.flatMap(({ base }, i) => base.tipo === "ESPECIAL" || fixos?.has(i) ? [] : [i]);
  if (negociaveis.length < 2) return;
  const aeroporto = ({ base }: Modelo) => base.tipo === "COMPANHIA" && base.subtipo === "AVIACAO";
  const chave = ({ base, cor }: Modelo) => base.tipo === "COMPANHIA" && preferencias.separarCompanhias
    ? base.subtipo : base.tipo === "CIDADE" && preferencias.separarCores ? cor : undefined;
  const grupos = modelos.map(chave);

  const raio = Math.min(19, Math.ceil(Math.sqrt(modelos.length) * 1.25));
  const marcas = new Uint32Array(modelos.length);
  const distancias = new Int32Array(modelos.length);
  let visita = 0;
  function percorrer(inicio: number, limite: number): number[] {
    const fila = [inicio];
    marcas[inicio] = ++visita;
    distancias[inicio] = 0;
    for (const casa of fila) {
      if (distancias[casa] >= limite) continue;
      for (const vizinha of vizinhas[casa]) {
        if (marcas[vizinha] === visita) continue;
        marcas[vizinha] = visita;
        distancias[vizinha] = distancias[casa] + 1;
        fila.push(vizinha);
      }
    }
    return fila;
  }

  const alcance = new Int32Array(modelos.length);
  let maiorDistancia = 1;
  if (preferencias.aeroportosLonge) {
    for (const i of percorrer(0, Infinity)) {
      alcance[i] = distancias[i];
      maiorDistancia = Math.max(maiorDistancia, alcance[i]);
    }
  }

  function ganhoLocal(local: number, outro: number): number {
    let ganho = 0;
    const atual = grupos[local], novo = grupos[outro];
    if (atual !== novo) {
      for (const i of percorrer(local, raio)) {
        if (i === local || i === outro || grupos[i] === undefined) continue;
        const peso = ((raio + 1 - distancias[i]) / raio) ** 4;
        ganho += (Number(grupos[i] === atual) - Number(grupos[i] === novo)) * peso;
      }
    }
    if (preferencias.aeroportosLonge) {
      ganho += 5 * (Number(aeroporto(modelos[outro])) - Number(aeroporto(modelos[local]))) * alcance[local] / maiorDistancia;
    }
    return ganho;
  }

  // Uma troca só entra quando melhora o conjunto de preferências ativas.
  const tentativas = Math.min(12_000, negociaveis.length * 55);
  for (let i = 0; i < tentativas; i++) {
    const a = negociaveis[randomInt(negociaveis.length)];
    const b = negociaveis[randomInt(negociaveis.length)];
    if (a === b || ganhoLocal(a, b) + ganhoLocal(b, a) < 1e-8) continue;
    [modelos[a], modelos[b]] = [modelos[b], modelos[a]];
    [grupos[a], grupos[b]] = [grupos[b], grupos[a]];
  }
}
