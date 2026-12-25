import { useEffect, useState } from 'react'
import http from '../api/client'
import { JUDGE_PIN_DROPPED, judgePin, storeJudgePin } from '../api/judgePin'

/** Who judges on this device: the name shown to spectators, and the PIN that allows scoring. */
export function useJudge() {
    const [name, setName] = useState(() => localStorage.getItem('judgeName') ?? '')
    const [pin, setPin] = useState(judgePin)
    // Asked again when a PIN is refused: the admin may just have switched it on
    const [pinRequired, setPinRequired] = useState(true)

    useEffect(() => {
        const load = () => http.get<{ judgePinRequired?: boolean }>('/auth/settings')
            .then(r => setPinRequired(r.data.judgePinRequired !== false))
            .catch(() => {})
        const dropped = () => { setPin(''); load() }
        load()
        window.addEventListener(JUDGE_PIN_DROPPED, dropped)
        return () => window.removeEventListener(JUDGE_PIN_DROPPED, dropped)
    }, [])

    function save(nextName: string, nextPin: string) {
        localStorage.setItem('judgeName', nextName)
        storeJudgePin(nextPin)
        setName(nextName)
        setPin(nextPin)
    }

    return { name, pin, pinRequired, signedIn: !!name && (!pinRequired || !!pin), save }
}
