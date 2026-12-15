import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { saveAttemptAnswer } from '../../api/attempts'
import type { AttemptQuestion, AttemptState } from '../../api/types'
import { useAutoSave } from '../../attempt/useAutoSave'
import { useCountdown } from '../../attempt/useCountdown'
import { errorMessage } from '../../ui/errors'
import { QUESTION_TYPE_LABELS, formatDateTime } from '../../ui/labels'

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

  const apiError = autoSave.error instanceof ApiError ? autoSave.error : null
  const serverLocked =
    apiError?.code === 'EXAM_TIME_UP' || apiError?.code === 'ATTEMPT_ALREADY_SUBMITTED'
  const locked = countdown.expired || serverLocked
  const lockMessage = serverLocked
    ? errorMessage(autoSave.error)
    : countdown.expired
      ? '考试时间已到，不能再修改答案。'
      : null
  const saveRetrying = autoSave.status === 'error' && (!apiError || apiError.status >= 500)
  const saveStatusText =
    autoSave.status === 'saving'
      ? '保存中…'
      : autoSave.status === 'error'
        ? '保存失败'
        : '已保存'
  const answeredCount = initialState.questions.filter(
    (question) => (answers[question.examQuestionId]?.length ?? 0) > 0,
  ).length

  function handleOptionChange(question: AttemptQuestion, optionId: number, checked: boolean) {
    if (locked) {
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
        <Link className="button button-secondary" to="/student/exams">
          返回我的考试
        </Link>
      </header>

      {lockMessage && (
        <div className="alert-error" role="alert">
          {lockMessage}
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
                          disabled={locked}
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
    </section>
  )
}
