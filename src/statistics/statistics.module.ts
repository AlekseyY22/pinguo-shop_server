import { Module } from '@nestjs/common';
import { UserModule } from '../user/user.module';
import { CacheModule } from '@nestjs/cache-manager';
import { StatisticsController } from './statistics.controller';
import { StatisticsService } from './statistics.service';
import { PrismaService } from '../prisma.service';

@Module({
  imports: [
    UserModule,
    CacheModule.register({
      isGlobal: true, // Чтобы не импортировать везде
    }),
  ],
  controllers: [StatisticsController],
  providers: [StatisticsService, PrismaService],
})
export class StatisticsModule {}
