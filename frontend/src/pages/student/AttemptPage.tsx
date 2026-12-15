import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { getAttempt } from '../../api/attempts'
import type { AttemptState } from '../../api/types'
import { FullPageLoading } from '../../components/FullPageLoading'
import { errorMessage } from '../../ui/errors'
import { AttemptWorkspace } from './AttemptWorkspace'

export function AttemptPage() {
  const { attemptId } = useParams<{ attemptId: string }>()
  const navigate = useNavigate()
  const numericAttemptId = Number(attemptId)
  const invalidId =
    attemptId === undefined || !Number.isInteger(numericAttemptId) || numericAttemptId <= 0
  const [attempt, setAttempt] = useState<AttemptState | null>(null)
  const [loading, setLoading] = useState(!invalidId)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    if (invalidId) {
      return
    }
    let cancelled = false
    async function loadAttempt() {
      setLoading(true)
      setLoadError(null)
      try {
        const loaded = await getAttempt(numericAttemptId)
        if (!cancelled) {
          setAttempt(loaded)
        }
      } catch (error) {
        if (cancelled) {
          return
        }
        if (error instanceof ApiError && error.code === 'ATTEMPT_ALREADY_SUBMITTED') {
          navigate(`/student/attempts/${numericAttemptId}/result`, { replace: true })
          return
        }
        setLoadError(errorMessage(error))
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    void loadAttempt()
    return () => {
      cancelled = true
    }
  }, [numericAttemptId, invalidId, navigate])

  if (loading) {
    return <FullPageLoading label="正在加载作答…" />
  }

  const displayError = invalidId ? '作答不存在' : loadError

  if (displayError) {
    return (
      <section className="page-section">
        <div className="page-header">
          <div>
            <p className="eyebrow">学生 · 作答</p>
            <h1>作答</h1>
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

  if (!attempt) {
    return null
  }

  return <AttemptWorkspace initialState={attempt} />
}
