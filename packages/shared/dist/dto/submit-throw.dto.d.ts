import { z } from 'zod';
export declare const SubmitThrowSchema: z.ZodObject<{
    judgeId: z.ZodString;
    darts: z.ZodArray<z.ZodString, "many">;
    /** Turns recorded in the match when this one was entered (`countTurns`) */
    expectedTurn: z.ZodNumber;
}, "strip", z.ZodTypeAny, {
    judgeId: string;
    darts: string[];
    expectedTurn: number;
}, {
    judgeId: string;
    darts: string[];
    expectedTurn: number;
}>;
export type SubmitThrowDto = z.infer<typeof SubmitThrowSchema>;
