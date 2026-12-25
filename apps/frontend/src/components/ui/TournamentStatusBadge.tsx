import type { Tournament } from '@dart/shared'

export default function TournamentStatusBadge({ status }: { status: Tournament['status'] }) {
    return (
        <span className={`badge shrink-0 ${status === 'active' ? 'badge-success' : ''}`}>
            {status.charAt(0).toUpperCase() + status.slice(1)}
        </span>
    )
}
