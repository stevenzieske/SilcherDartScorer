import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { PlayersService } from "./players.service";
import { AdminGuard } from "../auth/admin.guard";
import { CreatePlayerSchema, UpdatePlayerSchema } from "@dart/shared";
import type { CreatePlayerDto } from "@dart/shared";
import { ZodPipe } from "../../common/zod.pipe";

@Controller('players')
export class PlayersController {
    constructor(private readonly playersService: PlayersService) { }

    @Get()
    findAll() {
        return this.playersService.findAll()
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.playersService.findOne(id)
    }

    @Post()
    create(@Body(new ZodPipe(CreatePlayerSchema)) body: CreatePlayerDto) {
        return this.playersService.create(body)
    }

    @Patch(':id')
    @UseGuards(AdminGuard)
    update(@Param('id') id: string, @Body(new ZodPipe(UpdatePlayerSchema)) body: Partial<CreatePlayerDto>) {
        return this.playersService.update(id, body)
    }

    @Delete(':id')
    @UseGuards(AdminGuard)
    remove(@Param('id') id: string) {
        return this.playersService.remove(id)
    }
}
