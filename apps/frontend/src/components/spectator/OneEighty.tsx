import { useEffect, useRef, useState } from 'react'
import { countTurns, type MatchState } from '@dart/shared'

/** Bursts across the screen when one of the watched matches gets a new turn of 180. */
export default function OneEighty({ states, getName }: { states: MatchState[]; getName: (id: string) => string }) {
    // Turns already seen per match: a 180 that was there on load, or returns after an undo, is not new
    const seen = useRef(new Map<string, number>())
    const [hit, setHit] = useState<{ playerId: string; key: number }>()

    useEffect(() => {
        for (const state of states) {
            const before = seen.current.get(state.matchId)
            const turns = countTurns(state)
            seen.current.set(state.matchId, turns)
            if (before === undefined || turns !== before + 1) continue
            // Across legs: a turn that won a leg is already in previousLegs
            const last = [...state.previousLegs, state.currentLeg].flatMap(leg => leg.turns).at(-1)
            if (last?.turnScore === 180 && !last.isBust) setHit({ playerId: last.playerId, key: Date.now() })
        }
    }, [states])

    useEffect(() => {
        if (!hit) return
        const timer = setTimeout(() => setHit(undefined), 3000)
        return () => clearTimeout(timer)
    }, [hit])

    if (!hit) return null
    return (
        <div key={hit.key} className="one-eighty" role="status" data-testid="one-eighty">
            <p className="one-eighty-score">180!</p>
            <p className="one-eighty-name">{getName(hit.playerId)}</p>
        </div>
    )
}
