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
import { AttributeService } from './attribute.service';
import { Authorization } from '../auth/decorators/auth.decorator';
import { UserRole } from '@prisma/client';
import { AttributeDto, PaginationDto } from './dto/attribute.dto';

@Controller('attributes')
export class AttributeController {
  constructor(private readonly attributeService: AttributeService) {}

  // 1. Получить все атрибуты
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Get()
  async getAll(@Query() dto: PaginationDto) {
    return this.attributeService.getAll(dto.page, dto.perPage);
  }

  // 2. Получить один атрибут по ID
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Get('by-id/:id')
  async getById(@Param('id') id: string) {
    return this.attributeService.getById(id);
  }

  // 3. Создать новый атрибут
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Post()
  async create(@Body() dto: AttributeDto) {
    return this.attributeService.create(dto);
  }

  // 4. Обновить название атрибута
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Put(':id')
  async update(@Param('id') id: string, @Body() dto: AttributeDto) {
    return this.attributeService.update(id, dto);
  }

  // 5. Удалить атрибут
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Delete(':id')
  async delete(@Param('id') id: string) {
    return this.attributeService.delete(id);
  }
}
