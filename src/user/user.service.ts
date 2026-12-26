import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { AuthMethod } from '@prisma/client';
import { hash } from 'argon2';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UserService {
  public constructor(private readonly prismaService: PrismaService) {}

  //Получение пользователя по id ==================================
  async getById(id: string) {
    const user = await this.prismaService.user.findUnique({
      where: {
        id,
      },
      include: {
        accounts: true,
        favorites: {
          include: {
            subcategory: true,
            images: {
              orderBy: { order: 'asc' },
            },
          },
        },
        orders: true,
        cartItems: {
          include: {
            variant: {
              include: {
                properties: {
                  include: { attribute: true },
                },
                product: {
                  include: {
                    images: {
                      orderBy: { order: 'asc' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(
        'Пользователь не найден. Пожалуйста, проверьте введенные данные.',
      );
    }

    return user;
  }

  //Получение пользователя по email ==================================
  async getByEmail(email: string) {
    const user = await this.prismaService.user.findUnique({
      where: {
        email,
      },
      include: {
        accounts: true,
        favorites: {
          include: {
            images: {
              orderBy: { order: 'asc' },
            },
          },
        },
        orders: true,
        cartItems: {
          include: {
            variant: {
              include: {
                properties: {
                  include: { attribute: true },
                },
                product: {
                  include: {
                    images: {
                      orderBy: { order: 'asc' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    return user;
  }

  //Создание пользователя==================================
  async create(
    email: string,
    password: string,
    displayName: string,
    picture: string,
    method: AuthMethod,
    isVerified: boolean,
  ) {
    const user = await this.prismaService.user.create({
      data: {
        email,
        password: password ? await hash(password) : '',
        displayName,
        picture: picture ? picture : undefined,
        method,
        isVerified,
      },
    });

    return {
      ...user,
      accounts: [],
      favorites: [],
      orders: [],
      cartItems: [],
    };
  }

  //Обновление пользователя==================================
  async update(userId: string, dto: UpdateUserDto) {
    const updatedUser = await this.prismaService.user.update({
      where: {
        id: userId,
      },
      data: {
        email: dto.email,
        displayName: dto.name,
        isTwoFactorEnabled: dto.isTwoFactorEnabled,
      },
    });

    return updatedUser;
  }

  //Добавление в избранное===================================
  async toggleFavorite(productId: string, userId: string) {
    // 1. Проверяем напрямую, связана ли эта пара userId и productId
    const favoriteExists = await this.prismaService.product.findFirst({
      where: {
        id: productId,
        favoritedBy: {
          some: {
            id: userId,
          },
        },
      },
      select: { id: true },
    });

    // 2. Делаем connect или disconnect одной операцией без загрузки всего профиля
    await this.prismaService.user.update({
      where: {
        id: userId,
      },
      data: {
        favorites: {
          [favoriteExists ? 'disconnect' : 'connect']: {
            id: productId,
          },
        },
      },
    });

    return { isFavorite: !favoriteExists };
  }
}
