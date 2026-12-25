import { z } from 'zod'

export const MatchRulesSchema = z.object({
  startingScore: z.number().int().positive(),
  legsToWin: z.number().int().min(1),
  doubleIn: z.boolean(),
  doubleOut: z.boolean(),
  setsToWin: z.number().int().min(0).default(0),
})

export const SubmitThrowSchema = MatchRulesSchema.extend({
  judgeId: z.string().min(1),
  darts: z.array(z.string()).min(1).max(3),
  /** Turns recorded in the match when this one was entered (`countTurns`) */
  expectedTurn: z.number().int().nonnegative(),
})

export type MatchRulesDto = z.output<typeof MatchRulesSchema>
export type SubmitThrowDto = z.infer<typeof SubmitThrowSchema>
