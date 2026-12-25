import { HttpException } from '@nestjs/common'
import { PinService } from './pin.service'

const pins = (admin = '111111', judge = '222222') =>
    new PinService({ get: (key: string) => key === 'adminPin' ? admin : judge } as never)

describe('PinService', () => {
    it('tells the admin from a judge', () => {
        const service = pins()
        expect(service.role('111111', 'a')).toBe('admin')
        expect(service.role('222222', 'a')).toBe('judge')
        expect(service.role('000000', 'a')).toBeNull()
    })

    it('never accepts an empty PIN, also when none is configured', () => {
        const service = pins('111111', '')
        expect(service.role('', 'a')).toBeNull()
        expect(service.role(undefined, 'a')).toBeNull()
        expect(service.role({ $ne: 1 }, 'a')).toBeNull()
    })

    it('locks an address after 10 wrong PINs, and only that address', () => {
        const service = pins()
        for (let i = 0; i < 10; i++) {
            service.role('222222', 'guesser') // a right one in between does not reset the count
            expect(service.role('000000', 'guesser')).toBeNull()
        }
        expect(() => service.role('111111', 'guesser')).toThrow(HttpException)
        expect(service.role('222222', 'judge')).toBe('judge')
    })

    it('does not count requests without a PIN, and forgets after five minutes', () => {
        jest.useFakeTimers()
        const service = pins()
        for (let i = 0; i < 50; i++) service.role('', 'a')
        expect(service.role('222222', 'a')).toBe('judge')
        for (let i = 0; i < 10; i++) service.role('000000', 'a')
        jest.advanceTimersByTime(5 * 60_000 + 1)
        expect(service.role('222222', 'a')).toBe('judge')
        jest.useRealTimers()
    })
})
