import { networkUrl, useNetworkStatus } from '../../hooks/useNetworkStatus'

/** Admin view of whether other devices can open the app, and what to do if not. */
export default function NetworkAccess() {
    const status = useNetworkStatus()
    if (status === undefined) return null

    return (
        <section className="mt-6 pt-4 border-t border-line" data-testid="network-access">
            <h2 className="font-bold mb-3">Network access</h2>
            {status === null ? (
                <p className="note note-warning">The app was not started through the proxy, so other devices cannot open it. Start it with <code>pnpm start</code>.</p>
            ) : !status.lanIp ? (
                <p className="note note-warning">This computer is not connected to a network. Connect it to your Wi-Fi or LAN.</p>
            ) : status.seenRemote ? (
                <p className="note note-success">Available in your network at <code>{networkUrl(status.lanIp, status.port)}</code>. The spectator screen shows the QR code.</p>
            ) : (
                <div className="note note-warning">
                    <p>No other device has reached the app yet, so the QR code is hidden.</p>
                    <p className="mt-2">Open <code>{networkUrl(status.lanIp, status.port)}</code> on your phone. If it does not load, a firewall on this computer is probably blocking it: allow TCP port {status.port} (and UDP port 5353 for <code>darts.local</code>), and check that the phone is in the same network.</p>
                </div>
            )}
        </section>
    )
}
