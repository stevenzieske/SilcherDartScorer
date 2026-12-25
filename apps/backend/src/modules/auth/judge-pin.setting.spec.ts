import { JudgePinSetting } from './judge-pin.setting'

const model = (stored: { value: boolean } | null) => ({
    findById: jest.fn().mockReturnValue({ exec: () => Promise.resolve(stored) }),
    updateOne: jest.fn().mockReturnValue({ exec: () => Promise.resolve() }),
})

describe('JudgePinSetting', () => {
    it('requires the PIN until the admin says otherwise', async () => {
        const setting = new JudgePinSetting(model(null) as never)
        await setting.onModuleInit()
        expect(setting.required).toBe(true)
    })

    it('remembers being switched off across restarts', async () => {
        const db = model({ value: false })
        const setting = new JudgePinSetting(db as never)
        await setting.onModuleInit()
        expect(setting.required).toBe(false)

        await setting.set(true)
        expect(setting.required).toBe(true)
        expect(db.updateOne).toHaveBeenCalledWith({ _id: 'judgePinRequired' }, { value: true }, { upsert: true })
    })
})
