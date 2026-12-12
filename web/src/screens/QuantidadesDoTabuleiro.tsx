import { companhiaPermitida, companhiasPorNivel, companhiasSemNivel, dadosCompanhia, niveisCompanhia, totalCompanhias,
  type CompanhiaComNivel, type CompanhiaSemNivel, type ProibicoesCompanhias, type QuantidadesCompanhias } from '@core'

function Quantidade({ nome, valor, minimo = 0, bloqueado, alterar }: {
  nome: string; valor?: number; minimo?: number; bloqueado?: boolean; alterar: (quantidade: number) => void
}) {
  return <label>{nome}
    <input type="number" min={minimo} step="1" value={valor ?? 0} disabled={bloqueado}
      onChange={(e) => alterar(e.target.valueAsNumber || 0)} />
  </label>
}

export function QuantidadesDoTabuleiro({ quantidades, proibicoes, alterar }: {
  quantidades: QuantidadesCompanhias; proibicoes: ProibicoesCompanhias; alterar: (quantidades: QuantidadesCompanhias) => void
}) {
  const tiposPorNivel = Object.entries(companhiasPorNivel) as [CompanhiaComNivel, string][]
  const requerMateriais = (nivel: typeof niveisCompanhia[number]) => tiposPorNivel.some(([tipo]) =>
    tipo !== 'MATERIAIS' && (quantidades.niveis?.[tipo]?.[nivel] ?? 0) > 0)
  const faltamMateriais = niveisCompanhia.filter((nivel) => requerMateriais(nivel) && !(quantidades.niveis?.MATERIAIS?.[nivel]))

  return <>
    <p>Informe a quantidade final de cada companhia. Zero deixa o tipo, nível ou dado de fora. As demais vagas ficam com cidades, Início e Detenção.</p>
    <div className="grade-reservas">
      <fieldset className="reserva-niveis"><legend>Sem nível</legend><div className="campos">
        {(Object.entries(companhiasSemNivel) as [CompanhiaSemNivel, string][]).map(([tipo, nome]) =>
          <Quantidade key={tipo} nome={nome} valor={quantidades.tipos?.[tipo]} alterar={(quantidade) =>
            alterar({ ...quantidades, tipos: { ...quantidades.tipos, [tipo]: quantidade } })} />)}
      </div></fieldset>
      <fieldset className="reserva-niveis"><legend>Combustível</legend><div className="campos">
        {dadosCompanhia.map((faces) => <Quantidade key={faces} nome={`D${faces}`} valor={quantidades.combustivel?.[faces]}
          alterar={(quantidade) => alterar({ ...quantidades, combustivel: { ...quantidades.combustivel, [faces]: quantidade } })} />)}
      </div></fieldset>
      {tiposPorNivel.map(([tipo, nome]) => <fieldset className="reserva-niveis" key={tipo}><legend>{nome}</legend><div className="campos">
        {niveisCompanhia.map((nivel) => <Quantidade key={nivel} nome={`${nome} N${nivel}`} valor={quantidades.niveis?.[tipo]?.[nivel]}
          bloqueado={!companhiaPermitida(proibicoes, tipo, nivel)} minimo={tipo === 'MATERIAIS' && requerMateriais(nivel) ? 1 : 0}
          alterar={(quantidade) => alterar({ ...quantidades, niveis: {
            ...quantidades.niveis, [tipo]: { ...quantidades.niveis?.[tipo], [nivel]: quantidade },
          } })} />)}
      </div></fieldset>)}
    </div>
    {!!faltamMateriais.length && <p role="status">Inclua pelo menos uma companhia de Materiais nos níveis {faltamMateriais.map((n) => `N${n}`).join(', ')}.</p>}
    <p>{totalCompanhias(quantidades)} títulos de companhia na composição final</p>
  </>
}
