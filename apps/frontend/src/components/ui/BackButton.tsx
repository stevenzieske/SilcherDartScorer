import { useNavigate } from 'react-router-dom'

interface Props {
    to?: string
    label: string
}

export default function BackButton({ to, label }: Props) {
    const navigate = useNavigate()
    return (
        <button
            onClick={() => to ? navigate(to) : navigate(-1)}
            className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg bg-surface hover:bg-surface-2 border border-line hover:border-line-strong px-3 py-1.5 rounded-xl transition-colors">
            ← {label}
        </button>
    )
}
