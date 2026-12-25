import { networkUrl, useNetworkStatus } from '../../hooks/useNetworkStatus'

// A proxy that was started before an update does not send the subnet yet
const Command = ({ children }: { children: string }) => children.includes('from undefined')
    ? <p className="mt-1">Restart the app to see the command.</p>
    : <code className="block mt-1 select-all break-words">{children}</code>

/** Admin view of whether other devices can open the app, and what to do if not. */
export default function NetworkAccess() {
    const status = useNetworkStatus()
    if (status === undefined) return null

    const rule = status?.lanIp ? `from ${status.subnet} to any port ${status.port} proto tcp` : null

    return (
        <section className="mt-6 pt-4 border-t border-line" data-testid="network-access">
            <h2 className="font-bold mb-3">Network access</h2>
            {status === null ? (
                <p className="note note-warning">The app was not started through the proxy, so other devices cannot open it. Start it with <code>pnpm start</code>.</p>
            ) : !status.lanIp ? (
                <p className="note note-warning">This computer is not connected to a network. Connect it to your Wi-Fi or LAN.</p>
            ) : status.seenRemote ? (
                <>
                    <p className="note note-success">Available in your network at <code>{networkUrl(status.lanIp, status.port)}</code>. The spectator screen shows the QR code.</p>
                    <details className="mt-2 text-sm">
                        <summary className="cursor-pointer">Close the firewall again</summary>
                        <p className="mt-2">If you opened it with <code>ufw</code> (Linux), remove the rule after the tournament:</p>
                        <Command>{`sudo ufw delete allow ${rule}`}</Command>
                    </details>
                </>
            ) : (
                <div className="note note-warning">
                    <p>No other device has reached the app yet, so the QR code is hidden.</p>
                    <p className="mt-2">Open <code>{networkUrl(status.lanIp, status.port)}</code> on your phone. If it does not load, a firewall on this computer is probably blocking it. Check that the phone is in the same network, then allow TCP port {status.port}. With <code>ufw</code> (Linux):</p>
                    <Command>{`sudo ufw allow ${rule}`}</Command>
                    <p className="mt-2">To close it again after the tournament:</p>
                    <Command>{`sudo ufw delete allow ${rule}`}</Command>
                    <p className="mt-2">With another firewall, allow and later remove incoming TCP port {status.port} in its settings.</p>
                </div>
            )}
        </section>
    )
}
