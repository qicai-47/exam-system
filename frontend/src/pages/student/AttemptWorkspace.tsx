import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { saveAttemptAnswer, submitAttempt } from '../../api/attempts'
import type { AttemptQuestion, AttemptState, SubmitAttemptResponse } from '../../api/types'
import { useAutoSave } from '../../attempt/useAutoSave'
import { useAutoSubmitOnExpiry } from '../../attempt/useAutoSubmitOnExpiry'
import { useCountdown } from '../../attempt/useCountdown'
import { Modal } from '../../components/Modal'
import { errorMessage } from '../../ui/errors'
import {
  QUESTION_TYPE_LABELS,
  SUBMIT_REASON_LABELS,
  formatDateTime,
} from '../../ui/labels'

function serverOffsetFrom(serverTime: string): number {
  const serverMs = Date.parse(serverTime)
  return Number.isNaN(serverMs) ? 0 : serverMs - Date.now()
}

function formatRemainingTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':')
}

export function AttemptWorkspace({ initialState }: { initialState: AttemptState }) {
  const [answers, setAnswers] = useState<Record<number, number[]>>(() =>
    Object.fromEntries(
      initialState.answers.map((answer) => [answer.examQuestionId, [...answer.selectedOptionIds]]),
    ),
  )
  const answersRef = useRef(answers)
  const [serverOffsetMs, setServerOffsetMs] = useState(() =>
    serverOffsetFrom(initialState.serverTime),
  )
  const [submitResult, setSubmitResult] = useState<SubmitAttemptResponse | null>(null)
  const [submitError, setSubmitError] = useState<unknown>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false)
  const submittingRef = useRef(false)
  const countdown = useCountdown(initialState.deadlineAt, serverOffsetMs)
  const autoSave = useAutoSave({
    save: (payload) =>
      saveAttemptAnswer(
        initialState.attemptId,
        payload.examQuestionId,
        payload.selectedOptionIds,
      ),
    onSaved: (response) => setServerOffsetMs(serverOffsetFrom(response.serverTime)),
    debounceMs: 500,
  })

  const autoSaveApiError = autoSave.error instanceof ApiError ? autoSave.error : null
  const serverLocked =
    autoSaveApiError?.code === 'EXAM_TIME_UP' ||
    autoSaveApiError?.code === 'ATTEMPT_ALREADY_SUBMITTED'
  const submitApiError = submitError instanceof ApiError ? submitError : null
  const submitLocked = submitApiError?.code === 'ATTEMPT_ALREADY_SUBMITTED'
  const locked = countdown.expired || serverLocked || submitLocked
  const inputsDisabled = locked || submitting
  const lockMessage = submitLocked
    ? errorMessage(submitError)
    : serverLocked
      ? errorMessage(autoSave.error)
      : countdown.expired
        ? '考试时间已到，不能再修改答案。'
        : null
  const saveRetrying =
    autoSave.status === 'error' && (!autoSaveApiError || autoSaveApiError.status >= 500)
  const saveStatusText =
    autoSave.status === 'saving'
      ? '保存中…'
      : autoSave.status === 'error'
        ? '保存失败'
        : '已保存'
  const answeredCount = initialState.questions.filter(
    (question) => (answers[question.examQuestionId]?.length ?? 0) > 0,
  ).length
  const unansweredCount = initialState.questions.length - answeredCount

  async function submitCurrentAnswers() {
    if (submittingRef.current || submitResult) {
      return
    }
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError(null)
    try {
      const snapshot = initialState.questions.map((question) => ({
        examQuestionId: question.examQuestionId,
        selectedOptionIds: answersRef.current[question.examQuestionId] ?? [],
      }))
      const response = await submitAttempt(initialState.attemptId, snapshot)
      setSubmitResult(response)
    } catch (error) {
      setSubmitError(error)
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  useAutoSubmitOnExpiry(!submitResult && (countdown.expired || serverLocked), () => {
    void submitCurrentAnswers()
  })

  function handleOptionChange(question: AttemptQuestion, optionId: number, checked: boolean) {
    if (inputsDisabled) {
      return
    }
    const current = answersRef.current[question.examQuestionId] ?? []
    let next: number[]
    if (question.type === 'MULTIPLE_CHOICE') {
      const selected = new Set(current)
      if (checked) {
        selected.add(optionId)
      } else {
        selected.delete(optionId)
      }
      next = question.options
        .filter((option) => selected.has(option.id))
        .map((option) => option.id)
    } else {
      next = [optionId]
    }
    const nextAnswers = { ...answersRef.current, [question.examQuestionId]: next }
    answersRef.current = nextAnswers
    setAnswers(nextAnswers)
    autoSave.queueAnswer(question.examQuestionId, next)
  }

  if (submitResult) {
    return <AttemptResultPanel examTitle={initialState.examTitle} result={submitResult} />
  }

  return (
    <section className="page-section attempt-page">
      <header className="card attempt-topbar">
        <div className="attempt-title">
          <p className="eyebrow">学生 · 作答</p>
          <h1>{initialState.examTitle}</h1>
        </div>
        <div className="attempt-status">
          <div className="attempt-countdown-group">
            <span className="attempt-countdown" role="timer" aria-label="考试剩余时间">
              {countdown.expired ? '时间到' : `剩余 ${formatRemainingTime(countdown.remainingSeconds)}`}
            </span>
            <span className="muted attempt-deadline">
              截止 {formatDateTime(initialState.deadlineAt)}
            </span>
          </div>
          <span
            className={`save-status${autoSave.status === 'error' ? ' save-status-error' : ''}`}
            role="status"
          >
            {saveStatusText}
          </span>
        </div>
        <div className="attempt-actions">
          <button
            className="button"
            type="button"
            disabled={submitting || locked}
            onClick={() => setSubmitDialogOpen(true)}
          >
            {submitting ? '交卷中…' : '提交'}
          </button>
          <Link className="button button-secondary" to="/student/exams">
            返回我的考试
          </Link>
        </div>
      </header>

      {lockMessage && (
        <div className="alert-error" role="alert">
          {lockMessage}
        </div>
      )}

      {submitError !== null && (
        <div className="alert-error attempt-submit-error" role="alert">
          <span>交卷失败：{errorMessage(submitError)}</span>
          {!submitLocked && (
            <button
              className="text-button"
              type="button"
              onClick={() => {
                void submitCurrentAnswers()
              }}
              disabled={submitting}
            >
              重试交卷
            </button>
          )}
        </div>
      )}

      {!locked && autoSave.status === 'error' && (
        <div className="alert-error attempt-save-error" role="alert">
          <span>
            {saveRetrying
              ? `保存失败，正在自动重试…（${errorMessage(autoSave.error)}）`
              : `保存失败：${errorMessage(autoSave.error)}`}
          </span>
          <button className="text-button" type="button" onClick={autoSave.retryNow}>
            立即重试
          </button>
        </div>
      )}

      <div className="attempt-layout">
        <nav className="card attempt-nav" aria-label="题目导航">
          <h2>题号</h2>
          <div className="attempt-nav-grid">
            {initialState.questions.map((question, index) => {
              const answered = (answers[question.examQuestionId]?.length ?? 0) > 0
              return (
                <a
                  key={question.examQuestionId}
                  className={`attempt-nav-item${answered ? ' attempt-nav-item-answered' : ''}`}
                  href={`#attempt-question-${question.examQuestionId}`}
                  aria-label={`第 ${index + 1} 题，${answered ? '已作答' : '未作答'}`}
                >
                  {index + 1}
                </a>
              )
            })}
          </div>
          <p className="hint">
            已作答 {answeredCount} / {initialState.questions.length}
          </p>
        </nav>

        <div className="attempt-main">
          {initialState.questions.map((question, index) => {
            const selected = answers[question.examQuestionId] ?? []
            const inputType = question.type === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'
            return (
              <article
                key={question.examQuestionId}
                id={`attempt-question-${question.examQuestionId}`}
                className="card attempt-question"
              >
                <div className="attempt-question-head">
                  <h2>第 {index + 1} 题</h2>
                  <span className={`badge badge-type-${question.type.toLowerCase()}`}>
                    {QUESTION_TYPE_LABELS[question.type]}
                  </span>
                  <span className="muted">{question.score} 分</span>
                </div>
                <p className="attempt-stem">{question.stem}</p>
                <div className="attempt-options">
                  {question.options.map((option) => {
                    const checked = selected.includes(option.id)
                    return (
                      <label
                        key={option.id}
                        className={`attempt-option${checked ? ' attempt-option-selected' : ''}`}
                      >
                        <input
                          type={inputType}
                          name={`attempt-question-${question.examQuestionId}`}
                          value={option.id}
                          aria-label={`第 ${index + 1} 题选项 ${option.optionKey} ${option.content}`}
                          checked={checked}
                          disabled={inputsDisabled}
                          onChange={(event) =>
                            handleOptionChange(question, option.id, event.target.checked)
                          }
                        />
                        <span className="attempt-option-key">{option.optionKey}</span>
                        <span className="attempt-option-content">{option.content}</span>
                      </label>
                    )
                  })}
                </div>
              </article>
            )
          })}
        </div>
      </div>

      {submitDialogOpen && (
        <Modal
          title="提交试卷"
          onClose={() => {
            if (!submitting) {
              setSubmitDialogOpen(false)
            }
          }}
        >
          <p>
            {unansweredCount === 0
              ? '所有题目均已作答。'
              : `还有 ${unansweredCount} 题未作答。`}
            提交后不能再修改，确认提交吗？
          </p>
          <div className="modal-actions">
            <button
              className="button button-secondary"
              type="button"
              disabled={submitting}
              onClick={() => setSubmitDialogOpen(false)}
            >
              取消
            </button>
            <button
              className="button"
              type="button"
              disabled={submitting}
              onClick={() => {
                setSubmitDialogOpen(false)
                void submitCurrentAnswers()
              }}
            >
              确认提交
            </button>
          </div>
        </Modal>
      )}
    </section>
  )
}

function AttemptResultPanel({
  examTitle,
  result,
}: {
  examTitle: string
  result: SubmitAttemptResponse
}) {
  return (
    <section className="page-section attempt-page">
      <div className="page-header">
        <div>
          <p className="eyebrow">学生 · 作答</p>
          <h1>{examTitle}</h1>
        </div>
        <Link className="button button-secondary" to="/student/exams">
          返回我的考试
        </Link>
      </div>
      <section className="card attempt-result-card" aria-label="交卷结果">
        <div className="attempt-result-head">
          <div>
            <p className="eyebrow">交卷成功</p>
            <h2>
              {result.submitReason === 'TIMEOUT'
                ? '考试时间已到，已自动交卷'
                : '本次作答已提交'}
            </h2>
          </div>
          <span className="badge badge-success">已提交</span>
        </div>
        <dl className="exam-summary">
          <div>
            <dt>得分</dt>
            <dd className="attempt-result-score">
              {result.score} / {result.maxScore}
            </dd>
          </div>
          <div>
            <dt>提交方式</dt>
            <dd>{SUBMIT_REASON_LABELS[result.submitReason]}</dd>
          </div>
          <div>
            <dt>提交时间</dt>
            <dd>{formatDateTime(result.submittedAt)}</dd>
          </div>
        </dl>
        <p className="hint">完整成绩与答案解析暂未开放。</p>
      </section>
    </section>
  )
}
