import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { SubcategoryService } from './subcategory.service';
import {
  FindAllSubcategoriesDto,
  PaginationDto,
  SubcategoryDto,
} from './dto/subcategory.dto';
import { Authorization } from '../auth/decorators/auth.decorator';
import { UserRole } from '@prisma/client';
import { IsOptional, IsString } from 'class-validator';

@Controller('subcategories')
export class SubcategoryController {
  constructor(private readonly subcategoryService: SubcategoryService) {}

  //Получение всех подкатегорий конкретной категории==================
  @Get()
  async getAll(@Query() dto: FindAllSubcategoriesDto) {
    return this.subcategoryService.getAll(
      dto.categoryId,
      dto.page,
      dto.perPage,
    );
  }

  //Получение подкатегории по id================================
  @Get('by-id/:subcategoryId')
  async getById(@Param('subcategoryId') subcategoryId: string) {
    return this.subcategoryService.getById(subcategoryId);
  }

  //Создание подкатегории========================================
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Post()
  async create(@Body() dto: SubcategoryDto) {
    return this.subcategoryService.create(dto);
  }

  //Обновление подкатегории=====================================
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Put(':subcategoryId')
  async update(
    @Param('subcategoryId') subcategoryId: string,
    @Body() dto: SubcategoryDto,
  ) {
    return this.subcategoryService.update(subcategoryId, dto);
  }

  //Удаление подкатегории=======================================
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Delete(':subcategoryId')
  async delete(@Param('subcategoryId') subcategoryId: string) {
    return this.subcategoryService.delete(subcategoryId);
  }
}
