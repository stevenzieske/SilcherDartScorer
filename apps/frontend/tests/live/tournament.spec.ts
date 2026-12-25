/**
 * A whole tournament clicked through the real app: admin, judge and spectator.
 * Needs a running app with an empty database; `pnpm test:tournament` provides both.
 */
import { test, expect, Page } from '@playwright/test'

const NAMES = ['Alice', 'Bob', 'Carla', 'Dominik', 'Eva', 'Felix']
const PIN = '1234'

async function press(judge: Page, dart: string) {
    if (dart.startsWith('T')) await judge.getByRole('button', { name: 'Triple', exact: true }).click()
    if (dart.startsWith('D')) await judge.getByRole('button', { name: 'Double', exact: true }).click()
    await judge.getByRole('button', { name: dart, exact: true }).click()
}

/** Plays the open match on the judge pad; the player who throws first wins. */
async function score(judge: Page) {
    const matchId = judge.url().split('/').pop()!
    const state = async () => (await judge.request.get(`/api/matches/${matchId}/state`)).json()
    await expect(judge.getByRole('button', { name: '20', exact: true })).toBeEnabled()

    for (let turn = 0; (await state()).status !== 'match_complete'; turn++) {
        expect(turn, 'the match ends').toBeLessThan(10)
        const darts = turn % 2 === 1 ? ['20', '1', '5'] : turn === 0 ? ['T20', 'T20', 'T20'] : ['T20', 'T19', 'D2']
        const saved = judge.waitForResponse(r => r.url().endsWith(`/matches/${matchId}/throw`))
        for (const dart of darts) await press(judge, dart)
        expect((await saved).status()).toBe(201)
        // The screen is ready for the next turn, or shows the winner
        const done = (await state()).status === 'match_complete'
        await expect(done ? judge.getByRole('button', { name: 'Confirm and continue' })
            : judge.getByRole('button', { name: '20', exact: true })).toBeEnabled()
    }
    await judge.getByRole('button', { name: 'Confirm and continue' }).click()
}

/** Plays every match the judge list offers. */
async function judgeAll(judge: Page) {
    let played = 0
    for (;;) {
        await judge.goto('/judge')
        const start = judge.getByRole('button', { name: 'Start', exact: true })
        await expect(start.first().or(judge.getByText('No matches available right now'))).toBeVisible()
        if (!await start.count()) return played
        await start.first().click()
        await judge.getByRole('dialog').getByRole('button').first().click()
        await judge.waitForURL(/\/judge\/matches\//)
        await score(judge)
        played++
    }
}

test('six players, from the new tournament to the winner', async ({ browser }) => {
    test.setTimeout(240_000)
    const open = async () => (await browser.newContext()).newPage()
    const admin = await open()
    const judge = await open()
    const spectator = await open()
    const errors: string[] = []
    for (const page of [admin, judge, spectator]) page.on('pageerror', e => errors.push(e.message))

    for (const name of NAMES) {
        await admin.request.post('/api/players', { data: { name, avatarColor: '#6366f1' } })
    }

    await admin.goto('/admin/login')
    await admin.getByLabel('Admin PIN').fill(PIN)
    await admin.keyboard.press('Enter')
    await admin.getByRole('button', { name: 'New tournament' }).click()
    await admin.getByLabel('Tournament name').fill('Dress rehearsal')
    await admin.getByRole('button', { name: '301' }).click()
    await admin.getByLabel('League legs').fill('1')
    await admin.getByLabel('Knockout legs').fill('1')
    for (const name of NAMES) await admin.getByRole('button', { name }).click()
    await admin.getByRole('button', { name: 'Create tournament' }).click()
    await admin.getByRole('button', { name: /Dress rehearsal/ }).click()
    await admin.getByRole('button', { name: 'Start tournament' }).click()
    await expect(admin.getByRole('heading', { name: 'League matches' })).toBeVisible()

    const id = admin.url().split('/').pop()!
    await spectator.goto(`/spectator/tournaments/${id}`)
    await expect(spectator.getByTestId('bracket')).toContainText('1st')

    // One match watched from the start: the spectator sees it live and then celebrated
    await judge.goto('/judge')
    await judge.getByLabel('Your name').fill('Kim')
    await judge.getByLabel('Judge PIN').fill('4321')
    await judge.getByRole('button', { name: 'Continue' }).click()
    await judge.getByRole('button', { name: 'Start', exact: true }).first().click()
    await judge.getByRole('dialog').getByRole('button').first().click()
    await judge.waitForURL(/\/judge\/matches\//)
    await expect(spectator.getByText('Throwing')).toBeVisible()
    await expect(spectator.getByText('Judge: Kim')).toBeVisible()
    await score(judge)
    await expect(spectator.getByTestId('celebration')).toBeVisible()

    expect(await judgeAll(judge)).toBe(8) // 9 league matches, one already played

    await admin.reload()
    await admin.getByRole('button', { name: 'Advance to knockout' }).click()
    await admin.getByRole('dialog').getByRole('button', { name: 'Advance' }).click()
    await expect(admin.getByRole('heading', { name: 'Semi-Finals' })).toBeVisible()

    expect(await judgeAll(judge)).toBe(4) // two semi-finals, the final and third place

    const tournament = await (await admin.request.get(`/api/tournaments/${id}`)).json()
    expect(tournament.status).toBe('completed')
    expect(Object.values(tournament.placements).sort()).toEqual([1, 2, 3, 4])

    await spectator.reload()
    await expect(spectator.getByText('Completed').first()).toBeVisible()
    await expect(spectator.getByTestId('bracket')).not.toContainText('TBD')
    expect(errors).toEqual([])
})
