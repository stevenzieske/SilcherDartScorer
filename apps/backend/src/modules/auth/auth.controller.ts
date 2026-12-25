import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common'
import { SettingsSchema } from '@dart/shared'
import type { SettingsDto } from '@dart/shared'
import { ZodPipe } from '../../common/zod.pipe'
import { JudgePinSetting } from './judge-pin.setting'
import { AdminGuard } from './admin.guard'
import { JudgeGuard } from './judge.guard'

@Controller('auth')
export class AuthController {
    constructor(private readonly judgePin: JudgePinSetting) { }

    @Get('settings')
    settings() {
        return { judgePinRequired: this.judgePin.required }
    }

    @Patch('settings')
    @UseGuards(AdminGuard)
    async change(@Body(new ZodPipe(SettingsSchema)) body: SettingsDto) {
        await this.judgePin.set(body.judgePinRequired)
        return this.settings()
    }

    @Get('verify')
    @UseGuards(AdminGuard)
    verify() {
        return { ok: true }
    }

    @Get('judge')
    @UseGuards(JudgeGuard)
    judge() {
        return { ok: true }
    }
}
