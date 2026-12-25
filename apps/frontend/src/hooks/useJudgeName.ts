import { useState } from 'react'

const KEY = 'judgeName'

/** The name this device judges under. A label for the spectators, not a login. */
export function useJudgeName() {
    const [name, setName] = useState(() => localStorage.getItem(KEY) ?? '')
    const save = (next: string) => {
        localStorage.setItem(KEY, next)
        setName(next)
    }
    return [name, save] as const
}
