declare global {
  interface Window {
    BancoAndroid?: {
      server(): string
      availableApk?(): string
      installApk?(): void
      openOptions(): void
      savePlayer?(game: string, name: string, token: string): boolean
      accountToken?(): string | null
      saveAccountToken?(token: string): boolean
    }
  }
}

export const bancoAndroid = window.BancoAndroid
