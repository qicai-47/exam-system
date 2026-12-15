import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { listStudentExams, startAttempt } from '../../api/attempts'
import type { StudentExam } from '../../api/types'
import { Modal } from '../../components/Modal'
import { errorMessage } from '../../ui/errors'
import {
  ATTEMPT_STATUS_LABELS,
  EXAM_PHASE_LABELS,
  SUBMIT_REASON_LABELS,
  formatDateTime,
} from '../../ui/labels'

const PAGE_SIZE = 20

export function StudentExamsPage() {
  const navigate = useNavigate()
  const [exams, setExams] = useState<StudentExam[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [startingExam, setStartingExam] = useState<StudentExam | null>(null)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function loadExams() {
      setLoading(true)
      setError(null)
      try {
        const response = await listStudentExams({ page, size: PAGE_SIZE })
        if (cancelled) return
        setExams(response.items)
        setTotal(response.total)
      } catch (loadError) {
        if (!cancelled) {
          setError(errorMessage(loadError))
        }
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
  }, [page, reloadKey])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  function openStart(exam: StudentExam) {
    setStartingExam(exam)
    setStartError(null)
  }

  function closeStart() {
    if (starting) {
      return
    }
    setStartingExam(null)
    setStartError(null)
  }

  async function handleStart() {
    if (!startingExam) {
      return
    }
    setStarting(true)
    setStartError(null)
    try {
      const response = await startAttempt(startingExam.id)
      navigate(`/student/attempts/${response.attemptId}`)
    } catch (startFailure) {
      setStartError(errorMessage(startFailure))
    } finally {
      setStarting(false)
    }
  }

  function attemptSummary(exam: StudentExam) {
    const attempt = exam.myAttempt
    if (!attempt) {
      return <span className="muted">—</span>
    }
    if (attempt.status === 'SUBMITTED') {
      const reason = attempt.submitReason ? `（${SUBMIT_REASON_LABELS[attempt.submitReason]}）` : ''
      const score =
        attempt.score !== null && attempt.score !== undefined
          ? `，得分 ${attempt.score} / ${attempt.maxScore ?? '—'}`
          : ''
      return `已提交${reason}${score}`
    }
    return `${ATTEMPT_STATUS_LABELS[attempt.status]}，截止 ${formatDateTime(attempt.deadlineAt)}`
  }

  function attemptAction(exam: StudentExam) {
    if (exam.myAttempt?.status === 'SUBMITTED') {
      return (
        <Link
          className="button table-action-button"
          to={`/student/attempts/${exam.myAttempt.id}/result`}
          aria-label={`查看成绩：${exam.title}`}
        >
          查看成绩
        </Link>
      )
    }
    if (exam.phase === 'ONGOING') {
      if (!exam.myAttempt) {
        return (
          <button
            className="button table-action-button"
            type="button"
            aria-label={`开始作答：${exam.title}`}
            onClick={() => openStart(exam)}
          >
            开始作答
          </button>
        )
      }
      if (exam.myAttempt.status === 'IN_PROGRESS') {
        return (
          <Link
            className="button table-action-button"
            to={`/student/attempts/${exam.myAttempt.id}`}
            aria-label={`继续作答：${exam.title}`}
          >
            继续作答
          </Link>
        )
      }
      return null
    }
    if (exam.phase === 'SCHEDULED') {
      return <span className="muted">未开始</span>
    }
    if (exam.phase === 'ENDED') {
      if (exam.myAttempt) {
        return (
          <Link
            className="button table-action-button"
            to={`/student/attempts/${exam.myAttempt.id}/result`}
            aria-label={`查看成绩：${exam.title}`}
          >
            查看成绩
          </Link>
        )
      }
      return <span className="muted">已结束</span>
    }
    return null
  }

  return (
    <section className="page-section">
      <div className="page-header">
        <div>
          <p className="eyebrow">学生 · 考试</p>
          <h1>我的考试</h1>
          <p className="muted">所有已发布考试都会出现在这里；每场考试只有一次作答机会。</p>
        </div>
        <div className="page-actions">
          <button
            className="button button-secondary"
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            刷新
          </button>
        </div>
      </div>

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
          <div className="empty-state">暂无已发布的考试。</div>
        )}

        {!loading && !error && exams.length > 0 && (
          <>
            <div className="table-scroll">
              <table className="data-table" aria-label="我的考试">
                <thead>
                  <tr>
                    <th>考试</th>
                    <th>状态</th>
                    <th>考试时间</th>
                    <th>时长</th>
                    <th>题目 / 总分</th>
                    <th>我的作答</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {exams.map((exam) => (
                    <tr key={exam.id}>
                      <td className="exam-title-cell">
                        <span className="exam-list-title">{exam.title}</span>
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
                      <td className="student-attempt-cell">{attemptSummary(exam)}</td>
                      <td className="table-actions">{attemptAction(exam)}</td>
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

      {startingExam && (
        <Modal title="开始作答" onClose={closeStart}>
          <p>确定要开始《{startingExam.title}》吗？</p>
          <ul className="start-notice">
            <li>每场考试只有一次作答机会。</li>
            <li>开始后计时不会暂停，刷新或离开页面也会继续计时。</li>
            <li>最晚交卷时间 = min（开始时间 + 考试时长，考试结束时间）。</li>
          </ul>
          {startError && (
            <div className="alert-error" role="alert">
              {startError}
            </div>
          )}
          <div className="modal-actions">
            <button
              className="button button-secondary"
              type="button"
              onClick={closeStart}
              disabled={starting}
            >
              取消
            </button>
            <button
              className="button"
              type="button"
              onClick={() => {
                void handleStart()
              }}
              disabled={starting}
            >
              {starting ? '开始中…' : '确认开始'}
            </button>
          </div>
        </Modal>
      )}
    </section>
  )
}
