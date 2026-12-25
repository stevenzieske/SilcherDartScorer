import { ExecutionContext, UnauthorizedException } from '@nestjs/common'
import { ScoreGuard } from './score.guard'

const context = (authorization?: string) => ({
    switchToHttp: () => ({ getRequest: () => ({ params: { id: '0'.repeat(24) }, headers: { authorization }, socket: {} }) }),
}) as unknown as ExecutionContext
const guard = (match: { isQuickMatch: boolean } | null, required = true) => new ScoreGuard(
    { role: (pin: string) => pin === 'judge' ? 'judge' : null } as never,
    { findById: () => ({ exec: () => Promise.resolve(match) }) } as never,
    { required } as never,
)

describe('ScoreGuard', () => {
    it('lets a judge score a tournament match', async () => {
        await expect(guard({ isQuickMatch: false }).canActivate(context('Bearer judge'))).resolves.toBe(true)
    })

    it('refuses a tournament match without the PIN', async () => {
        await expect(guard({ isQuickMatch: false }).canActivate(context())).rejects.toThrow(UnauthorizedException)
        await expect(guard({ isQuickMatch: false }).canActivate(context('Bearer wrong'))).rejects.toThrow(UnauthorizedException)
    })

    it('does not count a stale PIN against a quick match', async () => {
        const role = jest.fn()
        const open = new ScoreGuard({ role } as never, { findById: () => ({ exec: () => Promise.resolve({ isQuickMatch: true }) }) } as never, { required: true } as never)
        await expect(open.canActivate(context('Bearer old'))).resolves.toBe(true)
        expect(role).not.toHaveBeenCalled()
    })

    it('lets anyone score while the admin has switched the PIN off', async () => {
        await expect(guard({ isQuickMatch: false }, false).canActivate(context())).resolves.toBe(true)
    })

    it('leaves quick matches open, and unknown ids to the service', async () => {
        await expect(guard({ isQuickMatch: true }).canActivate(context())).resolves.toBe(true)
        await expect(guard(null).canActivate(context())).resolves.toBe(true)
    })
})
