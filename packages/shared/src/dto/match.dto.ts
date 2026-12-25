import { z } from 'zod'
import { MatchRulesSchema } from './submit-throw.dto'

export const CreateQuickMatchSchema = MatchRulesSchema.extend({
  players: z.array(z.string().min(1)).min(2).refine(p => new Set(p).size === p.length, 'A player can only play once'),
})

export const StartMatchSchema = z.object({
  startingPlayerIndex: z.union([z.literal(0), z.literal(1)]).default(0),
})

export const AdvanceKnockoutSchema = z.object({
  knockoutLegsToWin: z.number().int().min(1).optional(),
})

export type CreateQuickMatchDto = z.output<typeof CreateQuickMatchSchema>
export type StartMatchDto = z.output<typeof StartMatchSchema>
