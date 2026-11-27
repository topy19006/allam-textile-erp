import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { LicenseStatus } from '@shared/contracts'

interface LicenseActivationPageProps {
  license: LicenseStatus
  onActivated: (status: LicenseStatus) => void
}

export function LicenseActivationPage({ license, onActivated }: LicenseActivationPageProps) {
  const { t } = useTranslation()
  const [licenseJson, setLicenseJson] = useState('')
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    await navigator.clipboard.writeText(license.machineFingerprint)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  async function handlePickFile() {
    const res = await window.api.selectLicenseFile()
    if (res) onActivated(res)
  }

  async function handleActivate() {
    if (!licenseJson.trim()) return
    const res = await window.api.activateLicense(licenseJson)
    onActivated(res)
  }

  return (
    <div className="max-w-2xl mx-auto bg-surface-container-lowest rounded-xl shadow-sm p-space-xl flex flex-col gap-space-md">
      <div>
        <h1 className="font-headline-lg text-primary font-bold">{t('license.title')}</h1>
        <p className="font-body-md text-on-surface-variant">{t('license.subtitle')}</p>
      </div>

      <div
        className={
          license.allowed
            ? 'p-space-md rounded-lg bg-secondary-fixed text-on-secondary-fixed font-label-md'
            : 'p-space-md rounded-lg bg-error-container text-on-error-container font-label-md'
        }
      >
        {t(license.messageKey)}
        {license.customerName && (
          <div className="mt-1 text-body-sm">
            {t('license.customerLabel')}: <strong>{license.customerName}</strong> |{' '}
            {t('license.expiresLabel')}: <strong className="tabular-nums">{license.expiresAt}</strong>
          </div>
        )}
      </div>

      <div className="p-space-md rounded-lg bg-surface-container-low flex flex-col gap-space-xs">
        <span className="font-label-sm text-on-surface-variant">{t('license.fingerprintLabel')}</span>
        <div className="flex items-center gap-space-sm">
          <code className="flex-1 bg-surface-container-lowest px-space-md py-2 rounded border border-outline-variant font-mono text-sm tabular-nums text-left" dir="ltr">
            {license.machineFingerprint}
          </code>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="px-space-md py-2 rounded-lg bg-primary-container text-on-primary font-label-md hover:bg-primary"
          >
            {copied ? t('license.copied') : t('license.copyFingerprint')}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-space-sm">
        <button
          type="button"
          onClick={() => void handlePickFile()}
          className="px-space-md py-2 rounded-lg bg-secondary-fixed text-on-secondary-fixed font-label-md hover:bg-secondary-fixed-dim"
        >
          {t('license.selectFile')}
        </button>
      </div>

      <div className="flex flex-col gap-space-xs">
        <label className="font-label-sm text-on-surface-variant">{t('license.pasteLabel')}</label>
        <textarea
          rows={6}
          dir="ltr"
          value={licenseJson}
          onChange={(e) => setLicenseJson(e.target.value)}
          className="w-full p-space-sm rounded-lg bg-surface-container-low border border-outline-variant font-mono text-xs"
        />
      </div>

      <div>
        <button
          type="button"
          onClick={() => void handleActivate()}
          className="px-space-lg py-2 rounded-lg bg-primary-container text-on-primary font-headline-sm hover:bg-primary"
        >
          {t('license.activateBtn')}
        </button>
      </div>
    </div>
  )
}
