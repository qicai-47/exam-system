import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createUser, listUsers, resetUserPassword, updateUser } from '../../api/admin'
import { ApiError } from '../../api/client'
import { AuthContext } from '../../auth/auth-context'
import { createAuthValue, makeAdminUser, makeAuthUser } from '../../test/authTestUtils'
import { AdminUsersPage } from './AdminUsersPage'

vi.mock('../../api/admin')

const listUsersMock = vi.mocked(listUsers)
const createUserMock = vi.mocked(createUser)
const updateUserMock = vi.mocked(updateUser)
const resetPasswordMock = vi.mocked(resetUserPassword)

function renderPage() {
  return render(
    <AuthContext.Provider
      value={createAuthValue({ user: makeAuthUser(), status: 'authenticated' })}
    >
      <AdminUsersPage />
    </AuthContext.Provider>,
  )
}

const teacher = makeAdminUser({
  id: 5,
  username: 'teacher1',
  displayName: '王老师',
  role: 'TEACHER',
  enabled: true,
})

describe('AdminUsersPage', () => {
  beforeEach(() => {
    listUsersMock.mockReset()
    createUserMock.mockReset()
    updateUserMock.mockReset()
    resetPasswordMock.mockReset()
    listUsersMock.mockResolvedValue({ items: [], page: 0, size: 20, total: 0 })
  })

  it('loads and displays users', async () => {
    listUsersMock.mockResolvedValue({ items: [teacher], page: 0, size: 20, total: 1 })
    renderPage()

    expect(await screen.findByText('teacher1')).toBeInTheDocument()
    expect(screen.getByText('王老师')).toBeInTheDocument()
    expect(listUsersMock).toHaveBeenCalledWith(
      expect.objectContaining({ page: 0, size: 20, keyword: '' }),
    )
  })

  it('creates a user from the modal', async () => {
    const actor = userEvent.setup()
    listUsersMock.mockResolvedValue({ items: [teacher], page: 0, size: 20, total: 1 })
    createUserMock.mockResolvedValue(
      makeAdminUser({ id: 9, username: 'new.teacher', displayName: '新老师', role: 'TEACHER' }),
    )
    renderPage()
    await screen.findByText('teacher1')

    await actor.click(screen.getByRole('button', { name: '新建用户' }))
    const dialog = await screen.findByRole('dialog', { name: '新建用户' })
    await actor.type(within(dialog).getByLabelText('用户名'), 'new.teacher')
    await actor.type(within(dialog).getByLabelText('显示名'), '新老师')
    await actor.type(within(dialog).getByLabelText('初始密码'), 'Password1!')
    await actor.type(within(dialog).getByLabelText('确认密码'), 'Password1!')
    await actor.selectOptions(within(dialog).getByLabelText('角色'), 'TEACHER')
    await actor.click(within(dialog).getByRole('button', { name: '创建' }))

    expect(createUserMock).toHaveBeenCalledWith({
      username: 'new.teacher',
      displayName: '新老师',
      password: 'Password1!',
      role: 'TEACHER',
    })
    expect(await screen.findByText('已创建用户 new.teacher')).toBeInTheDocument()
  })

  it('requires the create password confirmation to match', async () => {
    const actor = userEvent.setup()
    listUsersMock.mockResolvedValue({ items: [teacher], page: 0, size: 20, total: 1 })
    renderPage()
    await screen.findByText('teacher1')

    await actor.click(screen.getByRole('button', { name: '新建用户' }))
    const dialog = await screen.findByRole('dialog', { name: '新建用户' })
    await actor.type(within(dialog).getByLabelText('用户名'), 'new.teacher')
    await actor.type(within(dialog).getByLabelText('显示名'), '新老师')
    await actor.type(within(dialog).getByLabelText('初始密码'), 'Password1!')
    await actor.type(within(dialog).getByLabelText('确认密码'), 'Password2!')
    await actor.click(within(dialog).getByRole('button', { name: '创建' }))

    expect(await within(dialog).findByText('两次输入的密码不一致')).toBeInTheDocument()
    expect(createUserMock).not.toHaveBeenCalled()
  })

  it('shows a server error without closing the create modal', async () => {
    const actor = userEvent.setup()
    listUsersMock.mockResolvedValue({ items: [teacher], page: 0, size: 20, total: 1 })
    createUserMock.mockRejectedValue(new ApiError('用户名已被占用', 409, 'USERNAME_TAKEN'))
    renderPage()
    await screen.findByText('teacher1')

    await actor.click(screen.getByRole('button', { name: '新建用户' }))
    const dialog = await screen.findByRole('dialog', { name: '新建用户' })
    await actor.type(within(dialog).getByLabelText('用户名'), 'teacher1')
    await actor.click(within(dialog).getByRole('button', { name: '创建' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('用户名已被占用')
    expect(screen.getByRole('dialog', { name: '新建用户' })).toBeInTheDocument()
  })

  it('edits display name and enabled state', async () => {
    const actor = userEvent.setup()
    listUsersMock.mockResolvedValue({ items: [teacher], page: 0, size: 20, total: 1 })
    updateUserMock.mockResolvedValue({ ...teacher, displayName: '新名字', enabled: false })
    renderPage()
    await screen.findByText('teacher1')

    await actor.click(screen.getByRole('button', { name: '编辑 teacher1' }))
    const dialog = await screen.findByRole('dialog', { name: '编辑用户' })
    const nameInput = within(dialog).getByLabelText('显示名')
    await actor.clear(nameInput)
    await actor.type(nameInput, '新名字')
    await actor.click(within(dialog).getByLabelText('启用该账号'))
    await actor.click(within(dialog).getByRole('button', { name: '保存' }))

    expect(updateUserMock).toHaveBeenCalledWith(5, { displayName: '新名字', enabled: false })
    expect(await screen.findByText('已更新用户 teacher1')).toBeInTheDocument()
  })

  it('resets a password after confirming it twice', async () => {
    const actor = userEvent.setup()
    listUsersMock.mockResolvedValue({ items: [teacher], page: 0, size: 20, total: 1 })
    resetPasswordMock.mockResolvedValue(undefined)
    renderPage()
    await screen.findByText('teacher1')

    await actor.click(screen.getByRole('button', { name: '重置密码 teacher1' }))
    const dialog = await screen.findByRole('dialog', { name: '重置密码' })
    await actor.type(within(dialog).getByLabelText('新密码'), 'NewPass123!')
    await actor.type(within(dialog).getByLabelText('确认新密码'), 'NewPass123!')
    await actor.click(within(dialog).getByRole('button', { name: '确认重置' }))

    expect(resetPasswordMock).toHaveBeenCalledWith(5, 'NewPass123!')
    expect(await screen.findByText('已重置 teacher1 的密码')).toBeInTheDocument()
  })
})
