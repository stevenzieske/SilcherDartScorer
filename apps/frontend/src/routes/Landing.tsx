import { useLocation, useNavigate } from 'react-router-dom'
import { socket } from '../socket/socket.client'
import PageHeader from '../components/ui/PageHeader'

export default function Landing() {
    const navigate = useNavigate()
    const removed = useLocation().state?.removed

    function enter(path: string) {
        if (!socket.connected) socket.connect()
        navigate(path)
    }

    return (
        <div className="h-[100dvh] overflow-hidden bg-bg flex flex-col">
            <PageHeader>
                <button type="button" onClick={() => enter('/admin/players')} className="btn btn-outline">Players</button>
                <button type="button" onClick={() => enter('/admin/login')} className="btn btn-outline">Admin</button>
            </PageHeader>

            <main className="flex-1 flex flex-col items-center justify-center p-6 gap-8 animate-slide-up">
                <div className="text-center">
                    <h1 className="text-3xl font-extrabold tracking-tight">Silcher Dart Scorer</h1>
                    <p className="text-xs text-muted mt-1">v{__APP_VERSION__}</p>
                </div>

                {removed && <p className="note note-warning max-w-xs" role="status">The admin removed you from that match.</p>}

                <div className="flex flex-col gap-3 w-full max-w-xs">
                    <div className="grid grid-cols-2 gap-3">
                        <button type="button" onClick={() => enter('/spectator')} className="btn btn-secondary py-6 text-base">Spectator</button>
                        <button type="button" onClick={() => enter('/judge')} className="btn btn-secondary py-6 text-base">Judge</button>
                    </div>
                    <button type="button" onClick={() => enter('/stats')} className="btn btn-secondary btn-block py-4 text-base">Stats</button>
                    <div className="pt-4 mt-1 border-t border-line">
                        <button type="button" onClick={() => enter('/quick-match')} className="btn btn-primary btn-block py-4 text-base">
                            Quick match
                        </button>
                    </div>
                </div>
            </main>
        </div>
    )
}
