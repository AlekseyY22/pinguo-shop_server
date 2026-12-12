import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { FileService } from '../file/file.service';
import { SubcategoryDto } from './dto/subcategory.dto';

@Injectable()
export class SubcategoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fileService: FileService,
  ) {}

  // Получение всех подкатегорий (опционально по categoryId)
  async getAll(categoryId?: string, page: number = 1, perPage: number = 10) {
    const skip = (page - 1) * perPage;
    const take = perPage;

    const where = categoryId ? { categoryId } : {};

    const [subcategories, totalCount] = await Promise.all([
      this.prisma.subcategory.findMany({
        where,
        skip,
        take,
        include: {
          category: {
            select: {
              id: true,
              title: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
      this.prisma.subcategory.count({
        where,
      }),
    ]);

    return {
      subcategories,
      meta: {
        totalCount,
        currentPage: page,
        totalPages: Math.ceil(totalCount / perPage),
        hasMore: page * perPage < totalCount,
      },
    };
  }

  // Получение подкатегории по ID с динамическими фильтрами
  async getById(subcategoryId: string) {
    const subcategory = await this.prisma.subcategory.findUnique({
      where: { id: subcategoryId },
      include: {
        category: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });

    if (!subcategory) throw new NotFoundException('Подкатегория не найдена!');

    // Достаем все свойства вариантов, принадлежащих продуктам этой подкатегории
    const properties = await this.prisma.variantProperty.findMany({
      where: {
        variant: {
          product: {
            subcategoryId,
          },
        },
      },
      distinct: ['attributeId', 'value'],
      select: {
        value: true,
        attribute: {
          select: {
            name: true,
          },
        },
      },
    });

    // Группируем полученные свойства в удобный формат: Название -> Массив уникальных значений
    const attributesMap: Record<string, Set<string>> = {};

    properties.forEach((prop) => {
      const attrName = prop.attribute.name;
      if (!attributesMap[attrName]) {
        attributesMap[attrName] = new Set<string>();
      }
      attributesMap[attrName].add(prop.value);
    });

    // Преобразуем карту в массив объектов для фронтенда [{ name: "Бренд", values: [...] }]
    const availableAttributes = Object.entries(attributesMap).map(
      ([name, valuesSet]) => ({
        name,
        values: Array.from(valuesSet),
      }),
    );

    // Возвращаем объект категории вместе с динамически сгенерированными фильтрами
    return {
      ...subcategory,
      availableAttributes,
    };
  }

  // Создание подкатегории
  async create(dto: SubcategoryDto) {
    // Проверяем, существует ли родительская категория
    const categoryExists = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
      select: { id: true },
    });

    if (!categoryExists) {
      throw new NotFoundException('Родительская категория не найдена!');
    }

    return this.prisma.subcategory.create({
      data: {
        title: dto.title,
        description: dto.description,
        image: dto.image,
        categoryId: dto.categoryId,
      },
    });
  }

  // Обновление подкатегории
  async update(subcategoryId: string, dto: SubcategoryDto) {
    const currentSubcategory = await this.prisma.subcategory.findUnique({
      where: { id: subcategoryId },
      select: { id: true, image: true },
    });

    if (!currentSubcategory) {
      throw new NotFoundException('Подкатегория не найдена!');
    }

    // Если картинка изменилась, удаляем старую из Vercel Blob
    if (
      dto.image &&
      currentSubcategory.image &&
      currentSubcategory.image !== dto.image
    ) {
      await this.fileService.deleteFiles(currentSubcategory.image);
    }

    return this.prisma.subcategory.update({
      where: { id: subcategoryId },
      data: {
        title: dto.title,
        description: dto.description,
        image: dto.image,
        categoryId: dto.categoryId,
      },
    });
  }

  // 5. Удаление подкатегории
  async delete(subcategoryId: string) {
    const subcategory = await this.prisma.subcategory.findUnique({
      where: { id: subcategoryId },
      select: { id: true, image: true },
    });

    if (!subcategory) {
      throw new NotFoundException('Подкатегория не найдена!');
    }

    // Удаляем файл подкатегории из Vercel Blob
    if (subcategory.image) {
      await this.fileService.deleteFiles(subcategory.image);
    }

    return this.prisma.subcategory.delete({
      where: { id: subcategoryId },
    });
  }
}
