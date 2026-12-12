import { Module } from '@nestjs/common';
import { UserModule } from '../user/user.module';
import { CategoryController } from './category.controller';
import { CategoryService } from './category.service';
import { PrismaService } from '../prisma.service';
import { FileService } from '../file/file.service';

@Module({
  imports: [UserModule],
  controllers: [CategoryController],
  providers: [CategoryService, PrismaService, FileService],
})
export class CategoryModule {}
