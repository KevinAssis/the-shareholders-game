import { periodosJuros, type PeriodicidadeJuros } from '@core'
import { useFormatosNumericos } from './formatos.ts'

interface FaixaTestada {
  ajuste: number
  juros: number
  positivos: number
  jurosMesaGrande: number
  positivosMesaGrande: number
}

// Simulações do motor f0daff1. Sementes 623501–623660 (24 rodadas) e 38101–38132 (22 rodadas).
const resultados: readonly FaixaTestada[] = [
  { ajuste: -5, juros: 0.00, positivos: 73.9, jurosMesaGrande: 0.18, positivosMesaGrande: 86.7 },
  { ajuste: 0, juros: 0.16, positivos: 75.2, jurosMesaGrande: 1.00, positivosMesaGrande: 87.5 },
  { ajuste: 0.5, juros: 0.61, positivos: 75.0, jurosMesaGrande: 1.46, positivosMesaGrande: 89.1 },
  { ajuste: 1, juros: 1.10, positivos: 75.0, jurosMesaGrande: 1.95, positivosMesaGrande: 89.5 },
  { ajuste: 2, juros: 2.10, positivos: 76.9, jurosMesaGrande: 2.99, positivosMesaGrande: 88.3 },
  { ajuste: 3, juros: 3.10, positivos: 74.8, jurosMesaGrande: 3.95, positivosMesaGrande: 87.1 },
  { ajuste: 5, juros: 5.10, positivos: 73.1, jurosMesaGrande: 5.94, positivosMesaGrande: 83.6 },
  { ajuste: 8, juros: 8.10, positivos: 71.7, jurosMesaGrande: 8.92, positivosMesaGrande: 73.8 },
  { ajuste: 12, juros: 12.09, positivos: 71.7, jurosMesaGrande: 12.93, positivosMesaGrande: 69.9 },
  { ajuste: 20, juros: 20.10, positivos: 68.6, jurosMesaGrande: 20.92, positivosMesaGrande: 47.3 },
]

export function GuiaJuros({ periodicidade = 'RODADA' }: { periodicidade?: PeriodicidadeJuros }) {
  const { numeroDePainel } = useFormatosNumericos()
  const formatar = (n: number, casas = 1) => numeroDePainel(n, casas)
  return <details className="previa-economia guia-juros">
    <summary>Como os juros afetaram os bots nas simulações</summary>
    <p>Os testes contaram quem terminou com patrimônio acima de zero após vender os bens e quitar as dívidas.
      Em cada ajuste, foram simuladas 160 mesas de quatro bots com 32 ou 58 títulos e 32 mesas de oito bots com 300 títulos e pedágios elevados.</p>
    <p><strong>Para começar, use ajuste de 0 p.p.</strong> Nas mesas de quatro, os resultados de 0 a +2 p.p. ficaram próximos.
      Nas mesas grandes testadas, +1 p.p. deixou mais bots no positivo que o ajuste zero, inclusive com outras sementes.
      Os ajustes de +8 p.p. ou mais terminaram com menos bots no positivo nos dois cenários.</p>
    <p>A tabela mostra a primeira rodada de testes. Em 608 partidas adicionais com ajustes 0, +1, +2 e +8 p.p.,
      o ajuste zero teve a maior proporção de positivos nas mesas de quatro, e +1 p.p. teve a maior nas de oito.</p>
    {periodicidade !== 'RODADA' && <p>A cobrança desta partida é por {periodosJuros[periodicidade].toLowerCase()}.
      A tabela usa juros por rodada. A mesma taxa aplicada várias vezes por rodada gera um custo maior.</p>}
    <div className="previa-economia-rolagem">
      <table>
        <thead><tr>
          <th scope="col">Ajuste por rodada</th>
          <th scope="col">Mesas de 4 bots</th>
          <th scope="col">Mesas de 8 bots com pedágios altos</th>
        </tr></thead>
        <tbody>{resultados.map(row => <tr key={row.ajuste}>
          <th scope="row">{row.ajuste > 0 ? '+' : ''}{formatar(row.ajuste)} p.p.</th>
          <td><strong>{formatar(row.positivos)}% positivos</strong><small className="previa-economia-faixa">{formatar(row.juros, 2)}% de juros médios</small></td>
          <td><strong>{formatar(row.positivosMesaGrande)}% positivos</strong><small className="previa-economia-faixa">{formatar(row.jurosMesaGrande, 2)}% de juros médios</small></td>
        </tr>)}</tbody>
      </table>
    </div>
    <p>O ajuste soma pontos percentuais à taxa adaptativa, com piso de zero.
      Os juros médios mostrados incluem os adicionais sazonais do cenário, quando ativados.
      A cobrança de juros por idade da dívida e as taxas fixas dos empréstimos podem mudar o custo de cada jogador.</p>
  </details>
}
