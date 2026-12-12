import {
  Controller,
  HttpStatus,
  HttpCode,
  Get,
  Param,
  Query,
  Post,
  Body,
  Put,
  Delete,
} from '@nestjs/common';
import { VariantService } from './variant.service';
import { PaginationDto, VariantDto } from './dto/variant.dto';
import { Authorization } from '../auth/decorators/auth.decorator';
import { UserRole } from '@prisma/client';

@Controller('variants')
export class VariantController {
  constructor(private readonly variantService: VariantService) {}

  // Получение всех вариантов конкретного товара (нужно для админки)
  @Get('product/:productId')
  async getByProduct(
    @Param('productId') productId: string,
    @Query() dto: PaginationDto,
  ) {
    return this.variantService.getByProductId(productId, dto.page, dto.perPage);
  }

  // Получение варианта по id
  @Get('by-id/:id')
  async getById(@Param('id') id: string) {
    return this.variantService.getById(id);
  }

  // Создание варианта
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Post('product/:productId')
  async create(@Param('productId') productId: string, @Body() dto: VariantDto) {
    return this.variantService.create(productId, dto);
  }

  //Обновление варианта товара
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Put(':id')
  async update(@Param('id') id: string, @Body() dto: VariantDto) {
    return this.variantService.update(id, dto);
  }

  //Удаление варианта товара
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Delete(':id')
  async delete(@Param('id') id: string) {
    return this.variantService.delete(id);
  }
}
