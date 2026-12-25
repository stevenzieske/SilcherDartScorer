import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { MatchesService } from "./matches.service";
import { AdminGuard } from "../auth/admin.guard";
import { ScoreGuard } from "./score.guard";
import { ZodPipe } from "../../common/zod.pipe";
import { CreateQuickMatchSchema, MatchRulesSchema, StartMatchSchema, SubmitThrowSchema } from "@dart/shared";
import type { CreateQuickMatchDto, MatchRulesDto, StartMatchDto, SubmitThrowDto } from "@dart/shared";

@Controller('matches')
export class MatchesController {
    constructor(
        private readonly matchesService: MatchesService,
        private readonly events: EventEmitter2,
    ) { }

    @Get()
    findAll(
        @Query('status') status?: string,
        @Query('tournamentId') tournamentId?: string,
        @Query('isQuickMatch') isQuickMatch?: string,
    ) {
        const isQuickMatchBool = isQuickMatch !== undefined
            ? isQuickMatch === 'true'
            : undefined
        return this.matchesService.findAll(status, tournamentId, isQuickMatchBool)
    }

    // NOTE: must be defined BEFORE :id or it will conflict
    @Get('quick/active')
    findActiveQuickMatches() {
        return this.matchesService.findAll('active', undefined, true)
    }

    @Delete('quick/:id')
    deleteQuickMatch(@Param('id') id: string) {
        return this.matchesService.deleteQuickMatch(id)
    }

    @Post('quick')
    createQuickMatch(@Body(new ZodPipe(CreateQuickMatchSchema)) body: CreateQuickMatchDto) {
        return this.matchesService.createQuickMatch(body)
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.matchesService.findOne(id)
    }

    @Get(':id/state')
    getState(@Param('id') id: string) {
        return this.matchesService.getState(id)
    }

    @Post(':id/start')
    @UseGuards(ScoreGuard)
    start(@Param('id') id: string, @Body(new ZodPipe(StartMatchSchema)) body: StartMatchDto) {
        return this.matchesService.start(id, body.startingPlayerIndex)
    }

    @Post(':id/throw')
    @UseGuards(ScoreGuard)
    throw(@Param('id') id: string, @Body(new ZodPipe(SubmitThrowSchema)) body: SubmitThrowDto) {
        return this.matchesService.submitThrow(
            id,
            body.judgeId,
            body.darts,
            body.startingScore,
            body.legsToWin,
            body.doubleIn,
            body.doubleOut,
            body.setsToWin,
            body.expectedTurn,
        )
    }

    @Post(':id/undo')
    @UseGuards(ScoreGuard)
    undo(@Param('id') id: string, @Body(new ZodPipe(MatchRulesSchema)) body: MatchRulesDto) {
        return this.matchesService.undo(id, body)
    }

    @Post(':id/reset')
    @UseGuards(ScoreGuard)
    reset(@Param('id') id: string) {
        return this.matchesService.reset(id)
    }

    @Delete(':id/judge')
    @UseGuards(AdminGuard)
    removeJudge(@Param('id') id: string) {
        this.events.emit('match.judge.removed', { matchId: id })
        return { ok: true }
    }

    @Patch(':id/pause')
    @UseGuards(AdminGuard)
    pause(@Param('id') id: string) {
        return this.matchesService.pause(id)
    }

    @Patch(':id/resume')
    @UseGuards(AdminGuard)
    resume(@Param('id') id: string) {
        return this.matchesService.resume(id)
    }
}
