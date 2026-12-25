import { Module } from "@nestjs/common";
import { AdminGuard } from "./admin.guard";
import { AuthController } from "./auth.controller";
import { JudgeGuard } from "./judge.guard";
import { PinService } from "./pin.service";

@Module({
    controllers: [AuthController],
    providers: [PinService, AdminGuard, JudgeGuard],
    exports: [PinService, AdminGuard, JudgeGuard],
})

export class AuthModule { }
