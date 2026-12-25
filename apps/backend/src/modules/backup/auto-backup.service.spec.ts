import { mkdtemp, readdir, readFile, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { AutoBackupService } from './auto-backup.service'

describe('AutoBackupService', () => {
    let dir: string
    let players: unknown[]
    let service: AutoBackupService
    const backups = { exportWhenIdle: () => Promise.resolve({ version: 1, exportedAt: new Date().toISOString(), players, tournaments: [], matches: [], matchEvents: [] }) }
    const files = async () => (await readdir(dir)).sort()

    beforeEach(async () => {
        dir = await mkdtemp(join(tmpdir(), 'backup-'))
        players = []
        service = new AutoBackupService(backups as never, { get: () => dir } as never)
    })
    afterEach(() => rm(dir, { recursive: true, force: true }))

    it('writes nothing for an empty database, so it cannot push out real backups', async () => {
        await service.run()
        expect(await files()).toEqual([])
    })

    it('writes a restorable file only when the data changed', async () => {
        players = [{ _id: '1' }]
        await service.run()
        await service.run()
        expect(await files()).toHaveLength(1)
        expect(JSON.parse(await readFile(join(dir, (await files())[0]), 'utf8')).players).toEqual(players)
    })

    it('keeps the newest files only', async () => {
        for (let i = 0; i < 1005; i++) {
            players = [{ _id: String(i) }]
            await service.run(new Date(Date.UTC(2026, 0, 1, 0, i)))
        }
        const kept = await files()
        expect(kept).toHaveLength(1000)
        expect(kept[0]).toContain('00-05')
    })
})
