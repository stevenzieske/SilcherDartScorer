import { useEffect, useRef, useState } from 'react'
import type { MatchState } from '@dart/shared'

/** Announces a leg won in one of the watched matches. The last leg is left to the winner celebration. */
export default function LegWin({ states, getName }: { states: MatchState[]; getName: (id: string) => string }) {
    // Legs already seen per match: one that was won before the page loaded is not new
    const seen = useRef(new Map<string, number[]>())
    const [hit, setHit] = useState<{ playerId: string; score: string; key: number }>()

    useEffect(() => {
        for (const state of states) {
            const before = seen.current.get(state.matchId)
            seen.current.set(state.matchId, state.legsWon)
            if (!before || state.winnerId) continue
            const won = state.legsWon.map((legs, i) => legs - before[i])
            if (won.reduce((a, b) => a + b) !== 1) continue
            setHit({ playerId: state.players[won.indexOf(1)], score: state.legsWon.join(' – '), key: Date.now() })
        }
    }, [states])

    useEffect(() => {
        if (!hit) return
        const timer = setTimeout(() => setHit(undefined), 3000)
        return () => clearTimeout(timer)
    }, [hit])

    if (!hit) return null
    return (
        <div key={hit.key} className="one-eighty leg-win" role="status" data-testid="leg-win">
            <p className="one-eighty-score">Leg!</p>
            <p className="one-eighty-name">{getName(hit.playerId)}</p>
            <p className="leg-win-score">{hit.score}</p>
        </div>
    )
}
