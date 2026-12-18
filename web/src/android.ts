declare global {
  interface Window {
    BancoAndroid?: {
      server(): string
      openOptions(): void
      savePlayer(game: string, name: string, token: string): boolean
    }
  }
}

export const bancoAndroid = window.BancoAndroid
