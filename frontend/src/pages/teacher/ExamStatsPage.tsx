import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getExam, getExamStats, listExamAttempts } from '../../api/exams'
import type { ExamDetail, ExamStats, TeacherAttempt } from '../../api/types'
import { FullPageLoading } from '../../components/FullPageLoading'
import { errorMessage } from '../../ui/errors'
import {
  ATTEMPT_STATUS_LABELS,
  SUBMIT_REASON_LABELS,
  formatDateTime,
} from '../../ui/labels'

const PAGE_SIZE = 20

function formatScore(value: number | null): string {
  return value === null ? '—' : String(value)
}

function formatPercent(value: number | null): string {
  return value === null ? '—' : `${(value * 100).toFixed(1)}%`
}

export function ExamStatsPage() {
  const { examId } = useParams<{ examId: string }>()
  const numericExamId = Number(examId)
  const invalidId = examId === undefined || !Number.isInteger(numericExamId) || numericExamId <= 0
  const [exam, setExam] = useState<ExamDetail | null>(null)
  const [stats, setStats] = useState<ExamStats | null>(null)
  const [attempts, setAttempts] = useState<TeacherAttempt[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(!invalidId)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (invalidId) {
      return
    }
    let cancelled = false
    async function loadStats() {
      setLoading(true)
      setError(null)
      try {
        const [loadedExam, loadedStats, attemptsPage] = await Promise.all([
          getExam(numericExamId),
          getExamStats(numericExamId),
          listExamAttempts(numericExamId, { page, size: PAGE_SIZE }),
        ])
        if (cancelled) return
        setExam(loadedExam)
        setStats(loadedStats)
        setAttempts(attemptsPage.items)
        setTotal(attemptsPage.total)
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
    void loadStats()
    return () => {
      cancelled = true
    }
  }, [numericExamId, invalidId, page, reloadKey])

  if (loading && !stats) {
    return <FullPageLoading label="正在加载统计…" />
  }

  const displayError = invalidId ? '考试不存在' : error

  if (displayError) {
    return (
      <section className="page-section">
        <div className="page-header">
          <div>
            <p className="eyebrow">教师 · 统计</p>
            <h1>考试统计</h1>
          </div>
          <Link className="button button-secondary" to="/teacher/exams">
            返回考试列表
          </Link>
        </div>
        <div className="alert-error" role="alert">
          {displayError}
          <button
            className="text-button"
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            重试
          </button>
        </div>
      </section>
    )
  }

  if (!stats) {
    return null
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const maxDistributionCount = Math.max(
    ...stats.distribution.map((bucket) => bucket.count),
    1,
  )

  return (
    <section className="page-section">
      <div className="page-header">
        <div>
          <p className="eyebrow">教师 · 统计</p>
          <h1>{exam?.title ?? '考试统计'}</h1>
          <p className="muted">已提交作答会自动计入统计；过期的进行中作答会先按超时结算。</p>
        </div>
        <div className="page-actions">
          <button
            className="button button-secondary"
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            刷新
          </button>
          <Link className="button button-secondary" to="/teacher/exams">
            返回考试列表
          </Link>
        </div>
      </div>

      {loading && <div className="loading">正在刷新统计…</div>}

      <section className="stats-overview" aria-label="统计概览">
        <div className="stat-card">
          <span className="stat-label">作答数</span>
          <strong className="stat-value">{stats.attemptCount}</strong>
          <span className="muted">
            已提交 {stats.submittedCount} · 进行中 {stats.inProgressCount}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">平均分</span>
          <strong className="stat-value">{formatScore(stats.averageScore)}</strong>
          <span className="muted">满分 {exam?.totalScore ?? '—'}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">最高分</span>
          <strong className="stat-value">{formatScore(stats.highestScore)}</strong>
          <span className="muted">仅已提交作答</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">最低分</span>
          <strong className="stat-value">{formatScore(stats.lowestScore)}</strong>
          <span className="muted">仅已提交作答</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">及格率</span>
          <strong className="stat-value">{formatPercent(stats.passRate)}</strong>
          <span className="muted">
            {stats.passScore === null ? '未设置及格分' : `及格分 ${stats.passScore}`}
          </span>
        </div>
      </section>

      <section className="card stats-section" aria-label="分数段分布">
        <div className="stats-section-head">
          <h2>分数段分布</h2>
          <span className="muted">按 score / maxScore 划分</span>
        </div>
        <div className="stats-bars">
          {stats.distribution.map((bucket) => (
            <div key={bucket.label} className="stats-bar-row">
              <span className="stats-bar-label">{bucket.label}</span>
              <div className="stats-bar-track">
                <div
                  className="stats-bar-fill"
                  style={{ width: `${(bucket.count / maxDistributionCount) * 100}%` }}
                />
              </div>
              <span className="stats-bar-count">{bucket.count}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card stats-section" aria-label="逐题正确率">
        <div className="stats-section-head">
          <h2>逐题正确率</h2>
          <span className="muted">正确率按已提交作答计算</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>题号</th>
                <th>题干</th>
                <th>分值</th>
                <th>作答人数</th>
                <th>正确人数</th>
                <th>正确率</th>
              </tr>
            </thead>
            <tbody>
              {stats.questions.map((question) => (
                <tr key={question.examQuestionId}>
                  <td>{question.order}</td>
                  <td className="stats-stem-cell">{question.stem}</td>
                  <td>{question.score}</td>
                  <td>{question.answeredCount}</td>
                  <td>{question.correctCount}</td>
                  <td>{formatPercent(question.accuracy)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card stats-section" aria-label="作答列表">
        <div className="stats-section-head">
          <h2>作答列表</h2>
          <span className="muted">共 {total} 人</span>
        </div>
        {attempts.length === 0 ? (
          <div className="empty-state">尚无学生开始作答。</div>
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table" aria-label="作答列表">
                <thead>
                  <tr>
                    <th>学生</th>
                    <th>状态</th>
                    <th>得分</th>
                    <th>开始时间</th>
                    <th>截止时间</th>
                    <th>提交时间</th>
                    <th>提交方式</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((attempt) => (
                    <tr key={attempt.attemptId}>
                      <td className="stats-student-cell">
                        <span>{attempt.displayName}</span>
                        <span className="muted">{attempt.username}</span>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            attempt.status === 'SUBMITTED'
                              ? 'badge-success'
                              : 'badge-phase-ongoing'
                          }`}
                        >
                          {ATTEMPT_STATUS_LABELS[attempt.status]}
                        </span>
                      </td>
                      <td>
                        {attempt.score === null ? '—' : `${attempt.score} / ${attempt.maxScore ?? '—'}`}
                      </td>
                      <td>{formatDateTime(attempt.startedAt)}</td>
                      <td>{formatDateTime(attempt.deadlineAt)}</td>
                      <td>{attempt.submittedAt ? formatDateTime(attempt.submittedAt) : '—'}</td>
                      <td>
                        {attempt.submitReason ? SUBMIT_REASON_LABELS[attempt.submitReason] : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span className="muted">
                第 {page + 1} / {totalPages} 页
              </span>
              <div className="pagination">
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={loading || page === 0}
                  onClick={() => setPage((value) => Math.max(0, value - 1))}
                >
                  上一页
                </button>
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
      </section>
    </section>
  )
}
