import { HttpException, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { IncomingHttpHeaders } from 'http'

export type Role = 'admin' | 'judge'

const LIMIT = 10
const WINDOW = 5 * 60_000

/** The host proxy sets x-client-ip itself; behind it every socket address is the proxy's. */
export const clientIp = (headers: IncomingHttpHeaders, address?: string) =>
    String(headers['x-client-ip'] ?? address ?? '')

/** The one place a PIN is checked, so that guessing is limited however it is tried. */
@Injectable()
export class PinService {
    private readonly failures = new Map<string, number[]>()

    constructor(private readonly config: ConfigService) { }

    /** Who the PIN belongs to. Throws once an address has guessed wrong too often. */
    role(pin: unknown, ip: string): Role | null {
        if (typeof pin !== 'string' || !pin) return null
        const now = Date.now()
        const recent = (this.failures.get(ip) ?? []).filter(at => now - at < WINDOW)
        if (recent.length >= LIMIT) throw new HttpException('Too many wrong PINs. Wait five minutes.', 429)
        if (pin === this.config.get<string>('adminPin')) return 'admin'
        if (pin === this.config.get<string>('judgePin')) return 'judge'
        // Not reset by a right PIN: a judge must not be able to guess the admin PIN in between
        this.failures.set(ip, [...recent, now])
        return null
    }
}
