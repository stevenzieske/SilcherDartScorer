import { buildCheckoutDisplay } from '@dart/shared'
import type { DartInProgressData, Match, MatchState } from '@dart/shared'
import { CheckoutBar, playerStats } from '../ui/MatchBoard'
import Celebration from './Celebration'

export default function LiveMatchCard({ match, state, inProgress, celebrating, label, getName, onOpen }: {
    match: Match
    state?: MatchState
    inProgress?: DartInProgressData
    celebrating?: { winnerId: string; exiting: boolean }
    label?: string
    getName: (id: string) => string
    onOpen: () => void
}) {
    if (celebrating) {
        return (
            <div className={`bg-surface rounded-[var(--radius-lg)] border-2 border-warning overflow-hidden transition-all duration-500 ${
                celebrating.exiting ? 'opacity-0 scale-95' : 'opacity-100 scale-100'}`}>
                <Celebration winner={getName(celebrating.winnerId)} />
            </div>
        )
    }

    const currentIdx = state?.currentLeg.currentPlayerIndex ?? 0
    const legsWon = state?.legsWon ?? match.legsWon ?? [0, 0]
    const remaining = state?.currentLeg.remaining[currentIdx] ?? 0
    const checkout = buildCheckoutDisplay(
        inProgress?.remainingBefore ?? remaining,
        inProgress?.dartsThrown.map(d => d.notation) ?? [],
        inProgress?.runningRemaining ?? remaining,
        state?.rules.doubleOut ?? true,
    )

    return (
        <div onClick={onOpen}
            className={`bg-surface rounded-[var(--radius-lg)] border cursor-pointer overflow-hidden transition-colors ${
                label ? 'border-warning' : 'border-line hover:border-line-strong'}`}>
            <div className="p-4 md:p-5">
                {match.judgeName && <p className="text-xs text-muted text-center mb-2">Judge: {match.judgeName}</p>}
                {(label || match.board) && (
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-warning-text">{label}</span>
                        {match.board && <span className="text-xs text-muted">Board {match.board}</span>}
                    </div>
                )}
                <div className="flex items-stretch gap-2">
                    {match.players.map((playerId, i) => {
                        const active = state !== undefined && i === currentIdx
                        const score = i === currentIdx && inProgress ? inProgress.runningRemaining : (state?.currentLeg.remaining[i] ?? '—')
                        const bust = active && typeof score === 'number' && score < 0
                        const { darts, average } = playerStats(state?.currentLeg.turns ?? [], playerId)
                        return (
                            <div key={playerId} data-testid={`player-${playerId}`} aria-current={active || undefined}
                                className="turn-panel flex-1 min-w-0 px-1 py-2">
                                <p className={`truncate mb-1 ${active ? 'font-bold text-fg' : 'text-xs md:text-sm'}`}>{getName(playerId)}</p>
                                <p className={`text-4xl md:text-5xl font-bold tabular-nums ${bust ? 'text-danger' : ''}`}>{score}</p>
                                <p className="text-xs text-muted mt-1">{legsWon[i]}/{state?.rules.legsToWin ?? match.ruleLegsToWin ?? '?'} legs</p>
                                <p className="text-xs text-muted">{darts} darts · avg {average}</p>
                                {/* keeps both panels the same height */}
                                <p className={`mt-1 ${active ? '' : 'invisible'}`} aria-hidden={!active}>
                                    <span className="badge badge-success">{active ? '● Throwing' : ''}&nbsp;</span>
                                </p>
                            </div>
                        )
                    })}
                </div>
            </div>
            {checkout && <CheckoutBar hint={checkout} />}
            <div className="px-4 py-2.5 border-t border-line flex gap-2">
                {[0, 1, 2].map(i => {
                    const dart = inProgress?.dartsThrown[i]
                    return (
                        <div key={i} className={`flex-1 h-9 rounded-[var(--radius)] flex items-center justify-center text-xs font-bold border ${
                            dart ? 'bg-surface-2 border-line-strong text-fg' : 'bg-surface border-line text-muted'}`}>
                            {dart?.notation ?? '—'}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
