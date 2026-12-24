import { useEffect, useRef, type ReactNode } from 'react'

/** Modal dialog. The browser handles focus, Escape and the backdrop. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="dialog-title" onCancel={(event) => { event.preventDefault(); onClose() }}>
      <h2 id="dialog-title">{title}</h2>
      {children}
    </dialog>
  )
}
