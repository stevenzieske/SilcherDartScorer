import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common'
import { InjectModel } from '@nestjs/mongoose'
import type { Request } from 'express'
import { Model } from 'mongoose'
import { requestRole } from '../auth/bearer'
import { PinService } from '../auth/pin.service'
import { MatchDocument, MatchModel } from './match.schema'

/** Scoring a tournament match needs a PIN. Quick matches are for anyone. */
@Injectable()
export class ScoreGuard implements CanActivate {
    constructor(
        private readonly pins: PinService,
        @InjectModel(MatchModel.name) private readonly matchModel: Model<MatchDocument>,
    ) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<Request>()
        const match = await this.matchModel.findById(request.params.id).exec()
        // Checked first: a stale PIN on a quick match must not count as a wrong guess
        if (match?.isQuickMatch) return true
        if (!requestRole(this.pins, request) && match) throw new UnauthorizedException('The judge PIN is needed')
        return true
    }
}
