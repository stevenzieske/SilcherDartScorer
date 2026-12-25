import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { JudgePinSetting, SettingModel, SettingSchema } from "./judge-pin.setting";
import { AdminGuard } from "./admin.guard";
import { AuthController } from "./auth.controller";
import { JudgeGuard } from "./judge.guard";
import { PinService } from "./pin.service";

@Module({
    imports: [MongooseModule.forFeature([{ name: SettingModel.name, schema: SettingSchema }])],
    controllers: [AuthController],
    providers: [PinService, AdminGuard, JudgeGuard, JudgePinSetting],
    exports: [PinService, AdminGuard, JudgeGuard, JudgePinSetting],
})

export class AuthModule { }
