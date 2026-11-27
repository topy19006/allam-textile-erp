import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { AppSessionInfo, LicenseStatus } from '@shared/contracts'

interface AppShellProps {
  session: AppSessionInfo
  license: LicenseStatus
  onLogout: () => void
  children: ReactNode
}

export function AppShell({ session, license, onLogout, children }: AppShellProps) {
  const { t } = useTranslation()

  const sidebarItems = [
    { to: '/', label: t('nav.dashboard') },
    { to: '/customers', label: t('nav.customers') },
    { to: '/orders', label: t('nav.orders') },
    { to: '/silk-screen', label: t('nav.silkScreen') },
    { to: '/dtf', label: t('nav.dtf') },
    { to: '/sewing', label: t('nav.sewing') },
    { to: '/inventory', label: t('nav.inventory') },
    { to: '/accounting', label: t('nav.accounting') },
    { to: '/hr', label: t('nav.hr') },
    { to: '/reports', label: t('nav.reports') },
    { to: '/settings', label: t('nav.settings') },
    ...(session.role === 'admin' ? [{ to: '/users', label: t('nav.users') }] : []),
    { to: '/update', label: t('nav.update') },
    { to: '/license', label: t('nav.license') }
  ]

  const topNavItems = [
    { to: '/', label: t('nav.dashboard') },
    { to: '/orders', label: t('nav.orders') },
    { to: '/silk-screen', label: t('nav.silkScreen') },
    { to: '/dtf', label: t('nav.dtf') },
    { to: '/inventory', label: t('nav.inventory') },
    { to: '/reports', label: t('nav.reports') }
  ]

  const lastBackupText = session.lastBackupAt
    ? session.lastBackupAt.slice(0, 16).replace('T', ' ')
    : t('app.noBackupYet')

  return (
    <div className="min-h-screen bg-surface text-on-surface" dir="rtl">
      {/* Top Fixed Shell Bar (Title bar + Sub-nav = h-16) */}
      <header className="fixed top-0 inset-x-0 h-16 z-50 flex flex-col">
        <div className="h-8 w-full bg-inverse-surface text-inverse-on-surface flex items-center justify-between px-space-md shadow-sm">
          <div className="flex items-center gap-space-sm">
            <span className="font-title-bar text-title-bar tracking-wide">{t('app.brand')}</span>
            <span className="font-label-sm text-label-sm bg-surface-container-high/20 px-space-xs py-0.5 rounded text-surface-variant">
              v{session.appVersion}
            </span>
          </div>
          <div className="flex items-center gap-space-xs bg-surface-container-high/15 px-space-md py-0.5 rounded-full text-surface-bright">
            <span className="w-2 h-2 rounded-full bg-tertiary-fixed" />
            <span className="font-label-sm text-label-sm">{t('app.offlineBadge')}</span>
          </div>
          <div className="flex items-center gap-0">
            <button
              type="button"
              onClick={() => window.windowControls.minimize()}
              title={t('app.minimize')}
              className="w-8 h-8 flex items-center justify-center hover:bg-surface-variant/30 text-inverse-on-surface transition-colors text-xs"
            >
              _
            </button>
            <button
              type="button"
              onClick={() => window.windowControls.maximize()}
              title={t('app.maximize')}
              className="w-8 h-8 flex items-center justify-center hover:bg-surface-variant/30 text-inverse-on-surface transition-colors text-xs"
            >
              □
            </button>
            <button
              type="button"
              onClick={() => window.windowControls.close()}
              title={t('app.close')}
              className="w-8 h-8 flex items-center justify-center hover:bg-error hover:text-on-error text-inverse-on-surface transition-colors text-xs"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="h-8 w-full bg-surface-container-lowest shadow-[0_1px_8px_rgba(0,0,0,0.04)] flex items-center justify-between px-space-lg">
          <nav className="flex items-center gap-space-lg">
            {topNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  isActive
                    ? 'font-headline-sm text-primary-container border-b-2 border-primary-container py-0.5'
                    : 'font-label-md text-on-surface-variant hover:text-on-surface transition-colors'
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <button
            type="button"
            onClick={onLogout}
            className="text-label-sm text-error hover:underline font-bold"
          >
            {t('common.logout')}
          </button>
        </div>
      </header>

      {/* Right-Docked Sidebar (w-64) */}
      <aside className="fixed right-0 top-16 bottom-7 w-64 bg-surface-container-lowest shadow-[0_1px_8px_rgba(0,0,0,0.04)] z-40 flex flex-col justify-between overflow-y-auto border-l border-outline-variant/40">
        <div className="p-space-md flex flex-col gap-space-md">
          <div className="p-space-sm bg-surface-container-low rounded-lg flex items-center gap-space-sm">
            <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary flex items-center justify-center font-headline-sm font-bold">
              ع
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <span className="font-label-md text-on-surface font-bold truncate">
                {session.fullName}
              </span>
              <span className="font-body-sm text-on-surface-variant truncate">
                {t(`roles.${session.role}`)}
              </span>
            </div>
            <span className="w-2 h-2 rounded-full bg-primary-container" />
          </div>

          <nav className="flex flex-col gap-1">
            {sidebarItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  isActive
                    ? 'flex items-center justify-between px-space-md py-space-xs bg-primary-container text-on-primary font-headline-sm rounded-lg transition-all'
                    : 'flex items-center justify-between px-space-md py-space-xs rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-all font-body-md'
                }
              >
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="p-space-md bg-surface-container-low/50 flex flex-col gap-space-xs text-label-sm text-on-surface-variant">
          <div className="flex items-center justify-between">
            <span>{t('app.dbConnected')}</span>
            <span className="text-primary font-bold">WAL</span>
          </div>
          {license.customerName && (
            <div className="flex items-center justify-between">
              <span>{t('license.customerLabel')}:</span>
              <span className="font-bold text-on-surface truncate max-w-[120px]">
                {license.customerName}
              </span>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="pr-64">
        <main className="relative pt-16 pb-10 min-h-screen bg-surface w-full px-gutter">
          {license.status === 'grace_period' && (
            <div className="mt-space-md mb-space-sm rounded-lg bg-tertiary-fixed text-on-tertiary-fixed px-space-md py-space-sm text-label-md font-bold">
              {t('license.graceBanner', { days: license.graceDaysRemaining ?? 1 })}
            </div>
          )}
          <div className="py-space-md">{children}</div>
        </main>
      </div>

      {/* Bottom Fixed Status Bar (h-7) */}
      <footer className="fixed bottom-0 inset-x-0 h-7 bg-inverse-surface text-inverse-on-surface z-50 flex items-center justify-between px-space-lg shadow-sm font-status-bar">
        <div className="flex items-center gap-space-md text-surface-variant">
          <span>{session.fullName}</span>
          <span className="text-outline">|</span>
          <span>{t(`roles.${session.role}`)}</span>
        </div>
        <div className="flex items-center gap-space-xs text-surface-bright">
          <span className="w-1.5 h-1.5 rounded-full bg-secondary-fixed" />
          <span>{t('app.dbConnected')}</span>
        </div>
        <div className="text-surface-variant tabular-nums">
          {t('app.lastBackup', { time: lastBackupText })}
        </div>
      </footer>
    </div>
  )
}
