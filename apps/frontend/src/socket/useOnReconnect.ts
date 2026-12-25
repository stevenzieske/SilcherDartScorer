import { useEffect } from 'react'
import { socket } from './socket.client'

/** The server forgets rooms and judge claims when a socket drops, so screens ask again. */
export function useOnReconnect(restore: () => void) {
    useEffect(() => {
        socket.io.on('reconnect', restore)
        return () => { socket.io.off('reconnect', restore) }
    })
}
