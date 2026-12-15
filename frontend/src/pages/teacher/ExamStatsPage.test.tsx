import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getExam, getExamStats, listExamAttempts } from '../../api/exams'
import type { ExamDetail, ExamStats, TeacherAttempt } from '../../api/types'
import { ExamStatsPage } from './ExamStatsPage'

vi.mock('../../api/exams')

const getExamMock = vi.mocked(getExam)
const getExamStatsMock = vi.mocked(getExamStats)
const listExamAttemptsMock = vi.mocked(listExamAttempts)

const exam: ExamDetail = {
  id: 5,
  title: 'M7 统计测试',
  description: '统计考试',
  durationMinutes: 60,
  startAt: '2026-12-20T09:00:00Z',
  endAt: '2026-12-20T11:00:00Z',
  passScore: 60,
  status: 'PUBLISHED',
  phase: 'ONGOING',
  publishedAt: '2026-12-19T09:00:00Z',
  questionCount: 2,
  totalScore: 100,
  createdAt: '2026-12-19T09:00:00Z',
  updatedAt: '2026-12-19T09:00:00Z',
  questions: [],
}

const stats: ExamStats = {
  examId: 5,
  passScore: 60,
  attemptCount: 6,
  submittedCount: 5,
  inProgressCount: 1,
  averageScore: 76,
  highestScore: 100,
  lowestScore: 59.99,
  passRate: 0.8,
  distribution: [
    { label: '0-59%', count: 1 },
    { label: '60-69%', count: 2 },
    { label: '70-79%', count: 0 },
    { label: '80-89%', count: 0 },
    { label: '90-100%', count: 2 },
  ],
  questions: [
    {
      examQuestionId: 101,
      order: 1,
      stem: '第一题',
      score: 5,
      answeredCount: 4,
      correctCount: 3,
      accuracy: 0.6,
    },
    {
      examQuestionId: 102,
      order: 2,
      stem: '第二题',
      score: 10,
      answeredCount: 0,
      correctCount: 0,
      accuracy: null,
    },
  ],
}

const attempts: TeacherAttempt[] = [
  {
    attemptId: 1,
    studentId: 11,
    username: 'student1',
    displayName: '张三',
    status: 'SUBMITTED',
    startedAt: '2026-12-20T09:00:00Z',
    deadlineAt: '2026-12-20T10:00:00Z',
    submittedAt: '2026-12-20T09:50:00Z',
    submitReason: 'MANUAL',
    score: 15,
    maxScore: 15,
  },
  {
    attemptId: 2,
    studentId: 12,
    username: 'student2',
    displayName: '李四',
    status: 'IN_PROGRESS',
    startedAt: '2026-12-20T09:10:00Z',
    deadlineAt: '2026-12-20T10:10:00Z',
    submittedAt: null,
    submitReason: null,
    score: null,
    maxScore: null,
  },
]

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/teacher/exams/5/stats']}>
      <Routes>
        <Route path="/teacher/exams/:examId/stats" element={<ExamStatsPage />} />
        <Route path="/teacher/exams" element={<div>teacher exams page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ExamStatsPage', () => {
  beforeEach(() => {
    getExamMock.mockReset()
    getExamStatsMock.mockReset()
    listExamAttemptsMock.mockReset()
    getExamMock.mockResolvedValue(exam)
    getExamStatsMock.mockResolvedValue(stats)
    listExamAttemptsMock.mockResolvedValue({ items: attempts, page: 0, size: 20, total: 2 })
  })

  it('shows overview, distribution, question accuracy and attempts', async () => {
    renderPage()

    expect(await screen.findByRole('heading', { name: 'M7 统计测试' })).toBeInTheDocument()
    const overview = screen.getByLabelText('统计概览')
    expect(within(overview).getByText('6')).toBeInTheDocument()
    expect(within(overview).getByText('已提交 5 · 进行中 1')).toBeInTheDocument()
    expect(within(overview).getByText('76')).toBeInTheDocument()
    expect(within(overview).getByText('100')).toBeInTheDocument()
    expect(within(overview).getByText('59.99')).toBeInTheDocument()
    expect(within(overview).getByText('80.0%')).toBeInTheDocument()
    expect(within(overview).getByText('及格分 60')).toBeInTheDocument()

    const distribution = screen.getByLabelText('分数段分布')
    expect(within(distribution).getByText('0-59%')).toBeInTheDocument()
    expect(within(distribution).getByText('90-100%')).toBeInTheDocument()

    const questionStats = screen.getByLabelText('逐题正确率')
    expect(within(questionStats).getByText('第一题')).toBeInTheDocument()
    expect(within(questionStats).getByText('60.0%')).toBeInTheDocument()
    expect(within(questionStats).getByText('第二题')).toBeInTheDocument()

    const attemptTable = screen.getByRole('table', { name: '作答列表' })
    expect(within(attemptTable).getByText('张三')).toBeInTheDocument()
    expect(within(attemptTable).getByText('student1')).toBeInTheDocument()
    expect(within(attemptTable).getByText('15 / 15')).toBeInTheDocument()
    expect(within(attemptTable).getByText('手动提交')).toBeInTheDocument()
    expect(within(attemptTable).getByText('李四')).toBeInTheDocument()
    expect(within(attemptTable).getByText('进行中')).toBeInTheDocument()

    expect(getExamMock).toHaveBeenCalledWith(5)
    expect(getExamStatsMock).toHaveBeenCalledWith(5)
    expect(listExamAttemptsMock).toHaveBeenCalledWith(5, { page: 0, size: 20 })
  })
})
