import { useEffect, useRef } from 'react'
import { countTurns, type MatchState } from '@dart/shared'
import { useShows } from '../../stores/show.store'

const OVERLAY_MS = 3000
export const MATCH_WIN_MS = 5000

/**
 * Queues a 180 or a won leg of the watched matches and shows the full-screen ones (180, match win)
 * when it is their turn. A won leg is shown by the screen, in its match card.
 * The match win is queued by the screen itself, whose effects run after this one.
 */
export default function Celebrations({ states, getName }: { states: MatchState[]; getName: (id: string) => string }) {
    // What was already there on load, or returns after an undo, is not new
    const seen = useRef(new Map<string, { turns: number; legsWon: number[] }>())
    const show = useShows(s => s.queue[0])
    const play = useShows(s => s.play)
    const clear = useShows(s => s.clear)

    useEffect(() => {
        for (const state of states) {
            const before = seen.current.get(state.matchId)
            const turns = countTurns(state)
            seen.current.set(state.matchId, { turns, legsWon: state.legsWon })
            if (!before) continue

            // Across legs: a turn that won a leg is already in previousLegs
            const last = [...state.previousLegs, state.currentLeg].flatMap(leg => leg.turns).at(-1)
            if (turns === before.turns + 1 && last?.turnScore === 180 && !last.isBust) {
                play({ id: `180-${state.matchId}-${turns}`, kind: '180', matchId: state.matchId, playerId: last.playerId, ms: OVERLAY_MS })
            }

            // The leg that wins the match is left to the match celebration
            const won = state.legsWon.map((legs, i) => legs - before.legsWon[i])
            if (!state.winnerId && won.reduce((a, b) => a + b) === 1) {
                const score = state.legsWon.join(' – ')
                play({ id: `leg-${state.matchId}-${score}`, kind: 'leg', matchId: state.matchId, playerId: state.players[won.indexOf(1)], score, ms: OVERLAY_MS })
            }
        }
    }, [states])

    useEffect(() => clear, [])

    if (show?.kind === '180') return (
        <div key={show.id} className="one-eighty" role="status" data-testid="one-eighty">
            <p className="one-eighty-score">180!</p>
            <p className="one-eighty-name">{getName(show.playerId)}</p>
        </div>
    )
    if (show?.kind === 'match') return (
        <div key={show.id} className="one-eighty match-win" role="status" data-testid="match-win">
            <p className="one-eighty-score">Winner!</p>
            <p className="one-eighty-name">{getName(show.playerId)}</p>
            <p className="match-win-label">Match complete</p>
        </div>
    )
    return null
}
