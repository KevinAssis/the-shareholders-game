import { bancoAndroid } from '../android.ts'

export function BotaoNotificacoes() {
  if (!bancoAndroid) return null
  return <button type="button" onClick={() => bancoAndroid?.openOptions()}>Notificações</button>
}
