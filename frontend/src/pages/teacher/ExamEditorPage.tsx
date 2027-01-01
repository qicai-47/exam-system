import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { FieldError } from '../../api/client'
import {
  addExamQuestion,
  getExam,
  publishExam,
  removeExamQuestion,
  reorderExamQuestions,
  updateExam,
  updateExamQuestionScore,
} from '../../api/exams'
import { listQuestions } from '../../api/questions'
import type { ExamDetail, ExamQuestion, Question, QuestionType } from '../../api/types'
import { FullPageLoading } from '../../components/FullPageLoading'
import { Modal } from '../../components/Modal'
import { errorDetails, errorMessage } from '../../ui/errors'
import {
  EXAM_PHASE_LABELS,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_OPTIONS,
  formatDateTime,
} from '../../ui/labels'
import { ExamMetadataFields } from './ExamMetadataFields'
import { ExamStatusModal, type ExamStatusAction } from './ExamStatusModal'
import type { ExamMetadataDraft } from './examMetadata'
import {
  buildExamInput,
  emptyExamMetadataDraft,
  metadataDraftFromExam,
  validateExamMetadata,
} from './examMetadata'

export function ExamEditorPage() {
  const { examId } = useParams<{ examId: string }>()
  const numericExamId = Number(examId)
  const invalidId =
    examId === undefined || !Number.isInteger(numericExamId) || numericExamId <= 0

  const [exam, setExam] = useState<ExamDetail | null>(null)
  const [loading, setLoading] = useState(!invalidId)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [metadata, setMetadata] = useState<ExamMetadataDraft>(emptyExamMetadataDraft)
  const [metadataSaving, setMetadataSaving] = useState(false)
  const [metadataError, setMetadataError] = useState<string | null>(null)
  const [metadataFieldErrors, setMetadataFieldErrors] = useState<FieldError[]>([])
  const [paperError, setPaperError] = useState<string | null>(null)
  const [paperBusy, setPaperBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  const [metadataDirty, setMetadataDirty] = useState(false)
  const [statusAction, setStatusAction] = useState<ExamStatusAction | null>(null)

  useEffect(() => {
    if (invalidId) {
      return
    }
    let cancelled = false
    async function loadExam() {
      setLoading(true)
      setLoadError(null)
      try {
        const loaded = await getExam(numericExamId)
        if (cancelled) return
        setExam(loaded)
        setMetadata(metadataDraftFromExam(loaded))
        setMetadataDirty(false)
      } catch (error) {
        if (!cancelled) {
          setLoadError(errorMessage(error))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    void loadExam()
    return () => {
      cancelled = true
    }
  }, [numericExamId, invalidId])

  async function refreshExam(): Promise<ExamDetail | null> {
    try {
      const updated = await getExam(numericExamId)
      setExam(updated)
      return updated
    } catch (error) {
      setPaperError(errorMessage(error))
      return null
    }
  }

  function updateMetadata(patch: Partial<ExamMetadataDraft>) {
    setMetadata((previous) => ({ ...previous, ...patch }))
    setMetadataDirty(true)
  }

  async function handleMetadataSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!exam) {
      return
    }
    setMetadataError(null)
    setMetadataFieldErrors([])
    setNotice(null)
    const validationError = validateExamMetadata(metadata)
    if (validationError) {
      setMetadataError(validationError)
      return
    }
    setMetadataSaving(true)
    try {
      const updated = await updateExam(exam.id, buildExamInput(metadata))
      setExam(updated)
      setMetadata(metadataDraftFromExam(updated))
      setMetadataDirty(false)
      setNotice('考试信息已保存')
    } catch (error) {
      const details = errorDetails(error)
      setMetadataError(details.message)
      setMetadataFieldErrors(details.fieldErrors)
    } finally {
      setMetadataSaving(false)
    }
  }

  async function handleOpenPublish() {
    if (!exam) {
      return
    }
    setMetadataError(null)
    setMetadataFieldErrors([])
    setNotice(null)
    const validationError = validateExamMetadata(metadata)
    if (validationError) {
      setMetadataError(validationError)
      return
    }
    if (!metadataDirty) {
      setPublishOpen(true)
      return
    }
    setMetadataSaving(true)
    try {
      const updated = await updateExam(exam.id, buildExamInput(metadata))
      setExam(updated)
      setMetadata(metadataDraftFromExam(updated))
      setMetadataDirty(false)
      setPublishOpen(true)
    } catch (error) {
      const details = errorDetails(error)
      setMetadataError(details.message)
      setMetadataFieldErrors(details.fieldErrors)
    } finally {
      setMetadataSaving(false)
    }
  }

  async function handleSaveScore(paperQuestionId: number, rawScore: string) {
    if (!exam) {
      return
    }
    const score = Number(rawScore)
    if (!Number.isFinite(score) || score <= 0) {
      setPaperError('分值必须大于 0')
      return
    }
    setPaperBusy(true)
    setPaperError(null)
    setNotice(null)
    try {
      await updateExamQuestionScore(exam.id, paperQuestionId, score)
      await refreshExam()
      setNotice('分值已保存')
    } catch (error) {
      setPaperError(errorMessage(error))
    } finally {
      setPaperBusy(false)
    }
  }

  async function handleMove(index: number, direction: -1 | 1) {
    if (!exam) {
      return
    }
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= exam.questions.length) {
      return
    }
    const ids = exam.questions.map((question) => question.id)
    const current = ids[index]
    ids[index] = ids[targetIndex]
    ids[targetIndex] = current

    setPaperBusy(true)
    setPaperError(null)
    setNotice(null)
    try {
      await reorderExamQuestions(exam.id, ids)
      await refreshExam()
      setNotice('题目顺序已更新')
    } catch (error) {
      setPaperError(errorMessage(error))
    } finally {
      setPaperBusy(false)
    }
  }

  async function handleRemove(paperQuestionId: number) {
    if (!exam) {
      return
    }
    setPaperBusy(true)
    setPaperError(null)
    setNotice(null)
    try {
      await removeExamQuestion(exam.id, paperQuestionId)
      await refreshExam()
      setNotice('题目已移除')
    } catch (error) {
      setPaperError(errorMessage(error))
    } finally {
      setPaperBusy(false)
    }
  }

  function handleQuestionAdded() {
    setAddOpen(false)
    setPaperError(null)
    setNotice('已添加题目')
    void refreshExam()
  }

  function handlePublished(updated: ExamDetail) {
    setPublishOpen(false)
    setExam(updated)
    setMetadata(metadataDraftFromExam(updated))
    setMetadataDirty(false)
    setNotice('考试已发布')
  }

  function handleStatusDone(action: ExamStatusAction, updated: ExamDetail) {
    setStatusAction(null)
    setExam(updated)
    setMetadata(metadataDraftFromExam(updated))
    setMetadataDirty(false)
    setNotice(action === 'withdraw' ? '考试已撤回，学生端不再显示' : '考试已重新发布')
  }

  const displayError = invalidId ? '考试不存在' : loadError

  return (
    <section className="page-section">
      <div className="page-header">
        <div>
          <p className="eyebrow">教师 · 考试</p>
          <div className="exam-heading">
            <h1>{exam?.title ?? '考试详情'}</h1>
            {exam && (
              <span className={`badge badge-phase-${exam.phase.toLowerCase()}`}>
                {EXAM_PHASE_LABELS[exam.phase]}
              </span>
            )}
          </div>
          {exam?.description && <p className="muted">{exam.description}</p>}
        </div>
        <div className="page-actions">
          {exam?.status === 'DRAFT' && (
            <button
              className="button"
              type="button"
              disabled={metadataSaving}
              onClick={() => {
                void handleOpenPublish()
              }}
            >
              发布考试
            </button>
          )}
          {exam?.status === 'PUBLISHED' && (
            <button
              className="button button-secondary"
              type="button"
              onClick={() => setStatusAction('withdraw')}
            >
              撤回考试
            </button>
          )}
          {exam?.status === 'WITHDRAWN' && (
            <button
              className="button"
              type="button"
              onClick={() => setStatusAction('republish')}
            >
              重新发布
            </button>
          )}
          {exam && exam.status !== 'DRAFT' && (
            <Link className="button" to={`/teacher/exams/${exam.id}/stats`}>
              查看统计
            </Link>
          )}
          <Link className="button button-secondary" to="/teacher/exams">
            返回考试列表
          </Link>
        </div>
      </div>

      {notice && (
        <div className="alert-success" role="status">
          {notice}
        </div>
      )}

      {displayError ? (
        <div className="alert-error" role="alert">
          {displayError}
        </div>
      ) : loading ? (
        <FullPageLoading label="正在加载考试…" />
      ) : exam ? (
        exam.status === 'DRAFT' ? (
          <>
            <form className="card question-form exam-form" onSubmit={handleMetadataSubmit}>
              <h2>考试信息</h2>
              <ExamMetadataFields
                draft={metadata}
                disabled={metadataSaving}
                onChange={updateMetadata}
              />

              {(metadataError || metadataFieldErrors.length > 0) && (
                <div className="alert-error" role="alert">
                  <div>
                    {metadataError && <strong>{metadataError}</strong>}
                    {metadataFieldErrors.length > 0 && (
                      <ul className="error-list">
                        {metadataFieldErrors.map((fieldError, index) => (
                          <li key={`${fieldError.field}-${index}`}>{fieldError.message}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              <div className="form-actions">
                <button className="button" type="submit" disabled={metadataSaving}>
                  {metadataSaving ? '保存中…' : '保存考试信息'}
                </button>
              </div>
            </form>

            <section className="card paper-section">
              <div className="section-header">
                <div>
                  <h2>试卷题目</h2>
                  <p className="muted">
                    共 {exam.questionCount} 题，总分 {exam.totalScore} 分。题目加入时已复制快照。
                  </p>
                </div>
                <button
                  className="button"
                  type="button"
                  disabled={paperBusy}
                  onClick={() => setAddOpen(true)}
                >
                  从题库添加
                </button>
              </div>

              {paperError && (
                <div className="alert-error" role="alert">
                  {paperError}
                </div>
              )}

              {exam.questions.length === 0 ? (
                <p className="hint paper-empty">试卷还没有题目。发布前至少添加 1 道题。</p>
              ) : (
                <div className="paper-question-list">
                  {exam.questions.map((question, index) => (
                    <DraftPaperQuestionRow
                      key={`${question.id}-${question.score}`}
                      question={question}
                      index={index}
                      total={exam.questions.length}
                      disabled={paperBusy}
                      onSaveScore={handleSaveScore}
                      onMoveUp={() => handleMove(index, -1)}
                      onMoveDown={() => handleMove(index, 1)}
                      onRemove={() => handleRemove(question.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        ) : (
          <>
            <section className="card exam-summary-card">
              <h2>考试信息</h2>
              {exam.status === 'WITHDRAWN' && (
                <p className="hint">
                  这场考试已撤回：学生端不再显示，也不能新建作答；已有作答与统计仍然保留。
                </p>
              )}
              <dl className="exam-summary">
                <div>
                  <dt>考试时间</dt>
                  <dd>
                    {formatDateTime(exam.startAt)} 至 {formatDateTime(exam.endAt)}
                  </dd>
                </div>
                <div>
                  <dt>考试时长</dt>
                  <dd>{exam.durationMinutes} 分钟</dd>
                </div>
                <div>
                  <dt>题目 / 总分</dt>
                  <dd>
                    {exam.questionCount} 题 / {exam.totalScore} 分
                  </dd>
                </div>
                <div>
                  <dt>及格分</dt>
                  <dd>{exam.passScore == null ? '未设置' : `${exam.passScore} 分`}</dd>
                </div>
                <div>
                  <dt>发布时间</dt>
                  <dd>{exam.publishedAt ? formatDateTime(exam.publishedAt) : '—'}</dd>
                </div>
              </dl>
            </section>

            <section className="card paper-section">
              <div className="section-header">
                <div>
                  <h2>试卷题目</h2>
                  <p className="muted">考试已发布，试卷与题目快照已冻结，不能再修改。</p>
                </div>
              </div>
              <div className="paper-question-list">
                {exam.questions.map((question, index) => (
                  <PublishedPaperQuestionRow key={question.id} question={question} index={index} />
                ))}
              </div>
            </section>
          </>
        )
      ) : null}

      {exam && addOpen && (
        <AddQuestionModal
          examId={exam.id}
          existingSourceQuestionIds={exam.questions
            .map((question) => question.sourceQuestionId)
            .filter((sourceId): sourceId is number => typeof sourceId === 'number')}
          onClose={() => setAddOpen(false)}
          onAdded={handleQuestionAdded}
        />
      )}

      {exam && publishOpen && (
        <PublishExamModal
          examId={exam.id}
          onClose={() => setPublishOpen(false)}
          onPublished={handlePublished}
        />
      )}
      {exam && statusAction && (
        <ExamStatusModal
          examId={exam.id}
          examTitle={exam.title}
          endAt={exam.endAt}
          action={statusAction}
          onClose={() => setStatusAction(null)}
          onDone={(updated) => handleStatusDone(statusAction, updated)}
        />
      )}
    </section>
  )
}

function PaperQuestionContent({ question }: { question: ExamQuestion }) {
  return (
    <div className="paper-question-content">
      <div className="paper-question-meta">
        <span className={`badge badge-type-${question.type.toLowerCase()}`}>
          {QUESTION_TYPE_LABELS[question.type]}
        </span>
      </div>
      <p className="paper-stem">{question.stem}</p>
      <ul className="paper-options">
        {question.options.map((option) => (
          <li
            key={option.id}
            className={`paper-option${option.isCorrect ? ' paper-option-correct' : ''}`}
          >
            <span className="paper-option-key">{option.optionKey}</span>
            <span className="paper-option-content">{option.content}</span>
            {option.isCorrect && <span className="badge badge-success">正确答案</span>}
          </li>
        ))}
      </ul>
      {question.explanation && <p className="paper-explanation">解析：{question.explanation}</p>}
    </div>
  )
}

function DraftPaperQuestionRow({
  question,
  index,
  total,
  disabled,
  onSaveScore,
  onMoveUp,
  onMoveDown,
  onRemove,
}: {
  question: ExamQuestion
  index: number
  total: number
  disabled: boolean
  onSaveScore: (paperQuestionId: number, rawScore: string) => void
  onMoveUp: () => void
  onMoveDown: () => void
  onRemove: () => void
}) {
  function handleScoreSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    onSaveScore(question.id, String(formData.get('score') ?? ''))
  }

  return (
    <article className="paper-question">
      <div className="paper-question-head">
        <span className="paper-question-number">第 {index + 1} 题</span>
        <div className="paper-question-actions">
          <button
            className="text-button"
            type="button"
            aria-label={`上移第 ${index + 1} 题`}
            disabled={disabled || index === 0}
            onClick={onMoveUp}
          >
            上移
          </button>
          <button
            className="text-button"
            type="button"
            aria-label={`下移第 ${index + 1} 题`}
            disabled={disabled || index === total - 1}
            onClick={onMoveDown}
          >
            下移
          </button>
          <button
            className="text-button option-remove"
            type="button"
            aria-label={`移除第 ${index + 1} 题`}
            disabled={disabled}
            onClick={onRemove}
          >
            移除
          </button>
        </div>
      </div>
      <PaperQuestionContent question={question} />
      <form className="paper-score-form" onSubmit={handleScoreSubmit}>
        <label htmlFor={`paper-score-${question.id}`}>第 {index + 1} 题分值</label>
        <input
          id={`paper-score-${question.id}`}
          name="score"
          type="number"
          min={0.01}
          step={0.01}
          defaultValue={question.score}
          disabled={disabled}
        />
        <button
          className="button button-secondary"
          type="submit"
          disabled={disabled}
          aria-label={`保存第 ${index + 1} 题分值`}
        >
          保存分值
        </button>
      </form>
    </article>
  )
}

function PublishedPaperQuestionRow({
  question,
  index,
}: {
  question: ExamQuestion
  index: number
}) {
  return (
    <article className="paper-question">
      <div className="paper-question-head">
        <span className="paper-question-number">第 {index + 1} 题</span>
        <span className="muted">分值 {question.score} 分</span>
      </div>
      <PaperQuestionContent question={question} />
    </article>
  )
}

function AddQuestionModal({
  examId,
  existingSourceQuestionIds,
  onClose,
  onAdded,
}: {
  examId: number
  existingSourceQuestionIds: number[]
  onClose: () => void
  onAdded: () => void
}) {
  const [keyword, setKeyword] = useState('')
  const [type, setType] = useState<'' | QuestionType>('')
  const [applied, setApplied] = useState<{ keyword: string; type: '' | QuestionType }>({
    keyword: '',
    type: '',
  })
  const [questions, setQuestions] = useState<Question[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [score, setScore] = useState('5')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function loadQuestions() {
      setLoading(true)
      setLoadError(null)
      try {
        const response = await listQuestions({
          page: 0,
          size: 50,
          keyword: applied.keyword,
          type: applied.type || undefined,
        })
        if (cancelled) return
        setQuestions(response.items)
        setTotal(response.total)
      } catch (loadFailure) {
        if (cancelled) return
        setLoadError(errorMessage(loadFailure))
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
  }, [applied])

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSelectedId(null)
    setError(null)
    setApplied({ keyword, type })
  }

  function handleResetSearch() {
    setKeyword('')
    setType('')
    setSelectedId(null)
    setError(null)
    setApplied({ keyword: '', type: '' })
  }

  async function handleAdd() {
    if (selectedId === null) {
      setError('请先选择一道题目')
      return
    }
    const numericScore = Number(score)
    if (!Number.isFinite(numericScore) || numericScore <= 0) {
      setError('分值必须大于 0')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await addExamQuestion(examId, { questionId: selectedId, score: numericScore })
      onAdded()
    } catch (addError) {
      setError(errorMessage(addError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="从题库添加题目" onClose={onClose}>
      <p className="hint">题目会复制成快照加入试卷，之后修改题库不会影响本试卷。</p>
      <form className="toolbar question-picker-toolbar" onSubmit={handleSearch}>
        <div className="form-field">
          <label htmlFor="picker-keyword">搜索题库题目</label>
          <input
            id="picker-keyword"
            placeholder="输入题干关键字"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor="picker-type">筛选题库题型</label>
          <select
            id="picker-type"
            value={type}
            onChange={(event) => setType(event.target.value as '' | QuestionType)}
          >
            <option value="">全部题型</option>
            {QUESTION_TYPE_OPTIONS.map((questionType) => (
              <option key={questionType} value={questionType}>
                {QUESTION_TYPE_LABELS[questionType]}
              </option>
            ))}
          </select>
        </div>
        <div className="toolbar-actions">
          <button className="button" type="submit">
            查询题库
          </button>
          <button className="button button-secondary" type="button" onClick={handleResetSearch}>
            重置
          </button>
        </div>
      </form>

      {loading && <div className="loading">正在加载题库…</div>}
      {!loading && loadError && (
        <div className="alert-error" role="alert">
          {loadError}
        </div>
      )}
      {!loading && !loadError && questions.length === 0 && (
        <div className="empty-state">没有找到题目。</div>
      )}
      {!loading && !loadError && questions.length > 0 && (
        <div className="question-picker-list" role="radiogroup" aria-label="题库题目">
          {questions.map((question) => {
            const alreadyAdded = existingSourceQuestionIds.includes(question.id)
            return (
              <label
                key={question.id}
                className={`question-picker-item${alreadyAdded ? ' question-picker-item-disabled' : ''}`}
              >
                <input
                  type="radio"
                  name="bank-question"
                  value={question.id}
                  aria-label={`选择题目 ${question.id}`}
                  checked={selectedId === question.id}
                  disabled={alreadyAdded || saving}
                  onChange={() => setSelectedId(question.id)}
                />
                <span className={`badge badge-type-${question.type.toLowerCase()}`}>
                  {QUESTION_TYPE_LABELS[question.type]}
                </span>
                <span className="question-picker-stem">{question.stem}</span>
                {alreadyAdded && <span className="muted">已在试卷中</span>}
              </label>
            )
          })}
        </div>
      )}
      {total > 50 && <p className="hint">共 {total} 道题，仅显示前 50 道，请用关键词缩小范围。</p>}

      <div className="form-field">
        <label htmlFor="exam-add-question-score">新题目分值</label>
        <input
          id="exam-add-question-score"
          type="number"
          min={0.01}
          step={0.01}
          value={score}
          disabled={saving}
          onChange={(event) => setScore(event.target.value)}
        />
      </div>

      {error && (
        <div className="alert-error" role="alert">
          {error}
        </div>
      )}

      <div className="modal-actions">
        <button className="button button-secondary" type="button" onClick={onClose} disabled={saving}>
          取消
        </button>
        <button
          className="button"
          type="button"
          onClick={handleAdd}
          disabled={saving || selectedId === null}
        >
          {saving ? '添加中…' : '确认添加'}
        </button>
      </div>
    </Modal>
  )
}

function PublishExamModal({
  examId,
  onClose,
  onPublished,
}: {
  examId: number
  onClose: () => void
  onPublished: (updated: ExamDetail) => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handlePublish() {
    setSaving(true)
    setError(null)
    try {
      const updated = await publishExam(examId)
      onPublished(updated)
    } catch (publishError) {
      setError(errorMessage(publishError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="发布考试" onClose={onClose}>
      <p>发布后，试卷内容和题目快照将冻结，不能再修改。学生将在开始时间后看到考试。</p>
      {error && (
        <div className="alert-error" role="alert">
          {error}
        </div>
      )}
      <div className="modal-actions">
        <button className="button button-secondary" type="button" onClick={onClose} disabled={saving}>
          取消
        </button>
        <button className="button" type="button" onClick={handlePublish} disabled={saving}>
          {saving ? '发布中…' : '确认发布'}
        </button>
      </div>
    </Modal>
  )
}
