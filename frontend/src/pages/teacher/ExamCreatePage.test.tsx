import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { createExam } from '../../api/exams'
import type { ExamDetail } from '../../api/types'
import { ExamCreatePage } from './ExamCreatePage'

vi.mock('../../api/exams')

const createExamMock = vi.mocked(createExam)

const createdExam: ExamDetail = {
  id: 99,
  title: '期末考试',
  description: '闭卷考试',
  durationMinutes: 90,
  startAt: '2026-12-20T01:00:00.000Z',
  endAt: '2026-12-20T03:00:00.000Z',
  passScore: 60,
  status: 'DRAFT',
  phase: 'DRAFT',
  publishedAt: null,
  questionCount: 0,
  totalScore: 0,
  questions: [],
  createdAt: '2026-12-15T10:00:00Z',
  updatedAt: '2026-12-15T10:00:00Z',
}

function renderCreatePage() {
  return render(
    <MemoryRouter initialEntries={['/teacher/exams/new']}>
      <Routes>
        <Route path="/teacher/exams/new" element={<ExamCreatePage />} />
        <Route path="/teacher/exams/:examId" element={<div>exam editor page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

async function fillRequiredFields(actor: ReturnType<typeof userEvent.setup>) {
  await actor.type(screen.getByLabelText('考试标题'), '期末考试')
  await actor.clear(screen.getByLabelText('考试时长（分钟）'))
  await actor.type(screen.getByLabelText('考试时长（分钟）'), '90')
  fireEvent.change(screen.getByLabelText('开始时间'), {
    target: { value: '2026-12-20T09:00' },
  })
  fireEvent.change(screen.getByLabelText('结束时间'), {
    target: { value: '2026-12-20T11:00' },
  })
}

describe('ExamCreatePage', () => {
  beforeEach(() => {
    createExamMock.mockReset()
  })

  it('creates a draft exam and navigates to its editor', async () => {
    const actor = userEvent.setup()
    createExamMock.mockResolvedValue(createdExam)
    renderCreatePage()

    await actor.type(screen.getByLabelText('考试标题'), '期末考试')
    await actor.type(screen.getByLabelText('考试说明（可选）'), '闭卷考试')
    await actor.clear(screen.getByLabelText('考试时长（分钟）'))
    await actor.type(screen.getByLabelText('考试时长（分钟）'), '90')
    await actor.type(screen.getByLabelText('及格分（可选）'), '60')
    fireEvent.change(screen.getByLabelText('开始时间'), {
      target: { value: '2026-12-20T09:00' },
    })
    fireEvent.change(screen.getByLabelText('结束时间'), {
      target: { value: '2026-12-20T11:00' },
    })
    await actor.click(screen.getByRole('button', { name: '创建考试' }))

    expect(createExamMock).toHaveBeenCalledWith({
      title: '期末考试',
      description: '闭卷考试',
      durationMinutes: 90,
      startAt: new Date('2026-12-20T09:00').toISOString(),
      endAt: new Date('2026-12-20T11:00').toISOString(),
      passScore: 60,
    })
    expect(await screen.findByText('exam editor page')).toBeInTheDocument()
  })

  it('shows a server validation error without leaving the page', async () => {
    const actor = userEvent.setup()
    createExamMock.mockRejectedValue(
      new ApiError('请求参数校验失败', 400, 'VALIDATION_FAILED', [
        { field: 'title', message: '考试标题已存在' },
      ]),
    )
    renderCreatePage()
    await fillRequiredFields(actor)
    await actor.click(screen.getByRole('button', { name: '创建考试' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('考试标题已存在')
    expect(screen.getByRole('heading', { name: '新建考试' })).toBeInTheDocument()
  })
})
