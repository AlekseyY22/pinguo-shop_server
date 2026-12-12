import {
  Controller,
  Query,
  HttpCode,
  HttpStatus,
  Get,
  Param,
  Post,
  Body,
  Put,
  Delete,
} from '@nestjs/common';
import { ProductService } from './product.service';
import {
  FindAllProductsDto,
  PaginationDto,
  ProductDto,
} from './dto/product.dto';
import { Authorization } from '../auth/decorators/auth.decorator';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../user/decorators/user.decorator';

@Controller('products')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  //Получение всех товаров (с опциональным поиском)=============
  @Get()
  async getAll(@Query() dto: FindAllProductsDto) {
    return this.productService.getAll(dto.searchTerm, dto.page, dto.perPage);
  }

  //Получение популярных товаров===========================
  @Get('most-popular')
  async getMostPopular() {
    return this.productService.getMostPopular();
  }

  //Получение избранных товаров===========================
  @Authorization()
  @Get('favorites')
  async getFavorites(@CurrentUser('id') userId: string) {
    return this.productService.getFavorites(userId);
  }

  //Получение похожих товаров====================================
  @Get('similar/:variantId')
  async getSimilar(@Param('variantId') variantId: string) {
    return this.productService.getSimilar(variantId);
  }

  //Получение товаров по подкатегории=================================
  @Get('by-subcategory/:subcategoryId')
  async getBySubcategory(
    @Param('subcategoryId') subcategoryId: string,
    @Query('page') page?: number,
    @Query('perPage') perPage?: number,
    @Query('attributes') attributes?: string,
  ) {
    return this.productService.getBySubcategory(
      subcategoryId,
      Number(page) || 1,
      Number(perPage) || 12,
      attributes,
    );
  }

  //Получение одного товара по ID==================================
  @Get('by-id/:id')
  async getById(@Param('id') id: string) {
    return this.productService.getById(id);
  }

  /* --- ТОЛЬКО ДЛЯ АДМИНИСТРАТОРОВ --- */

  //Создание товара===============================================
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Post()
  async create(@Body() dto: ProductDto) {
    return this.productService.create(dto);
  }

  //Обновление товара=============================================
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Put(':id')
  async update(@Param('id') id: string, @Body() dto: ProductDto) {
    return this.productService.update(id, dto);
  }

  //Удаление товара===============================================
  @HttpCode(HttpStatus.OK)
  @Authorization(UserRole.ADMIN)
  @Delete(':id')
  async delete(@Param('id') id: string) {
    return this.productService.delete(id);
  }
}
