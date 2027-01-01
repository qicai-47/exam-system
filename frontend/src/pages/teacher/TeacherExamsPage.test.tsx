import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteExam, listExams, publishExam, withdrawExam } from '../../api/exams'
import { getTeacherOverview } from '../../api/teacher'
import { ApiError } from '../../api/client'
import type { ExamSummary } from '../../api/types'
import { TeacherExamsPage } from './TeacherExamsPage'

vi.mock('../../api/exams')
vi.mock('../../api/teacher')

const listExamsMock = vi.mocked(listExams)
const deleteExamMock = vi.mocked(deleteExam)
const withdrawExamMock = vi.mocked(withdrawExam)
const publishExamMock = vi.mocked(publishExam)
const getTeacherOverviewMock = vi.mocked(getTeacherOverview)

const draftExam: ExamSummary = {
  id: 1,
  title: 'M4 期中考试',
  description: '闭卷考试',
  durationMinutes: 90,
  startAt: '2026-12-20T09:00:00Z',
  endAt: '2026-12-20T11:00:00Z',
  passScore: 60,
  status: 'DRAFT',
  phase: 'DRAFT',
  publishedAt: null,
  questionCount: 0,
  totalScore: 0,
  createdAt: '2026-12-15T10:00:00Z',
  updatedAt: '2026-12-15T10:00:00Z',
}

const publishedExam: ExamSummary = {
  ...draftExam,
  id: 2,
  title: 'M4 已发布考试',
  status: 'PUBLISHED',
  phase: 'SCHEDULED',
  publishedAt: '2026-12-16T10:00:00Z',
  questionCount: 2,
  totalScore: 10,
}

const withdrawnExam: ExamSummary = {
  ...publishedExam,
  id: 3,
  title: 'M4 已撤回考试',
  status: 'WITHDRAWN',
  phase: 'WITHDRAWN',
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/teacher/exams']}>
      <TeacherExamsPage />
    </MemoryRouter>,
  )
}

describe('TeacherExamsPage', () => {
  beforeEach(() => {
    listExamsMock.mockReset()
    deleteExamMock.mockReset()
    withdrawExamMock.mockReset()
    publishExamMock.mockReset()
    getTeacherOverviewMock.mockReset()
    listExamsMock.mockResolvedValue({ items: [], page: 0, size: 20, total: 0 })
    getTeacherOverviewMock.mockResolvedValue({ studentCount: 12 })
  })

  it('loads and displays teacher exams with phase labels', async () => {
    listExamsMock.mockResolvedValue({ items: [draftExam, publishedExam], page: 0, size: 20, total: 2 })
    renderPage()

    const table = await screen.findByRole('table', { name: '考试列表' })
    expect(within(table).getByText('M4 期中考试')).toBeInTheDocument()
    expect(within(table).getByText('草稿')).toBeInTheDocument()
    expect(within(table).getByText('已发布 · 未开始')).toBeInTheDocument()
    expect(within(table).getByText('2 题 / 10 分')).toBeInTheDocument()
    expect(listExamsMock).toHaveBeenCalledWith(
      expect.objectContaining({ page: 0, size: 20, keyword: '', status: undefined }),
    )
    expect(screen.getByLabelText('教学概览')).toHaveTextContent('在册学生12已启用的学生账号')
  })

  it('queries with the selected title keyword and status', async () => {
    const actor = userEvent.setup()
    renderPage()
    await waitFor(() => expect(listExamsMock).toHaveBeenCalledTimes(1))

    await actor.type(screen.getByLabelText('搜索考试标题'), '期中')
    await actor.selectOptions(screen.getByLabelText('状态筛选'), 'PUBLISHED')
    await actor.click(screen.getByRole('button', { name: '查询' }))

    await waitFor(() =>
      expect(listExamsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 0, size: 20, keyword: '期中', status: 'PUBLISHED' }),
      ),
    )
  })

  it('deletes a draft exam after confirmation', async () => {
    const actor = userEvent.setup()
    listExamsMock.mockResolvedValue({ items: [draftExam], page: 0, size: 20, total: 1 })
    deleteExamMock.mockResolvedValue(undefined)
    renderPage()
    await screen.findByText('M4 期中考试')

    await actor.click(screen.getByRole('button', { name: '删除考试 1' }))
    const dialog = await screen.findByRole('dialog', { name: '删除考试' })
    await actor.click(within(dialog).getByRole('button', { name: '确认删除' }))

    expect(deleteExamMock).toHaveBeenCalledWith(1)
    expect(await screen.findByText('已删除考试')).toBeInTheDocument()
    await waitFor(() => expect(listExamsMock).toHaveBeenCalledTimes(2))
  })

  it('withdraws a published exam after confirmation', async () => {
    const actor = userEvent.setup()
    listExamsMock.mockResolvedValue({ items: [publishedExam], page: 0, size: 20, total: 1 })
    withdrawExamMock.mockResolvedValue({ ...publishedExam, status: 'WITHDRAWN', phase: 'WITHDRAWN', questions: [] })
    renderPage()
    await screen.findByText('M4 已发布考试')

    await actor.click(screen.getByRole('button', { name: '撤回考试 2' }))
    const dialog = await screen.findByRole('dialog', { name: '撤回考试' })
    await actor.click(within(dialog).getByRole('button', { name: '确认撤回' }))

    expect(withdrawExamMock).toHaveBeenCalledWith(2)
    expect(await screen.findByText('已撤回考试 M4 已发布考试')).toBeInTheDocument()
    await waitFor(() => expect(listExamsMock).toHaveBeenCalledTimes(2))
  })

  it('republishes a withdrawn exam after confirmation', async () => {
    const actor = userEvent.setup()
    const upcomingExam: ExamSummary = { ...withdrawnExam, endAt: '2099-01-01T00:00:00Z' }
    listExamsMock.mockResolvedValue({ items: [upcomingExam], page: 0, size: 20, total: 1 })
    publishExamMock.mockResolvedValue({
      ...withdrawnExam,
      status: 'PUBLISHED',
      phase: 'SCHEDULED',
      questions: [],
    })
    renderPage()
    await screen.findByText('M4 已撤回考试')

    await actor.click(screen.getByRole('button', { name: '重新发布考试 3' }))
    const dialog = await screen.findByRole('dialog', { name: '重新发布考试' })
    expect(dialog).toHaveTextContent('可以新建作答')
    await actor.click(within(dialog).getByRole('button', { name: '确认重新发布' }))

    expect(publishExamMock).toHaveBeenCalledWith(3)
    expect(await screen.findByText('已重新发布考试 M4 已撤回考试')).toBeInTheDocument()
  })

  it('explains that republishing an already ended exam keeps it closed to students', async () => {
    const actor = userEvent.setup()
    listExamsMock.mockResolvedValue({ items: [withdrawnExam], page: 0, size: 20, total: 1 })
    renderPage()
    await screen.findByText('M4 已撤回考试')

    await actor.click(screen.getByRole('button', { name: '重新发布考试 3' }))
    const dialog = await screen.findByRole('dialog', { name: '重新发布考试' })

    expect(dialog).toHaveTextContent('结束时间已经过去')
    expect(dialog).toHaveTextContent('学生不能再新建作答')
    expect(dialog).not.toHaveTextContent('可以新建作答')
  })

  it('shows the field-level reason when republishing is rejected', async () => {
    const actor = userEvent.setup()
    listExamsMock.mockResolvedValue({ items: [withdrawnExam], page: 0, size: 20, total: 1 })
    publishExamMock.mockRejectedValue(
      new ApiError('请求参数校验失败', 400, 'VALIDATION_FAILED', [
        { field: 'endAt', message: '结束时间必须晚于当前时间' },
      ]),
    )
    renderPage()
    await screen.findByText('M4 已撤回考试')

    await actor.click(screen.getByRole('button', { name: '重新发布考试 3' }))
    const dialog = await screen.findByRole('dialog', { name: '重新发布考试' })
    await actor.click(within(dialog).getByRole('button', { name: '确认重新发布' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('结束时间必须晚于当前时间')
  })
})
