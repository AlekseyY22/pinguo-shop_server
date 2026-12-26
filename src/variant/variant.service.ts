import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { VariantDto } from './dto/variant.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class VariantService {
  constructor(private readonly prisma: PrismaService) {}

  // Создание варианта
  async create(productId: string, dto: VariantDto) {
    // Проверяем, существует ли сам товар
    const productExists = await this.prisma.product.findUnique({
      where: { id: productId },
    });
    if (!productExists) {
      throw new NotFoundException(`Товар с ID ${productId} не найден!`);
    }

    try {
      // Создаем вариант товара со всеми вложенными свойствами
      return await this.prisma.variant.create({
        data: {
          price: dto.price,
          sku: dto.sku,
          stock: dto.stock,
          discount: dto.discount,
          productId: productId,
          // Записываем динамические свойства, если они переданы
          properties:
            dto.properties && dto.properties.length > 0
              ? {
                  create: dto.properties.map((prop) => ({
                    value: prop.value,
                    attributeId: prop.attributeId,
                  })),
                }
              : undefined,
        },
        // Возвращаем созданный объект вместе со связями для фронтенда
        include: {
          properties: {
            include: {
              attribute: true,
            },
          },
        },
      });
    } catch (error: unknown) {
      // Обрабатываем ошибку уникальности SKU (код ошибки P2002 в Prisma)
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `Вариант с артикулом (SKU) "${dto.sku}" уже существует!`,
        );
      }
      throw error;
    }
  }

  // Получение варианта по id
  async getById(id: string) {
    return this.prisma.variant.findUnique({
      where: { id },
      include: {
        properties: { include: { attribute: true } },
        product: {
          include: {
            images: {
              orderBy: { order: 'asc' },
            },
            reviews: {
              include: {
                user: true,
              },
            },
            subcategory: {
              include: {
                category: true,
              },
            },
            variants: {
              include: {
                properties: { include: { attribute: true } },
              },
              orderBy: { price: 'asc' },
            },
          },
        },
      },
    });
  }

  // Получение всех вариантов конкретного товара (нужно для админки)
  async getByProductId(
    productId: string,
    page: number = 1,
    perPage: number = 10,
  ) {
    const skip = (page - 1) * perPage;
    const take = perPage;

    const [variants, totalCount] = await Promise.all([
      this.prisma.variant.findMany({
        where: { productId },
        skip,
        take,
        include: {
          product: true,
          properties: { include: { attribute: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.variant.count({ where: { productId } }),
    ]);

    return {
      variants,
      meta: {
        totalCount,
        currentPage: page || 1,
        totalPages: Math.ceil(totalCount / perPage),
        hasMore: page * perPage < totalCount,
      },
    };
  }

  //Обновление варианта товара
  async update(variantId: string, dto: VariantDto) {
    try {
      // Используем транзакцию, если нужно обновить массив свойств properties
      return await this.prisma.$transaction(async (tx) => {
        // Если фронтенд передал новый массив свойств, сначала очищаем старые связи
        if (dto.properties) {
          await tx.variantProperty.deleteMany({
            where: { variantId },
          });
        }

        return await tx.variant.update({
          where: { id: variantId },
          data: {
            price: dto.price,
            sku: dto.sku,
            stock: dto.stock,
            discount: dto.discount,
            // Записываем новые свойства поверх удаленных
            properties:
              dto.properties && dto.properties.length > 0
                ? {
                    create: dto.properties.map((prop) => ({
                      value: prop.value,
                      attributeId: prop.attributeId,
                    })),
                  }
                : undefined,
          },
          include: {
            properties: { include: { attribute: true } },
          },
        });
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025') {
          throw new NotFoundException('Вариант товара не найден!');
        }
        if (error.code === 'P2002') {
          throw new ConflictException(
            `Артикул (SKU) "${dto.sku}" уже занят другим товаром!`,
          );
        }
      }
      throw error;
    }
  }

  //Удаление варианта товара
  async delete(variantId: string) {
    try {
      return await this.prisma.variant.delete({
        where: { id: variantId },
      });
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Вариант товара не найден!');
      }
      throw error;
    }
  }
}
