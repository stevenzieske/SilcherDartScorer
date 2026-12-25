import { test, expect, Page, WebSocketRoute } from '@playwright/test'

const players = [
    { _id: 'p1', name: 'Alice', avatarColor: '#6366f1' },
    { _id: 'p2', name: 'Bob', avatarColor: '#10b981' },
]
const rules = { startingScore: 501, legsToWin: 2, setsToWin: 0, doubleIn: false, doubleOut: true }
const match = { _id: 'm1', status: 'active', players: ['p1', 'p2'], leagueRound: 1, legsWon: [0, 0] }
const turn = (playerId: string, notation: string, score: number, remainingAfter: number) => ({
    playerId, darts: [{ notation, score }], turnScore: score, remainingAfter, isBust: false, isCheckout: false,
})
const state = {
    matchId: 'm1', status: 'active', rules, players: ['p1', 'p2'], legsWon: [0, 0], setsWon: [0, 0], previousLegs: [],
    currentLeg: { legNumber: 1, currentPlayerIndex: 1, remaining: [441, 501], turns: [turn('p1', 'T20', 60, 441)] },
}
const tournament = {
    _id: 't1', name: 'Cup', status: 'active', players: ['p1', 'p2'], standings: [], knockoutRounds: [],
    rules: { knockoutSize: 4 },
}

const api = (path: string) => (url: URL) => url.pathname === `/api${path}`

async function mockSocket(page: Page) {
    let socket: WebSocketRoute
    const emitted: string[] = []
    await page.routeWebSocket(/socket\.io/, ws => {
        socket = ws
        ws.onMessage(msg => {
            const text = String(msg)
            if (text.startsWith('40')) ws.send('40{"sid":"s"}')
            else if (text.startsWith('42')) emitted.push(JSON.parse(text.slice(2))[0])
        })
        ws.send('0{"sid":"e","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}')
    })
    return { emitted, push: (event: string, data: unknown) => socket.send('42' + JSON.stringify([event, data])) }
}

async function mockTournament(page: Page, over: object = {}, matches: unknown[] = [match]) {
    await page.route(api('/players'), r => r.fulfill({ json: players }))
    await page.route(api('/tournaments/t1'), r => r.fulfill({ json: { ...tournament, ...over } }))
    await page.route(url => url.pathname === '/api/matches', r => r.fulfill({ json: matches }))
    await page.route(api('/matches/m1'), r => r.fulfill({ json: match }))
    await page.route(api('/matches/m1/state'), r => r.fulfill({ json: state }))
}

test('a live card shows darts, average and whose turn it is', async ({ page }) => {
    await mockSocket(page)
    await mockTournament(page)
    await page.goto('/spectator/tournaments/t1')

    const alice = page.getByTestId('player-p1')
    const bob = page.getByTestId('player-p2')
    await expect(alice).toContainText('1 darts')
    await expect(alice).toContainText('avg 180.0')
    await expect(bob).toContainText('Throwing')
    await expect(bob).toHaveAttribute('aria-current', 'true')
    await expect(alice).not.toContainText('Throwing')
})

test('a finished match is celebrated', async ({ page }) => {
    const socket = await mockSocket(page)
    await mockTournament(page)
    await page.goto('/spectator/tournaments/t1')
    await expect(page.getByTestId('player-p1')).toBeVisible()
    await expect.poll(() => socket.emitted).toContain('subscribe:match')

    socket.push('match:state', { ...state, status: 'match_complete', winnerId: 'p1', legsWon: [2, 1] })

    await expect(page.getByTestId('match-win')).toContainText('Alice')
})

test('the throws of a match are in one column per player', async ({ page }) => {
    await mockSocket(page)
    await mockTournament(page)
    await page.route(api('/matches/m1/state'), r => r.fulfill({ json: {
        ...state,
        currentLeg: { ...state.currentLeg, turns: [turn('p1', 'T20', 60, 441), turn('p2', 'T19', 57, 444)] },
    } }))
    await page.goto('/spectator/tournaments/t1/matches/m1')

    const first = page.getByTestId('throws-p1')
    const second = page.getByTestId('throws-p2')
    await expect(first).toContainText('T20')
    await expect(first).not.toContainText('T19')
    await expect(second).toContainText('T19')
    expect((await first.boundingBox())!.x).toBeLessThan((await second.boundingBox())!.x)
})

test('before the knockout the tree shows the places that will play', async ({ page }) => {
    await mockSocket(page)
    await mockTournament(page)
    await page.goto('/spectator/tournaments/t1')

    const tree = page.getByTestId('bracket')
    await expect(tree).toContainText('1st')
    await expect(tree).toContainText('4th')
})

test('the tree shows the result of a played knockout match', async ({ page }) => {
    await mockSocket(page)
    const slot = (matchId: string | null, player1: string, player2: string, winnerId: string | null) =>
        ({ slotIndex: 1, matchId, player1, player2, winnerId, isBye: false })
    await mockTournament(page, { knockoutRounds: [
        { roundNumber: 1, roundName: 'Semi-Finals', bracketSide: 'winners', slots: [slot('k1', 'p1', 'p2', 'p1')] },
        { roundNumber: 2, roundName: 'Final', bracketSide: 'winners', slots: [slot(null, 'p1', 'TBD', null)] },
    ] }, [{ _id: 'k1', status: 'completed', players: ['p1', 'p2'], legsWon: [3, 1], winnerId: 'p1', leagueRound: null }])
    await page.goto('/spectator/tournaments/t1')

    const played = page.getByTestId('bracket-k1')
    await expect(played).toContainText('Alice3')
    await expect(played).toContainText('Bob1')
    await expect(page.getByTestId('bracket')).toContainText('TBD')
})

// ── Network access ────────────────────────────────────────────────────────────

const mockStatus = (page: Page, status: object | null) => page.route('**/proxy-status', r =>
    status ? r.fulfill({ json: status }) : r.fulfill({ contentType: 'text/html', body: '<html></html>' }))
const seen = { lanIp: '10.0.0.5', subnet: '10.0.0.5/24', port: 8080, seenRemote: true }

test.describe('join code', () => {
    test.use({ viewport: { width: 1280, height: 800 } })

    for (const [name, status, shown] of [
        ['once another device has connected', seen, true],
        ['while no other device has connected', { ...seen, seenRemote: false }, false],
        ['without the proxy', null, false],
    ] as const) {
        test(`is ${shown ? 'shown' : 'hidden'} ${name}`, async ({ page }) => {
            await mockSocket(page)
            await mockTournament(page)
            await mockStatus(page, status)
            const answered = page.waitForResponse('**/proxy-status')
            await page.goto('/spectator/tournaments/t1')
            await answered

            await expect(page.getByText('http://10.0.0.5:8080')).toHaveCount(shown ? 1 : 0)
        })
    }
})

for (const [status, message] of [
    [{ ...seen, seenRemote: false }, 'No other device has reached the app yet'],
    [{ ...seen, lanIp: null, seenRemote: false }, 'not connected to a network'],
    [null, 'not started through the proxy'],
    [seen, 'Available in your network'],
] as const) {
    test(`the admin page says: ${message}`, async ({ page }) => {
        await page.route(api('/tournaments'), r => r.fulfill({ json: [] }))
        await mockStatus(page, status)
        await page.goto('/admin')

        await expect(page.getByTestId('network-access')).toContainText(message)
    })
}

for (const seenRemote of [false, true]) {
    test(`the admin page shows how to open and close the firewall (${seenRemote ? 'available' : 'not reached'})`, async ({ page }) => {
        await page.route(api('/tournaments'), r => r.fulfill({ json: [] }))
        await mockStatus(page, { ...seen, seenRemote })
        await page.goto('/admin')

        const rule = 'from 10.0.0.5/24 to any port 8080 proto tcp'
        const hint = page.getByTestId('network-access')
        if (seenRemote) await hint.getByText('Close the firewall again').click()
        else await expect(hint.getByText(`sudo ufw allow ${rule}`)).toBeVisible()
        await expect(hint.getByText(`sudo ufw delete allow ${rule}`)).toBeVisible()
    })
}

test('the admin page asks for a restart instead of showing a broken firewall command', async ({ page }) => {
    await page.route(api('/tournaments'), r => r.fulfill({ json: [] }))
    await mockStatus(page, { lanIp: '10.0.0.5', port: 8080, seenRemote: false }) // a proxy started before the update
    await page.goto('/admin')

    await expect(page.getByTestId('network-access')).toContainText('Restart the app')
    await expect(page.getByTestId('network-access')).not.toContainText('undefined')
})

test('the numbers of a standings row sit on one line', async ({ page }) => {
    await mockSocket(page)
    await mockTournament(page, { standings: [{ playerId: 'p1', played: 1, won: 1, lost: 0, legDifference: 2, points: 2 }] })
    await page.goto('/spectator/tournaments/t1')

    const row = page.locator('table tbody tr').first().locator('td')
    await expect(row).toHaveCount(7)

    const centres = await row.evaluateAll(cells => cells.map(cell => {
        const range = document.createRange()
        range.selectNodeContents(cell)
        const box = range.getBoundingClientRect()
        return box.y + box.height / 2
    }))

    expect(Math.max(...centres) - Math.min(...centres)).toBeLessThan(1)
})

// ── Corrections right after a match ends ─────────────────────────────────────

const finished = { ...state, status: 'match_complete', winnerId: 'p1', legsWon: [2, 1] }

async function finishMatch(page: Page) {
    const socket = await mockSocket(page)
    await mockTournament(page)
    await page.goto('/spectator/tournaments/t1')
    await expect(page.getByTestId('player-p1')).toBeVisible()
    await expect.poll(() => socket.emitted).toContain('subscribe:match')
    socket.push('match:state', finished)
    await expect(page.getByTestId('match-win')).toBeVisible()
    return socket
}

for (const [correction, event, data] of [
    ['an undo', 'match:state', state],
    ['a reset', 'match:reset', { matchId: 'm1' }],
] as const) {
    test(`${correction} during the celebration is not overwritten when it ends`, async ({ page }) => {
        const socket = await finishMatch(page)

        socket.push(event, data)
        await expect(page.getByTestId('match-win')).toHaveCount(0)
        await page.waitForTimeout(5500)

        await expect(page.getByRole('heading', { name: 'Completed' })).toHaveCount(0)
        await expect(page.getByRole('heading', { name: correction === 'an undo' ? 'Live' : 'Upcoming' })).toBeVisible()
    })
}

test('the match screen clears the scores when the match is reset', async ({ page }) => {
    const socket = await mockSocket(page)
    await mockTournament(page)
    await page.goto('/spectator/tournaments/t1/matches/m1')
    await expect(page.getByTestId('throws-p1')).toContainText('T20')
    await expect.poll(() => socket.emitted).toContain('subscribe:match')

    await page.route(api('/matches/m1/state'), r => r.fulfill({ json: {
        ...state, currentLeg: { ...state.currentLeg, remaining: [501, 501], turns: [] },
    } }))
    socket.push('match:reset', { matchId: 'm1' })

    await expect(page.getByText('No throws yet')).toBeVisible()
})

test('the tree counts the legs of a live knockout match', async ({ page }) => {
    const socket = await mockSocket(page)
    const live = { _id: 'm1', status: 'active', players: ['p1', 'p2'], legsWon: [0, 0], leagueRound: null }
    await mockTournament(page, { knockoutRounds: [{ roundNumber: 1, roundName: 'Final', bracketSide: 'winners',
        slots: [{ slotIndex: 1, matchId: 'm1', player1: 'p1', player2: 'p2', winnerId: null, isBye: false }] }] }, [live])
    await page.goto('/spectator/tournaments/t1')
    await expect(page.getByTestId('bracket-m1')).toContainText('Alice0')
    await expect.poll(() => socket.emitted).toContain('subscribe:match')

    socket.push('match:state', { ...state, legsWon: [1, 0] })

    await expect(page.getByTestId('bracket-m1')).toContainText('Alice1')
})

// ── Judge name and 180 ───────────────────────────────────────────────────────

for (const [screen, url] of [['overview', '/spectator/tournaments/t1'], ['match', '/spectator/tournaments/t1/matches/m1']]) {
    test(`the ${screen} screen shows who judges and follows a change`, async ({ page }) => {
        const socket = await mockSocket(page)
        await mockTournament(page, {}, [{ ...match, judgeName: 'Kim' }])
        await page.route(api('/matches/m1'), r => r.fulfill({ json: { ...match, judgeName: 'Kim' } }))
        await page.goto(url)
        await expect(page.getByText('Judge: Kim')).toBeVisible()
        await expect.poll(() => socket.emitted).toContain('subscribe:match')

        socket.push('match:judge', { matchId: 'm1', judgeName: 'Robin' })

        await expect(page.getByText('Judge: Robin')).toBeVisible()
    })

    const withTurns = (...turns: object[]) => ({ ...state, currentLeg: { ...state.currentLeg, turns: [...state.currentLeg.turns, ...turns] } })
    const max = { ...turn('p2', 'T20', 180, 321), isBust: false }

    test(`the ${screen} screen celebrates a 180`, async ({ page }) => {
        const socket = await mockSocket(page)
        await mockTournament(page)
        await page.goto(url)
        await expect(page.getByText('441').first()).toBeVisible()
        await expect.poll(() => socket.emitted).toContain('subscribe:match')

        socket.push('match:state', withTurns(max))

        await expect(page.getByTestId('one-eighty')).toContainText('180')
        await expect(page.getByTestId('one-eighty')).toContainText('Bob')
        await expect(page.getByTestId('one-eighty')).toHaveCount(0, { timeout: 6000 })
    })

    test(`the ${screen} screen does not repeat a 180 on load or after an undo`, async ({ page }) => {
        const socket = await mockSocket(page)
        await mockTournament(page)
        await page.route(api('/matches/m1/state'), r => r.fulfill({ json: withTurns(max) }))
        await page.goto(url)
        await expect(page.getByText('441').first()).toBeVisible()
        await expect.poll(() => socket.emitted).toContain('subscribe:match')
        await expect(page.getByTestId('one-eighty')).toHaveCount(0)

        socket.push('match:state', withTurns(max, turn('p1', 'T20', 60, 381)))
        socket.push('match:state', withTurns(max)) // that turn is undone, the 180 is the last one again
        await page.waitForTimeout(500)

        await expect(page.getByTestId('one-eighty')).toHaveCount(0)
    })
}

for (const [screen, url] of [['overview', '/spectator/tournaments/t1'], ['match', '/spectator/tournaments/t1/matches/m1']]) {
    test(`the ${screen} screen celebrates a won leg, once`, async ({ page }) => {
        const socket = await mockSocket(page)
        await mockTournament(page)
        await page.goto(url)
        await expect(page.getByText('441').first()).toBeVisible()
        await expect.poll(() => socket.emitted).toContain('subscribe:match')
        const next = { ...state, legsWon: [0, 1], previousLegs: [state.currentLeg], currentLeg: { ...state.currentLeg, legNumber: 2, turns: [] } }

        socket.push('match:state', next)

        await expect(page.getByTestId('leg-win')).toContainText('Bob')
        await expect(page.getByTestId('leg-win')).toContainText('0 – 1')
        await expect(page.getByTestId('leg-win')).toHaveCount(0, { timeout: 6000 })
        socket.push('match:state', next)
        await page.waitForTimeout(300)
        await expect(page.getByTestId('leg-win')).toHaveCount(0)
    })
}

test('a won leg is shown in the match card, a won match over the whole screen', async ({ page }) => {
    const socket = await mockSocket(page)
    await mockTournament(page)
    await page.goto('/spectator/tournaments/t1')
    await expect(page.getByText('441').first()).toBeVisible()
    await expect.poll(() => socket.emitted).toContain('subscribe:match')
    const next = { ...state, legsWon: [0, 1], previousLegs: [state.currentLeg], currentLeg: { ...state.currentLeg, legNumber: 2, turns: [] } }

    socket.push('match:state', next)

    await expect(page.getByTestId('leg-win')).toHaveCSS('position', 'absolute')
    socket.push('match:state', { ...next, status: 'match_complete', winnerId: 'p2', legsWon: [0, 2] })
    await expect(page.getByTestId('match-win')).toHaveCSS('position', 'fixed', { timeout: 5000 })
})

test('the leg that wins the match leaves the screen to the winner', async ({ page }) => {
    const socket = await mockSocket(page)
    await mockTournament(page)
    await page.goto('/spectator/tournaments/t1/matches/m1')
    await expect.poll(() => socket.emitted).toContain('subscribe:match')
    await expect(page.getByText('441').first()).toBeVisible()

    socket.push('match:state', { ...state, status: 'match_complete', winnerId: 'p2', legsWon: [0, 1] })

    await expect(page.getByTestId('match-win')).toBeVisible()
    await expect(page.getByTestId('leg-win')).toHaveCount(0)
})

test('a finished match keeps its judge', async ({ page }) => {
    await mockSocket(page)
    await mockTournament(page, {}, [{ ...match, status: 'completed', winnerId: 'p1', legsWon: [2, 0], judgeName: 'Kim' }])
    await page.goto('/spectator/tournaments/t1')

    await expect(page.getByText('Judge: Kim')).toBeVisible()
})

test('a 180 that wins a leg is celebrated too', async ({ page }) => {
    const socket = await mockSocket(page)
    await mockTournament(page)
    await page.goto('/spectator/tournaments/t1')
    await expect(page.getByText('441').first()).toBeVisible()
    await expect.poll(() => socket.emitted).toContain('subscribe:match')

    // Without double out: the winning turn is in the leg before, the new leg is empty
    const won = { ...state.currentLeg, turns: [...state.currentLeg.turns, turn('p2', 'T20', 180, 0)] }
    socket.push('match:state', { ...state, previousLegs: [won],
        currentLeg: { legNumber: 2, currentPlayerIndex: 0, remaining: [501, 501], turns: [] } })

    await expect(page.getByTestId('one-eighty')).toContainText('Bob')
})

test('the match screen reloads the judge after a dropped connection', async ({ page }) => {
    let judgeName = 'Kim'
    const sockets: WebSocketRoute[] = []
    await page.routeWebSocket(/socket\.io/, ws => {
        sockets.push(ws)
        ws.onMessage(msg => { if (String(msg).startsWith('40')) ws.send('40{"sid":"s"}') })
        ws.send('0{"sid":"e","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}')
    })
    await mockTournament(page)
    await page.route(api('/matches/m1'), r => r.fulfill({ json: { ...match, judgeName } }))
    await page.goto('/spectator/tournaments/t1/matches/m1')
    await expect(page.getByText('Judge: Kim')).toBeVisible()

    judgeName = 'Robin'
    await sockets[sockets.length - 1].close()

    await expect(page.getByText('Judge: Robin')).toBeVisible()
})

test('celebrations play one after another: 180, then the leg', async ({ page }) => {
    const socket = await mockSocket(page)
    await mockTournament(page)
    await page.goto('/spectator/tournaments/t1')
    await expect(page.getByText('441').first()).toBeVisible()
    await expect.poll(() => socket.emitted).toContain('subscribe:match')

    const won = { ...state.currentLeg, turns: [...state.currentLeg.turns, turn('p2', 'T20', 180, 0)] }
    socket.push('match:state', { ...state, legsWon: [0, 1], previousLegs: [won],
        currentLeg: { legNumber: 2, currentPlayerIndex: 0, remaining: [501, 501], turns: [] } })

    await expect(page.getByTestId('one-eighty')).toBeVisible()
    await expect(page.getByTestId('leg-win')).toHaveCount(0)
    await expect(page.getByTestId('leg-win')).toBeVisible({ timeout: 5000 })
    await expect(page.getByTestId('one-eighty')).toHaveCount(0)
})

for (const [screen, url] of [['overview', '/spectator/tournaments/t1'], ['match', '/spectator/tournaments/t1/matches/m1']]) {
    test(`the ${screen} screen celebrates the match only after the 180`, async ({ page }) => {
        const socket = await mockSocket(page)
        await mockTournament(page)
        await page.goto(url)
        await expect(page.getByText('441').first()).toBeVisible()
        await expect.poll(() => socket.emitted).toContain('subscribe:match')

        const last = { ...state.currentLeg, turns: [...state.currentLeg.turns, turn('p2', 'T20', 180, 0)] }
        socket.push('match:state', { ...state, currentLeg: last, status: 'match_complete', winnerId: 'p2', legsWon: [0, 2] })

        await expect(page.getByTestId('one-eighty')).toBeVisible()
        await expect(page.getByTestId('match-win')).toHaveCount(0)
        await expect(page.getByTestId('match-win')).toBeVisible({ timeout: 5000 })
        await expect(page.getByTestId('one-eighty')).toHaveCount(0)
    })
}

for (const [screen, url, below] of [
    ['overview', '/spectator/tournaments/t1', 'Knockout tree'],
    ['match', '/spectator/tournaments/t1/matches/m1', 'Leg 1'],
]) {
    test(`the leg celebration does not move the ${screen} screen`, async ({ page }) => {
        const socket = await mockSocket(page)
        await mockTournament(page)
        await page.goto(url)
        await expect(page.getByText('441').first()).toBeVisible()
        await expect.poll(() => socket.emitted).toContain('subscribe:match')
        const mark = page.getByText(below, { exact: true }).last()
        const before = await mark.boundingBox()

        socket.push('match:state', { ...state, legsWon: [0, 1], previousLegs: [state.currentLeg],
            currentLeg: { ...state.currentLeg, legNumber: 2, turns: [] } })

        await expect(page.getByTestId('leg-win')).toBeVisible()
        expect(await mark.boundingBox()).toEqual(before)
    })
}

test('a match that starts is animated in, one already running is not', async ({ page }) => {
    const socket = await mockSocket(page)
    await mockTournament(page, {}, [match, { ...match, _id: 'm2', status: 'pending', players: ['p1', 'p2'] }])
    await page.route(api('/matches/m2/state'), r => r.fulfill({ json: { ...state, matchId: 'm2' } }))
    await page.goto('/spectator/tournaments/t1')
    await expect(page.getByTestId('live-card-m1')).toBeVisible()
    await expect.poll(() => socket.emitted).toContain('subscribe:match')
    await expect(page.getByTestId('live-card-m1')).toHaveCSS('animation-name', 'none')

    socket.push('match:started', { matchId: 'm2', tournamentId: 't1' })

    await expect(page.getByTestId('live-card-m2')).toHaveCSS('animation-name', 'card-in')
    await expect(page.getByTestId('live-card-m1')).toHaveCSS('animation-name', 'none')
})

for (const [screen, url, below] of [
    ['overview', '/spectator/tournaments/t1', 'Knockout tree'],
    ['match', '/spectator/tournaments/t1/matches/m1', 'Leg 1'],
]) {
    test(`a checkout suggestion does not move the ${screen} screen`, async ({ page }) => {
        const socket = await mockSocket(page)
        await mockTournament(page)
        await page.goto(url)
        await expect(page.getByText('441').first()).toBeVisible()
        await expect.poll(() => socket.emitted).toContain('subscribe:match')
        const mark = page.getByText(below, { exact: true }).last()
        const before = await mark.boundingBox()

        socket.push('match:state', { ...state, currentLeg: { ...state.currentLeg, remaining: [441, 40] } })

        await expect(page.getByText('Checkout', { exact: true })).toBeVisible()
        expect(await mark.boundingBox()).toEqual(before)
    })
}
