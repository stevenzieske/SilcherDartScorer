import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { Request } from 'express'
import { requestRole } from './bearer'
import { PinService } from './pin.service'

@Injectable()
export class AdminGuard implements CanActivate {
    constructor(private readonly pins: PinService) { }

    canActivate(context: ExecutionContext): boolean {
        if (requestRole(this.pins, context.switchToHttp().getRequest<Request>()) !== 'admin') {
            throw new UnauthorizedException()
        }

        return true
    }
}
