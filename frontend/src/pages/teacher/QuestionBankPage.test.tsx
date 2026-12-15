import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteQuestion, listQuestions } from '../../api/questions'
import type { Question } from '../../api/types'
import { QuestionBankPage } from './QuestionBankPage'

vi.mock('../../api/questions')

const listQuestionsMock = vi.mocked(listQuestions)
const deleteQuestionMock = vi.mocked(deleteQuestion)

const singleQuestion: Question = {
  id: 1,
  type: 'SINGLE_CHOICE',
  stem: '1 + 1 = ?',
  explanation: '基础运算',
  options: [
    { id: 11, optionKey: 'A', content: '1', isCorrect: false, order: 1 },
    { id: 12, optionKey: 'B', content: '2', isCorrect: true, order: 2 },
  ],
  createdAt: '2026-12-15T10:00:00Z',
  updatedAt: '2026-12-15T10:00:00Z',
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/teacher/questions']}>
      <Routes>
        <Route path="/teacher/questions" element={<QuestionBankPage />} />
        <Route path="/teacher/questions/new" element={<div>new question page</div>} />
        <Route path="/teacher/questions/:questionId/edit" element={<div>edit question page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('QuestionBankPage', () => {
  beforeEach(() => {
    listQuestionsMock.mockReset()
    deleteQuestionMock.mockReset()
    listQuestionsMock.mockResolvedValue({ items: [], page: 0, size: 20, total: 0 })
  })

  it('loads and displays the teacher question bank', async () => {
    listQuestionsMock.mockResolvedValue({ items: [singleQuestion], page: 0, size: 20, total: 1 })
    renderPage()

    const table = await screen.findByRole('table', { name: '题目列表' })
    expect(within(table).getByText('1 + 1 = ?')).toBeInTheDocument()
    expect(within(table).getByText('单选题')).toBeInTheDocument()
    expect(within(table).getByText('B')).toBeInTheDocument()
    expect(listQuestionsMock).toHaveBeenCalledWith(
      expect.objectContaining({ page: 0, size: 20, keyword: '', type: undefined }),
    )
  })

  it('queries with the selected keyword and type', async () => {
    const actor = userEvent.setup()
    renderPage()
    await waitFor(() => expect(listQuestionsMock).toHaveBeenCalledTimes(1))

    await actor.type(screen.getByLabelText('搜索题干'), '代数')
    await actor.selectOptions(screen.getByLabelText('题型筛选'), 'MULTIPLE_CHOICE')
    await actor.click(screen.getByRole('button', { name: '查询' }))

    await waitFor(() =>
      expect(listQuestionsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 0,
          size: 20,
          keyword: '代数',
          type: 'MULTIPLE_CHOICE',
        }),
      ),
    )
  })

  it('deletes a question after confirmation and reloads the list', async () => {
    const actor = userEvent.setup()
    listQuestionsMock.mockResolvedValue({ items: [singleQuestion], page: 0, size: 20, total: 1 })
    deleteQuestionMock.mockResolvedValue(undefined)
    renderPage()
    await screen.findByText('1 + 1 = ?')

    await actor.click(screen.getByRole('button', { name: '删除题目 1' }))
    const dialog = await screen.findByRole('dialog', { name: '删除题目' })
    await actor.click(within(dialog).getByRole('button', { name: '确认删除' }))

    expect(deleteQuestionMock).toHaveBeenCalledWith(1)
    expect(await screen.findByText('已删除题目')).toBeInTheDocument()
    await waitFor(() => expect(listQuestionsMock).toHaveBeenCalledTimes(2))
  })
})
