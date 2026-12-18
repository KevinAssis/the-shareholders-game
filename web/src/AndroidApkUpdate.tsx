import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { installApk, legacyApkLink, watchApkUpdate } from './android-apk'

export function AndroidApkUpdate() {
  const [version, setVersion] = useState('')
  const [copied, setCopied] = useState<boolean | null>(null)
  const linkInput = useRef<HTMLInputElement>(null)
  useEffect(() => watchApkUpdate(setVersion), [])
  if (!version) return null

  function copyLink() {
    flushSync(() => setCopied(false))
    linkInput.current?.focus()
    linkInput.current?.select()
    try {
      setCopied(document.execCommand('copy'))
    } catch {
      // A seleção continua disponível se a WebView bloquear a cópia.
    }
  }

  return <div className="android-apk-update" aria-live="polite">
    <span>App Android {version} disponível</span>
    {legacyApkLink ? <>
      <button type="button" onClick={copyLink}>Copiar link do APK</button>
      {copied !== null && <label>{copied ? 'Link copiado. Cole no navegador para baixar.' : 'Copie o link selecionado e abra no navegador.'}
        <input ref={linkInput} readOnly value={legacyApkLink} onClick={event => event.currentTarget.select()} />
      </label>}
    </> : <button type="button" onClick={installApk}>Baixar e instalar</button>}
  </div>
}
