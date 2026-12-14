const desenhos = {
  Chat: <path d="M20 16H9l-5 4V5h16zM8 9h8m-8 3h6" />,
  Tabuleiro: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M9 3v18m6-18v18M3 9h18M3 15h18" /></>,
  Carteira: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M21 9h-5a3 3 0 0 0 0 6h5m-5-3h.1" /></>,
  Jogadores: <><circle cx="10" cy="7" r="3" /><path d="M4 20v-2a6 6 0 0 1 12 0v2M16 4a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2" /></>,
  'Meus títulos': <><path d="M7 3h8l4 4v14H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm8 0v5h4M8 12h8m-8 4h6" /></>,
  Disponíveis: <><path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9-9-9Z" /><circle cx="7.5" cy="7.5" r="1" /></>,
  Mercado: <><path d="M3 9l2-5h14l2 5M3 9v2a2 2 0 0 0 4 0 2 2 0 0 0 5 0 2 2 0 0 0 5 0 2 2 0 0 0 4 0V9H3Zm2 5v6h14v-6m-9 6v-4h4v4" /></>,
  Informações: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-10h.01" /></>,
}

export function IconeAba({ aba }: { aba: keyof typeof desenhos }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    {desenhos[aba]}
  </svg>
}
