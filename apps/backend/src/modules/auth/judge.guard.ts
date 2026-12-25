import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common'
import type { Request } from 'express'
import { requestRole } from './bearer'
import { JudgePinSetting } from './judge-pin.setting'
import { PinService } from './pin.service'

/** A judge's PIN or the admin's. */
@Injectable()
export class JudgeGuard implements CanActivate {
    constructor(private readonly pins: PinService, private readonly judgePin: JudgePinSetting) { }

    canActivate(context: ExecutionContext): boolean {
        if (!this.judgePin.required) return true
        if (!requestRole(this.pins, context.switchToHttp().getRequest<Request>())) throw new UnauthorizedException()
        return true
    }
}
