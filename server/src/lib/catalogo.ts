import { readFileSync } from "node:fs";
import type { TituloBase } from "@core";

export const cidades = JSON.parse(readFileSync(new URL("../../titulos-geograficos.json", import.meta.url), "utf8")) as TituloBase[];
export const especiais = JSON.parse(readFileSync(new URL("../../titulos-especiais.json", import.meta.url), "utf8")) as TituloBase[];

const paisesLegados = JSON.parse(readFileSync(new URL("../../titulos-paises-legados.json", import.meta.url), "utf8")) as TituloBase[];
const codigos = JSON.parse(readFileSync(new URL("../../codigos-de-bandeiras.json", import.meta.url), "utf8")) as {
  paises: Record<string, string>; cidades: Record<number, string>;
};
export const catalogo = new Map([...especiais, ...cidades, ...paisesLegados].map((base) => [base.id, base]));

export function basesUsadas(ids: Iterable<number>): TituloBase[] {
  return [...new Set(ids)].map((id) => {
    const base = catalogo.get(id)!;
    if (base?.tipo === "CIDADE") return { ...base, codigoPais: codigos.cidades[id] ?? codigos.paises[base.pais ?? ""] };
    if (base?.tipo === "PAIS") return { ...base, codigoPais: codigos.paises[base.nome] };
    return base;
  });
}
