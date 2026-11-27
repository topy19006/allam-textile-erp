import type { ReactNode } from 'react'

export function KpiCard({
  subtitle,
  title,
  value,
  unit,
  accentClass = 'text-on-surface'
}: {
  subtitle: string
  title: string
  value: string | number
  unit?: string
  accentClass?: string
}) {
  return (
    <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm border border-outline-variant/30">
      <span className="font-label-sm text-outline">{subtitle}</span>
      <h3 className="font-headline-sm text-on-surface-variant mt-0.5">{title}</h3>
      <div className="mt-space-sm flex items-baseline gap-space-xs tabular-nums">
        <span className={`font-headline-lg font-bold ${accentClass}`}>{value}</span>
        {unit && <span className="font-label-md text-on-surface-variant">{unit}</span>}
      </div>
    </div>
  )
}

type BadgeTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral'

const TONE_CLASSES: Record<BadgeTone, string> = {
  info: 'bg-primary-fixed text-on-primary-fixed',
  success: 'bg-secondary-fixed text-on-secondary-fixed',
  warning: 'bg-tertiary-fixed text-on-tertiary-fixed',
  danger: 'bg-error-container text-on-error-container',
  neutral: 'bg-surface-container-highest text-on-surface-variant'
}

export function StatusBadge({
  tone = 'neutral',
  children
}: {
  tone?: BadgeTone
  children: ReactNode
}) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-label-sm font-bold ${TONE_CLASSES[tone]}`}>
      {children}
    </span>
  )
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="p-space-xl text-center bg-surface-container-lowest rounded-xl border border-dashed border-outline-variant">
      <div className="font-headline-sm text-on-surface font-bold">{title}</div>
      {description && <p className="font-body-sm text-outline mt-1">{description}</p>}
    </div>
  )
}
