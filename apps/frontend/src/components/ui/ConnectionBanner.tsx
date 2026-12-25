import { useEffect, useState } from 'react'
import { socket } from '../../socket/socket.client'

export default function ConnectionBanner() {
    const [offline, setOffline] = useState(false)

    useEffect(() => {
        const lost = () => setOffline(true)
        const back = () => setOffline(false)
        socket.on('disconnect', lost)
        socket.on('connect_error', lost)
        socket.on('connect', back)
        return () => {
            socket.off('disconnect', lost)
            socket.off('connect_error', lost)
            socket.off('connect', back)
        }
    }, [])

    if (!offline) return null
    return (
        <div className="toasts bottom-auto right-auto top-1 left-1/2 -translate-x-1/2 pointer-events-none" role="status">
            <div className="toast toast-warning"><span className="spinner" aria-hidden="true" /> Reconnecting…</div>
        </div>
    )
}
