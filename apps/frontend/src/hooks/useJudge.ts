import { useEffect, useState } from 'react'
import { JUDGE_PIN_DROPPED, judgePin, storeJudgePin } from '../api/judgePin'

/** Who judges on this device: the name shown to spectators, and the PIN that allows scoring. */
export function useJudge() {
    const [name, setName] = useState(() => localStorage.getItem('judgeName') ?? '')
    const [pin, setPin] = useState(judgePin)

    useEffect(() => {
        const dropped = () => setPin('')
        window.addEventListener(JUDGE_PIN_DROPPED, dropped)
        return () => window.removeEventListener(JUDGE_PIN_DROPPED, dropped)
    }, [])

    function save(nextName: string, nextPin: string) {
        localStorage.setItem('judgeName', nextName)
        storeJudgePin(nextPin)
        setName(nextName)
        setPin(nextPin)
    }

    return { name, pin, save }
}
