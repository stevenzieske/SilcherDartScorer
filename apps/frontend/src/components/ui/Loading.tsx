export default function Loading() {
    return (
        <div className="min-h-[50dvh] flex items-center justify-center gap-2 text-muted" role="status">
            <span className="spinner" aria-hidden="true" /> Loading…
        </div>
    )
}
