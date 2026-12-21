import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { getAttempt, saveAttemptAnswer, submitAttempt } from '../../api/attempts'
import type { AttemptState, SubmitAttemptResponse } from '../../api/types'
import { AttemptPage } from './AttemptPage'
import { draftStorageKey } from '../../attempt/attemptDraftStorage'

vi.mock('../../api/attempts')

const getAttemptMock = vi.mocked(getAttempt)
const saveAttemptAnswerMock = vi.mocked(saveAttemptAnswer)
const submitAttemptMock = vi.mocked(submitAttempt)

function makeAttemptState(overrides: Partial<AttemptState> = {}): AttemptState {
  const now = Date.now()
  return {
    attemptId: 41,
    examId: 12,
    examTitle: 'M5 作答测试',
    status: 'IN_PROGRESS',
    startedAt: new Date(now - 60_000).toISOString(),
    deadlineAt: new Date(now + 3_600_000).toISOString(),
    serverTime: new Date(now).toISOString(),
    questions: [
      {
        examQuestionId: 101,
        order: 1,
        type: 'SINGLE_CHOICE',
        stem: '1 + 1 = ?',
        score: 5,
        options: [
          { id: 1001, optionKey: 'A', content: '1', order: 1 },
          { id: 1002, optionKey: 'B', content: '2', order: 2 },
        ],
      },
      {
        examQuestionId: 102,
        order: 2,
        type: 'MULTIPLE_CHOICE',
        stem: '以下哪些是偶数？',
        score: 10,
        options: [
          { id: 2001, optionKey: 'A', content: '2', order: 1 },
          { id: 2002, optionKey: 'B', content: '3', order: 2 },
          { id: 2003, optionKey: 'C', content: '4', order: 3 },
        ],
      },
    ],
    answers: [{ examQuestionId: 101, selectedOptionIds: [1002] }],
    ...overrides,
  }
}

function ResultMarker() {
  const { attemptId } = useParams()
  return <div>result page {attemptId}</div>
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/student/attempts/41']}>
      <Routes>
        <Route path="/student/attempts/:attemptId" element={<AttemptPage />} />
        <Route path="/student/attempts/:attemptId/result" element={<ResultMarker />} />
        <Route path="/student/exams" element={<div>student exams page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

function submittedResult(overrides: Partial<SubmitAttemptResponse> = {}): SubmitAttemptResponse {
  const now = Date.now()
  return {
    attemptId: 41,
    status: 'SUBMITTED' as const,
    score: 5,
    maxScore: 15,
    submittedAt: new Date(now).toISOString(),
    submitReason: 'MANUAL',
    ...overrides,
  }
}

describe('AttemptPage', () => {
  beforeEach(() => {
    getAttemptMock.mockReset()
    saveAttemptAnswerMock.mockReset()
    submitAttemptMock.mockReset()
    sessionStorage.clear()
  })

  it('recovers an unacknowledged local draft after refresh and resends it automatically', async () => {
    const attempt = makeAttemptState()
    getAttemptMock.mockResolvedValue(attempt)
    saveAttemptAnswerMock.mockResolvedValue({
      examQuestionId: 101,
      selectedOptionIds: [1001],
      savedAt: attempt.serverTime,
      serverTime: attempt.serverTime,
    })
    // Server snapshot still says B (1002); local draft contains the unacknowledged choice A (1001).
    sessionStorage.setItem(
      draftStorageKey(41),
      JSON.stringify([{ examQuestionId: 101, selectedOptionIds: [1001] }]),
    )
    renderPage()

    await screen.findByRole('heading', { name: 'M5 作答测试' })
    expect(screen.getByLabelText(/第 1 题选项 A 1/)).toBeChecked()
    expect(screen.getByLabelText(/第 1 题选项 B 2/)).not.toBeChecked()
    await waitFor(
      () => expect(saveAttemptAnswerMock).toHaveBeenCalledWith(41, 101, [1001]),
      { timeout: 2500 },
    )
    await waitFor(() => expect(sessionStorage.getItem(draftStorageKey(41))).toBeNull())
  })

  it('restores saved answers and auto-saves the latest selection', async () => {
    const actor = userEvent.setup()
    const attempt = makeAttemptState()
    getAttemptMock.mockResolvedValue(attempt)
    saveAttemptAnswerMock.mockResolvedValue({
      examQuestionId: 101,
      selectedOptionIds: [1001],
      savedAt: attempt.serverTime,
      serverTime: attempt.serverTime,
    })
    renderPage()

    await screen.findByRole('heading', { name: 'M5 作答测试' })
    const savedOption = screen.getByLabelText(/第 1 题选项 B 2/)
    const otherOption = screen.getByLabelText(/第 1 题选项 A 1/)
    expect(savedOption).toBeChecked()

    await actor.click(otherOption)
    expect(otherOption).toBeChecked()
    await waitFor(
      () => expect(saveAttemptAnswerMock).toHaveBeenCalledWith(41, 101, [1001]),
      { timeout: 2500 },
    )
    expect(screen.getByText('已作答 1 / 2')).toBeInTheDocument()
  })

  it('submits the full current snapshot after confirmation and goes to the result page', async () => {
    const actor = userEvent.setup()
    const attempt = makeAttemptState()
    getAttemptMock.mockResolvedValue(attempt)
    submitAttemptMock.mockResolvedValue(submittedResult())
    renderPage()
    await screen.findByRole('heading', { name: 'M5 作答测试' })

    await actor.click(screen.getByRole('button', { name: '提交' }))
    const dialog = await screen.findByRole('dialog', { name: '提交试卷' })
    expect(within(dialog).getByText(/还有 1 题未作答/)).toBeInTheDocument()
    await actor.click(within(dialog).getByRole('button', { name: '确认提交' }))

    expect(submitAttemptMock).toHaveBeenCalledWith(41, [
      { examQuestionId: 101, selectedOptionIds: [1002] },
      { examQuestionId: 102, selectedOptionIds: [] },
    ])
    expect(await screen.findByText('result page 41')).toBeInTheDocument()
  })

  it('auto-submits once when the deadline has passed', async () => {
    const now = Date.now()
    const attempt = makeAttemptState({
      deadlineAt: new Date(now - 1000).toISOString(),
      answers: [],
    })
    getAttemptMock.mockResolvedValue(attempt)
    submitAttemptMock.mockResolvedValue(
      submittedResult({ score: 0, submittedAt: attempt.deadlineAt, submitReason: 'TIMEOUT' }),
    )
    renderPage()

    await waitFor(() => expect(submitAttemptMock).toHaveBeenCalledTimes(1))
    expect(submitAttemptMock).toHaveBeenCalledWith(41, [
      { examQuestionId: 101, selectedOptionIds: [] },
      { examQuestionId: 102, selectedOptionIds: [] },
    ])
    expect(await screen.findByText('result page 41')).toBeInTheDocument()
    expect(submitAttemptMock).toHaveBeenCalledTimes(1)
  })

  it('shows a retry action when submission fails', async () => {
    const actor = userEvent.setup()
    getAttemptMock.mockResolvedValue(makeAttemptState())
    submitAttemptMock.mockRejectedValue(new Error('network down'))
    renderPage()
    await screen.findByRole('heading', { name: 'M5 作答测试' })

    await actor.click(screen.getByRole('button', { name: '提交' }))
    const dialog = await screen.findByRole('dialog', { name: '提交试卷' })
    await actor.click(within(dialog).getByRole('button', { name: '确认提交' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('交卷失败')
    expect(screen.getByRole('button', { name: '重试交卷' })).toBeInTheDocument()
  })

  it('redirects to the result page when the attempt is already submitted', async () => {
    getAttemptMock.mockRejectedValue(
      new ApiError('本次作答已提交', 409, 'ATTEMPT_ALREADY_SUBMITTED'),
    )
    renderPage()

    expect(await screen.findByText('result page 41')).toBeInTheDocument()
  })
})
