import { bancoAndroid } from '../android.ts'

export function BotaoNotificacoes() {
  if (!bancoAndroid) return null
  return <button className="botao-notificacoes" type="button"
    onClick={() => bancoAndroid?.openOptions()}>Notificações</button>
}
