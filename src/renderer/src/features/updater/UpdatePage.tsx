import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { UpdateResult, UserRole } from '@shared/contracts'

export function UpdatePage({ role }: { role: UserRole }) {
  const { t } = useTranslation()
  const [result, setResult] = useState<UpdateResult | null>(null)
  const [running, setRunning] = useState(false)

  async function handleRunUpdate() {
    setRunning(true)
    try {
      const res = await window.api.runOfflineUpdate()
      setResult(res)
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto bg-surface-container-lowest rounded-xl shadow-sm p-space-xl flex flex-col gap-space-md">
      <div>
        <h1 className="font-headline-lg text-on-surface font-bold">{t('updater.title')}</h1>
        <p className="font-body-md text-on-surface-variant">{t('updater.subtitle')}</p>
      </div>

      {role !== 'admin' ? (
        <div className="p-space-md rounded-lg bg-tertiary-fixed text-on-tertiary-fixed font-label-md">
          {t('updater.adminOnly')}
        </div>
      ) : (
        <div>
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunUpdate()}
            className="px-space-lg py-2 rounded-lg bg-primary-container text-on-primary font-headline-sm hover:bg-primary disabled:opacity-50"
          >
            {running ? t('app.loading') : t('updater.runBtn')}
          </button>
        </div>
      )}

      {result && result.error !== 'canceled' && (
        <div
          className={
            result.success
              ? 'p-space-md rounded-lg bg-secondary-fixed text-on-secondary-fixed font-label-md'
              : 'p-space-md rounded-lg bg-error-container text-on-error-container font-label-md'
          }
        >
          {result.success
            ? t('updater.success', { count: result.appliedMigrations, path: result.backupPath })
            : t('updater.failed', { error: result.error ?? 'Unknown' })}
        </div>
      )}
    </div>
  )
}
