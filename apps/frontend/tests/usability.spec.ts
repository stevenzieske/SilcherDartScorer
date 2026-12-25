import { test, expect, Page, WebSocketRoute } from '@playwright/test'

const players = [
    { _id: 'p1', name: 'Alice', avatarColor: '#6366f1' },
    { _id: 'p2', name: 'Bob', avatarColor: '#10b981' },
]
const rules = { startingScore: 501, legsToWin: 2, setsToWin: 0, doubleIn: false, doubleOut: true }
const match = { _id: 'm1', status: 'active', players: ['p1', 'p2'], isQuickMatch: false, legsWon: [0, 0] }
const state = {
    matchId: 'm1', status: 'in_progress', rules, legsWon: [0, 0], setsWon: [0, 0],
    currentLeg: { legNumber: 1, currentPlayerIndex: 0, remaining: [501, 501], turns: [] },
    previousLegs: [],
}

const api = (path: string) => (url: URL) => url.pathname === `/api${path}`

/** Minimal Socket.IO server: records what the client emits and lets a test drop the connection. */
async function mockSocket(page: Page, claimOk = true, reason?: string) {
    const sockets: WebSocketRoute[] = []
    const emitted: string[] = []
    const claims: { judgeName?: string; pin?: string }[] = []
    await page.routeWebSocket(/socket\.io/, ws => {
        sockets.push(ws)
        ws.onMessage(msg => {
            const text = String(msg)
            if (text.startsWith('40')) ws.send('40{"sid":"s"}')
            else if (text.startsWith('42')) {
                const [, ackId, json] = /^42(\d*)(.*)/.exec(text)!
                const [event, data] = JSON.parse(json)
                if (event === 'judge:claim') claims.push(data)
                emitted.push(event)
                if (event === 'judge:claim') ws.send(`43${ackId}[{"ok":${claimOk}${reason ? `,"reason":"${reason}"` : ''}}]`)
            }
        })
        ws.send('0{"sid":"e","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}')
    })
    const push = (event: string, data: unknown) => sockets[sockets.length - 1].send('42' + JSON.stringify([event, data]))
    return { emitted, claims, push, drop: () => sockets[sockets.length - 1].close() }
}

async function mockMatch(page: Page) {
    // Only on the first load, so a test that drops the PIN stays without it
    await page.addInitScript(() => {
        if (sessionStorage.getItem('set')) return
        sessionStorage.setItem('set', '1')
        localStorage.setItem('judgeName', 'Kim')
        localStorage.setItem('judgePin', '4321')
    })
    await page.route(api('/players'), r => r.fulfill({ json: players }))
    await page.route(api('/matches/m1'), r => r.fulfill({ json: match }))
    await page.route(api('/matches/m1/state'), r => r.fulfill({ json: state }))
}

test('deleting a player asks first', async ({ page }) => {
    let deletes = 0
    await page.route(api('/players'), r => r.fulfill({ json: players }))
    await page.route(api('/players/p1'), r => { deletes++; return r.fulfill({ json: {} }) })
    await page.goto('/admin/players')

    await page.getByRole('button', { name: 'Delete' }).first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('Alice')
    expect(deletes).toBe(0)

    await dialog.getByRole('button', { name: 'Delete' }).click()
    await expect.poll(() => deletes).toBe(1)
})

test('a failed turn keeps its darts and can be retried', async ({ page }) => {
    await mockSocket(page)
    await mockMatch(page)
    const bodies: { darts: string[] }[] = []
    await page.route(api('/matches/m1/throw'), r => {
        bodies.push(r.request().postDataJSON())
        return r.fulfill(bodies.length === 1 ? { status: 500, json: {} } : { json: {} })
    })
    await page.goto('/judge/matches/m1')

    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '20', exact: true }).click()
    await page.getByRole('button', { name: 'Retry' }).click()

    await expect.poll(() => bodies.length).toBe(2)
    expect(bodies[1].darts).toEqual(['20', '20', '20'])
})

test('a dropped connection is shown and the match is subscribed again', async ({ page }) => {
    const socket = await mockSocket(page)
    await mockMatch(page)
    await page.goto('/judge/matches/m1')
    const count = (event: string) => socket.emitted.filter(e => e === event).length
    await expect.poll(() => count('judge:claim')).toBe(1)

    await socket.drop()

    await expect(page.getByText('Reconnecting')).toBeVisible()
    await expect.poll(() => count('subscribe:match')).toBe(2)
    await expect.poll(() => count('judge:claim')).toBe(2)
    await expect(page.getByText('Reconnecting')).toBeHidden()
})

test('a match another judge holds cannot be scored', async ({ page }) => {
    await mockSocket(page, false)
    await mockMatch(page)
    await page.goto('/judge/matches/m1')

    await expect(page.getByText('Another judge is scoring this match')).toBeVisible()
    await expect(page.getByRole('button', { name: '20', exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
})

test('a turn the server already has is not reported as lost', async ({ page }) => {
    await mockSocket(page)
    await mockMatch(page)
    let stored: string[] = []
    await page.route(api('/matches/m1/state'), r => r.fulfill({ json: stored.length
        ? { ...state, currentLeg: { ...state.currentLeg, turns: [{ playerId: 'p1', darts: stored.map(notation => ({ notation, score: 20 })), turnScore: 60 }] } }
        : state }))
    await page.route(api('/matches/m1/throw'), r => {
        stored = r.request().postDataJSON().darts
        return r.fulfill({ status: 409, json: {} })
    })
    await page.goto('/judge/matches/m1')

    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '20', exact: true }).click()

    await expect(page.getByRole('button', { name: '20', exact: true })).toBeEnabled()
    await expect(page.getByRole('alert')).toBeHidden()
})

const otherState = { ...state, matchId: 'm2', currentLeg: { ...state.currentLeg, remaining: [77, 77] } }

for (const [screen, url] of [['judge', '/judge/matches/m1'], ['spectator', '/spectator/tournaments/t1/matches/m1']]) {
    test(`the ${screen} screen ignores updates of another match`, async ({ page }) => {
        const socket = await mockSocket(page)
        await mockMatch(page)
        await page.goto(url)
        await expect(page.getByText('501').first()).toBeVisible()
        await expect.poll(() => socket.emitted).toContain('subscribe:match')

        socket.push('match:state', { ...state, currentLeg: { ...state.currentLeg, remaining: [441, 501] } })
        await expect(page.getByText('441')).toBeVisible()

        socket.push('match:state', otherState)
        socket.push('dart:in_progress', { matchId: 'm2', dartsThrown: [{ notation: 'T19', score: 57 }], runningRemaining: 20, remainingBefore: 77 })
        await page.waitForTimeout(300)

        await expect(page.getByText('441')).toBeVisible()
        await expect(page.getByText('77')).toHaveCount(0)
        await expect(page.getByText('T19', { exact: true })).toHaveCount(0)
    })
}

test('a new match does not show the previous one while loading', async ({ page }) => {
    await mockSocket(page)
    await mockMatch(page)
    await page.route(api('/matches/m1/state'), r => r.fulfill({ json: { ...state, status: 'match_complete', winnerId: 'p1' } }))
    await page.route(api('/matches/m2'), r => r.fulfill({ json: { ...match, _id: 'm2' } }))
    await page.route(api('/matches/m2/state'), () => {})
    await page.goto('/judge/matches/m1')
    await expect(page.getByText('wins the match')).toBeVisible()

    await page.evaluate(() => { history.pushState({}, '', '/judge/matches/m2'); dispatchEvent(new PopStateEvent('popstate')) })

    await expect(page.getByText('wins the match')).toBeHidden()
})

test('a late answer for the previous match does not replace the new one', async ({ page }) => {
    await mockSocket(page)
    await mockMatch(page)
    let answerOld = async () => {}
    await page.route(api('/matches/m1/state'), r => { answerOld = () => r.fulfill({ json: state }) })
    await page.route(api('/matches/m2'), r => r.fulfill({ json: { ...match, _id: 'm2' } }))
    await page.route(api('/matches/m2/state'), r => r.fulfill({ json: { ...state, matchId: 'm2', currentLeg: { ...state.currentLeg, remaining: [77, 88] } } }))
    await page.goto('/judge/matches/m1')
    await expect(page.getByText('Alice').first()).toBeVisible()
    await page.evaluate(() => { history.pushState({}, '', '/judge/matches/m2'); dispatchEvent(new PopStateEvent('popstate')) })
    await expect(page.getByText('77')).toBeVisible()

    const delivered = page.waitForResponse(r => r.url().endsWith('/api/matches/m1/state'))
    await answerOld()
    await (await delivered).finished()
    await page.waitForTimeout(200)

    await expect(page.getByText('77')).toBeVisible()
})

test('with sets, the legs shown are those of the current set', async ({ page }) => {
    await mockSocket(page)
    await mockMatch(page)
    await page.route(api('/matches/m1/state'), r => r.fulfill({
        json: { ...state, rules: { ...rules, setsToWin: 2 }, legsWon: [3, 2], legsWonInSet: [1, 0], setsWon: [1, 1] },
    }))
    await page.goto('/judge/matches/m1')

    await expect(page.getByText('1/2 legs')).toBeVisible()
    await expect(page.getByText('3/2 legs')).toHaveCount(0)
})

async function mockTournament(page: Page, matches: unknown[]) {
    await page.route(api('/players'), r => r.fulfill({ json: players }))
    await page.route(api('/tournaments/t1'), r => r.fulfill({ json: {
        _id: 't1', name: 'Cup', status: 'active', players: ['p1', 'p2'], standings: [], knockoutRounds: [], rules: { knockoutSize: 4 },
    } }))
    await page.route(url => url.pathname === '/api/matches', r => r.fulfill({ json: matches }))
}

test('a match finished live shows its score', async ({ page }) => {
    const socket = await mockSocket(page)
    await mockTournament(page, [{ ...match, leagueRound: 1 }])
    await page.route(api('/matches/m1/state'), r => r.fulfill({ json: state }))
    await page.goto('/spectator/tournaments/t1')
    await expect(page.getByText('Live').first()).toBeVisible()
    await expect.poll(() => socket.emitted).toContain('subscribe:match')

    socket.push('match:state', { ...state, status: 'match_complete', winnerId: 'p1', legsWon: [2, 1] })

    await expect(page.getByText('2–1')).toBeVisible({ timeout: 8000 })
})

test('the knockout matches appear without a reload', async ({ page }) => {
    const socket = await mockSocket(page)
    const matches: unknown[] = []
    await mockTournament(page, matches)
    await page.goto('/spectator/tournaments/t1')
    await expect(page.getByText('No matches yet')).toBeVisible()
    await expect.poll(() => socket.emitted).toContain('subscribe:tournament')

    matches.push({ ...match, status: 'pending', leagueRound: null, roundName: 'Semi-Finals' })
    socket.push('phase:changed', { phase: 'knockout', knockoutRounds: [] })

    await expect(page.getByText('Semi-Finals')).toBeVisible()
})

test('a nickname can be removed', async ({ page }) => {
    await page.route(api('/players'), r => r.fulfill({ json: [{ ...players[0], nickname: 'Ace' }] }))
    let body: { nickname?: string } = {}
    await page.route(api('/players/p1'), r => { body = r.request().postDataJSON(); return r.fulfill({ json: {} }) })
    await page.goto('/admin/players')

    await page.getByRole('button', { name: 'Edit' }).click()
    await page.getByRole('dialog').getByLabel('Nickname (optional)').fill('')
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()

    await expect.poll(() => body.nickname).toBe('')
})

const pinCheck = (page: Page) => page.route(api('/auth/judge'), r =>
    r.fulfill({ status: r.request().headers().authorization === 'Bearer 4321' ? 200 : 401, json: {} }))

test('a judge gives name and PIN before the match is claimed', async ({ page }) => {
    const socket = await mockSocket(page)
    await pinCheck(page)
    await page.route(api('/players'), r => r.fulfill({ json: players }))
    await page.route(api('/matches/m1'), r => r.fulfill({ json: match }))
    await page.route(api('/matches/m1/state'), r => r.fulfill({ json: state }))
    await page.goto('/judge/matches/m1')

    await page.getByLabel('Your name').fill('  Kim  ')
    await page.getByLabel('Judge PIN').fill('0000')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByRole('alert')).toContainText('Incorrect PIN')
    expect(socket.claims).toHaveLength(0)

    await page.getByLabel('Judge PIN').fill('4321')
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect.poll(() => socket.claims.map(c => [c.judgeName, c.pin])).toEqual([['Kim', '4321']])
    await expect(page.getByRole('button', { name: '20', exact: true })).toBeVisible()
})

test('a turn refused for the PIN is kept and sent with the new one', async ({ page }) => {
    await mockSocket(page)
    await mockMatch(page)
    await pinCheck(page)
    const sent: (string | undefined)[] = []
    await page.route(api('/matches/m1/throw'), r => {
        sent.push(r.request().headers().authorization)
        return r.fulfill({ status: sent.length === 1 ? 401 : 201, json: {} })
    })
    await page.goto('/judge/matches/m1')

    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '20', exact: true }).click()
    await page.getByLabel('Judge PIN').fill('4321')
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.getByRole('button', { name: 'Retry' }).click()

    await expect.poll(() => sent).toEqual(['Bearer 4321', 'Bearer 4321'])
})

test('a claim refused for the PIN asks for it again', async ({ page }) => {
    await mockSocket(page, false, 'pin')
    await mockMatch(page)
    await page.goto('/judge/matches/m1')

    await expect(page.getByLabel('Judge PIN')).toBeVisible()
    await expect(page.getByLabel('Your name')).toHaveValue('Kim')
})

test('the match list asks for name and PIN once and lets the name be changed', async ({ page }) => {
    await mockSocket(page)
    await pinCheck(page)
    await page.route(api('/players'), r => r.fulfill({ json: players }))
    await page.route(url => url.pathname === '/api/matches', r => r.fulfill({ json: [] }))
    await page.goto('/judge')

    await page.getByLabel('Your name').fill('Kim')
    await page.getByLabel('Judge PIN').fill('4321')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByText('Judging as Kim')).toBeVisible()
    await page.reload()
    await expect(page.getByText('Judging as Kim')).toBeVisible()

    await page.getByRole('button', { name: 'Change' }).click()
    await expect(page.getByLabel('Your name')).toHaveValue('Kim')
    await expect(page.getByLabel('Judge PIN')).toHaveCount(0)
})

test('the judge sees the new board after an undo moved the match', async ({ page }) => {
    let board = 1
    await mockSocket(page)
    await mockMatch(page)
    await page.route(api('/matches/m1'), r => r.fulfill({ json: { ...match, board } }))
    await page.route(api('/matches/m1/undo'), r => { board = 2; return r.fulfill({ json: { undoneNotations: [] } }) })
    await page.goto('/judge/matches/m1')
    await expect(page.getByText('Board 1')).toBeVisible()

    await page.getByRole('button', { name: 'Undo' }).click()

    await expect(page.getByText('Board 2')).toBeVisible()
})

const settings = (page: Page, judgePinRequired: boolean) =>
    page.route(api('/auth/settings'), r => r.fulfill({ json: { judgePinRequired } }))

test('a judge gives only a name while the PIN is switched off', async ({ page }) => {
    const socket = await mockSocket(page)
    await settings(page, false)
    await page.route(api('/players'), r => r.fulfill({ json: players }))
    await page.route(api('/matches/m1'), r => r.fulfill({ json: match }))
    await page.route(api('/matches/m1/state'), r => r.fulfill({ json: state }))
    await page.goto('/judge/matches/m1')

    await page.getByLabel('Your name').fill('Kim')
    await expect(page.getByLabel('Judge PIN')).toHaveCount(0)
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect.poll(() => socket.claims.map(c => c.judgeName)).toEqual(['Kim'])
    await expect(page.getByRole('button', { name: '20', exact: true })).toBeVisible()
})

test('the admin switches the judge PIN off', async ({ page }) => {
    let required = true
    await page.route(api('/tournaments'), r => r.fulfill({ json: [] }))
    await page.route(api('/auth/settings'), r => {
        if (r.request().method() === 'PATCH') required = r.request().postDataJSON().judgePinRequired
        return r.fulfill({ json: { judgePinRequired: required } })
    })
    await page.goto('/admin')
    const toggle = page.getByRole('switch', { name: 'Judges need a PIN' })
    await expect(toggle).toHaveAttribute('aria-checked', 'true')

    await toggle.click()

    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByText('anyone on your network can')).toBeVisible()
    expect(required).toBe(false)
})

test('a judge removed by the admin lands on the start screen', async ({ page }) => {
    const socket = await mockSocket(page)
    await mockMatch(page)
    await page.goto('/judge/matches/m1')
    await expect.poll(() => socket.claims.length).toBe(1)

    socket.push('judge:removed', { matchId: 'm1' })

    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('status')).toContainText('removed you')
})

test('the admin removes the judge of a match', async ({ page }) => {
    await mockSocket(page)
    let judgeName: string | null = 'Kim'
    await page.route(api('/players'), r => r.fulfill({ json: players }))
    await page.route(api('/tournaments/t1'), r => r.fulfill({ json: {
        _id: 't1', name: 'Cup', status: 'active', phase: 'league', players: ['p1', 'p2'], standings: [], knockoutRounds: [],
        leagueRounds: [{ roundNumber: 1, matches: [{ matchId: 'm1', matchOrder: 1 }] }], rules: { knockoutSize: 4 },
    } }))
    await page.route(url => url.pathname === '/api/matches', r => r.fulfill({ json: [{ ...match, judgeName, leagueRound: 1 }] }))
    await page.route(api('/matches/m1/judge'), r => { judgeName = null; return r.fulfill({ json: {} }) })
    await page.goto('/admin/tournaments/t1')

    await page.getByRole('button', { name: 'Remove judge' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()

    await expect(page.getByText('Judge: Kim')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Remove judge' })).toHaveCount(0)
})
