import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { LoginSchema, type AppSessionInfo } from '@shared/contracts'
import { Button } from '@renderer/components/ui/Button'
import { Input } from '@renderer/components/ui/FormControls'

type LoginValues = z.infer<typeof LoginSchema>

export function LoginPage({ onSuccess }: { onSuccess: (session: AppSessionInfo) => void }) {
  const { t } = useTranslation()
  const [serverError, setServerError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<LoginValues>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { username: 'admin', password: '' }
  })

  async function onSubmit(values: LoginValues) {
    setServerError('')
    try {
      const session = await window.api.login(values.username, values.password)
      onSuccess(session)
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'خطأ غير متوقع')
    }
  }

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-space-lg" dir="rtl">
      <div className="w-full max-w-md bg-surface-container-lowest rounded-xl shadow-md border border-outline-variant/40 p-space-xl flex flex-col gap-space-md">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto rounded-xl bg-primary-container text-on-primary flex items-center justify-center font-headline-lg font-bold mb-space-sm">
            ع
          </div>
          <h1 className="font-headline-lg text-on-surface font-bold">{t('auth.loginTitle')}</h1>
          <p className="font-body-sm text-outline mt-1">{t('auth.loginSubtitle')}</p>
        </div>

        {serverError && (
          <div className="p-space-sm rounded-lg bg-error-container text-on-error-container font-label-md">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-space-md">
          <Input
            label={t('auth.username')}
            {...register('username')}
            error={errors.username?.message}
            autoFocus
          />
          <Input
            label={t('auth.password')}
            type="password"
            {...register('password')}
            error={errors.password?.message}
          />
          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? t('app.loading') : t('auth.loginBtn')}
          </Button>
        </form>
      </div>
    </div>
  )
}

export function ForceChangePasswordPage({
  onChanged
}: {
  onChanged: (session: AppSessionInfo) => void
}) {
  const { t } = useTranslation()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (newPassword !== confirmPassword) {
      setError(t('auth.passwordMismatch'))
      return
    }
    setSaving(true)
    try {
      const updated = await window.api.changePassword(currentPassword, newPassword)
      onChanged(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطأ')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-space-lg" dir="rtl">
      <div className="w-full max-w-md bg-surface-container-lowest rounded-xl shadow-md border border-outline-variant/40 p-space-xl flex flex-col gap-space-md">
        <div>
          <h1 className="font-headline-md text-primary font-bold">
            {t('auth.changePasswordTitle')}
          </h1>
          <p className="font-body-sm text-on-surface-variant mt-1">
            {t('auth.changePasswordDesc')}
          </p>
        </div>

        {error && (
          <div className="p-space-sm rounded-lg bg-error-container text-on-error-container font-label-md">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-space-md">
          <Input
            label={t('auth.currentPassword')}
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <Input
            label={t('auth.newPassword')}
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <Input
            label={t('auth.confirmPassword')}
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          <Button type="submit" disabled={saving} className="w-full">
            {saving ? t('app.loading') : t('auth.savePasswordBtn')}
          </Button>
        </form>
      </div>
    </div>
  )
}
