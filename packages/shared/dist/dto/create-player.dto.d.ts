import { z } from 'zod';
export declare const CreatePlayerSchema: z.ZodObject<{
    name: z.ZodString;
    nickname: z.ZodOptional<z.ZodString>;
    avatarColor: z.ZodString;
}, "strip", z.ZodTypeAny, {
    name: string;
    avatarColor: string;
    nickname?: string | undefined;
}, {
    name: string;
    avatarColor: string;
    nickname?: string | undefined;
}>;
/** An empty nickname removes it. */
export declare const UpdatePlayerSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    nickname: z.ZodOptional<z.ZodOptional<z.ZodString>>;
    avatarColor: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    name?: string | undefined;
    nickname?: string | undefined;
    avatarColor?: string | undefined;
}, {
    name?: string | undefined;
    nickname?: string | undefined;
    avatarColor?: string | undefined;
}>;
export type CreatePlayerDto = z.infer<typeof CreatePlayerSchema>;
