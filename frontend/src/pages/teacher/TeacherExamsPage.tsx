import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { deleteExam, listExams } from '../../api/exams'
import { getTeacherOverview } from '../../api/teacher'
import type { ExamStatus, ExamSummary } from '../../api/types'
import { Modal } from '../../components/Modal'
import { errorMessage } from '../../ui/errors'
import {
  EXAM_PHASE_LABELS,
  EXAM_STATUS_LABELS,
  EXAM_STATUS_OPTIONS,
  formatDateTime,
} from '../../ui/labels'
import { ExamStatusModal, type ExamStatusAction } from './ExamStatusModal'

const PAGE_SIZE = 20

interface Filters {
  keyword: string
  status: '' | ExamStatus
}

const EMPTY_FILTERS: Filters = { keyword: '', status: '' }

export function TeacherExamsPage() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [appliedFilters, setAppliedFilters] = useState<Filters>(EMPTY_FILTERS)
  const [page, setPage] = useState(0)
  const [exams, setExams] = useState<ExamSummary[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [deleting, setDeleting] = useState<ExamSummary | null>(null)
  const [studentCount, setStudentCount] = useState<number | null>(null)
  const [statusAction, setStatusAction] = useState<{
    exam: ExamSummary
    action: ExamStatusAction
  } | null>(null)

  useEffect(() => {
    let cancelled = false
    async function loadExams() {
      setLoading(true)
      setError(null)
      try {
        const [response, overview] = await Promise.all([
          listExams({
            page,
            size: PAGE_SIZE,
            keyword: appliedFilters.keyword,
            status: appliedFilters.status || undefined,
          }),
          getTeacherOverview(),
        ])
        if (cancelled) return
        setExams(response.items)
        setTotal(response.total)
        setStudentCount(overview.studentCount)
      } catch (loadError) {
        if (cancelled) return
        setError(errorMessage(loadError))
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    void loadExams()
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
    setNotice('已删除考试')
    setReloadKey((value) => value + 1)
  }

  function handleStatusDone(action: ExamStatusAction, exam: ExamSummary) {
    setStatusAction(null)
    setNotice(action === 'withdraw' ? `已撤回考试 ${exam.title}` : `已重新发布考试 ${exam.title}`)
    setReloadKey((value) => value + 1)
  }

  return (
    <section className="page-section">
      <div className="page-header">
        <div>
          <p className="eyebrow">教师 · 考试</p>
          <h1>考试</h1>
          <p className="muted">
            创建草稿、从题库组卷、设置分值并发布；发布后试卷内容不可修改，但可以撤回。
          </p>
        </div>
        <Link className="button" to="/teacher/exams/new">
          新建考试
        </Link>
      </div>

      <section className="stats-overview" aria-label="教学概览">
        <div className="stat-card">
          <span className="stat-label">在册学生</span>
          <strong className="stat-value">{studentCount ?? '—'}</strong>
          <span className="muted">已启用的学生账号</span>
        </div>
      </section>

      <form className="toolbar" onSubmit={handleSearch}>
        <div className="form-field">
          <label htmlFor="exam-filter-keyword">搜索考试标题</label>
          <input
            id="exam-filter-keyword"
            placeholder="输入考试标题关键字"
            value={filters.keyword}
            onChange={(event) => setFilters((previous) => ({ ...previous, keyword: event.target.value }))}
          />
        </div>
        <div className="form-field">
          <label htmlFor="exam-filter-status">状态筛选</label>
          <select
            id="exam-filter-status"
            value={filters.status}
            onChange={(event) =>
              setFilters((previous) => ({ ...previous, status: event.target.value as Filters['status'] }))
            }
          >
            <option value="">全部状态</option>
            {EXAM_STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {EXAM_STATUS_LABELS[status]}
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
        {loading && <div className="loading">正在加载考试…</div>}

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

        {!loading && !error && exams.length === 0 && (
          <div className="empty-state">
            还没有考试。
            <Link to="/teacher/exams/new">新建第一场考试</Link>
          </div>
        )}

        {!loading && !error && exams.length > 0 && (
          <>
            <div className="table-scroll">
              <table className="data-table" aria-label="考试列表">
                <thead>
                  <tr>
                    <th>标题</th>
                    <th>状态</th>
                    <th>考试时间</th>
                    <th>时长</th>
                    <th>题目 / 总分</th>
                    <th>及格分</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {exams.map((exam) => (
                    <tr key={exam.id}>
                      <td className="exam-title-cell">
                        <Link
                          className="stem-link"
                          to={`/teacher/exams/${exam.id}`}
                          title={exam.title}
                        >
                          {exam.title}
                        </Link>
                      </td>
                      <td>
                        <span className={`badge badge-phase-${exam.phase.toLowerCase()}`}>
                          {EXAM_PHASE_LABELS[exam.phase]}
                        </span>
                      </td>
                      <td className="exam-time-cell">
                        <span>{formatDateTime(exam.startAt)}</span>
                        <span className="muted">至 {formatDateTime(exam.endAt)}</span>
                      </td>
                      <td>{exam.durationMinutes} 分钟</td>
                      <td>
                        {exam.questionCount} 题 / {exam.totalScore} 分
                      </td>
                      <td>{exam.passScore == null ? '未设置' : `${exam.passScore} 分`}</td>
                      <td className="table-actions">
                        <Link
                          className="text-button"
                          to={`/teacher/exams/${exam.id}`}
                          aria-label={`打开考试 ${exam.id}`}
                        >
                          {exam.status === 'DRAFT' ? '编辑' : '查看'}
                        </Link>
                        {(exam.status === 'PUBLISHED' || exam.status === 'WITHDRAWN') && (
                          <Link
                            className="text-button"
                            to={`/teacher/exams/${exam.id}/stats`}
                            aria-label={`查看统计 ${exam.id}`}
                          >
                            统计
                          </Link>
                        )}
                        {exam.status === 'PUBLISHED' && (
                          <button
                            className="text-button"
                            type="button"
                            aria-label={`撤回考试 ${exam.id}`}
                            onClick={() => setStatusAction({ exam, action: 'withdraw' })}
                          >
                            撤回
                          </button>
                        )}
                        {exam.status === 'WITHDRAWN' && (
                          <button
                            className="text-button"
                            type="button"
                            aria-label={`重新发布考试 ${exam.id}`}
                            onClick={() => setStatusAction({ exam, action: 'republish' })}
                          >
                            重新发布
                          </button>
                        )}
                        {exam.status === 'DRAFT' && (
                          <button
                            className="text-button"
                            type="button"
                            aria-label={`删除考试 ${exam.id}`}
                            onClick={() => setDeleting(exam)}
                          >
                            删除
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span className="muted">共 {total} 场考试</span>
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
        <DeleteExamModal
          exam={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={handleDeleted}
        />
      )}
      {statusAction && (
        <ExamStatusModal
          examId={statusAction.exam.id}
          examTitle={statusAction.exam.title}
          endAt={statusAction.exam.endAt}
          action={statusAction.action}
          onClose={() => setStatusAction(null)}
          onDone={() => handleStatusDone(statusAction.action, statusAction.exam)}
        />
      )}
    </section>
  )
}

function DeleteExamModal({
  exam,
  onClose,
  onDeleted,
}: {
  exam: ExamSummary
  onClose: () => void
  onDeleted: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleDelete() {
    setSaving(true)
    setError(null)
    try {
      await deleteExam(exam.id)
      onDeleted()
    } catch (deleteError) {
      setError(errorMessage(deleteError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="删除考试" onClose={onClose}>
      <p>确定要删除这场考试吗？草稿试卷和题目快照会一并删除，且无法恢复。</p>
      <blockquote className="delete-question-stem">{exam.title}</blockquote>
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
