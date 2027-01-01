import { useState } from 'react'
import { publishExam, withdrawExam } from '../../api/exams'
import type { ExamDetail } from '../../api/types'
import { Modal } from '../../components/Modal'
import { errorMessage } from '../../ui/errors'

export type ExamStatusAction = 'withdraw' | 'republish'

interface ExamStatusModalProps {
  examId: number
  examTitle: string
  /** ISO instant of the exam window end; used to explain republishing an already ended exam. */
  endAt: string
  action: ExamStatusAction
  onClose: () => void
  onDone: (updated: ExamDetail) => void
}

export function ExamStatusModal({
  examId,
  examTitle,
  endAt,
  action,
  onClose,
  onDone,
}: ExamStatusModalProps) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [openedAt] = useState(() => Date.now())
  const withdrawing = action === 'withdraw'
  const title = withdrawing ? '撤回考试' : '重新发布考试'
  const endAtMillis = Date.parse(endAt)
  const hasEnded = Number.isFinite(endAtMillis) && endAtMillis <= openedAt
  const description = withdrawing
    ? '撤回后，学生端将不再显示这场考试，也不能新建作答；已开始的学生仍可继续完成并提交，已产生的成绩与统计会保留。撤回后可以重新发布。'
    : hasEnded
      ? '这场考试的结束时间已经过去。重新发布后，学生端列表会再次显示它并标记为“已结束”，学生不能再新建作答；原有作答记录与统计仍会保留。'
      : '重新发布后，学生端会再次显示这场考试，可以新建作答；原有作答记录会保留。'

  async function handleConfirm() {
    setSaving(true)
    setError(null)
    try {
      const updated = withdrawing ? await withdrawExam(examId) : await publishExam(examId)
      onDone(updated)
    } catch (actionError) {
      setError(errorMessage(actionError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <p>{description}</p>
      <blockquote className="delete-question-stem">{examTitle}</blockquote>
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
          className={withdrawing ? 'button button-danger' : 'button'}
          type="button"
          onClick={handleConfirm}
          disabled={saving}
        >
          {saving ? '处理中…' : withdrawing ? '确认撤回' : '确认重新发布'}
        </button>
      </div>
    </Modal>
  )
}
