import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createUser, listUsers, resetUserPassword, updateUser } from '../../api/admin'
import type { UpdateUserInput } from '../../api/admin'
import { ApiError } from '../../api/client'
import type { AdminUser, UserRole } from '../../api/types'
import { useAuth } from '../../auth/auth-context'
import { Modal } from '../../components/Modal'
import { PasswordInput } from '../../components/PasswordInput'
import { errorMessage } from '../../ui/errors'
import { formatDateTime, ROLE_LABELS, ROLE_OPTIONS } from '../../ui/labels'

const PAGE_SIZE = 20

interface Filters {
  keyword: string
  role: '' | UserRole
  enabled: '' | 'true' | 'false'
}

const EMPTY_FILTERS: Filters = { keyword: '', role: '', enabled: '' }

type ActiveModal =
  | { kind: 'create' }
  | { kind: 'edit'; user: AdminUser }
  | { kind: 'reset'; user: AdminUser }
  | null

export function AdminUsersPage() {
  const { user } = useAuth()
  const currentUserId = user?.id

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [appliedFilters, setAppliedFilters] = useState<Filters>(EMPTY_FILTERS)
  const [page, setPage] = useState(0)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [modal, setModal] = useState<ActiveModal>(null)

  useEffect(() => {
    let cancelled = false
    async function loadUsers() {
      setLoading(true)
      setError(null)
      try {
        const response = await listUsers({
          page,
          size: PAGE_SIZE,
          keyword: appliedFilters.keyword,
          role: appliedFilters.role || undefined,
          enabled: appliedFilters.enabled === '' ? undefined : appliedFilters.enabled === 'true',
        })
        if (cancelled) return
        setUsers(response.items)
        setTotal(response.total)
      } catch (loadError) {
        if (cancelled) return
        setError(errorMessage(loadError))
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    void loadUsers()
    return () => {
      cancelled = true
    }
  }, [page, appliedFilters, reloadKey])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  function updateFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((previous) => ({ ...previous, [key]: value }))
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPage(0)
    setAppliedFilters({ ...filters })
    setReloadKey((value) => value + 1)
    setNotice(null)
  }

  function handleResetFilters() {
    setFilters(EMPTY_FILTERS)
    setAppliedFilters(EMPTY_FILTERS)
    setPage(0)
    setReloadKey((value) => value + 1)
    setNotice(null)
  }

  function handleCreated(created: AdminUser) {
    setModal(null)
    setNotice(`已创建用户 ${created.username}`)
    setPage(0)
    setReloadKey((value) => value + 1)
  }

  function handleSaved(updated: AdminUser) {
    setModal(null)
    setNotice(`已更新用户 ${updated.username}`)
    setReloadKey((value) => value + 1)
  }

  function handlePasswordReset(resetUser: AdminUser) {
    setModal(null)
    setNotice(`已重置 ${resetUser.username} 的密码`)
  }

  return (
    <section className="page-section">
      <div className="page-header">
        <div>
          <p className="eyebrow">管理员</p>
          <h1>用户管理</h1>
          <p className="muted">创建教师和学生账号、停用账号、调整角色或重置密码。</p>
        </div>
        <button className="button" type="button" onClick={() => setModal({ kind: 'create' })}>
          新建用户
        </button>
      </div>

      <form className="toolbar" onSubmit={handleSearch}>
        <div className="form-field">
          <label htmlFor="filter-search">搜索用户</label>
          <input
            id="filter-search"
            placeholder="用户名或显示名"
            value={filters.keyword}
            onChange={(event) => updateFilter('keyword', event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor="filter-role">角色筛选</label>
          <select
            id="filter-role"
            value={filters.role}
            onChange={(event) => updateFilter('role', event.target.value as Filters['role'])}
          >
            <option value="">全部角色</option>
            {ROLE_OPTIONS.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="filter-enabled">状态筛选</label>
          <select
            id="filter-enabled"
            value={filters.enabled}
            onChange={(event) => updateFilter('enabled', event.target.value as Filters['enabled'])}
          >
            <option value="">全部状态</option>
            <option value="true">启用</option>
            <option value="false">停用</option>
          </select>
        </div>
        <div className="toolbar-actions">
          <button className="button" type="submit">
            查询
          </button>
          <button className="button button-secondary" type="button" onClick={handleResetFilters}>
            重置
          </button>
        </div>
      </form>

      {notice && (
        <div className="alert-success" role="status">
          {notice}
        </div>
      )}

      <div className="table-card">
        {loading && <div className="loading">正在加载用户…</div>}

        {!loading && error && (
          <div className="alert-error" role="alert">
            {error}
            <button
              className="text-button"
              type="button"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              重试
            </button>
          </div>
        )}

        {!loading && !error && users.length === 0 && (
          <div className="empty-state">没有符合条件的用户</div>
        )}

        {!loading && !error && users.length > 0 && (
          <>
            <div className="table-scroll">
              <table className="data-table" aria-label="用户列表">
                <thead>
                  <tr>
                    <th>用户名</th>
                    <th>显示名</th>
                    <th>角色</th>
                    <th>状态</th>
                    <th>创建时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((account) => (
                    <tr key={account.id}>
                      <td>
                        <span className="mono">{account.username}</span>
                        {account.id === currentUserId && (
                          <span className="badge badge-muted">当前账号</span>
                        )}
                      </td>
                      <td>{account.displayName}</td>
                      <td>
                        <span className={`badge badge-role-${account.role.toLowerCase()}`}>
                          {ROLE_LABELS[account.role]}
                        </span>
                      </td>
                      <td>
                        <span className={account.enabled ? 'badge badge-success' : 'badge badge-muted'}>
                          {account.enabled ? '启用' : '停用'}
                        </span>
                      </td>
                      <td>{formatDateTime(account.createdAt)}</td>
                      <td className="table-actions">
                        <button
                          className="text-button"
                          type="button"
                          aria-label={`编辑 ${account.username}`}
                          onClick={() => setModal({ kind: 'edit', user: account })}
                        >
                          编辑
                        </button>
                        <button
                          className="text-button"
                          type="button"
                          aria-label={`重置密码 ${account.username}`}
                          onClick={() => setModal({ kind: 'reset', user: account })}
                        >
                          重置密码
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span className="muted">共 {total} 位用户</span>
              <div className="pagination">
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={loading || page === 0}
                  onClick={() => setPage((value) => Math.max(0, value - 1))}
                >
                  上一页
                </button>
                <span className="muted">
                  第 {page + 1} / {totalPages} 页
                </span>
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={loading || page + 1 >= totalPages}
                  onClick={() => setPage((value) => value + 1)}
                >
                  下一页
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {modal?.kind === 'create' && (
        <CreateUserModal onClose={() => setModal(null)} onCreated={handleCreated} />
      )}
      {modal?.kind === 'edit' && (
        <EditUserModal
          user={modal.user}
          isSelf={modal.user.id === currentUserId}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}
      {modal?.kind === 'reset' && (
        <ResetPasswordModal
          user={modal.user}
          onClose={() => setModal(null)}
          onReset={handlePasswordReset}
        />
      )}
    </section>
  )
}

function CreateUserModal({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (user: AdminUser) => void
}) {
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [role, setRole] = useState<UserRole>('STUDENT')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setFieldErrors({})
    if (password !== confirmPassword) {
      setFieldErrors({ confirmPassword: '两次输入的密码不一致' })
      return
    }
    setSaving(true)
    try {
      const created = await createUser({ username, displayName, password, role })
      onCreated(created)
    } catch (submitError) {
      setSubmitError(submitError, setError, setFieldErrors)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="新建用户" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="form-field">
          <label htmlFor="create-username">用户名</label>
          <input
            id="create-username"
            autoComplete="off"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
          <span className="hint">3-50 位字母、数字或 . _ -，会自动转为小写。</span>
          {fieldErrors.username && <span className="field-error">{fieldErrors.username}</span>}
        </div>
        <div className="form-field">
          <label htmlFor="create-display-name">显示名</label>
          <input
            id="create-display-name"
            autoComplete="off"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
          {fieldErrors.displayName && <span className="field-error">{fieldErrors.displayName}</span>}
        </div>
        <div className="form-field">
          <label htmlFor="create-password">初始密码</label>
          <PasswordInput
            id="create-password"
            toggleLabel="初始密码"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <span className="hint">8-72 个字符；请通过安全方式告知用户。</span>
          {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
        </div>
        <div className="form-field">
          <label htmlFor="create-confirm-password">确认密码</label>
          <PasswordInput
            id="create-confirm-password"
            toggleLabel="确认密码"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
          <span className="hint">请再次输入初始密码。</span>
          {fieldErrors.confirmPassword && (
            <span className="field-error">{fieldErrors.confirmPassword}</span>
          )}
        </div>
        <div className="form-field">
          <label htmlFor="create-role">角色</label>
          <select
            id="create-role"
            value={role}
            onChange={(event) => setRole(event.target.value as UserRole)}
          >
            {ROLE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {ROLE_LABELS[option]}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div className="alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="modal-actions">
          <button className="button button-secondary" type="button" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button className="button" type="submit" disabled={saving}>
            {saving ? '创建中…' : '创建'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function EditUserModal({
  user,
  isSelf,
  onClose,
  onSaved,
}: {
  user: AdminUser
  isSelf: boolean
  onClose: () => void
  onSaved: (user: AdminUser) => void
}) {
  const [displayName, setDisplayName] = useState(user.displayName)
  const [role, setRole] = useState<UserRole>(user.role)
  const [enabled, setEnabled] = useState(user.enabled)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setFieldErrors({})
    const changes: UpdateUserInput = {}
    if (displayName.trim() !== user.displayName) {
      changes.displayName = displayName.trim()
    }
    if (!isSelf && role !== user.role) {
      changes.role = role
    }
    if (!isSelf && enabled !== user.enabled) {
      changes.enabled = enabled
    }
    if (Object.keys(changes).length === 0) {
      onClose()
      return
    }

    setSaving(true)
    try {
      const updated = await updateUser(user.id, changes)
      onSaved(updated)
    } catch (submitError) {
      setSubmitError(submitError, setError, setFieldErrors)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="编辑用户" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <p className="hint">
          用户名：<span className="mono">{user.username}</span>
        </p>
        <div className="form-field">
          <label htmlFor="edit-display-name">显示名</label>
          <input
            id="edit-display-name"
            autoComplete="off"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
          {fieldErrors.displayName && <span className="field-error">{fieldErrors.displayName}</span>}
        </div>
        <div className="form-field">
          <label htmlFor="edit-role">角色</label>
          <select
            id="edit-role"
            value={role}
            disabled={isSelf}
            onChange={(event) => setRole(event.target.value as UserRole)}
          >
            {ROLE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {ROLE_LABELS[option]}
              </option>
            ))}
          </select>
        </div>
        <label className="checkbox-field" htmlFor="edit-enabled">
          <input
            id="edit-enabled"
            type="checkbox"
            checked={enabled}
            disabled={isSelf}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          <span>启用该账号</span>
        </label>
        {isSelf && <p className="hint">不能停用或修改自己的角色。</p>}

        {error && (
          <div className="alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="modal-actions">
          <button className="button button-secondary" type="button" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button className="button" type="submit" disabled={saving}>
            {saving ? '保存中…' : '保存'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function ResetPasswordModal({
  user,
  onClose,
  onReset,
}: {
  user: AdminUser
  onClose: () => void
  onReset: (user: AdminUser) => void
}) {
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setFieldErrors({})
    if (newPassword !== confirmPassword) {
      setError('两次输入的密码不一致')
      return
    }
    setSaving(true)
    try {
      await resetUserPassword(user.id, newPassword)
      onReset(user)
    } catch (submitError) {
      setSubmitError(submitError, setError, setFieldErrors)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="重置密码" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <p className="hint">
          为用户 <strong>{user.displayName}</strong>（{user.username}）设置新密码。
        </p>
        <div className="form-field">
          <label htmlFor="reset-new-password">新密码</label>
          <PasswordInput
            id="reset-new-password"
            toggleLabel="新密码"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
          <span className="hint">8-72 个字符。</span>
          {fieldErrors.newPassword && <span className="field-error">{fieldErrors.newPassword}</span>}
        </div>
        <div className="form-field">
          <label htmlFor="reset-confirm-password">确认新密码</label>
          <PasswordInput
            id="reset-confirm-password"
            toggleLabel="确认新密码"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </div>

        {error && (
          <div className="alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="modal-actions">
          <button className="button button-secondary" type="button" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button className="button" type="submit" disabled={saving}>
            {saving ? '重置中…' : '确认重置'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function setSubmitError(
  submitError: unknown,
  setError: (message: string | null) => void,
  setFieldErrors: (errors: Record<string, string>) => void,
) {
  if (submitError instanceof ApiError && submitError.fieldErrors.length > 0) {
    setFieldErrors(
      Object.fromEntries(submitError.fieldErrors.map((item) => [item.field, item.message])),
    )
    setError(null)
    return
  }
  setFieldErrors({})
  setError(errorMessage(submitError))
}
