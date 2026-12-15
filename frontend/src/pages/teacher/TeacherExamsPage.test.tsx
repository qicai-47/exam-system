import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteExam, listExams } from '../../api/exams'
import type { ExamSummary } from '../../api/types'
import { TeacherExamsPage } from './TeacherExamsPage'

vi.mock('../../api/exams')

const listExamsMock = vi.mocked(listExams)
const deleteExamMock = vi.mocked(deleteExam)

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
    listExamsMock.mockResolvedValue({ items: [], page: 0, size: 20, total: 0 })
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
})
