import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { deleteQuestion, listQuestions } from '../../api/questions'
import type { Question, QuestionType } from '../../api/types'
import { Modal } from '../../components/Modal'
import { errorMessage } from '../../ui/errors'
import { formatDateTime, QUESTION_TYPE_LABELS, QUESTION_TYPE_OPTIONS } from '../../ui/labels'

const PAGE_SIZE = 20

interface Filters {
  keyword: string
  type: '' | QuestionType
}

const EMPTY_FILTERS: Filters = { keyword: '', type: '' }

function correctAnswerLabel(question: Question): string {
  const correct = question.options.filter((option) => option.isCorrect)
  if (correct.length === 0) {
    return '—'
  }
  if (question.type === 'TRUE_FALSE') {
    return correct.map((option) => option.content).join('、')
  }
  return correct.map((option) => option.optionKey).join('、')
}

export function QuestionBankPage() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [appliedFilters, setAppliedFilters] = useState<Filters>(EMPTY_FILTERS)
  const [page, setPage] = useState(0)
  const [questions, setQuestions] = useState<Question[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [deleting, setDeleting] = useState<Question | null>(null)

  useEffect(() => {
    let cancelled = false
    async function loadQuestions() {
      setLoading(true)
      setError(null)
      try {
        const response = await listQuestions({
          page,
          size: PAGE_SIZE,
          keyword: appliedFilters.keyword,
          type: appliedFilters.type || undefined,
        })
        if (cancelled) return
        setQuestions(response.items)
        setTotal(response.total)
      } catch (loadError) {
        if (cancelled) return
        setError(errorMessage(loadError))
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    void loadQuestions()
    return () => {
      cancelled = true
    }
  }, [page, appliedFilters, reloadKey])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPage(0)
    setAppliedFilters({ ...filters })
    setReloadKey((value) => value + 1)
    setNotice(null)
  }

  function handleResetFilters() {
    setFilters(EMPTY_FILTERS)
    setAppliedFilters(EMPTY_FILTERS)
    setPage(0)
    setReloadKey((value) => value + 1)
    setNotice(null)
  }

  function handleDeleted() {
    setDeleting(null)
    setNotice('已删除题目')
    setReloadKey((value) => value + 1)
  }

  return (
    <section className="page-section">
      <div className="page-header">
        <div>
          <p className="eyebrow">教师 · 题库</p>
          <h1>题库</h1>
          <p className="muted">
            题目加入试卷时会被复制成快照；之后修改题库不会影响已经组好的试卷。
          </p>
        </div>
        <Link className="button" to="/teacher/questions/new">
          新建题目
        </Link>
      </div>

      <form className="toolbar" onSubmit={handleSearch}>
        <div className="form-field">
          <label htmlFor="question-filter-keyword">搜索题干</label>
          <input
            id="question-filter-keyword"
            placeholder="输入题干关键字"
            value={filters.keyword}
            onChange={(event) => setFilters((previous) => ({ ...previous, keyword: event.target.value }))}
          />
        </div>
        <div className="form-field">
          <label htmlFor="question-filter-type">题型筛选</label>
          <select
            id="question-filter-type"
            value={filters.type}
            onChange={(event) =>
              setFilters((previous) => ({ ...previous, type: event.target.value as Filters['type'] }))
            }
          >
            <option value="">全部题型</option>
            {QUESTION_TYPE_OPTIONS.map((type) => (
              <option key={type} value={type}>
                {QUESTION_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>
        <div className="toolbar-actions">
          <button className="button" type="submit">
            查询
          </button>
          <button className="button button-secondary" type="button" onClick={handleResetFilters}>
            重置
          </button>
        </div>
      </form>

      {notice && (
        <div className="alert-success" role="status">
          {notice}
        </div>
      )}

      <div className="table-card">
        {loading && <div className="loading">正在加载题目…</div>}

        {!loading && error && (
          <div className="alert-error" role="alert">
            {error}
            <button
              className="text-button"
              type="button"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              重试
            </button>
          </div>
        )}

        {!loading && !error && questions.length === 0 && (
          <div className="empty-state">
            还没有题目。
            <Link to="/teacher/questions/new">新建第一道题</Link>
          </div>
        )}

        {!loading && !error && questions.length > 0 && (
          <>
            <div className="table-scroll">
              <table className="data-table" aria-label="题目列表">
                <thead>
                  <tr>
                    <th>题型</th>
                    <th>题干</th>
                    <th>正确答案</th>
                    <th>更新时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {questions.map((question) => (
                    <tr key={question.id}>
                      <td>
                        <span className={`badge badge-type-${question.type.toLowerCase()}`}>
                          {QUESTION_TYPE_LABELS[question.type]}
                        </span>
                      </td>
                      <td className="question-stem-cell">
                        <Link
                          className="stem-link"
                          to={`/teacher/questions/${question.id}/edit`}
                          title={question.stem}
                        >
                          {question.stem}
                        </Link>
                      </td>
                      <td>{correctAnswerLabel(question)}</td>
                      <td>{formatDateTime(question.updatedAt)}</td>
                      <td className="table-actions">
                        <Link
                          className="text-button"
                          to={`/teacher/questions/${question.id}/edit`}
                          aria-label={`编辑题目 ${question.id}`}
                        >
                          编辑
                        </Link>
                        <button
                          className="text-button"
                          type="button"
                          aria-label={`删除题目 ${question.id}`}
                          onClick={() => setDeleting(question)}
                        >
                          删除
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span className="muted">共 {total} 道题</span>
              <div className="pagination">
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={loading || page === 0}
                  onClick={() => setPage((value) => Math.max(0, value - 1))}
                >
                  上一页
                </button>
                <span className="muted">
                  第 {page + 1} / {totalPages} 页
                </span>
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={loading || page + 1 >= totalPages}
                  onClick={() => setPage((value) => value + 1)}
                >
                  下一页
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {deleting && (
        <DeleteQuestionModal
          question={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={handleDeleted}
        />
      )}
    </section>
  )
}

function DeleteQuestionModal({
  question,
  onClose,
  onDeleted,
}: {
  question: Question
  onClose: () => void
  onDeleted: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleDelete() {
    setSaving(true)
    setError(null)
    try {
      await deleteQuestion(question.id)
      onDeleted()
    } catch (deleteError) {
      setError(errorMessage(deleteError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="删除题目" onClose={onClose}>
      <p>确定要删除这道题吗？删除后无法恢复。</p>
      <blockquote className="delete-question-stem">{question.stem}</blockquote>
      {error && (
        <div className="alert-error" role="alert">
          {error}
        </div>
      )}
      <div className="modal-actions">
        <button className="button button-secondary" type="button" onClick={onClose} disabled={saving}>
          取消
        </button>
        <button className="button button-danger" type="button" onClick={handleDelete} disabled={saving}>
          {saving ? '删除中…' : '确认删除'}
        </button>
      </div>
    </Modal>
  )
}
