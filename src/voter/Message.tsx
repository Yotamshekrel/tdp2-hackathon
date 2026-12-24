import type { ReactNode } from 'react'

interface Props { label?: string; title?: string; text: string; notice?: ReactNode }

export function Message({ label, title, text, notice }: Props) {
  return (
    <main className="message" aria-live="polite">
      {notice}
      <div className="bars" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      {label && <p className="label" dir="auto">{label}</p>}
      {title && <h1 className="display">{title}</h1>}
      <p className="lead">{text}</p>
    </main>
  )
}
