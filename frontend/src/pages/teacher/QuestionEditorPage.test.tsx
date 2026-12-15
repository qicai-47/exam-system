import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { createQuestion, getQuestion, updateQuestion } from '../../api/questions'
import type { Question } from '../../api/types'
import { QuestionEditorPage } from './QuestionEditorPage'

vi.mock('../../api/questions')

const createQuestionMock = vi.mocked(createQuestion)
const getQuestionMock = vi.mocked(getQuestion)
const updateQuestionMock = vi.mocked(updateQuestion)

const existingQuestion: Question = {
  id: 7,
  type: 'MULTIPLE_CHOICE',
  stem: '旧题干',
  explanation: '旧解析',
  options: [
    { id: 71, optionKey: 'A', content: '甲', isCorrect: true, order: 1 },
    { id: 72, optionKey: 'B', content: '乙', isCorrect: false, order: 2 },
    { id: 73, optionKey: 'C', content: '丙', isCorrect: true, order: 3 },
  ],
  createdAt: '2026-12-15T10:00:00Z',
  updatedAt: '2026-12-15T10:00:00Z',
}

function renderEditor(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/teacher/questions" element={<div>question list page</div>} />
        <Route path="/teacher/questions/new" element={<QuestionEditorPage />} />
        <Route path="/teacher/questions/:questionId/edit" element={<QuestionEditorPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('QuestionEditorPage', () => {
  beforeEach(() => {
    createQuestionMock.mockReset()
    getQuestionMock.mockReset()
    updateQuestionMock.mockReset()
  })

  it('creates a single-choice question', async () => {
    const actor = userEvent.setup()
    createQuestionMock.mockResolvedValue({ ...existingQuestion, id: 8, type: 'SINGLE_CHOICE' })
    renderEditor('/teacher/questions/new')

    await actor.type(screen.getByLabelText('题干'), '1 + 1 = ?')
    await actor.type(screen.getByLabelText('解析（可选）'), '基础运算')
    await actor.type(screen.getByLabelText('选项 A 内容'), '1')
    await actor.type(screen.getByLabelText('选项 B 内容'), '2')
    await actor.click(screen.getByLabelText('标记 B 为正确答案'))
    await actor.click(screen.getByRole('button', { name: '创建题目' }))

    expect(createQuestionMock).toHaveBeenCalledWith({
      type: 'SINGLE_CHOICE',
      stem: '1 + 1 = ?',
      explanation: '基础运算',
      options: [
        { content: '1', isCorrect: false },
        { content: '2', isCorrect: true },
      ],
    })
    expect(await screen.findByText('question list page')).toBeInTheDocument()
  })

  it('uses fixed options when the type switches to true/false', async () => {
    const actor = userEvent.setup()
    createQuestionMock.mockResolvedValue({ ...existingQuestion, id: 9, type: 'TRUE_FALSE' })
    renderEditor('/teacher/questions/new')

    await actor.selectOptions(screen.getByLabelText('题型'), 'TRUE_FALSE')
    const optionA = screen.getByLabelText('选项 A 内容')
    const optionB = screen.getByLabelText('选项 B 内容')
    expect(optionA).toHaveValue('正确')
    expect(optionA).toBeDisabled()
    expect(optionB).toHaveValue('错误')

    await actor.type(screen.getByLabelText('题干'), '地球是圆的。')
    await actor.click(screen.getByLabelText('标记 B 为正确答案'))
    await actor.click(screen.getByRole('button', { name: '创建题目' }))

    expect(createQuestionMock).toHaveBeenCalledWith({
      type: 'TRUE_FALSE',
      stem: '地球是圆的。',
      explanation: null,
      options: [
        { content: '正确', isCorrect: false },
        { content: '错误', isCorrect: true },
      ],
    })
  })

  it('loads an existing question and saves changes', async () => {
    const actor = userEvent.setup()
    getQuestionMock.mockResolvedValue(existingQuestion)
    updateQuestionMock.mockResolvedValue({ ...existingQuestion, stem: '新题干' })
    renderEditor('/teacher/questions/7/edit')

    const stemInput = await screen.findByLabelText('题干')
    expect(getQuestionMock).toHaveBeenCalledWith(7)
    expect(stemInput).toHaveValue('旧题干')
    expect(screen.getByLabelText('选项 A 内容')).toHaveValue('甲')
    expect(screen.getByLabelText('标记 C 为正确答案')).toBeChecked()

    await actor.clear(stemInput)
    await actor.type(stemInput, '新题干')
    await actor.click(screen.getByRole('button', { name: '保存修改' }))

    expect(updateQuestionMock).toHaveBeenCalledWith(7, {
      type: 'MULTIPLE_CHOICE',
      stem: '新题干',
      explanation: '旧解析',
      options: [
        { content: '甲', isCorrect: true },
        { content: '乙', isCorrect: false },
        { content: '丙', isCorrect: true },
      ],
    })
    expect(await screen.findByText('question list page')).toBeInTheDocument()
  })

  it('shows server validation errors and stays on the editor', async () => {
    const actor = userEvent.setup()
    createQuestionMock.mockRejectedValue(
      new ApiError('请求参数校验失败', 400, 'VALIDATION_FAILED', [
        { field: 'options', message: '单选题必须恰好有 1 个正确项' },
      ]),
    )
    renderEditor('/teacher/questions/new')

    await actor.type(screen.getByLabelText('题干'), '没有正确项')
    await actor.type(screen.getByLabelText('选项 A 内容'), 'A')
    await actor.type(screen.getByLabelText('选项 B 内容'), 'B')
    await actor.click(screen.getByRole('button', { name: '创建题目' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('单选题必须恰好有 1 个正确项')
    expect(screen.getByRole('heading', { name: '新建题目' })).toBeInTheDocument()
  })
})
