import type { PausaTurno } from '@core'

export function horarioDaPausa(minutos: number) {
  return [Math.floor(minutos / 60), minutos % 60].map(n => String(n).padStart(2, '0')).join(':')
}

export function CamposPausaTurno({ pausa, mudar }: { pausa?: PausaTurno | null; mudar: (pausa: PausaTurno | null) => void }) {
  return <fieldset>
    <legend>Pausa noturna do relógio</legend>
    <label><input type="checkbox" checked={!!pausa}
      onChange={e => mudar(e.target.checked ? { inicio: 23 * 60, fim: 8 * 60 } : null)} /> Ativar pausa diária</label>
    {pausa && <div className="campos">
      {(['inicio', 'fim'] as const).map(campo => <label key={campo}>{campo === 'inicio' ? 'Pausar às' : 'Retomar às'}
        <input type="time" required value={horarioDaPausa(pausa[campo])} onChange={e => {
          if (!e.target.value) return
          const [hora, minuto] = e.target.value.split(':').map(Number)
          mudar({ ...pausa, [campo]: hora * 60 + minuto })
        }} />
      </label>)}
    </div>}
    {pausa?.inicio === pausa?.fim && pausa && <p role="alert">Escolha horários diferentes.</p>}
    <small>Horário de Brasília (UTC−3). Vale a partir do próximo turno.</small>
  </fieldset>
}
