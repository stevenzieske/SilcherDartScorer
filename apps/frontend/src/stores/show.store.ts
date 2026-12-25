import { create } from 'zustand'

/** Something worth a celebration on the spectator screens. */
export interface Show {
    id: string
    kind: '180' | 'leg' | 'match'
    matchId: string
    playerId: string
    ms: number
    score?: string
    done?: () => void
}

let timer: number | undefined

/** Celebrations play one after another: the first in the queue is on screen. */
export const useShows = create<{
    queue: Show[]
    play: (show: Show) => void
    drop: (id: string) => void
    clear: () => void
}>((set, get) => {
    function run() {
        clearTimeout(timer)
        const show = get().queue[0]
        if (show) timer = window.setTimeout(() => {
            set({ queue: get().queue.slice(1) })
            run()
            show.done?.()
        }, show.ms)
    }
    return {
        queue: [],
        play(show) {
            const { queue } = get()
            if (queue.some(s => s.id === show.id)) return
            set({ queue: [...queue, show] })
            if (!queue.length) run()
        },
        drop(id) {
            const { queue } = get()
            set({ queue: queue.filter(s => s.id !== id) })
            if (queue[0]?.id === id) run()
        },
        clear() {
            clearTimeout(timer)
            set({ queue: [] })
        },
    }
})
