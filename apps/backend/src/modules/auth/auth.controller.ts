import { Controller, Get, UseGuards } from '@nestjs/common'
import { AdminGuard } from './admin.guard'
import { JudgeGuard } from './judge.guard'

@Controller('auth')
export class AuthController {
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
