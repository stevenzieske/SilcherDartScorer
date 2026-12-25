import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { InputErrorFilter } from './common/input-error.filter';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { MongooseModule } from '@nestjs/mongoose';
import envConfig from './config/env.config';
import { HealthController } from './health.controller';
import { PlayersModule } from './modules/players/players.module';
import { TournamentsModule } from './modules/tournaments/tournaments.module';
import { MatchesModule } from './modules/matches/matches.module';
import { MatchEventsModule } from './modules/match-events/match-events.module';
import { GatewayModule } from './gateway/gateway.module';
import { StatsModule } from './modules/stats/stats.module';
import { AuthModule } from './modules/auth/auth.module';
import { BackupModule } from './modules/backup/backup.module';

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true, load: [envConfig] }),
        EventEmitterModule.forRoot(),

        MongooseModule.forRootAsync({
            inject: [ConfigService],

            useFactory: (config: ConfigService) => ({
                uri: config.get<string>('mongoUri'),
            }),
        }),

        PlayersModule,
        TournamentsModule,
        MatchesModule,
        MatchEventsModule,
        GatewayModule,
        StatsModule,
        AuthModule,
        BackupModule,
    ],

    controllers: [HealthController],
    providers: [{ provide: APP_FILTER, useClass: InputErrorFilter }],
})
export class AppModule { }
