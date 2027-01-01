import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addExamQuestion,
  getExam,
  publishExam,
  updateExam,
  updateExamQuestionScore,
  withdrawExam,
} from '../../api/exams'
import { listQuestions } from '../../api/questions'
import type { ExamDetail, ExamQuestion, Question } from '../../api/types'
import { ExamEditorPage } from './ExamEditorPage'

vi.mock('../../api/exams')
vi.mock('../../api/questions')

const getExamMock = vi.mocked(getExam)
const updateExamMock = vi.mocked(updateExam)
const addExamQuestionMock = vi.mocked(addExamQuestion)
const publishExamMock = vi.mocked(publishExam)
const withdrawExamMock = vi.mocked(withdrawExam)
const updateExamQuestionScoreMock = vi.mocked(updateExamQuestionScore)
const listQuestionsMock = vi.mocked(listQuestions)

const firstQuestion: ExamQuestion = {
  id: 11,
  sourceQuestionId: 3,
  type: 'SINGLE_CHOICE',
  stem: '旧题目',
  explanation: '旧解析',
  score: 5,
  order: 1,
  options: [
    { id: 101, optionKey: 'A', content: '选项甲', isCorrect: true, order: 1 },
    { id: 102, optionKey: 'B', content: '选项乙', isCorrect: false, order: 2 },
  ],
}

const addedPaperQuestion: ExamQuestion = {
  id: 12,
  sourceQuestionId: 5,
  type: 'TRUE_FALSE',
  stem: '新题目',
  explanation: null,
  score: 5,
  order: 2,
  options: [
    { id: 111, optionKey: 'A', content: '正确', isCorrect: true, order: 1 },
    { id: 112, optionKey: 'B', content: '错误', isCorrect: false, order: 2 },
  ],
}

const baseExam: ExamDetail = {
  id: 1,
  title: 'M4 期中考试',
  description: '闭卷考试说明',
  durationMinutes: 90,
  startAt: '2026-12-20T09:00:00Z',
  endAt: '2026-12-20T11:00:00Z',
  passScore: 60,
  status: 'DRAFT',
  phase: 'DRAFT',
  publishedAt: null,
  questionCount: 1,
  totalScore: 5,
  questions: [firstQuestion],
  createdAt: '2026-12-15T10:00:00Z',
  updatedAt: '2026-12-15T10:00:00Z',
}

const updatedExam: ExamDetail = {
  ...baseExam,
  questionCount: 2,
  totalScore: 10,
  questions: [firstQuestion, addedPaperQuestion],
}

const publishedExam: ExamDetail = {
  ...baseExam,
  status: 'PUBLISHED',
  phase: 'SCHEDULED',
  publishedAt: '2026-12-16T10:00:00Z',
}

const withdrawnExam: ExamDetail = {
  ...publishedExam,
  status: 'WITHDRAWN',
  phase: 'WITHDRAWN',
}

const updatedDraftExam: ExamDetail = {
  ...baseExam,
  title: '更新后的考试',
}

const updatedScoreExam: ExamDetail = {
  ...baseExam,
  totalScore: 7.5,
  questions: [{ ...firstQuestion, score: 7.5 }],
}

const bankQuestion: Question = {
  id: 5,
  type: 'TRUE_FALSE',
  stem: '新题目',
  explanation: null,
  options: [
    { id: 201, optionKey: 'A', content: '正确', isCorrect: true, order: 1 },
    { id: 202, optionKey: 'B', content: '错误', isCorrect: false, order: 2 },
  ],
  createdAt: '2026-12-15T10:00:00Z',
  updatedAt: '2026-12-15T10:00:00Z',
}

function renderEditor() {
  return render(
    <MemoryRouter initialEntries={['/teacher/exams/1']}>
      <Routes>
        <Route path="/teacher/exams/:examId" element={<ExamEditorPage />} />
        <Route path="/teacher/exams/:examId/stats" element={<div>exam stats page</div>} />
        <Route path="/teacher/exams" element={<div>exam list page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ExamEditorPage', () => {
  beforeEach(() => {
    getExamMock.mockReset()
    updateExamMock.mockReset()
    addExamQuestionMock.mockReset()
    publishExamMock.mockReset()
    withdrawExamMock.mockReset()
    updateExamQuestionScoreMock.mockReset()
    listQuestionsMock.mockReset()
  })

  it('loads a draft and adds a question from the bank', async () => {
    const actor = userEvent.setup()
    getExamMock.mockResolvedValueOnce(baseExam).mockResolvedValueOnce(updatedExam)
    addExamQuestionMock.mockResolvedValue(addedPaperQuestion)
    listQuestionsMock.mockResolvedValue({ items: [bankQuestion], page: 0, size: 50, total: 1 })
    renderEditor()

    await screen.findByRole('heading', { name: 'M4 期中考试' })
    expect(screen.getByText('旧题目')).toBeInTheDocument()
    expect(screen.getByText(/共 1 题，总分 5 分/)).toBeInTheDocument()

    await actor.click(screen.getByRole('button', { name: '从题库添加' }))
    const dialog = await screen.findByRole('dialog', { name: '从题库添加题目' })
    await actor.click(await screen.findByLabelText('选择题目 5'))
    await actor.click(within(dialog).getByRole('button', { name: '确认添加' }))

    expect(addExamQuestionMock).toHaveBeenCalledWith(1, { questionId: 5, score: 5 })
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: '从题库添加题目' })).not.toBeInTheDocument(),
    )
    expect(await screen.findByText('新题目')).toBeInTheDocument()
    expect(screen.getByText(/共 2 题，总分 10 分/)).toBeInTheDocument()
  })

  it('publishes after confirmation and switches to read-only mode', async () => {
    const actor = userEvent.setup()
    getExamMock.mockResolvedValue(baseExam)
    publishExamMock.mockResolvedValue(publishedExam)
    renderEditor()

    await screen.findByRole('heading', { name: 'M4 期中考试' })
    await actor.click(screen.getByRole('button', { name: '发布考试' }))
    const dialog = await screen.findByRole('dialog', { name: '发布考试' })
    await actor.click(within(dialog).getByRole('button', { name: '确认发布' }))

    expect(publishExamMock).toHaveBeenCalledWith(1)
    expect(await screen.findByText('考试已发布')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: '查看统计' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '发布考试' })).not.toBeInTheDocument()
  })

  it('withdraws a published exam after confirmation', async () => {
    const actor = userEvent.setup()
    getExamMock.mockResolvedValue(publishedExam)
    withdrawExamMock.mockResolvedValue(withdrawnExam)
    renderEditor()

    await screen.findByRole('heading', { name: 'M4 期中考试' })
    await actor.click(screen.getByRole('button', { name: '撤回考试' }))
    const dialog = await screen.findByRole('dialog', { name: '撤回考试' })
    await actor.click(within(dialog).getByRole('button', { name: '确认撤回' }))

    expect(withdrawExamMock).toHaveBeenCalledWith(1)
    expect(await screen.findByText('考试已撤回，学生端不再显示')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: '重新发布' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '撤回考试' })).not.toBeInTheDocument()
  })

  it('saves edited metadata before opening the publish confirmation', async () => {
    const actor = userEvent.setup()
    const editedTitle = '发布前更新的标题'
    getExamMock.mockResolvedValue(baseExam)
    updateExamMock.mockResolvedValue({ ...baseExam, title: editedTitle })
    publishExamMock.mockResolvedValue({ ...publishedExam, title: editedTitle })
    renderEditor()

    const titleInput = await screen.findByLabelText('考试标题')
    await actor.clear(titleInput)
    await actor.type(titleInput, editedTitle)
    await actor.click(screen.getByRole('button', { name: '发布考试' }))

    expect(updateExamMock).toHaveBeenCalledWith(1, {
      title: editedTitle,
      description: '闭卷考试说明',
      durationMinutes: 90,
      startAt: new Date(baseExam.startAt).toISOString(),
      endAt: new Date(baseExam.endAt).toISOString(),
      passScore: 60,
    })
    const dialog = await screen.findByRole('dialog', { name: '发布考试' })
    await actor.click(within(dialog).getByRole('button', { name: '确认发布' }))
    expect(publishExamMock).toHaveBeenCalledWith(1)
  })

  it('saves exam metadata', async () => {
    const actor = userEvent.setup()
    getExamMock.mockResolvedValue(baseExam)
    updateExamMock.mockResolvedValue(updatedDraftExam)
    renderEditor()

    const titleInput = await screen.findByLabelText('考试标题')
    await actor.clear(titleInput)
    await actor.type(titleInput, '更新后的考试')
    await actor.click(screen.getByRole('button', { name: '保存考试信息' }))

    expect(updateExamMock).toHaveBeenCalledWith(1, {
      title: '更新后的考试',
      description: '闭卷考试说明',
      durationMinutes: 90,
      startAt: new Date(baseExam.startAt).toISOString(),
      endAt: new Date(baseExam.endAt).toISOString(),
      passScore: 60,
    })
    expect(await screen.findByRole('heading', { name: '更新后的考试' })).toBeInTheDocument()
    expect(screen.getByText('考试信息已保存')).toBeInTheDocument()
  })

  it('saves a new score for a paper question', async () => {
    const actor = userEvent.setup()
    getExamMock.mockResolvedValueOnce(baseExam).mockResolvedValueOnce(updatedScoreExam)
    updateExamQuestionScoreMock.mockResolvedValue({ ...firstQuestion, score: 7.5 })
    renderEditor()

    const scoreInput = await screen.findByLabelText('第 1 题分值')
    await actor.clear(scoreInput)
    await actor.type(scoreInput, '7.5')
    await actor.click(screen.getByRole('button', { name: '保存第 1 题分值' }))

    expect(updateExamQuestionScoreMock).toHaveBeenCalledWith(1, 11, 7.5)
    expect(await screen.findByText(/共 1 题，总分 7.5 分/)).toBeInTheDocument()
  })
})
