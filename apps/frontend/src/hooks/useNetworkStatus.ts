import { useEffect, useState } from 'react'

/** What the host proxy knows about the network. It serves this itself, outside /api. */
export interface NetworkStatus {
    lanIp: string | null
    /** The host's address with its prefix length, e.g. 10.0.0.5/24 */
    subnet: string | null
    port: number
    seenRemote: boolean
}

export const networkUrl = (ip: string, port: number) => `http://${ip}${port === 80 ? '' : `:${port}`}`

/** undefined while loading, null when the app is not served through the proxy. */
export function useNetworkStatus() {
    const [status, setStatus] = useState<NetworkStatus | null>()
    useEffect(() => {
        const load = () => fetch('/proxy-status')
            .then(r => r.json())
            .then((s: NetworkStatus) => setStatus(typeof s.port === 'number' ? s : null))
            // Not JSON: something other than the proxy answered. No answer at all: unknown. By name: Safari's is no SyntaxError instance
            .catch(e => setStatus(e?.name === 'SyntaxError' ? null : undefined))
        load()
        const timer = setInterval(load, 5000)
        return () => clearInterval(timer)
    }, [])
    return status
}
