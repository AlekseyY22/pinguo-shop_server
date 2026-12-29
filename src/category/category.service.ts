import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { FileService } from '../file/file.service';
import { CategoryDto } from './dto/category.dto';

@Injectable()
export class CategoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fileService: FileService,
  ) {}

  //Получение всех категорий для магазина==================
  async getAll(page: number = 1, perPage: number = 10) {
    const skip = (page - 1) * perPage;
    const take = perPage;

    const [categories, totalCount] = await Promise.all([
      this.prisma.category.findMany({
        skip,
        take,
        orderBy: [{ createdAt: 'asc' }],
      }),
      this.prisma.category.count(),
    ]);

    return {
      categories,
      meta: {
        totalCount,
        currentPage: page,
        totalPages: Math.ceil(totalCount / perPage),
        hasMore: page * perPage < totalCount,
      },
    };
  }

  //Получение категории по id===============================
  async getById(categoryId: string) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      include: { subcategories: true },
    });

    if (!category) throw new NotFoundException('Категория не найдена!');

    return category;
  }

  //Создание категории======================================
  async create(dto: CategoryDto) {
    return this.prisma.category.create({
      data: {
        title: dto.title,
        description: dto.description,
        image: dto.image,
      },
    });
  }

  //Обновление категории=====================================
  async update(categoryId: string, dto: CategoryDto) {
    const currentCategory = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true, image: true },
    });

    if (!currentCategory) {
      throw new NotFoundException('Категория не найдена!');
    }

    // Если картинка изменилась, удаляем старую из Vercel Blob
    if (
      dto.image &&
      currentCategory.image &&
      currentCategory.image !== dto.image
    ) {
      await this.fileService.deleteFiles(currentCategory.image);
    }

    return this.prisma.category.update({
      where: { id: categoryId },
      data: {
        title: dto.title,
        description: dto.description,
        image: dto.image,
      },
    });
  }

  //Удаление категории========================================
  async delete(categoryId: string) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: {
        id: true,
        image: true,
        subcategories: { select: { image: true } },
      }, // Собираем картинки подкатегорий
    });

    if (!category) {
      throw new NotFoundException('Категория не найдена!');
    }

    // 1. Собираем все картинки, которые нужно удалить из Vercel Blob
    const filesToDelete: string[] = [];
    if (category.image) filesToDelete.push(category.image);

    category.subcategories.forEach((sub) => {
      if (sub.image) filesToDelete.push(sub.image);
    });

    // 2. Удаляем файлы скопом, чтобы не оставлять мусор в облаке
    if (filesToDelete.length > 0) {
      await this.fileService.deleteFiles(filesToDelete);
    }

    // 3. Удаляем саму категорию (Prisma каскадно удалит подкатегории в БД)
    return this.prisma.category.delete({
      where: { id: categoryId },
    });
  }
}
