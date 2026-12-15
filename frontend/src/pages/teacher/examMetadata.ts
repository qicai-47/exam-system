import type { ExamInput, ExamSummary } from '../../api/types'
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '../../ui/dateTime'

export interface ExamMetadataDraft {
  title: string
  description: string
  durationMinutes: string
  startAt: string
  endAt: string
  passScore: string
}

export function emptyExamMetadataDraft(): ExamMetadataDraft {
  return {
    title: '',
    description: '',
    durationMinutes: '60',
    startAt: '',
    endAt: '',
    passScore: '',
  }
}

export function metadataDraftFromExam(exam: ExamSummary): ExamMetadataDraft {
  return {
    title: exam.title,
    description: exam.description ?? '',
    durationMinutes: String(exam.durationMinutes),
    startAt: toDateTimeLocalValue(exam.startAt),
    endAt: toDateTimeLocalValue(exam.endAt),
    passScore: exam.passScore === null || exam.passScore === undefined ? '' : String(exam.passScore),
  }
}

export function validateExamMetadata(draft: ExamMetadataDraft): string | null {
  if (draft.title.trim() === '') {
    return '请填写考试标题'
  }
  const durationMinutes = Number(draft.durationMinutes)
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 600) {
    return '考试时长必须是 1 到 600 之间的整数'
  }
  if (!draft.startAt || !draft.endAt) {
    return '请填写开始时间和结束时间'
  }
  const startAt = fromDateTimeLocalValue(draft.startAt)
  const endAt = fromDateTimeLocalValue(draft.endAt)
  if (!startAt || !endAt) {
    return '开始时间和结束时间格式不正确'
  }
  if (new Date(endAt).getTime() <= new Date(startAt).getTime()) {
    return '结束时间必须晚于开始时间'
  }
  if (draft.passScore.trim() !== '') {
    const passScore = Number(draft.passScore)
    if (!Number.isFinite(passScore) || passScore < 0) {
      return '及格分必须是不小于 0 的数字'
    }
  }
  return null
}

export function buildExamInput(draft: ExamMetadataDraft): ExamInput {
  const startAt = fromDateTimeLocalValue(draft.startAt)
  const endAt = fromDateTimeLocalValue(draft.endAt)
  const passScoreText = draft.passScore.trim()
  const description = draft.description.trim()
  return {
    title: draft.title.trim(),
    description: description === '' ? null : description,
    durationMinutes: Number(draft.durationMinutes),
    startAt: startAt ?? '',
    endAt: endAt ?? '',
    passScore: passScoreText === '' ? null : Number(passScoreText),
  }
}
