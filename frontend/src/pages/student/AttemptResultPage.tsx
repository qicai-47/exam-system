import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getAttemptResult } from '../../api/attempts'
import type { AttemptResult } from '../../api/types'
import { FullPageLoading } from '../../components/FullPageLoading'
import { errorMessage } from '../../ui/errors'
import {
  QUESTION_TYPE_LABELS,
  SUBMIT_REASON_LABELS,
  formatDateTime,
} from '../../ui/labels'

export function AttemptResultPage() {
  const { attemptId } = useParams<{ attemptId: string }>()
  const numericAttemptId = Number(attemptId)
  const invalidId =
    attemptId === undefined || !Number.isInteger(numericAttemptId) || numericAttemptId <= 0
  const [result, setResult] = useState<AttemptResult | null>(null)
  const [loading, setLoading] = useState(!invalidId)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (invalidId) {
      return
    }
    let cancelled = false
    async function loadResult() {
      setLoading(true)
      setError(null)
      try {
        const loaded = await getAttemptResult(numericAttemptId)
        if (!cancelled) {
          setResult(loaded)
        }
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
    void loadResult()
    return () => {
      cancelled = true
    }
  }, [numericAttemptId, invalidId, reloadKey])

  if (loading) {
    return <FullPageLoading label="正在加载成绩…" />
  }

  const displayError = invalidId ? '作答不存在' : error

  if (displayError) {
    return (
      <section className="page-section">
        <div className="page-header">
          <div>
            <p className="eyebrow">学生 · 成绩</p>
            <h1>成绩</h1>
          </div>
          <Link className="button button-secondary" to="/student/exams">
            返回我的考试
          </Link>
        </div>
        <div className="alert-error" role="alert">
          {displayError}
        </div>
      </section>
    )
  }

  if (!result) {
    return null
  }

  return (
    <section className="page-section">
      <div className="page-header">
        <div>
          <p className="eyebrow">学生 · 成绩</p>
          <h1>{result.examTitle}</h1>
        </div>
        <div className="page-actions">
          <button
            className="button button-secondary"
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            刷新
          </button>
          <Link className="button button-secondary" to="/student/exams">
            返回我的考试
          </Link>
        </div>
      </div>

      <section className="card result-summary-card" aria-label="成绩概览">
        <div className="result-score-block">
          <p className="eyebrow">本次得分</p>
          <p className="result-score">
            {result.score}
            <span className="result-score-total"> / {result.maxScore}</span>
          </p>
          <div className="result-pass-state">
            {result.passScore !== null && result.passed !== null ? (
              <>
                <span className={`badge ${result.passed ? 'badge-success' : 'badge-danger'}`}>
                  {result.passed ? '及格' : '未及格'}
                </span>
                <span className="muted">及格分 {result.passScore}</span>
              </>
            ) : (
              <span className="muted">未设置及格分</span>
            )}
          </div>
        </div>
        <dl className="exam-summary result-meta">
          <div>
            <dt>提交时间</dt>
            <dd>{formatDateTime(result.submittedAt)}</dd>
          </div>
          <div>
            <dt>提交方式</dt>
            <dd>{SUBMIT_REASON_LABELS[result.submitReason]}</dd>
          </div>
          <div>
            <dt>考试结束</dt>
            <dd>{formatDateTime(result.examEndAt)}</dd>
          </div>
        </dl>
      </section>

      {!result.reviewAvailable ? (
        <section className="card result-review-locked">
          <p className="eyebrow">答案与解析</p>
          <h2>考试尚未结束</h2>
          <p>考试结束时间：{formatDateTime(result.examEndAt)}。</p>
          <p className="muted">考试结束后刷新本页，即可查看逐题作答、正确答案与解析。</p>
        </section>
      ) : (
        <section aria-label="答题回顾">
          <div className="result-review-head">
            <div>
              <p className="eyebrow">答案与解析</p>
              <h2>答题回顾</h2>
            </div>
            <span className="muted">共 {result.review?.length ?? 0} 题</span>
          </div>
          <div className="result-question-list">
            {(result.review ?? []).map((question) => {
              const selected = new Set(question.selectedOptionIds)
              return (
                <article key={question.examQuestionId} className="card result-question">
                  <div className="result-question-head">
                    <h3>第 {question.order} 题</h3>
                    <span className={`badge badge-type-${question.type.toLowerCase()}`}>
                      {QUESTION_TYPE_LABELS[question.type]}
                    </span>
                    <span className="result-question-score">
                      得分 {question.earnedScore} / {question.score}
                    </span>
                    {question.selectedOptionIds.length === 0 && (
                      <span className="badge badge-muted">未作答</span>
                    )}
                  </div>
                  <p className="result-stem">{question.stem}</p>
                  <div className="result-options">
                    {question.options.map((option) => {
                      const isSelected = selected.has(option.id)
                      return (
                        <div
                          key={option.id}
                          className={`result-option${isSelected ? ' result-option-selected' : ''}${
                            option.isCorrect ? ' result-option-correct' : ''
                          }`}
                        >
                          <span className="attempt-option-key">{option.optionKey}</span>
                          <span className="result-option-content">{option.content}</span>
                          <span className="result-option-tags">
                            {isSelected && <span className="result-option-tag">你的选择</span>}
                            {option.isCorrect && (
                              <span className="result-option-tag result-option-tag-correct">
                                正确答案
                              </span>
                            )}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="result-explanation">
                    <strong>解析</strong>
                    <p>{question.explanation ?? '暂无解析'}</p>
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      )}
    </section>
  )
}
