import { useTranslation } from 'react-i18next'
import { EmptyState, StatusBadge } from '@renderer/components/ui/Feedback'

export function PlaceholderPage({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-space-md">
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex items-center justify-between">
        <h1 className="font-headline-md text-on-surface font-bold">{t(titleKey)}</h1>
        <StatusBadge tone="info">{t('placeholder.badge')}</StatusBadge>
      </div>
      <EmptyState title={t(titleKey)} description={t('placeholder.desc')} />
    </div>
  )
}
