import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Moon, Sun } from 'lucide-react'
import { useThemeStore } from '../../stores/theme.store'

/** T-Rext top bar: back, the app's "S" tile, page title, page actions, theme switch. */
export default function PageHeader({ title, back, backLabel = 'Back', onBack, children }: {
    title?: string
    back?: string | true
    backLabel?: string
    onBack?: () => void
    children?: ReactNode
}) {
    const navigate = useNavigate()
    const { theme, toggle } = useThemeStore()
    const goBack = onBack ?? (back === true ? () => navigate(-1) : back ? () => navigate(back) : undefined)
    const themeLabel = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'

    return (
        <header className="topbar shrink-0"
            style={{ height: 'calc(var(--topbar-height) + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
            {goBack && (
                <button type="button" onClick={goBack} className="btn btn-ghost btn-icon" aria-label={backLabel} title={backLabel}>
                    <ArrowLeft size={16} />
                </button>
            )}
            <div className="brand min-w-0 flex-1">
                <span className="brand-tile shrink-0" aria-hidden="true">S</span>
                {title && <h1 className="truncate text-[17px]">{title}</h1>}
            </div>
            {children}
            <button type="button" onClick={toggle} className="btn btn-ghost btn-icon" aria-label={themeLabel} title={themeLabel}>
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
        </header>
    )
}
