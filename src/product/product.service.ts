import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { FileService } from '../file/file.service';
import { Prisma } from '@prisma/client';
import { ProductDto } from './dto/product.dto';

@Injectable()
export class ProductService {
  constructor(
    private prisma: PrismaService,
    private readonly fileService: FileService,
  ) {}

  private readonly catalogProductInclude = {
    images: {
      orderBy: { order: 'asc' as const },
    },
    subcategory: {
      select: { id: true, title: true },
    },
    variants: {
      orderBy: [
        { stock: 'desc' as const }, // Сначала варианты в наличии
        { price: 'asc' as const }, // Затем самый выгодный по цене
      ],
      take: 1, // Возвращаем только один приоритетный вариант
    },
    _count: {
      select: { variants: true }, // Общее количество вариантов у товара
    },
  };

  // Получение всех товаров (с опциональным поиском и пагинацией)
  async getAll(searchTerm?: string, page: number = 1, perPage: number = 10) {
    const skip = (page - 1) * perPage;
    const take = perPage;
    const trimmedSearch = searchTerm?.trim();

    // Динамически формируем условие поиска, если передан searchTerm
    const whereCondition: Prisma.ProductWhereInput = trimmedSearch
      ? {
          OR: [
            {
              title: {
                contains: trimmedSearch,
                mode: 'insensitive',
              },
            },
            {
              description: {
                contains: trimmedSearch,
                mode: 'insensitive',
              },
            },
            {
              subcategory: {
                title: {
                  contains: trimmedSearch,
                  mode: 'insensitive',
                },
              },
            },
            {
              // Поиск по значениям характеристик вариантов (например, по бренду или объему)
              variants: {
                some: {
                  properties: {
                    some: {
                      value: {
                        contains: trimmedSearch,
                        mode: 'insensitive',
                      },
                    },
                  },
                },
              },
            },
          ],
        }
      : {};

    const [products, totalCount] = await Promise.all([
      this.prisma.product.findMany({
        where: whereCondition,
        skip,
        take,
        include: this.catalogProductInclude,
        orderBy: {
          createdAt: 'desc',
        },
      }),
      this.prisma.product.count({
        where: whereCondition,
      }),
    ]);

    return {
      products,
      meta: {
        totalCount,
        currentPage: page,
        totalPages: Math.ceil(totalCount / perPage),
        hasMore: page * perPage < totalCount,
      },
    };
  }

  //Получение товара по id===============================
  async getById(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: {
        id: productId,
      },
      include: {
        images: {
          orderBy: { order: 'asc' },
        },
        subcategory: true,
        variants: {
          include: {
            properties: { include: { attribute: true } },
          },
        },
        reviews: {
          include: {
            user: true,
          },
        },
      },
    });

    if (!product) throw new NotFoundException('Товар не найден!');

    return product;
  }

  //Получение товаров по подкатегории=============================
  async getBySubcategory(
    subcategoryId: string,
    page: number = 1,
    perPage: number = 12,
    attributes?: string,
  ) {
    const skip = (page - 1) * perPage;
    const take = perPage;

    const variantFilter: Prisma.VariantWhereInput = {};

    if (attributes) {
      const attributeGroups = attributes.split(';').filter(Boolean);

      // Используем оператор AND, чтобы каждая группа фильтров (Бренд, Объем) сужала поиск
      variantFilter.AND = attributeGroups.map((group) => {
        const [attrName, valuesString] = group.split(':');
        const values = valuesString ? valuesString.split(',') : [];

        return {
          properties: {
            some: {
              value: { in: values }, // Значение свойства совпадает с выбранными чекбоксами
              attribute: {
                name: attrName, // Имя характеристики совпадает (например, "Бренд")
              },
            },
          },
        };
      });
    }

    // Ищем уникальные товары в этой подкатегории
    const whereCondition: Prisma.ProductWhereInput = {
      subcategoryId,
      variants: {
        some: variantFilter,
      },
    };

    //Делаем параллельный запрос списка товаров и их общего количества
    const [products, totalCount] = await Promise.all([
      this.prisma.product.findMany({
        where: whereCondition,
        include: {
          images: {
            orderBy: { order: 'asc' },
          },
          subcategory: {
            select: { id: true, title: true },
          },
          variants: {
            where: variantFilter, // Подтягиваем именно тот вариант, который подошел под фильтр
            orderBy: [
              { stock: 'desc' }, // Сначала в наличии
            ],
            take: 1, // Берем только ОДИН вариант для витрины
            include: {
              properties: {
                include: { attribute: true },
              },
            },
          },
          _count: {
            select: { variants: true }, // Считаем, сколько всего вариантов у товара
          },
        },
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.product.count({ where: whereCondition }),
    ]);

    return {
      products,
      meta: {
        totalCount,
        currentPage: page,
        totalPages: Math.ceil(totalCount / perPage),
        hasMore: page * perPage < totalCount,
      },
    };
  }

  //Получение популярных товаров==============================
  async getMostPopular(limit: number = 8) {
    const popularVariants = await this.prisma.orderItem.groupBy({
      by: ['variantId'],
      _count: {
        id: true,
      },
      orderBy: {
        _count: {
          id: 'desc',
        },
      },
      take: limit * 2,
    });

    if (!popularVariants || popularVariants.length === 0) {
      return [];
    }

    const variantIds = popularVariants.map((item) => item.variantId);

    // Находим уникальные товары, к которым относятся эти популярные варианты
    const products = await this.prisma.product.findMany({
      where: {
        variants: {
          some: { id: { in: variantIds } },
        },
      },
      include: this.catalogProductInclude,
      take: limit,
    });

    return products;
  }

  //Получение избранных товаров
  async getFavorites(userId: string) {
    return this.prisma.product.findMany({
      where: {
        favoritedBy: {
          some: {
            id: userId,
          },
        },
      },
      include: {
        images: {
          orderBy: { order: 'asc' },
        },
        variants: {
          orderBy: { price: 'asc' },
        },
        _count: {
          select: { variants: true },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  //Получение похожих товаров===========================
  async getSimilar(variantId: string) {
    const currentVariant = await this.prisma.variant.findUnique({
      where: { id: variantId },
      select: {
        productId: true,
        product: {
          select: { subcategoryId: true },
        },
      },
    });

    if (!currentVariant || !currentVariant.product) {
      throw new NotFoundException('Вариант товара не найден');
    }

    return this.prisma.product.findMany({
      where: {
        NOT: { id: currentVariant.productId }, // Исключаем весь текущий товар целиком
        subcategoryId: currentVariant.product.subcategoryId, // Та же подкатегория
        variants: {
          some: { stock: { gt: 0 } }, // Только товары, у которых есть хотя бы один вариант в наличии
        },
      },
      include: {
        images: {
          orderBy: { order: 'asc' },
        },
        subcategory: {
          select: { id: true, title: true },
        },
        variants: {
          where: { stock: { gt: 0 } }, // Берём вариант, который точно есть в наличии
          take: 1, // Возвращаем только один вариант для карточки каталога
          include: {
            properties: {
              include: { attribute: true },
            },
          },
        },
        _count: {
          select: { variants: true }, // Общее количество вариантов у товара
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 5,
    });
  }

  //Уменьшение остатков на складе===========================
  async decreaseStock(
    variantId: string,
    quantity: number,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx || this.prisma;

    try {
      return await client.variant.update({
        where: {
          id: variantId,
          stock: { gte: quantity }, // Защита от ухода в минус
        },
        data: {
          stock: { decrement: quantity },
        },
      });
    } catch (error) {
      // Ловим ошибку отсутствия записи (когда stock < quantity)
      if (error) {
        throw new BadRequestException(
          `Недостаточно товара на складе для id: ${variantId}`,
        );
      }
      throw error;
    }
  }

  //Создание товара========================================
  async create(dto: ProductDto) {
    return this.prisma.product.create({
      data: {
        title: dto.title,
        description: dto.description,
        subcategoryId: dto.subcategoryId,
        images: {
          create: dto.images.map((img, index) => ({
            url: img.url,
            order: img.order ?? index,
            attributeId: img.attributeId || null,
            attributeValue: img.attributeValue?.trim() || null,
          })),
        },
      },
      include: {
        images: {
          orderBy: { order: 'asc' },
        },
      },
    });
  }

  //Обновление товара=======================================
  async update(productId: string, dto: ProductDto) {
    const currentProduct = await this.prisma.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        images: { select: { url: true } }, // Достаём только URL текущих картинок
      },
    });

    if (!currentProduct) throw new NotFoundException('Товар не найден!');

    // Вычисляем URL картинок, которые администратор удалил из галереи
    const incomingUrls = new Set(dto.images.map((img) => img.url));
    const imagesToDelete = currentProduct.images
      .map((img) => img.url)
      .filter((url) => !incomingUrls.has(url));

    // Обновляем основные поля и перезаписываем связи ProductImage
    const updatedProduct = await this.prisma.product.update({
      where: {
        id: productId,
      },
      data: {
        title: dto.title,
        description: dto.description,
        subcategoryId: dto.subcategoryId,
        images: {
          deleteMany: {}, // Удаляем старые записи из product_image
          create: dto.images.map((img, index) => ({
            url: img.url,
            order: img.order ?? index,
            attributeId: img.attributeId || null,
            attributeValue: img.attributeValue?.trim() || null,
          })),
        },
      },
      include: {
        images: {
          orderBy: { order: 'asc' },
        },
      },
    });

    // Удаляем файлы с диска/облака только после успешного обновления БД
    if (imagesToDelete.length > 0) {
      await this.fileService.deleteFiles(imagesToDelete);
    }

    return updatedProduct;
  }

  //Удаление товара===========================================
  async delete(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        images: { select: { url: true } }, // Достаём только URL картинок
      },
    });

    if (!product) throw new NotFoundException('Товар не найден!');

    // Удаляем сам товар из БД (записи в product_image удалятся каскадно)
    const deletedProduct = await this.prisma.product.delete({
      where: {
        id: productId,
      },
    });

    // Удаление картинок товара из хранилища (blob) после успешного удаления из БД
    const imageUrls = product.images.map((img) => img.url);
    if (imageUrls.length > 0) {
      await this.fileService.deleteFiles(imageUrls);
    }

    return deletedProduct;
  }
}
