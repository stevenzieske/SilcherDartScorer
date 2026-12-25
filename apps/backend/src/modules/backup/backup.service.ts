import { BadRequestException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common'
import { InjectModel } from '@nestjs/mongoose'
import { Model, Types } from 'mongoose'
import { PlayerDocument, PlayerModel } from '../players/player.schema'
import { TournamentDocument, TournamentModel } from '../tournaments/tournament.schema'
import { MatchDocument, MatchModel } from '../matches/match.schema'
import { MatchEventDocument, MatchEventModel } from '../match-events/match-event.schema'
import { createLock } from '../../common/lock'

export interface BackupPayload {
    version: number
    exportedAt: string
    players: unknown[]
    tournaments: unknown[]
    matches: unknown[]
    matchEvents: unknown[]
}

type Doc = Record<string, unknown>
/** Players, tournaments, matches, match events. */
type Sections = [Doc[], Doc[], Doc[], Doc[]]

const SECTIONS = ['players', 'tournaments', 'matches', 'matchEvents'] as const

/** Refuses a file that cannot replace the data, before anything is deleted. */
function readBackup(data: BackupPayload): Sections {
    if (data?.version !== 1) throw new BadRequestException('Unsupported backup version')

    const sections = SECTIONS.map(name => {
        const docs = data[name]
        if (!Array.isArray(docs)) throw new BadRequestException(`Incomplete backup: "${name}" is missing`)
        return docs.map(entry => {
            const doc = entry as Doc | null
            if (typeof doc?._id !== 'string' || !/^[0-9a-f]{24}$/i.test(doc._id)) {
                throw new BadRequestException(`Damaged backup: an entry in "${name}" has no valid _id`)
            }
            return { ...doc, _id: new Types.ObjectId(doc._id) }
        })
    }) as unknown as Sections

    if (sections.every(docs => !docs.length)) throw new BadRequestException('The backup is empty')
    return sections
}

@Injectable()
export class BackupService {
    constructor(
        @InjectModel(PlayerModel.name) private readonly playerModel: Model<PlayerDocument>,
        @InjectModel(TournamentModel.name) private readonly tournamentModel: Model<TournamentDocument>,
        @InjectModel(MatchModel.name) private readonly matchModel: Model<MatchDocument>,
        @InjectModel(MatchEventModel.name) private readonly matchEventModel: Model<MatchEventDocument>,
    ) { }

    private readonly logger = new Logger(BackupService.name)
    private readonly lock = createLock()

    async exportAll(): Promise<BackupPayload> {
        const [players, tournaments, matches, matchEvents] = await Promise.all([
            this.playerModel.find().lean().exec(),
            this.tournamentModel.find().lean().exec(),
            this.matchModel.find().lean().exec(),
            this.matchEventModel.find().sort({ matchId: 1, sequence: 1 }).lean().exec(),
        ])
        return {
            version: 1,
            exportedAt: new Date().toISOString(),
            players,
            tournaments,
            matches,
            matchEvents,
        }
    }

    /** For the automatic backup: never catches a database that an import or wipe is halfway through. */
    exportWhenIdle(): Promise<BackupPayload> {
        return this.lock('data', () => this.exportAll())
    }

    nukeAll(): Promise<void> {
        return this.lock('data', () => this.wipe())
    }

    // One at a time: a second import must not take its snapshot of a half-written database
    async importAll(data: BackupPayload): Promise<void> {
        const sections = readBackup(data)

        return this.lock('data', async () => {
            // shortcut: the old data is held in memory, so a crash mid-import loses it; import into staging collections and rename if that matters
            const old = await this.exportAll()
            try {
                await this.replace(sections)
            } catch (error) {
                this.logger.error(`Backup import failed, restoring the old data: ${(error as Error).message}`)
                try {
                    await this.replace(SECTIONS.map(name => old[name]) as Sections)
                } catch (restoreError) {
                    this.logger.error(`Restoring the old data failed: ${(restoreError as Error).message}`)
                    throw new InternalServerErrorException('Import failed and the old data could not be restored')
                }
                throw new BadRequestException('The backup could not be imported; your data is unchanged')
            }
        })
    }

    private async wipe(): Promise<void> {
        await Promise.all([
            this.matchEventModel.deleteMany({}),
            this.matchModel.deleteMany({}),
            this.tournamentModel.deleteMany({}),
            this.playerModel.deleteMany({}),
        ])
    }

    private async replace([players, tournaments, matches, matchEvents]: Sections): Promise<void> {
        await this.wipe()
        if (players.length) await this.playerModel.collection.insertMany(players)
        if (tournaments.length) await this.tournamentModel.collection.insertMany(tournaments)
        if (matches.length) await this.matchModel.collection.insertMany(matches)
        if (matchEvents.length) await this.matchEventModel.collection.insertMany(matchEvents)
    }
}
