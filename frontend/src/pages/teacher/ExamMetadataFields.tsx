import type { ExamMetadataDraft } from './examMetadata'

interface ExamMetadataFieldsProps {
  draft: ExamMetadataDraft
  onChange: (patch: Partial<ExamMetadataDraft>) => void
  disabled?: boolean
}

export function ExamMetadataFields({ draft, onChange, disabled = false }: ExamMetadataFieldsProps) {
  return (
    <>
      <div className="form-field">
        <label htmlFor="exam-title">考试标题</label>
        <input
          id="exam-title"
          maxLength={200}
          required
          value={draft.title}
          disabled={disabled}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      </div>

      <div className="form-field">
        <label htmlFor="exam-description">考试说明（可选）</label>
        <textarea
          id="exam-description"
          rows={3}
          maxLength={2000}
          value={draft.description}
          disabled={disabled}
          onChange={(event) => onChange({ description: event.target.value })}
        />
      </div>

      <div className="exam-meta-grid">
        <div className="form-field">
          <label htmlFor="exam-duration">考试时长（分钟）</label>
          <input
            id="exam-duration"
            type="number"
            min={1}
            max={600}
            step={1}
            required
            value={draft.durationMinutes}
            disabled={disabled}
            onChange={(event) => onChange({ durationMinutes: event.target.value })}
          />
        </div>

        <div className="form-field">
          <label htmlFor="exam-pass-score">及格分（可选）</label>
          <input
            id="exam-pass-score"
            type="number"
            min={0}
            step={0.01}
            value={draft.passScore}
            disabled={disabled}
            onChange={(event) => onChange({ passScore: event.target.value })}
          />
        </div>

        <div className="form-field">
          <label htmlFor="exam-start-at">开始时间</label>
          <input
            id="exam-start-at"
            type="datetime-local"
            step={60}
            required
            value={draft.startAt}
            disabled={disabled}
            onChange={(event) => onChange({ startAt: event.target.value })}
          />
        </div>

        <div className="form-field">
          <label htmlFor="exam-end-at">结束时间</label>
          <input
            id="exam-end-at"
            type="datetime-local"
            step={60}
            required
            value={draft.endAt}
            disabled={disabled}
            onChange={(event) => onChange({ endAt: event.target.value })}
          />
        </div>
      </div>

      <p className="hint">时间按浏览器所在时区填写和显示；发布时要求结束时间晚于当前时间。</p>
    </>
  )
}
