import { Injectable, OnModuleInit } from '@nestjs/common'
import { InjectModel, Prop, Schema, SchemaFactory } from '@nestjs/mongoose'
import { Model } from 'mongoose'

@Schema({ collection: 'settings' })
export class SettingModel {
    @Prop({ type: String }) _id: string
    @Prop({ type: Boolean, required: true }) value: boolean
}

export const SettingSchema = SchemaFactory.createForClass(SettingModel)

const ID = 'judgePinRequired'

/** Whether judges need a PIN. The admin can switch it off; guards read it without waiting. */
@Injectable()
export class JudgePinSetting implements OnModuleInit {
    required = true

    constructor(@InjectModel(SettingModel.name) private readonly model: Model<SettingModel>) { }

    async onModuleInit() {
        this.required = (await this.model.findById(ID).exec())?.value ?? true
    }

    async set(required: boolean) {
        await this.model.updateOne({ _id: ID }, { value: required }, { upsert: true }).exec()
        this.required = required
    }
}
