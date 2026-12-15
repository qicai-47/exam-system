import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listStudentExams, startAttempt } from '../../api/attempts'
import type { AttemptStartResponse, StudentExam } from '../../api/types'
import { StudentExamsPage } from './StudentExamsPage'

vi.mock('../../api/attempts')

const listStudentExamsMock = vi.mocked(listStudentExams)
const startAttemptMock = vi.mocked(startAttempt)

const ongoingExam: StudentExam = {
  id: 1,
  title: 'M5 期中考试',
  description: '闭卷',
  durationMinutes: 60,
  startAt: '2026-12-20T09:00:00Z',
  endAt: '2026-12-20T11:00:00Z',
  passScore: 60,
  phase: 'ONGOING',
  questionCount: 2,
  totalScore: 15,
  myAttempt: null,
}

const scheduledExam: StudentExam = {
  ...ongoingExam,
  id: 2,
  title: 'M5 未来考试',
  phase: 'SCHEDULED',
}

const attemptedExam: StudentExam = {
  ...ongoingExam,
  id: 3,
  title: 'M5 进行中的考试',
  myAttempt: {
    id: 7,
    status: 'IN_PROGRESS',
    deadlineAt: '2026-12-20T10:30:00Z',
    submittedAt: null,
    score: null,
    maxScore: null,
    submitReason: null,
  },
}

const submittedExam: StudentExam = {
  ...ongoingExam,
  id: 4,
  title: 'M5 已提交的考试',
  myAttempt: {
    id: 9,
    status: 'SUBMITTED',
    deadlineAt: '2026-12-20T10:30:00Z',
    submittedAt: '2026-12-20T10:20:00Z',
    score: 10,
    maxScore: 15,
    submitReason: 'MANUAL',
  },
}

const startResponse: AttemptStartResponse = {
  attemptId: 7,
  examId: 1,
  examTitle: 'M5 期中考试',
  status: 'IN_PROGRESS',
  startedAt: '2026-12-20T09:05:00Z',
  deadlineAt: '2026-12-20T10:05:00Z',
  serverTime: '2026-12-20T09:05:00Z',
}

function AttemptMarker() {
  const { attemptId } = useParams()
  return <div>attempt page {attemptId}</div>
}

function ResultMarker() {
  const { attemptId } = useParams()
  return <div>result page {attemptId}</div>
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/student/exams']}>
      <Routes>
        <Route path="/student/exams" element={<StudentExamsPage />} />
        <Route path="/student/attempts/:attemptId" element={<AttemptMarker />} />
        <Route path="/student/attempts/:attemptId/result" element={<ResultMarker />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('StudentExamsPage', () => {
  beforeEach(() => {
    listStudentExamsMock.mockReset()
    startAttemptMock.mockReset()
    listStudentExamsMock.mockResolvedValue({ items: [], page: 0, size: 20, total: 0 })
  })

  it('shows exam phases, attempt state and the right actions', async () => {
    listStudentExamsMock.mockResolvedValue({
      items: [scheduledExam, attemptedExam, ongoingExam],
      page: 0,
      size: 20,
      total: 3,
    })
    renderPage()

    const table = await screen.findByRole('table', { name: '我的考试' })
    expect(within(table).getByText('M5 期中考试')).toBeInTheDocument()
    expect(within(table).getByText('已发布 · 未开始')).toBeInTheDocument()
    expect(within(table).getByText('M5 进行中的考试')).toBeInTheDocument()
    expect(within(table).getByText(/截止/)).toBeInTheDocument()
    expect(
      within(table).getByRole('button', { name: '开始作答：M5 期中考试' }),
    ).toBeInTheDocument()
    expect(
      within(table).getByRole('link', { name: '继续作答：M5 进行中的考试' }),
    ).toBeInTheDocument()
    expect(
      within(table).queryByRole('button', { name: '开始作答：M5 未来考试' }),
    ).not.toBeInTheDocument()
    expect(listStudentExamsMock).toHaveBeenCalledWith({ page: 0, size: 20 })
  })

  it('starts an attempt after confirmation and navigates to it', async () => {
    const actor = userEvent.setup()
    listStudentExamsMock.mockResolvedValue({
      items: [ongoingExam],
      page: 0,
      size: 20,
      total: 1,
    })
    startAttemptMock.mockResolvedValue(startResponse)
    renderPage()
    await screen.findByText('M5 期中考试')

    await actor.click(screen.getByRole('button', { name: '开始作答：M5 期中考试' }))
    const dialog = await screen.findByRole('dialog', { name: '开始作答' })
    expect(within(dialog).getByText(/每场考试只有一次作答机会/)).toBeInTheDocument()
    await actor.click(within(dialog).getByRole('button', { name: '确认开始' }))

    expect(startAttemptMock).toHaveBeenCalledWith(1)
    expect(await screen.findByText('attempt page 7')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('links submitted attempts to the result page', async () => {
    listStudentExamsMock.mockResolvedValue({
      items: [submittedExam],
      page: 0,
      size: 20,
      total: 1,
    })
    renderPage()

    const table = await screen.findByRole('table', { name: '我的考试' })
    expect(
      within(table).getByText(/已提交（手动提交），得分 10 \/ 15/),
    ).toBeInTheDocument()
    const link = within(table).getByRole('link', { name: '查看成绩：M5 已提交的考试' })
    expect(link).toHaveAttribute('href', '/student/attempts/9/result')
  })
})
