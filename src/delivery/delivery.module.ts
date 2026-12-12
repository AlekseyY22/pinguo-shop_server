import { Module } from '@nestjs/common';
import { UserModule } from '../user/user.module';
import { DeliveryController } from './delivery.controller';
import { DeliveryService } from './delivery.service';
import { PrismaService } from '../prisma.service';

@Module({
  imports: [UserModule],
  controllers: [DeliveryController],
  providers: [DeliveryService, PrismaService],
})
export class DeliveryModule {}
