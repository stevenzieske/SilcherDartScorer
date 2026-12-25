import type { Request } from 'express'
import { clientIp, PinService } from './pin.service'

export const requestRole = (pins: PinService, request: Request) => {
    const header = request.headers.authorization ?? ''
    return pins.role(header.startsWith('Bearer ') ? header.slice(7) : '', clientIp(request.headers, request.socket?.remoteAddress))
}
