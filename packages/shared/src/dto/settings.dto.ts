import { z } from 'zod'

export const SettingsSchema = z.object({ judgePinRequired: z.boolean() })

export type SettingsDto = z.infer<typeof SettingsSchema>
