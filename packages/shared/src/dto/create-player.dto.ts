import { z } from 'zod'

export const CreatePlayerSchema = z.object({
  name: z.string().trim().min(1).max(50),
  nickname: z.string().trim().max(30).optional(),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
})

/** An empty nickname removes it. */
export const UpdatePlayerSchema = CreatePlayerSchema.partial()

export type CreatePlayerDto = z.infer<typeof CreatePlayerSchema>
