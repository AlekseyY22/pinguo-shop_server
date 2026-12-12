import { Module } from '@nestjs/common';
import { AttributeController } from './attribute.controller';
import { AttributeService } from './attribute.service';
import { PrismaService } from '../prisma.service';
import { UserService } from '../user/user.service';

@Module({
  controllers: [AttributeController],
  providers: [AttributeService, PrismaService, UserService],
})
export class AttributeModule {}
