import type { ReactNode } from 'react'

export function AjudaConfiguracao({ nome, texto }: { nome: string; texto: string }) {
  return <details className="ajuda-configuracao">
    <summary aria-label={`Ajuda: ${nome}`} title={`Ajuda: ${nome}`}>?</summary>
    <p>{texto}</p>
  </details>
}

export function CampoConfiguracao({ nome, ajuda, children }: { nome: string; ajuda: string; children: ReactNode }) {
  return <div className="campo-com-ajuda">
    <label>{nome}{children}</label>
    <AjudaConfiguracao nome={nome} texto={ajuda} />
  </div>
}
