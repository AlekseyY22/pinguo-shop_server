import { Module } from '@nestjs/common';
import { VariantPropertyController } from './variant-property.controller';
import { VariantPropertyService } from './variant-property.service';
import { PrismaService } from '../prisma.service';
import { UserService } from '../user/user.service';

@Module({
  controllers: [VariantPropertyController],
  providers: [VariantPropertyService, PrismaService, UserService],
})
export class VariantPropertyModule {}
