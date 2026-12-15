import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAttemptResult } from '../../api/attempts'
import type { AttemptResult } from '../../api/types'
import { AttemptResultPage } from './AttemptResultPage'

vi.mock('../../api/attempts')

const getAttemptResultMock = vi.mocked(getAttemptResult)

function makeResult(overrides: Partial<AttemptResult> = {}): AttemptResult {
  return {
    attemptId: 41,
    examId: 12,
    examTitle: 'M7 成绩测试',
    score: 85,
    maxScore: 100,
    passScore: 60,
    passed: true,
    submittedAt: '2026-12-20T10:00:00Z',
    submitReason: 'MANUAL',
    examEndAt: '2026-12-20T11:00:00Z',
    reviewAvailable: false,
    review: null,
    ...overrides,
  }
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/student/attempts/41/result']}>
      <Routes>
        <Route path="/student/attempts/:attemptId/result" element={<AttemptResultPage />} />
        <Route path="/student/exams" element={<div>student exams page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AttemptResultPage', () => {
  beforeEach(() => {
    getAttemptResultMock.mockReset()
  })

  it('shows the score but keeps the review locked until the exam ends', async () => {
    getAttemptResultMock.mockResolvedValue(makeResult())
    renderPage()

    expect(await screen.findByRole('heading', { name: 'M7 成绩测试' })).toBeInTheDocument()
    const summary = screen.getByLabelText('成绩概览')
    expect(summary).toHaveTextContent('85')
    expect(summary).toHaveTextContent('/ 100')
    expect(summary).toHaveTextContent('及格')
    expect(summary).toHaveTextContent('及格分 60')
    expect(summary).toHaveTextContent('手动提交')
    expect(screen.getByText('考试尚未结束')).toBeInTheDocument()
    expect(screen.getByText(/考试结束后刷新本页/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '答题回顾' })).not.toBeInTheDocument()
    expect(screen.queryByText('正确答案')).not.toBeInTheDocument()
  })

  it('shows selections, correct answers, earned scores and explanations after the exam ends', async () => {
    getAttemptResultMock.mockResolvedValue(
      makeResult({
        reviewAvailable: true,
        review: [
          {
            examQuestionId: 101,
            order: 1,
            type: 'SINGLE_CHOICE',
            stem: '1 + 1 = ?',
            score: 5,
            earnedScore: 5,
            selectedOptionIds: [1001],
            correctOptionIds: [1001],
            explanation: '解析一',
            options: [
              { id: 1001, optionKey: 'A', content: '2', isCorrect: true, order: 1 },
              { id: 1002, optionKey: 'B', content: '3', isCorrect: false, order: 2 },
            ],
          },
          {
            examQuestionId: 102,
            order: 2,
            type: 'TRUE_FALSE',
            stem: '地球是方的。',
            score: 5,
            earnedScore: 0,
            selectedOptionIds: [],
            correctOptionIds: [2002],
            explanation: null,
            options: [
              { id: 2001, optionKey: 'A', content: '正确', isCorrect: false, order: 1 },
              { id: 2002, optionKey: 'B', content: '错误', isCorrect: true, order: 2 },
            ],
          },
        ],
      }),
    )
    renderPage()

    expect(await screen.findByRole('heading', { name: '答题回顾' })).toBeInTheDocument()
    expect(screen.getByText('第 1 题')).toBeInTheDocument()
    expect(screen.getByText('得分 5 / 5')).toBeInTheDocument()
    expect(screen.getByText('第 2 题')).toBeInTheDocument()
    expect(screen.getByText('得分 0 / 5')).toBeInTheDocument()
    expect(screen.getByText('未作答')).toBeInTheDocument()
    expect(screen.getAllByText('你的选择')).toHaveLength(1)
    expect(screen.getAllByText('正确答案')).toHaveLength(2)
    expect(screen.getByText('解析一')).toBeInTheDocument()
    expect(screen.getByText('暂无解析')).toBeInTheDocument()
  })

  it('shows an error when the result cannot be loaded', async () => {
    getAttemptResultMock.mockRejectedValue(new Error('network down'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('请求失败')
  })
})
