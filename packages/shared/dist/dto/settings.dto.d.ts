import { z } from 'zod';
export declare const SettingsSchema: z.ZodObject<{
    judgePinRequired: z.ZodBoolean;
}, "strip", z.ZodTypeAny, {
    judgePinRequired: boolean;
}, {
    judgePinRequired: boolean;
}>;
export type SettingsDto = z.infer<typeof SettingsSchema>;
