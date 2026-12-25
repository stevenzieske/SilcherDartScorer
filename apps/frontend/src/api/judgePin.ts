const KEY = 'judgePin'

/** The server refused the stored PIN; screens ask for it again. */
export const JUDGE_PIN_DROPPED = 'judge-pin-dropped'

export const judgePin = () => localStorage.getItem(KEY) ?? ''
export const storeJudgePin = (pin: string) => localStorage.setItem(KEY, pin)

export function dropJudgePin() {
    localStorage.removeItem(KEY)
    window.dispatchEvent(new Event(JUDGE_PIN_DROPPED))
}
