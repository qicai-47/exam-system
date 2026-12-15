import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError } from '../../api/client'
import type { FieldError } from '../../api/client'
import { createQuestion, getQuestion, updateQuestion } from '../../api/questions'
import type { QuestionInput } from '../../api/questions'
import type { Question, QuestionType } from '../../api/types'
import { FullPageLoading } from '../../components/FullPageLoading'
import { errorMessage } from '../../ui/errors'
import { QUESTION_TYPE_LABELS, QUESTION_TYPE_OPTIONS } from '../../ui/labels'

interface OptionDraft {
  content: string
  isCorrect: boolean
}

interface QuestionDraft {
  type: QuestionType
  stem: string
  explanation: string
  options: OptionDraft[]
}

const TRUE_FALSE_ANSWER = '正确'
const TRUE_FALSE_WRONG = '错误'

function blankOptions(count = 2): OptionDraft[] {
  return Array.from({ length: count }, () => ({ content: '', isCorrect: false }))
}

function initialDraft(): QuestionDraft {
  return {
    type: 'SINGLE_CHOICE',
    stem: '',
    explanation: '',
    options: blankOptions(),
  }
}

function trueFalseOptions(): OptionDraft[] {
  return [
    { content: TRUE_FALSE_ANSWER, isCorrect: true },
    { content: TRUE_FALSE_WRONG, isCorrect: false },
  ]
}

function draftFromQuestion(question: Question): QuestionDraft {
  return {
    type: question.type,
    stem: question.stem,
    explanation: question.explanation ?? '',
    options: [...question.options]
      .sort((left, right) => left.order - right.order)
      .map((option) => ({ content: option.content, isCorrect: option.isCorrect })),
  }
}

function toInput(draft: QuestionDraft): QuestionInput {
  const explanation = draft.explanation.trim()
  return {
    type: draft.type,
    stem: draft.stem.trim(),
    explanation: explanation === '' ? null : explanation,
    options: draft.options.map((option) => ({
      content: option.content,
      isCorrect: option.isCorrect,
    })),
  }
}

function typeHint(type: QuestionType): string {
  switch (type) {
    case 'SINGLE_CHOICE':
      return '单选题：2-8 个选项，恰好 1 个正确项。'
    case 'MULTIPLE_CHOICE':
      return '多选题：2-8 个选项，至少 1 个正确项；判分时需全部选对。'
    case 'TRUE_FALSE':
      return '判断题：固定为「正确 / 错误」两个选项，恰好 1 个正确项。'
  }
}

export function QuestionEditorPage() {
  const { questionId } = useParams<{ questionId: string }>()
  const navigate = useNavigate()
  const editing = questionId !== undefined
  const numericQuestionId = editing ? Number(questionId) : null
  const invalidId =
    editing &&
    (numericQuestionId === null || !Number.isInteger(numericQuestionId) || numericQuestionId <= 0)

  const [draft, setDraft] = useState<QuestionDraft>(initialDraft)
  const [loading, setLoading] = useState(editing && !invalidId)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldError[]>([])

  useEffect(() => {
    if (!editing || invalidId || numericQuestionId === null) {
      return
    }
    let cancelled = false
    async function loadQuestion() {
      setLoading(true)
      setLoadError(null)
      try {
        const question = await getQuestion(numericQuestionId as number)
        if (!cancelled) {
          setDraft(draftFromQuestion(question))
        }
      } catch (loadFailure) {
        if (!cancelled) {
          setLoadError(errorMessage(loadFailure))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    void loadQuestion()
    return () => {
      cancelled = true
    }
  }, [editing, invalidId, numericQuestionId])

  function handleTypeChange(nextType: QuestionType) {
    setDraft((previous) => {
      if (nextType === previous.type) {
        return previous
      }
      if (nextType === 'TRUE_FALSE') {
        return { ...previous, type: nextType, options: trueFalseOptions() }
      }
      if (previous.type === 'TRUE_FALSE') {
        return { ...previous, type: nextType, options: blankOptions() }
      }
      if (nextType === 'SINGLE_CHOICE') {
        let keptFirstCorrect = false
        return {
          ...previous,
          type: nextType,
          options: previous.options.map((option) => {
            if (!option.isCorrect) {
              return option
            }
            if (keptFirstCorrect) {
              return { ...option, isCorrect: false }
            }
            keptFirstCorrect = true
            return option
          }),
        }
      }
      return { ...previous, type: nextType }
    })
  }

  function updateOptionContent(index: number, content: string) {
    setDraft((previous) => ({
      ...previous,
      options: previous.options.map((option, optionIndex) =>
        optionIndex === index ? { ...option, content } : option,
      ),
    }))
  }

  function handleCorrectChange(index: number, checked: boolean) {
    setDraft((previous) => ({
      ...previous,
      options: previous.options.map((option, optionIndex) => {
        if (previous.type === 'MULTIPLE_CHOICE') {
          return optionIndex === index ? { ...option, isCorrect: checked } : option
        }
        return { ...option, isCorrect: optionIndex === index };
      }),
    }))
  }

  function addOption() {
    setDraft((previous) => {
      if (previous.type === 'TRUE_FALSE' || previous.options.length >= 8) {
        return previous
      }
      return {
        ...previous,
        options: [...previous.options, { content: '', isCorrect: false }],
      }
    })
  }

  function removeOption(index: number) {
    setDraft((previous) => {
      if (previous.type === 'TRUE_FALSE' || previous.options.length <= 2) {
        return previous
      }
      return {
        ...previous,
        options: previous.options.filter((_, optionIndex) => optionIndex !== index),
      }
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setFieldErrors([])
    setSaving(true)
    try {
      const input = toInput(draft)
      if (editing && numericQuestionId !== null) {
        await updateQuestion(numericQuestionId, input)
      } else {
        await createQuestion(input)
      }
      navigate('/teacher/questions')
    } catch (submitError) {
      if (submitError instanceof ApiError) {
        setError(submitError.message)
        setFieldErrors(submitError.fieldErrors)
      } else {
        setError(errorMessage(submitError))
        setFieldErrors([])
      }
    } finally {
      setSaving(false)
    }
  }

  const isTrueFalse = draft.type === 'TRUE_FALSE'
  const isMultiple = draft.type === 'MULTIPLE_CHOICE'
  const displayError = invalidId ? '题目不存在' : loadError

  return (
    <section className="page-section">
      <div className="page-header">
        <div>
          <p className="eyebrow">教师 · 题库</p>
          <h1>{editing ? '编辑题目' : '新建题目'}</h1>
          <p className="muted">保存后题目会进入你的私有题库；加入试卷时会生成独立快照。</p>
        </div>
        <Link className="button button-secondary" to="/teacher/questions">
          返回题库
        </Link>
      </div>

      {displayError ? (
        <div className="alert-error" role="alert">
          {displayError}
        </div>
      ) : loading ? (
        <FullPageLoading label="正在加载题目…" />
      ) : (
        <form className="card question-form" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="question-type">题型</label>
            <select
              id="question-type"
              value={draft.type}
              onChange={(event) => handleTypeChange(event.target.value as QuestionType)}
            >
              {QUESTION_TYPE_OPTIONS.map((type) => (
                <option key={type} value={type}>
                  {QUESTION_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="question-stem">题干</label>
            <textarea
              id="question-stem"
              rows={4}
              maxLength={2000}
              value={draft.stem}
              onChange={(event) =>
                setDraft((previous) => ({ ...previous, stem: event.target.value }))
              }
            />
          </div>

          <fieldset className="option-section">
            <legend>选项</legend>
            <p className="hint">{typeHint(draft.type)}</p>
            <div className="option-list">
              {draft.options.map((option, index) => {
                const letter = String.fromCharCode(65 + index)
                const inputType = isMultiple ? 'checkbox' : 'radio'
                return (
                  <div className="option-row" key={index}>
                    <span className="option-key">{letter}</span>
                    <input
                      className="option-input"
                      aria-label={`选项 ${letter} 内容`}
                      value={option.content}
                      disabled={isTrueFalse}
                      maxLength={1000}
                      onChange={(event) => updateOptionContent(index, event.target.value)}
                    />
                    <label className="option-correct">
                      <input
                        type={inputType}
                        name="correct-option"
                        aria-label={`标记 ${letter} 为正确答案`}
                        checked={option.isCorrect}
                        onChange={(event) => handleCorrectChange(index, event.target.checked)}
                      />
                      <span>正确</span>
                    </label>
                    {!isTrueFalse && (
                      <button
                        type="button"
                        className="text-button option-remove"
                        aria-label={`删除选项 ${letter}`}
                        disabled={draft.options.length <= 2}
                        onClick={() => removeOption(index)}
                      >
                        删除
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
            {!isTrueFalse && (
              <div>
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={draft.options.length >= 8}
                  onClick={addOption}
                >
                  添加选项
                </button>
              </div>
            )}
          </fieldset>

          <div className="form-field">
            <label htmlFor="question-explanation">解析（可选）</label>
            <textarea
              id="question-explanation"
              rows={3}
              maxLength={2000}
              value={draft.explanation}
              onChange={(event) =>
                setDraft((previous) => ({ ...previous, explanation: event.target.value }))
              }
            />
          </div>

          {(error || fieldErrors.length > 0) && (
            <div className="alert-error" role="alert">
              <div>
                {error && <strong>{error}</strong>}
                {fieldErrors.length > 0 && (
                  <ul className="error-list">
                    {fieldErrors.map((fieldError, index) => (
                      <li key={`${fieldError.field}-${index}`}>{fieldError.message}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <div className="form-actions">
            <Link className="button button-secondary" to="/teacher/questions">
              取消
            </Link>
            <button className="button" type="submit" disabled={saving}>
              {saving ? '保存中…' : editing ? '保存修改' : '创建题目'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
