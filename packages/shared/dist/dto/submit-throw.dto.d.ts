import { z } from 'zod';
export declare const MatchRulesSchema: z.ZodObject<{
    startingScore: z.ZodNumber;
    legsToWin: z.ZodNumber;
    doubleIn: z.ZodBoolean;
    doubleOut: z.ZodBoolean;
    setsToWin: z.ZodDefault<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    startingScore: number;
    doubleIn: boolean;
    doubleOut: boolean;
    legsToWin: number;
    setsToWin: number;
}, {
    startingScore: number;
    doubleIn: boolean;
    doubleOut: boolean;
    legsToWin: number;
    setsToWin?: number | undefined;
}>;
export declare const SubmitThrowSchema: z.ZodObject<{
    startingScore: z.ZodNumber;
    legsToWin: z.ZodNumber;
    doubleIn: z.ZodBoolean;
    doubleOut: z.ZodBoolean;
    setsToWin: z.ZodDefault<z.ZodNumber>;
} & {
    judgeId: z.ZodString;
    darts: z.ZodArray<z.ZodString, "many">;
    /** Turns recorded in the match when this one was entered (`countTurns`) */
    expectedTurn: z.ZodNumber;
}, "strip", z.ZodTypeAny, {
    startingScore: number;
    doubleIn: boolean;
    doubleOut: boolean;
    legsToWin: number;
    setsToWin: number;
    judgeId: string;
    darts: string[];
    expectedTurn: number;
}, {
    startingScore: number;
    doubleIn: boolean;
    doubleOut: boolean;
    legsToWin: number;
    judgeId: string;
    darts: string[];
    expectedTurn: number;
    setsToWin?: number | undefined;
}>;
export type MatchRulesDto = z.output<typeof MatchRulesSchema>;
export type SubmitThrowDto = z.infer<typeof SubmitThrowSchema>;
