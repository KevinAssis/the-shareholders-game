import { horarioDaPausa } from './CamposPausaTurno.tsx'
import { periodosJuros, precosMercado, prioridadesMercado, regrasDeTitulo, regrasMercadoPadrao, regrasNumericas, regrasBooleanas, modosNiveisAtaque,
  type ImpostosConfigurados, type MudancaRegra } from '@core'
import { useFormatosNumericos } from './formatos.ts'
import { diferencasImpostos } from './diferencasImpostos.ts'

export function DiferencasImpostos({ antes, depois }: { antes?: ImpostosConfigurados; depois: ImpostosConfigurados }) {
  const { numeroDePainel } = useFormatosNumericos()
  const percentual = (valor?: number) => valor === undefined ? 'Herdada' : `${numeroDePainel(valor, 20)}%`
  const diferencas = diferencasImpostos(antes, depois)
  return diferencas.length ? <ul className="mudancas-impostos">{diferencas.map((item) => <li key={item.nome}>
    {item.nome} · {percentual(item.antes)} → {percentual(item.depois)}
  </li>)}</ul> : <p>Alíquotas iguais às de referência da proposta.</p>
}

export function ResumoVotoRegra({ regra, antes, nomeTitulo }: {
  regra: MudancaRegra; antes?: MudancaRegra; nomeTitulo: (id: number) => string
}) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const percentual = (valor?: number) => valor === undefined ? 'Herdada' : `${numeroDePainel(valor, 20)}%`
  if (regra.tipo === 'IMPOSTOS') return <>
    <strong>Alíquotas de imposto</strong>
    <DiferencasImpostos antes={antes?.tipo === 'IMPOSTOS' ? antes.valor : undefined} depois={regra.valor} />
  </>
  if (regra.tipo === 'PAUSA_TURNO') {
    const formatar = (pausa: typeof regra.valor) => pausa ?
      horarioDaPausa(pausa.inicio) + '–' + horarioDaPausa(pausa.fim) + ' (Brasília)' : 'Desativada'
    return <><strong>Pausa noturna do relógio</strong><p>{formatar(antes?.tipo === 'PAUSA_TURNO' ? antes.valor : null)} → {formatar(regra.valor)}</p></>
  }
  if (regra.tipo === 'MERCADO') {
    const anterior = antes?.tipo === 'MERCADO' ? antes.valor : regrasMercadoPadrao
    return <>
      <strong>Negociação automática no mercado</strong>
      <p>Prioridade · {prioridadesMercado[anterior.prioridade]} → {prioridadesMercado[regra.valor.prioridade]}</p>
      <p>Preço-base · {precosMercado[anterior.preco]} → {precosMercado[regra.valor.preco]}</p>
    </>
  }
  let nome: string
  let formatar: (valor: typeof regra.valor) => string
  switch (regra.tipo) {
    case 'NUMERO': {
      const { unidade, nome: rotulo } = regrasNumericas[regra.campo]
      nome = rotulo
      formatar = (valor) => unidade === 'centavos' ? dinheiro(Number(valor)) :
        `${numeroDePainel(Number(valor), 20)}${unidade === '%' ? '%' : ` ${unidade}`}`
      break
    }
    case 'OPCAO':
      nome = regrasBooleanas[regra.campo] ?? "Regra de compras anterior"
      formatar = (valor) => valor ? 'Ativada' : 'Desativada'
      break
    case 'NIVEIS_ATAQUE':
      nome = 'Comparação de níveis no combate'
      formatar = (valor) => modosNiveisAtaque[valor as keyof typeof modosNiveisAtaque]
      break
    case 'ALUGUEL':
      nome = 'Fórmula do aluguel'
      formatar = (valor) => valor === 'EXPONENCIAL' ? 'Exponencial' : 'Logarítmica'
      break
    case 'PERIODICIDADE':
      nome = 'Periodicidade dos juros'
      formatar = (valor) => `Por ${periodosJuros[valor as keyof typeof periodosJuros].toLowerCase()}`
      break
    case 'CASAS_DO_BANCO':
      nome = 'Construção avulsa pelo banco nos níveis com dono'
      formatar = (valor) => valor ? 'Bloqueada' : 'Permitida'
      break
    case 'TITULO':
      nome = `${regrasDeTitulo[regra.campo].nome} · ${nomeTitulo(regra.tituloId)}`
      formatar = (valor) => regra.campo === 'repasse' ? percentual(Number(valor)) : dinheiro(Number(valor))
      break
  }
  return <>
    <strong>{nome}</strong>
    <p>{antes && antes.tipo !== 'IMPOSTOS' && antes.tipo !== 'MERCADO' && antes.tipo !== 'PAUSA_TURNO' ? formatar(antes.valor) : 'Padrão do jogo'} → {formatar(regra.valor)}</p>
  </>
}
