import { useEffect, useId, useRef, type ReactNode } from 'react'

/** T-Rext dialog on a native <dialog>: focus stays inside, Escape closes. Mount it to open it. */
export function Dialog({ title, subtitle, onClose, locked = false, footer, children }: {
    title: string
    subtitle?: string
    onClose: () => void
    locked?: boolean
    footer?: ReactNode
    children?: ReactNode
}) {
    const ref = useRef<HTMLDialogElement>(null)
    const titleId = useId()

    useEffect(() => { ref.current?.showModal() }, [])

    return (
        <dialog ref={ref} className="modal animate-scale-in" aria-labelledby={titleId}
            onCancel={e => { e.preventDefault(); if (!locked) onClose() }}
            // Browsers close on a second Escape even after preventDefault
            onClose={() => { if (locked) ref.current?.showModal(); else onClose() }}>
            <div className="modal-header">
                <h2 id={titleId} className="modal-title">{title}</h2>
                {subtitle && <p className="modal-subtitle">{subtitle}</p>}
            </div>
            {children && <div className="modal-body">{children}</div>}
            {footer && <div className="modal-footer">{footer}</div>}
        </dialog>
    )
}

export function ConfirmDialog({ title, confirmLabel, danger = true, busy = false, confirmDisabled = false, onConfirm, onCancel, children }: {
    title: string
    confirmLabel: string
    danger?: boolean
    busy?: boolean
    confirmDisabled?: boolean
    onConfirm: () => void
    onCancel: () => void
    children: ReactNode
}) {
    return (
        <Dialog title={title} onClose={onCancel} locked={busy} footer={<>
            <button type="button" className="btn btn-outline" onClick={onCancel} disabled={busy}>Cancel</button>
            <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm}
                disabled={busy || confirmDisabled}>
                {confirmLabel}
            </button>
        </>}>
            {children}
        </Dialog>
    )
}
