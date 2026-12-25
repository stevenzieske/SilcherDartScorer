import { ArgumentsHost, BadRequestException } from '@nestjs/common'
import { CreatePlayerSchema, CreateQuickMatchSchema, CreateTournamentSchema, ParseError, SubmitThrowSchema, UpdatePlayerSchema } from '@dart/shared'
import { Error as MongooseError } from 'mongoose'
import { ZodPipe } from './zod.pipe'
import { InputErrorFilter } from './input-error.filter'

const rules = { startingScore: 501, legsToWin: 1, setsToWin: 0, doubleIn: false, doubleOut: true }

describe('request validation', () => {
    it.each([
        ['a player without a name', CreatePlayerSchema, { avatarColor: '#000000' }],
        ['a blank name', CreatePlayerSchema, { name: '   ', avatarColor: '#000000' }],
        ['a turn of four darts', SubmitThrowSchema, { ...rules, judgeId: 'j', expectedTurn: 0, darts: ['1', '1', '1', '1'] }],
        ['a quick match with one player', CreateQuickMatchSchema, { ...rules, players: ['a'] }],
        ['the same player twice', CreateQuickMatchSchema, { ...rules, players: ['a', 'a'] }],
        ['a top 8 with four players', CreateTournamentSchema, { name: 'x', playerIds: ['a', 'b', 'c', 'd'], rules: { startingScore: 501, knockoutSize: 8 } }],
    ])('rejects %s', (_label, schema, body) => {
        expect(() => new ZodPipe(schema).transform(body)).toThrow(BadRequestException)
    })

    it('drops fields a client must not set and lets a nickname be cleared', () => {
        expect(new ZodPipe(CreatePlayerSchema).transform({ name: 'a', avatarColor: '#000000', careerStats: { matchesWon: 9 } }))
            .toEqual({ name: 'a', avatarColor: '#000000' })
        expect(new ZodPipe(UpdatePlayerSchema).transform({ nickname: '' })).toEqual({ nickname: '' })
    })

    it.each([
        [new ParseError('T25'), 400],
        [new MongooseError.CastError('ObjectId', 'abc', '_id'), 404],
    ])('answers %s with %i, not 500', (error, status) => {
        const reply = jest.fn()
        const host = { switchToHttp: () => ({ getResponse: () => ({ status: (code: number) => ({ json: () => reply(code) }) }) }) }
        new InputErrorFilter().catch(error, host as unknown as ArgumentsHost)
        expect(reply).toHaveBeenCalledWith(status)
    })
})
