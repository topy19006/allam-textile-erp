import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { AppSettingDto, BackupLogDto } from '@shared/contracts'
import { Button } from '@renderer/components/ui/Button'
import { StatusBadge } from '@renderer/components/ui/Feedback'
import { ConfirmDialog } from '@renderer/components/ui/Modal'
import { useToastStore } from '@renderer/components/ui/Toast'

export function SettingsPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const pushToast = useToastStore((s) => s.push)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [restoreId, setRestoreId] = useState<number | null>(null)

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => window.api.listSettings()
  })

  const backupsQuery = useQuery({
    queryKey: ['backups'],
    queryFn: () => window.api.listBackups()
  })

  const backupFolderSetting = settingsQuery.data?.find((s) => s.key === 'backup_folder')?.value ?? ''

  async function handleSaveSetting(s: AppSettingDto) {
    const val = drafts[s.key] ?? s.value
    try {
      await window.api.updateSetting(s.key, val)
      pushToast('success', t('settings.savedOk'))
      await qc.invalidateQueries({ queryKey: ['settings'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handlePickFolder() {
    const folder = await window.api.pickBackupFolder()
    if (folder) {
      pushToast('success', folder)
      await qc.invalidateQueries({ queryKey: ['settings'] })
    }
  }

  async function handleBackupNow() {
    try {
      await window.api.createBackupNow()
      pushToast('success', t('settings.backupCreatedOk'))
      await qc.invalidateQueries({ queryKey: ['backups'] })
      await qc.invalidateQueries({ queryKey: ['session'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handleRestore(id: number) {
    try {
      await window.api.restoreBackup(id)
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md">
        <h1 className="font-headline-md text-on-surface font-bold">{t('settings.title')}</h1>
        <p className="font-body-sm text-outline">{t('settings.subtitle')}</p>
      </div>

      {/* App Settings Table */}
      <div className="bg-surface-container-lowest rounded-xl shadow-sm overflow-x-auto">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="bg-surface-container-low text-on-surface-variant font-label-md">
              <th className="py-space-sm px-space-md">{t('settings.key')}</th>
              <th className="py-space-sm px-space-md">{t('settings.value')}</th>
              <th className="py-space-sm px-space-md">{t('settings.unit')}</th>
              <th className="py-space-sm px-space-md">{t('settings.range')}</th>
              <th className="py-space-sm px-space-md" />
            </tr>
          </thead>
          <tbody className="font-table-data tabular-nums">
            {(settingsQuery.data ?? []).map((s, idx) => (
              <tr
                key={s.key}
                className={idx % 2 === 0 ? 'bg-surface-container-lowest' : 'bg-surface-container-low'}
              >
                <td className="py-space-sm px-space-md font-bold">
                  <div className="flex items-center gap-space-xs">
                    <span>{s.key}</span>
                    {s.isExample && <StatusBadge tone="warning">{t('settings.exampleTag')}</StatusBadge>}
                  </div>
                </td>
                <td className="py-space-sm px-space-md">
                  <input
                    type="text"
                    value={drafts[s.key] ?? s.value}
                    onChange={(e) => setDrafts((d) => ({ ...d, [s.key]: e.target.value }))}
                    className="h-[34px] w-48 px-space-sm rounded bg-surface-container-lowest border border-outline-variant"
                  />
                </td>
                <td className="py-space-sm px-space-md">{s.unit || '—'}</td>
                <td className="py-space-sm px-space-md text-outline">
                  {s.min !== null || s.max !== null ? `${s.min ?? '—'} .. ${s.max ?? '—'}` : '—'}
                </td>
                <td className="py-space-sm px-space-md">
                  <Button type="button" onClick={() => void handleSaveSetting(s)}>
                    {t('common.save')}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Backup & Restore Section */}
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-col gap-space-md">
        <div className="flex flex-wrap items-center justify-between gap-space-md">
          <div>
            <h2 className="font-headline-sm text-on-surface font-bold">
              {t('settings.backupSectionTitle')}
            </h2>
            <p className="font-body-sm text-outline">
              {t('settings.backupFolderLabel')}: <strong>{backupFolderSetting || 'AppData/backups'}</strong>
            </p>
          </div>
          <div className="flex items-center gap-space-sm">
            <Button variant="secondary" type="button" onClick={() => void handlePickFolder()}>
              {t('settings.pickFolderBtn')}
            </Button>
            <Button type="button" onClick={() => void handleBackupNow()}>
              {t('settings.backupNowBtn')}
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-surface-container-low text-on-surface-variant font-label-md">
                <th className="py-space-sm px-space-md">{t('settings.date')}</th>
                <th className="py-space-sm px-space-md">{t('settings.trigger')}</th>
                <th className="py-space-sm px-space-md">{t('settings.size')}</th>
                <th className="py-space-sm px-space-md">{t('settings.integrity')}</th>
                <th className="py-space-sm px-space-md" />
              </tr>
            </thead>
            <tbody className="font-table-data tabular-nums">
              {(backupsQuery.data ?? []).map((b: BackupLogDto) => (
                <tr key={b.id} className="border-t border-outline-variant/40">
                  <td className="py-space-sm px-space-md">{b.createdAt}</td>
                  <td className="py-space-sm px-space-md">{b.triggerType}</td>
                  <td className="py-space-sm px-space-md">{Math.round(b.sizeBytes / 1024)} KB</td>
                  <td className="py-space-sm px-space-md">
                    <StatusBadge tone={b.integrityOk ? 'success' : 'danger'}>
                      {b.integrityOk ? t('settings.integrityOk') : t('settings.integrityFail')}
                    </StatusBadge>
                  </td>
                  <td className="py-space-sm px-space-md">
                    <Button variant="secondary" type="button" onClick={() => setRestoreId(b.id)}>
                      {t('settings.restoreBtn')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={restoreId !== null}
        onOpenChange={(open) => !open && setRestoreId(null)}
        title={t('settings.confirmRestoreTitle')}
        message={t('settings.confirmRestoreMsg')}
        danger
        onConfirm={() => {
          if (restoreId !== null) void handleRestore(restoreId)
        }}
      />
    </div>
  )
}
