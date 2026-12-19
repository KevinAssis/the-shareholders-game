import { useState } from 'react'
import { useConta } from '../stores/conta.ts'

export function SairDaConta() {
  const conta = useConta(state => state.conta)
  const [erro, setErro] = useState('')
  if (!conta) return null
  return <>
    <button type="button" onClick={() => {
      try { useConta.getState().sair() }
      catch { setErro('Não foi possível encerrar a sessão neste dispositivo.') }
    }}>Sair da conta · {conta.nome}</button>
    {erro && <p className="erro" role="alert">{erro}</p>}
  </>
}
