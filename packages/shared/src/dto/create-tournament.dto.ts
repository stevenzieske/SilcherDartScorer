import { z } from 'zod'

export const CreateTournamentSchema = z.object({
  name: z.string().trim().min(1).max(100),
  playerIds: z.array(z.string()).min(4),
  rules: z.object({
    startingScore: z.union([z.literal(301), z.literal(501), z.literal(701)]),
    doubleIn: z.boolean().default(false),
    doubleOut: z.boolean().default(true),
    groupLegsToWin: z.number().int().min(1).default(2),
    knockoutLegsToWin: z.number().int().min(1).default(3),
    boardCount: z.number().int().min(1).default(2),
    knockoutSize: z.union([z.literal(4), z.literal(8)]).default(4),
    matchesPerPlayer: z.number().int().min(1).default(3),
  }),
}).refine(t => new Set(t.playerIds).size === t.playerIds.length, { message: 'A player can only enter once', path: ['playerIds'] })
  .refine(t => t.playerIds.length >= t.rules.knockoutSize, { message: 'Fewer players than knockout places', path: ['playerIds'] })

export type CreateTournamentDto = z.infer<typeof CreateTournamentSchema>
