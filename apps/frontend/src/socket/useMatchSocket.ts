import { useEffect } from 'react'
import { socket } from './socket.client'
import { EVENTS } from '@dart/shared'
import type { DartInProgressData, MatchState } from '@dart/shared'
import { useMatchStore } from '../stores/match.store'
import { useTournamentStore } from '../stores/tournament.store'
import http from '../api/client'
import { useOnReconnect } from './useOnReconnect'

export function useMatchSocket(matchId: string, tournamentId?: string) {
    const { setMatchState, setInProgress } = useMatchStore()
    const { updateStandings } = useTournamentStore()

    useOnReconnect(() => {
        setInProgress(null)
        socket.emit(EVENTS.SUBSCRIBE_MATCH, matchId)
        if (tournamentId) socket.emit(EVENTS.SUBSCRIBE_TOURNAMENT, tournamentId)
        // setState, not setMatchState: that would drop the darts the server just re-sent
        http.get<MatchState>(`/matches/${matchId}/state`)
            .then(r => useMatchStore.setState({ matchState: r.data }))
            .catch(() => {})
    })

    useEffect(() => {
        let socketStateReceived = false
        let left = false
        if (!socket.connected) socket.connect()

        // Seed initial state via HTTP; skip if socket delivers a fresher state first
        http.get<MatchState>(`/matches/${matchId}/state`)
            .then(r => { if (!socketStateReceived && !left) setMatchState(r.data) })
            .catch(() => {})

        socket.emit(EVENTS.SUBSCRIBE_MATCH, matchId)
        if (tournamentId) socket.emit(EVENTS.SUBSCRIBE_TOURNAMENT, tournamentId)

        // Rooms joined by earlier screens stay joined, so other matches report here too
        const handleInProgress = (data: DartInProgressData) => { if (data.matchId === matchId) setInProgress(data) }
        const handleMatchState = (state: MatchState) => {
            if (state.matchId !== matchId) return
            socketStateReceived = true
            setMatchState(state)
        }

        socket.on(EVENTS.MATCH_STATE, handleMatchState)
        socket.on(EVENTS.DART_IN_PROGRESS, handleInProgress)
        socket.on(EVENTS.LEAGUE_STANDINGS, updateStandings)

        return () => {
            left = true
            socket.off(EVENTS.MATCH_STATE, handleMatchState)
            socket.off(EVENTS.DART_IN_PROGRESS, handleInProgress)
            socket.off(EVENTS.LEAGUE_STANDINGS, updateStandings)
        }
    }, [matchId])
}
