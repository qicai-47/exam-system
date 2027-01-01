import { useState } from 'react'
import type { InputHTMLAttributes } from 'react'

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string
  toggleLabel?: string
}

export function PasswordInput({ id, toggleLabel = '密码', ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="password-field">
      <input {...props} id={id} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="password-toggle"
        aria-label={`${visible ? '隐藏' : '显示'}${toggleLabel}`}
        aria-pressed={visible}
        aria-controls={id}
        onClick={() => setVisible((value) => !value)}
      >
        {visible ? '隐藏' : '显示'}
      </button>
    </div>
  )
}
