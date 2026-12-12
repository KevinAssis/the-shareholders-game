import { companhiaPermitida, companhiasPorNivel, companhiasReservadas, companhiasSemNivel, dadosCompanhia, niveisCompanhia,
  niveisMateriais, reservasVazias, type CompanhiaComNivel, type CompanhiaSemNivel, type Configuracao, type NivelCompanhia,
  type ProibicoesCompanhias } from '@core'
import { AjudaConfiguracao, CampoConfiguracao } from './AjudaConfiguracao.tsx'
import { QuantidadesDoTabuleiro } from './QuantidadesDoTabuleiro.tsx'

const ajudaCompanhia: Record<CompanhiaComNivel | CompanhiaSemNivel, string> = {
  CONSTRUCAO: 'Cada construtora vende casas do seu nível. Reservar Construção N3 também garante Materiais N3.',
  MATERIAIS: 'A companhia recebe uma parcela das cobranças de Construção, Defesa e Ataque do mesmo nível. As seleções obrigatórias aparecem marcadas quando vinculadas a uma dessas companhias.',
  DEFESA: 'Cada nível oferece defesas no mercado e usa a companhia de Materiais do mesmo nível. Uma defesa absorve um lote de ataques.',
  ATAQUE: 'Cada nível vende permissões de ataque no mercado e reserva sua fornecedora de Materiais correspondente. Um ataque não pode ser usado contra quem vendeu a permissão.',
  SEGURO: 'Garante uma seguradora. Quem controla uma seguradora pode vender apólices de aluguel no mercado.',
  TRANSPORTE: 'Garante uma via com pedágio. A cobrança acontece ao passar pela casa, inclusive quando ela é o destino.',
  AVIACAO: 'Reserva dois aeroportos para que exista origem e destino. As passagens podem exigir que o jogador esteja no aeroporto ou permitir partir de outra casa, conforme a categoria.',
  BENEFICIO_SOCIAL: 'Reserva um Banco Privado. O governo paga um benefício quando alguém passa ou para nessa casa. Se o título tiver dono, os cotistas recebem a participação configurada. Empréstimos são negociados entre jogadores, pelo mercado.',
}
const tiposPorNivel = Object.entries(companhiasPorNivel) as [CompanhiaComNivel, string][]

function alternar<T>(atuais: T[], item: T): T[] {
  return atuais.includes(item) ? atuais.filter((valor) => valor !== item) : [...atuais, item];
}

export function ReservasDoTabuleiro({ config, alterar }: { config: Configuracao; alterar: (config: Configuracao) => void }) {
  const reservas = config.reservasCompanhias;
  const quantidades = config.quantidadesCompanhias
  const materiais = reservas ? niveisMateriais(reservas) : [];
  const proibicoes = config.proibicoesCompanhias ?? { niveis: [], tipos: {} }

  function proibir(nivel: NivelCompanhia, tipo?: CompanhiaComNivel) {
    const novas: ProibicoesCompanhias = tipo === undefined
      ? { ...proibicoes, niveis: alternar(proibicoes.niveis, nivel) }
      : { ...proibicoes, tipos: { ...proibicoes.tipos, [tipo]: alternar(proibicoes.tipos[tipo] ?? [], nivel) } }
    const atualizadas = reservas && { ...reservas, niveis: Object.fromEntries(tiposPorNivel.map(([categoria]) => [
      categoria, reservas.niveis[categoria].filter((item) => companhiaPermitida(novas, categoria, item)),
    ])) as typeof reservas.niveis }
    const quantidadesAtualizadas = quantidades && { ...quantidades, niveis: Object.fromEntries(tiposPorNivel.map(([categoria]) => [
      categoria, Object.fromEntries(niveisCompanhia.filter((item) => companhiaPermitida(novas, categoria, item))
        .map((item) => [item, quantidades.niveis?.[categoria]?.[item] ?? 0])),
    ])) }
    alterar({ ...config, proibicoesCompanhias: novas, reservasCompanhias: atualizadas, quantidadesCompanhias: quantidadesAtualizadas })
  }

  return <fieldset className="reservas-tabuleiro">
    <legend>Companhias do tabuleiro</legend>
    <CampoConfiguracao nome="Modo de reserva"
      ajuda="O modo automático sorteia as companhias. Escolher tipos e níveis define reservas mínimas. Quantidades exatas fixa a composição final, inclusive múltiplas companhias do mesmo tipo e nível.">
      <select value={quantidades ? 'exatas' : reservas ? 'personalizado' : 'automatico'} onChange={(e) => alterar({
        ...config, reservasCompanhias: e.target.value === 'personalizado' ? reservasVazias : undefined,
        quantidadesCompanhias: e.target.value === 'exatas' ? {} : undefined,
      })}>
        <option value="automatico">Automático</option>
        <option value="personalizado">Escolher tipos e níveis</option>
        <option value="exatas">Definir quantidades exatas</option>
      </select>
    </CampoConfiguracao>
    {quantidades ? <QuantidadesDoTabuleiro quantidades={quantidades} proibicoes={proibicoes}
      alterar={(quantidadesCompanhias) => alterar({ ...config, quantidadesCompanhias })} /> : !reservas ? <div className="campo-com-ajuda">
      <label className="check"><input type="checkbox" checked={config.minimoPorCompanhia}
        onChange={(e) => alterar({ ...config, minimoPorCompanhia: e.target.checked })} /> Reservar um título de cada tipo de companhia</label>
      <AjudaConfiguracao nome="Reserva automática" texto="Ao marcar, o tabuleiro precisa comportar pelo menos uma companhia de cada tipo. As proibições de nível valem também nesta distribuição. Para garantir níveis específicos, use Escolher tipos e níveis." />
    </div> : <>
      <div className="grade-reservas">
        {(Object.entries(companhiasSemNivel) as [CompanhiaSemNivel, string][]).map(([tipo, nome]) =>
          <div className="campo-com-ajuda" key={tipo}>
            <label className="check"><input type="checkbox" checked={reservas.tipos.includes(tipo)}
              onChange={() => alterar({ ...config, reservasCompanhias: { ...reservas, tipos: alternar(reservas.tipos, tipo) } })} />
              {nome}</label>
            <AjudaConfiguracao nome={nome} texto={ajudaCompanhia[tipo]} />
          </div>)}
        <fieldset className="reserva-niveis">
          <legend>Combustível</legend>
          <AjudaConfiguracao nome="Combustível" texto="Escolha quais pares de dados maiores precisam estar disponíveis no tabuleiro. D16 significa dois dados de dezesseis faces para uma jogada. Cada tipo marcado reserva uma distribuidora." />
          <div className="botoes">{dadosCompanhia.map((faces) => <label className="check" key={faces}>
            <input type="checkbox" checked={reservas.combustivel.includes(faces)} onChange={() => alterar({
              ...config, reservasCompanhias: { ...reservas, combustivel: alternar(reservas.combustivel, faces) },
            })} />D{faces}</label>)}</div>
        </fieldset>
        {tiposPorNivel.map(([tipo, nome]) =>
          <fieldset className="reserva-niveis" key={tipo}>
            <legend>{nome}</legend><AjudaConfiguracao nome={nome} texto={ajudaCompanhia[tipo]} />
            <div className="botoes">{niveisCompanhia.map((nivel) => {
              const vinculado = tipo === 'MATERIAIS' && materiais.includes(nivel);
              const proibido = !companhiaPermitida(proibicoes, tipo, nivel)
              return <label key={nivel} className="check" title={proibido ? 'Nível proibido' : vinculado ? 'Vinculado a outra reserva' : undefined}>
                <input type="checkbox" disabled={vinculado || proibido} checked={vinculado || reservas.niveis[tipo].includes(nivel)}
                  aria-label={`${nome} nível ${nivel}`} onChange={() => alterar({
                    ...config, reservasCompanhias: { ...reservas, niveis: {
                      ...reservas.niveis, [tipo]: alternar(reservas.niveis[tipo], nivel),
                    } },
                  })} />{nivel}</label>;
            })}</div>
          </fieldset>)}
      </div>
      <div className="campo-com-ajuda">
        <label className="check"><input type="checkbox" checked={reservas.completar}
          onChange={(e) => alterar({ ...config, reservasCompanhias: { ...reservas, completar: e.target.checked } })} />
          Sortear companhias adicionais</label>
        <AjudaConfiguracao nome="Companhias adicionais" texto="Desmarcado, o tabuleiro recebe apenas as reservas e suas fornecedoras vinculadas. Marcado, o servidor preserva as reservas e pode sortear outros tipos e níveis até o limite de metade das casas." />
      </div>
      <p>{companhiasReservadas(reservas).length} títulos de companhia reservados</p>
    </>}
    <details>
      <summary>Proibir níveis de companhias</summary>
      <p>As proibições valem para os títulos de companhia. Elas removem reservas incompatíveis e se aplicam também ao sorteio automático e ao preenchimento de vagas. O banco continua construindo casas desse nível quando nenhuma construtora daquele nível tem dono.</p>
      <div className="grade-reservas">
        <fieldset className="reserva-niveis">
          <legend>Todos os tipos com nível</legend>
          <div className="botoes">{niveisCompanhia.map((nivel) => <label className="check" key={nivel}>
            <input type="checkbox" aria-label={`Proibir N${nivel} em todos os tipos`}
              checked={proibicoes.niveis.includes(nivel)} onChange={() => proibir(nivel)} />N{nivel}
          </label>)}</div>
        </fieldset>
        {tiposPorNivel.map(([tipo, nome]) => <fieldset className="reserva-niveis" key={tipo}>
          <legend>{nome}</legend>
          {tipo === 'MATERIAIS' && <AjudaConfiguracao nome="Proibir Materiais"
            texto="Construção, Defesa e Ataque precisam de uma fornecedora de Materiais do mesmo nível. Proibir Materiais N3 também impede essas três companhias N3." />}
          <div className="botoes">{niveisCompanhia.map((nivel) => <label className="check" key={nivel}>
            <input type="checkbox" aria-label={`Proibir ${nome} N${nivel}`}
              checked={proibicoes.tipos[tipo]?.includes(nivel) ?? false} onChange={() => proibir(nivel, tipo)} />N{nivel}
          </label>)}</div>
        </fieldset>)}
      </div>
    </details>
  </fieldset>
}
