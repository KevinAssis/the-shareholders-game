export function Desistencia({ desistir, travado, restantes }: {
  desistir: () => Promise<void>
  travado: boolean
  restantes: number
}) {
  return <details>
    <summary>Gerenciar participação</summary>
    <p>Ao desistir, você perde sua participação nesta partida. Seu saldo, suas dívidas, seus créditos a receber e suas cotas serão distribuídos entre quem permanecer.</p>
    {restantes === 0 ? <p>É preciso outro jogador para dividir os bens e as dívidas.</p> :
      <button type="button" disabled={travado} onClick={() => {
        if (window.confirm('Desistir desta partida e distribuir seu saldo, suas dívidas e seus títulos? Esta ação é definitiva.')) {
          void desistir()
        }
      }}>Desistir da partida</button>}
  </details>
}
