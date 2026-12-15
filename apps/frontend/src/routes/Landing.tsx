import { useNavigate } from 'react-router-dom'
import { socket } from '../socket/socket.client'
import { useThemeStore } from '../stores/theme.store'

export default function Landing() {
    const navigate = useNavigate()
    const { theme, toggle } = useThemeStore()

    function enter(path: string) {
        if (!socket.connected) socket.connect()
        navigate(path)
    }

    return (
        <div className="h-[100dvh] overflow-hidden bg-bg flex flex-col">
            {/* Top bar */}
            <div className="flex justify-between items-center px-4"
                style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
                <button
                    onClick={toggle}
                    title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                    className="w-9 h-9 flex items-center justify-center rounded-xl bg-surface hover:bg-surface-2 border border-line transition-colors text-base">
                    {theme === 'dark' ? '☀' : '☾'}
                </button>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => enter('/admin/players')}
                        className="bg-info/15 hover:bg-info/15 border border-info/40 text-info font-semibold text-sm px-4 py-2 rounded-xl transition-colors">
                        Players
                    </button>
                    <button
                        onClick={() => enter('/admin/login')}
                        className="bg-danger-soft hover:bg-danger-soft border border-danger text-danger font-semibold text-sm px-4 py-2 rounded-xl transition-colors">
                        Tournament Admin
                    </button>
                </div>
            </div>

            {/* Main content */}
            <div className="flex-1 flex flex-col items-center justify-center p-6 gap-8 animate-slide-up">
                <div className="text-center">
                    <h1 className="text-4xl font-bold text-fg tracking-tight">Silcher Dart Scorer</h1>
                    <p className="text-xs text-faint mt-1">v{__APP_VERSION__}</p>
                </div>

                <div className="flex flex-col gap-3 w-full max-w-xs">
                    <div className="grid grid-cols-2 gap-3">
                        <button onClick={() => enter('/spectator')}
                            className="bg-surface hover:bg-surface-2 border border-line hover:border-line-strong text-fg font-semibold py-6 rounded-2xl text-base transition-colors">
                            Spectator
                        </button>
                        <button onClick={() => enter('/judge')}
                            className="bg-surface hover:bg-surface-2 border border-line hover:border-line-strong text-fg font-semibold py-6 rounded-2xl text-base transition-colors">
                            Judge
                        </button>
                    </div>
                    <button onClick={() => enter('/stats')}
                        className="bg-surface hover:bg-surface-2 border border-line hover:border-line-strong text-fg font-semibold py-4 rounded-2xl text-base transition-colors w-full">
                        Stats
                    </button>

                    <div className="mt-4 pt-4 border-t border-line">
                        <button onClick={() => enter('/quick-match')}
                            className="bg-accent hover:bg-accent-dark text-accent-fg font-semibold py-4 rounded-2xl text-base transition-colors w-full">
                            Quick Match
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}
