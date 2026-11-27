import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { ColumnDef } from '@tanstack/react-table'
import { ROLES, type UserRole } from '@shared/constants'
import type { UserDto } from '@shared/contracts'
import { Button } from '@renderer/components/ui/Button'
import { Input, Select } from '@renderer/components/ui/FormControls'
import { DataTable } from '@renderer/components/ui/DataTable'
import { ConfirmDialog, Modal } from '@renderer/components/ui/Modal'
import { StatusBadge } from '@renderer/components/ui/Feedback'
import { useToastStore } from '@renderer/components/ui/Toast'

export function UsersPage() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const pushToast = useToastStore((s) => s.push)
  const [createOpen, setCreateOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null)

  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState<UserRole>('operator')
  const [password, setPassword] = useState('')

  const { data = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => window.api.listUsers()
  })

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    try {
      await window.api.createUser({ username, fullName, role, password })
      pushToast('success', t('users.createdOk'))
      setCreateOpen(false)
      setUsername('')
      setFullName('')
      setPassword('')
      await qc.invalidateQueries({ queryKey: ['users'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  async function handleDelete(id: number) {
    try {
      await window.api.softDeleteUser(id)
      pushToast('success', t('users.deletedOk'))
      await qc.invalidateQueries({ queryKey: ['users'] })
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error')
    }
  }

  const columns = useMemo<ColumnDef<UserDto, unknown>[]>(
    () => [
      { accessorKey: 'username', header: () => t('users.username') },
      { accessorKey: 'fullName', header: () => t('users.fullName') },
      {
        accessorKey: 'role',
        header: () => t('users.role'),
        cell: (ctx) => t(`roles.${ctx.getValue() as UserRole}`)
      },
      {
        id: 'status',
        header: () => t('users.status'),
        cell: ({ row }) =>
          row.original.isLocked ? (
            <StatusBadge tone="danger">{t('users.locked')}</StatusBadge>
          ) : row.original.mustChangePassword ? (
            <StatusBadge tone="warning">{t('users.mustChange')}</StatusBadge>
          ) : (
            <StatusBadge tone="success">{t('users.active')}</StatusBadge>
          )
      },
      {
        id: 'actions',
        header: () => t('users.actions'),
        cell: ({ row }) => (
          <Button
            variant="danger"
            type="button"
            onClick={() => setDeleteTarget(row.original.id)}
          >
            {t('common.delete')}
          </Button>
        )
      }
    ],
    [t]
  )

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex items-center justify-between">
        <div>
          <h1 className="font-headline-md text-on-surface font-bold">{t('users.title')}</h1>
          <p className="font-body-sm text-outline">{t('users.subtitle')}</p>
        </div>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          {t('users.addUser')}
        </Button>
      </div>

      <DataTable data={data} columns={columns} />

      <Modal open={createOpen} onOpenChange={setCreateOpen} title={t('users.addUser')}>
        <form onSubmit={handleCreate} className="flex flex-col gap-space-md">
          <Input
            label={t('users.username')}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <Input
            label={t('users.fullName')}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <Select
            label={t('users.role')}
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`roles.${r}`)}
              </option>
            ))}
          </Select>
          <Input
            label={t('users.password')}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <div className="flex justify-end gap-space-sm">
            <Button variant="ghost" type="button" onClick={() => setCreateOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t('users.confirmDeleteTitle')}
        message={t('users.confirmDeleteMsg')}
        danger
        onConfirm={() => {
          if (deleteTarget !== null) void handleDelete(deleteTarget)
        }}
      />
    </div>
  )
}
