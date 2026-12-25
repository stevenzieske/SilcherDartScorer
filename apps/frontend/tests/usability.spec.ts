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
async function mockSocket(page: Page, claimOk = true) {
    const sockets: WebSocketRoute[] = []
    const emitted: string[] = []
    await page.routeWebSocket(/socket\.io/, ws => {
        sockets.push(ws)
        ws.onMessage(msg => {
            const text = String(msg)
            if (text.startsWith('40')) ws.send('40{"sid":"s"}')
            else if (text.startsWith('42')) {
                const [, ackId, json] = /^42(\d*)(.*)/.exec(text)!
                const event = JSON.parse(json)[0]
                emitted.push(event)
                if (event === 'judge:claim') ws.send(`43${ackId}[{"ok":${claimOk}}]`)
            }
        })
        ws.send('0{"sid":"e","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}')
    })
    return { emitted, drop: () => sockets[sockets.length - 1].close() }
}

async function mockMatch(page: Page) {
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
