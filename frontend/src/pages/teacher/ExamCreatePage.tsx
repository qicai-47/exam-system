import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createExam } from '../../api/exams'
import type { FieldError } from '../../api/client'
import { errorDetails } from '../../ui/errors'
import { ExamMetadataFields } from './ExamMetadataFields'
import type { ExamMetadataDraft } from './examMetadata'
import {
  buildExamInput,
  emptyExamMetadataDraft,
  validateExamMetadata,
} from './examMetadata'

export function ExamCreatePage() {
  const navigate = useNavigate()
  const [metadata, setMetadata] = useState<ExamMetadataDraft>(emptyExamMetadataDraft)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldError[]>([])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setFieldErrors([])
    const validationError = validateExamMetadata(metadata)
    if (validationError) {
      setError(validationError)
      return
    }
    setSaving(true)
    try {
      const created = await createExam(buildExamInput(metadata))
      navigate(`/teacher/exams/${created.id}`)
    } catch (submitError) {
      const details = errorDetails(submitError)
      setError(details.message)
      setFieldErrors(details.fieldErrors)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="page-section">
      <div className="page-header">
        <div>
          <p className="eyebrow">教师 · 考试</p>
          <h1>新建考试</h1>
          <p className="muted">先填写考试基本信息，创建草稿后再从题库添加题目并发布。</p>
        </div>
        <Link className="button button-secondary" to="/teacher/exams">
          返回考试列表
        </Link>
      </div>

      <form className="card question-form exam-form" onSubmit={handleSubmit}>
        <h2>考试信息</h2>
        <ExamMetadataFields
          draft={metadata}
          disabled={saving}
          onChange={(patch) => setMetadata((previous) => ({ ...previous, ...patch }))}
        />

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
          <Link className="button button-secondary" to="/teacher/exams">
            取消
          </Link>
          <button className="button" type="submit" disabled={saving}>
            {saving ? '创建中…' : '创建考试'}
          </button>
        </div>
      </form>
    </section>
  )
}
