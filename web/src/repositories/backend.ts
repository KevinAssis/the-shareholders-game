import { bancoAndroid } from '../android.ts'

// No Android, os arquivos do Vite ficam em uma rota virtual da WebView.
const servidor = bancoAndroid?.server()
export const CAMINHO_BANCO = import.meta.env.BASE_URL;
export const BASE_URL = servidor ? new URL(servidor + '/api').pathname : `${CAMINHO_BANCO}api`;

// URL absoluta usada só quando precisa de composição externa (não é o caso comum)
export const ORIGIN = window.location.origin;
