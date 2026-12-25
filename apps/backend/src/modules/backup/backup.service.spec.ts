import { BadRequestException, InternalServerErrorException } from '@nestjs/common'
import { BackupPayload, BackupService } from './backup.service'

const id = '0123456789abcdef01234567'
const oldId = 'aaaaaaaaaaaaaaaaaaaaaaaa'
const file = (over: object = {}) => ({
    version: 1, exportedAt: '', players: [{ _id: id, name: 'new' }], tournaments: [], matches: [], matchEvents: [], ...over,
}) as BackupPayload

/** An in-memory collection behind the parts of a mongoose model the service uses. */
function model(docs: unknown[]) {
    const m = {
        docs,
        deleteMany: jest.fn(async () => { m.docs = [] }),
        find: () => {
            const query = { sort: () => query, lean: () => query, exec: async () => [...m.docs] }
            return query
        },
        collection: { insertMany: jest.fn(async (added: unknown[]) => { m.docs.push(...added) }) },
    }
    return m
}

describe('BackupService.importAll', () => {
    let players: ReturnType<typeof model>, others: ReturnType<typeof model>[], service: BackupService

    beforeEach(() => {
        players = model([{ _id: oldId, name: 'old' }])
        others = [model([]), model([]), model([])]
        service = new BackupService(players as any, others[0] as any, others[1] as any, others[2] as any) // reason: model stubs
    })

    const names = () => players.docs.map((d: any) => d.name) // reason: stub documents

    it.each([
        ['only a version', { version: 1 } as BackupPayload],
        ['a missing section', file({ matches: undefined })],
        ['a section that is not a list', file({ matches: {} })],
        ['an entry without an id', file({ players: [{}] })],
        ['an entry that is not an object', file({ players: ['x'] })],
        ['a bad id', file({ players: [{ _id: 'nope' }] })],
        ['nothing in it', file({ players: [] })],
    ])('refuses a file with %s without deleting anything', async (_label, data) => {
        await expect(service.importAll(data)).rejects.toThrow(BadRequestException)
        expect(players.deleteMany).not.toHaveBeenCalled()
        expect(names()).toEqual(['old'])
    })

    it('replaces the data with a good file', async () => {
        await service.importAll(file())
        expect(names()).toEqual(['new'])
    })

    it('restores the old data when writing fails', async () => {
        others[1].collection.insertMany.mockRejectedValueOnce(new Error('duplicate key'))
        await expect(service.importAll(file({ matches: [{ _id: id }] }))).rejects.toThrow('your data is unchanged')
        expect(names()).toEqual(['old'])
    })

    it('restores the old data when deleting fails', async () => {
        others[0].deleteMany.mockRejectedValueOnce(new Error('connection lost'))
        await expect(service.importAll(file())).rejects.toThrow(BadRequestException)
        expect(names()).toEqual(['old'])
    })

    it('does not claim the data is unchanged when the restore fails too', async () => {
        players.collection.insertMany.mockRejectedValue(new Error('down'))
        await expect(service.importAll(file())).rejects.toThrow(InternalServerErrorException)
    })

    it('runs imports one after another, so a failing one restores real data', async () => {
        const good = service.importAll(file())
        others[1].collection.insertMany.mockRejectedValueOnce(new Error('duplicate key'))
        const bad = service.importAll(file({ players: [{ _id: id, name: 'bad' }], matches: [{ _id: id }] }))
        await good
        await expect(bad).rejects.toThrow(BadRequestException)
        expect(names()).toEqual(['new'])
    })
})
