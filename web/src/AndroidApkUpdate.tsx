import { useEffect, useState } from 'react'
import { installApk, legacyApkLink, watchApkUpdate } from './android-apk'

export function AndroidApkUpdate() {
  const [version, setVersion] = useState('')
  const [showLink, setShowLink] = useState(false)
  useEffect(() => watchApkUpdate(setVersion), [])
  if (!version) return null

  return <div className="android-apk-update" aria-live="polite">
    <span>App Android {version} disponível</span>
    {legacyApkLink ? <>
      <button type="button" onClick={() => setShowLink(value => !value)} aria-expanded={showLink}>Obter APK</button>
      {showLink && <label>Copie o endereço e abra no navegador para baixar e instalar.
        <input readOnly value={legacyApkLink} onClick={event => event.currentTarget.select()} />
      </label>}
    </> : <button type="button" onClick={installApk}>Baixar e instalar</button>}
  </div>
}
