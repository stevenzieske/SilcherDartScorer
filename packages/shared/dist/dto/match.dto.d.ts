import { z } from 'zod';
export declare const CreateQuickMatchSchema: z.ZodObject<{
    startingScore: z.ZodNumber;
    legsToWin: z.ZodNumber;
    doubleIn: z.ZodBoolean;
    doubleOut: z.ZodBoolean;
    setsToWin: z.ZodDefault<z.ZodNumber>;
} & {
    players: z.ZodEffects<z.ZodArray<z.ZodString, "many">, string[], string[]>;
}, "strip", z.ZodTypeAny, {
    startingScore: number;
    doubleIn: boolean;
    doubleOut: boolean;
    legsToWin: number;
    setsToWin: number;
    players: string[];
}, {
    startingScore: number;
    doubleIn: boolean;
    doubleOut: boolean;
    legsToWin: number;
    players: string[];
    setsToWin?: number | undefined;
}>;
export declare const StartMatchSchema: z.ZodObject<{
    startingPlayerIndex: z.ZodDefault<z.ZodUnion<[z.ZodLiteral<0>, z.ZodLiteral<1>]>>;
}, "strip", z.ZodTypeAny, {
    startingPlayerIndex: 0 | 1;
}, {
    startingPlayerIndex?: 0 | 1 | undefined;
}>;
export declare const AdvanceKnockoutSchema: z.ZodObject<{
    knockoutLegsToWin: z.ZodOptional<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    knockoutLegsToWin?: number | undefined;
}, {
    knockoutLegsToWin?: number | undefined;
}>;
export type CreateQuickMatchDto = z.output<typeof CreateQuickMatchSchema>;
export type StartMatchDto = z.output<typeof StartMatchSchema>;
