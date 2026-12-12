import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { VariantPropertyService } from './variant-property.service';
import {
  CreateVariantPropertyDto,
  UpdateVariantPropertyDto,
} from './dto/variant-property.dto';
import { Authorization } from '../auth/decorators/auth.decorator';
import { UserRole } from '@prisma/client';

@Controller('variant-properties')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class VariantPropertyController {
  constructor(private readonly propertyService: VariantPropertyService) {}

  // 1. Получить все свойства конкретного варианта товара
  @Get('variant/:variantId')
  async getByVariant(@Param('variantId') variantId: string) {
    return this.propertyService.getByVariantId(variantId);
  }

  // 2. Создать точечное свойство для варианта
  @Authorization(UserRole.ADMIN)
  @Post()
  async create(@Body() dto: CreateVariantPropertyDto) {
    return this.propertyService.create(dto);
  }

  // 3. Обновить значение свойства
  @Authorization(UserRole.ADMIN)
  @Put(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateVariantPropertyDto) {
    return this.propertyService.update(id, dto);
  }

  // 4. Удалить свойство у варианта
  @Authorization(UserRole.ADMIN)
  @Delete(':id')
  async delete(@Param('id') id: string) {
    return this.propertyService.delete(id);
  }
}
