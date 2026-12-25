import { isValidHex, randomHex } from './hex'

export interface PlayerDraft {
    name: string
    nickname: string
    color: string
}

export const newDraft = (): PlayerDraft => ({ name: '', nickname: '', color: randomHex() })

export function draftError(draft: PlayerDraft): string {
    if (!draft.name.trim()) return 'Enter a name'
    if (!isValidHex(draft.color)) return 'Enter a valid hex color'
    return ''
}

export const toPlayerBody = (draft: PlayerDraft) => ({
    name: draft.name.trim(),
    nickname: draft.nickname.trim() || undefined,
    avatarColor: draft.color,
})
