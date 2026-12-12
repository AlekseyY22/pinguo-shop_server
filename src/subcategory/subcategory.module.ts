import { Module } from '@nestjs/common';
import { UserModule } from '../user/user.module';
import { SubcategoryController } from './subcategory.controller';
import { SubcategoryService } from './subcategory.service';
import { PrismaService } from '../prisma.service';
import { FileService } from '../file/file.service';

@Module({
  imports: [UserModule],
  controllers: [SubcategoryController],
  providers: [SubcategoryService, PrismaService, FileService],
})
export class SubcategoryModule {}
