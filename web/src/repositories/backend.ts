// Base da API: o front roda atrás do proxy do Vite (/api → backend),
// então sempre chama caminhos relativos — só uma porta precisa ser aberta.
export const CAMINHO_BANCO = import.meta.env.BASE_URL;
export const BASE_URL = `${CAMINHO_BANCO}api`;

// URL absoluta usada só quando precisa de composição externa (não é o caso comum)
export const ORIGIN = window.location.origin;
