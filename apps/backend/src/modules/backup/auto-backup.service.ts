import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { mkdir, readdir, rename, unlink, writeFile } from 'fs/promises'
import { join } from 'path'
import { BackupService } from './backup.service'

const EVERY = 60_000
const KEEP = 1000 // a change every minute is more than 16 hours of play
const PREFIX = 'auto-'

/** Writes a backup file whenever the data changed. Restore it through Admin → Import. Off without BACKUP_DIR. */
@Injectable()
export class AutoBackupService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(AutoBackupService.name)
    private timer?: NodeJS.Timeout
    private last = ''

    constructor(private readonly backups: BackupService, private readonly config: ConfigService) { }

    onModuleInit() {
        if (!this.config.get<string>('backupDir')) return
        this.timer = setInterval(() => void this.run().catch(e =>
            this.logger.error(`Automatic backup failed: ${(e as Error).message}`)), EVERY)
    }

    onModuleDestroy() {
        clearInterval(this.timer)
    }

    async run(now = new Date()): Promise<void> {
        const dir = this.config.get<string>('backupDir')!
        const data = await this.backups.exportWhenIdle()
        const content = JSON.stringify([data.players, data.tournaments, data.matches, data.matchEvents])
        // An empty database (fresh or wiped) must not push the real backups out
        if (content === this.last || content === '[[],[],[],[]]') return

        await mkdir(dir, { recursive: true })
        const name = `${PREFIX}${now.toISOString().replace(/[:.]/g, '-')}.json`
        // Renamed when complete, so a crash cannot leave half a file under a backup's name
        await writeFile(join(dir, `${name}.tmp`), JSON.stringify(data))
        await rename(join(dir, `${name}.tmp`), join(dir, name))
        this.last = content

        const old = (await readdir(dir)).filter(f => f.startsWith(PREFIX) && f.endsWith('.json')).sort().slice(0, -KEEP)
        await Promise.all(old.map(f => unlink(join(dir, f))))
    }
}
